/**
 * Workflow Validator for n8n workflows
 * Validates complete workflow structure, connections, and node configurations
 */

import crypto from 'crypto';
import { NodeRepository } from '../database/node-repository';
import { EnhancedConfigValidator, type ValidationProfile } from './enhanced-config-validator';
import { ExpressionValidator } from './expression-validator';
import { extractBracketExpressions } from '../utils/expression-utils';
import { ExpressionFormatValidator } from './expression-format-validator';
import { NodeSimilarityService, NodeSuggestion } from './node-similarity-service';
import { NodeTypeNormalizer } from '../utils/node-type-normalizer';
import { parseTypeVersion } from '../utils/typeversion';
import { Logger } from '../utils/logger';
import { validateAISpecificNodes, hasAINodes, AI_CONNECTION_TYPES } from './ai-node-validator';
import { isAIToolSubNode } from './ai-tool-validators';
import { isTriggerNode } from '../utils/node-type-utils';
import { isNonExecutableNode } from '../utils/node-classification';
import { validateConditionNodeStructure } from './n8n-validation';
import { checkNodeGroups } from './node-groups';
import { ToolVariantGenerator } from './tool-variant-generator';
import { isDeprecatedNodeVersion, deprecatedNodeMessage, deprecatedNodeReplacementHint } from './deprecated-nodes';
import { findNativeAlternative } from './code-native-alternatives';
import { getRemovedNode, removedNodeMessage } from '../constants/removed-nodes';
const logger = new Logger({ prefix: '[WorkflowValidator]' });

/**
 * The workflow-level "add error handling" advisory. checkWorkflowPatterns emits
 * it (advisory profiles) and generateSuggestions dedupes against it, so both
 * must reference the same literal.
 */
const ADD_ERROR_HANDLING_ADVISORY = 'Consider adding error handling to your workflow';

/**
 * All valid connection output keys in n8n workflows.
 * Any key not in this set is malformed and should be flagged.
 */
export const VALID_CONNECTION_TYPES = new Set<string>([
  'main',
  'error',
  ...AI_CONNECTION_TYPES,
  // Additional AI types from n8n-workflow NodeConnectionTypes not in AI_CONNECTION_TYPES
  'ai_agent',
  'ai_chain',
  'ai_retriever',
  'ai_reranker',
]);

/**
 * Credential types any HTTP API can use (httpHeaderAuth, httpMultipleHeadersAuth,
 * oAuth2Api, ...); they say nothing about a native node.
 */
function isGenericCredentialType(type: string): boolean {
  return type.startsWith('http') || ['oAuth1Api', 'oAuth2Api', 'jwtAuth'].includes(type);
}

/** Credential type -> native node names, computed once per repository. */
const ACTION_NODES_BY_CREDENTIAL = new WeakMap<object, Map<string, string[]>>();

interface WorkflowNode {
  id: string;
  name: string;
  type: string;
  position: [number, number];
  parameters: any;
  credentials?: any;
  disabled?: boolean;
  notes?: string;
  notesInFlow?: boolean;
  typeVersion?: number;
  continueOnFail?: boolean;
  onError?: 'continueRegularOutput' | 'continueErrorOutput' | 'stopWorkflow';
  retryOnFail?: boolean;
  maxTries?: number;
  waitBetweenTries?: number;
  alwaysOutputData?: boolean;
  executeOnce?: boolean;
}

// A null branch is n8n's own "nothing wired to this output" and reaches here from any workflow
// read back out of n8n (#1096); collectMalformedConnectionErrors allows it.
type ConnectionBranch = Array<{ node: string; type: string; index: number }> | null;

interface WorkflowConnection {
  [sourceNode: string]: {
    [outputType: string]: ConnectionBranch[];
  };
}

interface WorkflowJson {
  name?: string;
  nodes: WorkflowNode[];
  connections: WorkflowConnection;
  nodeGroups?: Array<{ id: string; name: string; nodeIds: string[]; description?: string }>;
  settings?: any;
  staticData?: any;
  pinData?: any;
  meta?: any;
}

export interface ValidationIssue {
  type: 'error' | 'warning';
  nodeId?: string;
  nodeName?: string;
  message: string;
  details?: any;
  code?: string;
  fix?: {
    type: string;
    currentType?: string;
    suggestedType?: string;
    description?: string;
  };
}

export interface WorkflowValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  statistics: {
    totalNodes: number;
    enabledNodes: number;
    triggerNodes: number;
    validConnections: number;
    invalidConnections: number;
    expressionsValidated: number;
  };
  suggestions: string[];
}

function describeValueType(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'nothing';
  if (Array.isArray(value)) return 'an array';
  return typeof value === 'object' ? 'an object' : `a ${typeof value}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Every pass below reads nodes without checking their shape: `isNonExecutableNode(n.type)`
 * lowercases the type, `NodeTypeNormalizer` calls `.replace` on it, and the expression checks
 * walk `parameters`. A malformed entry therefore throws several passes in, and because the
 * whole run is wrapped in one try/catch the caller gets that TypeError as the only error with
 * every other check skipped - the same non-actionable failure #1071 reported for the create
 * path. Report what cannot be inspected instead, before anything inspects it.
 *
 * Deliberately narrower than n8n's node schema: this tool validates drafts, so a node with no
 * `id`, `name` or `typeVersion` must still get its real feedback from the passes below.
 */
function collectMalformedNodeErrors(nodes: unknown[]): string[] {
  const errors: string[] = [];

  nodes.forEach((node, index) => {
    if (!isPlainObject(node)) {
      errors.push(`Node at index ${index} is not an object (received ${describeValueType(node)}). Each entry in "nodes" must be a node object.`);
      return;
    }

    const label = typeof node.name === 'string' ? `"${node.name}"` : `at index ${index}`;

    if (typeof node.type !== 'string') {
      errors.push(`Node ${label} has a non-string "type" (received ${describeValueType(node.type)}). Node types are strings such as "n8n-nodes-base.webhook".`);
    }

    // An absent name is allowed - a draft may not have named the node yet - but a name that is
    // present has to be a string. An object one throws outright, because the structure checks
    // index `connections[node.name]` and coercing an object key raises "Cannot convert object
    // to primitive value"; null, numbers and booleans coerce quietly instead, which is worse,
    // because the node then silently fails to match any connection.
    if ('name' in node && typeof node.name !== 'string') {
      errors.push(`Node at index ${index} has a non-string "name" (received ${describeValueType(node.name)}). Connections reference nodes by name, so names must be strings.`);
    }

    if (!('parameters' in node)) {
      errors.push(`Node ${label} has no "parameters". Use an empty object if the node takes no parameters.`);
    } else if (node.parameters == null) {
      // Both nullish values are rejected: they are what the AI-node checks dereference
      // (`node.parameters.hasOutputParser`, `needsFallback`). Other non-object values are wrong
      // too but do not throw, and rejecting them would newly fail clients that send
      // `parameters` serialized - see #1094.
      errors.push(`Node ${label} has ${node.parameters === null ? 'null' : 'undefined'} "parameters". Use an empty object if the node takes no parameters.`);
    }
  });

  return errors;
}

/**
 * The connection half of the gate above, for the same reason (#1094). The passes that walk
 * `connections` read the shape without checking it: `validateConnections` calls `Object.entries`
 * on every source entry, `validateConnectionOutputs` calls `.forEach` on every branch and reads
 * `.index` off every connection, and expression checking reaches `nodeHasInput` even when
 * connection validation is switched off. The shapes that happen not to throw are no better: a
 * local `!Array.isArray` guard skips a null branch in silence, so the caller is told nothing
 * about a connection n8n will reject.
 *
 * Shallower than the write schema in n8n-validation.ts on purpose - connection entries with no
 * `type` or `index` validate here today, and this tool validates drafts.
 */
function collectMalformedConnectionErrors(connections: Record<string, unknown>): string[] {
  const errors: string[] = [];

  for (const [sourceName, outputs] of Object.entries(connections)) {
    if (!isPlainObject(outputs)) {
      errors.push(`Connections for "${sourceName}" must be an object keyed by connection type (received ${describeValueType(outputs)}). Example: {"main": [[{"node": "Next Node", "type": "main", "index": 0}]]}.`);
      continue;
    }

    for (const [outputKey, branches] of Object.entries(outputs)) {
      // Collected per key so an unknown key can be reported ahead of them - see below.
      const keyErrors: string[] = [];

      // Reported even though nothing dereferences it today. n8n's own type admits no null here
      // - `INodeConnections` is `{[key: string]: NodeInputConnections}` and that alias is an
      // array - so staying silent tells the caller a workflow n8n will refuse is fine. None of
      // the 2,352 bundled templates carries the shape either.
      if (!Array.isArray(branches)) {
        keyErrors.push(`Connections for "${sourceName}" output "${outputKey}" must be an array of output branches (received ${describeValueType(branches)}). One branch per output: [[{"node": "Next Node", "type": "main", "index": 0}]].`);
      }

      for (const [branchIndex, branch] of (Array.isArray(branches) ? branches : []).entries()) {
        const branchLabel = `"${sourceName}".${outputKey}[${branchIndex}]`;

        // A nullish branch is tolerated, as it is today, and n8n's type says so outright:
        // `NodeInputConnections = Array<IConnection[] | null>`. Every other non-array shape
        // does get dereferenced.
        if (branch === null || branch === undefined) {
          continue;
        }

        if (!Array.isArray(branch)) {
          keyErrors.push(`Output branch ${branchLabel} must be an array of connections (received ${describeValueType(branch)}). Each branch holds a list: [{"node": "Next Node", "type": "main", "index": 0}], or [] when nothing is connected.`);
          continue;
        }

        for (const [connectionIndex, connection] of branch.entries()) {
          const label = `Connection ${branchLabel}[${connectionIndex}]`;

          if (!isPlainObject(connection)) {
            keyErrors.push(`${label} must be an object (received ${describeValueType(connection)}), naming its target: {"node": "Next Node", "type": "main", "index": 0}.`);
            continue;
          }

          if (typeof connection.node !== 'string') {
            keyErrors.push(`${label} has a non-string "node" (received ${describeValueType(connection.node)}). Connections reference their target node by name.`);
          }

          // `type` and `index` reach code that coerces them - `connection.index < 0`, and the
          // invalid-type message interpolates the type - and JSON can express an object that
          // throws "Cannot convert object to primitive value" when coerced. Scalars of the
          // wrong kind are left to the connection pass, which already reports them.
          if (connection.type !== null && typeof connection.type === 'object') {
            keyErrors.push(`${label} has a non-string "type" (received ${describeValueType(connection.type)}). Connection types are strings such as "main".`);
          }

          if (connection.index !== null && typeof connection.index === 'object') {
            keyErrors.push(`${label} has a non-numeric "index" (received ${describeValueType(connection.index)}). Output indices are numbers, such as 0.`);
          }
        }
      }

      if (keyErrors.length === 0) continue;

      // Telling the caller how to nest a branch under a key that is not a connection type sends
      // them to fix the wrong thing - bundled template 6686 keys its connections under "output"
      // with flattened branches, and needs both. validateConnections reports the key itself, but
      // the errors collected here are what stop it running, so name it here too.
      if (!VALID_CONNECTION_TYPES.has(outputKey)) {
        errors.push(`Unknown connection output key "${outputKey}" on node "${sourceName}". Valid keys are: ${[...VALID_CONNECTION_TYPES].join(', ')}.`);
      }

      errors.push(...keyErrors);
    }
  }

  return errors;
}

// Total connection steps the SplitInBatches loop-back checks may walk in one validation
const MAX_LOOP_BACK_STEPS = 1_000_000;

export class WorkflowValidator {
  private currentWorkflow: WorkflowJson | null = null;
  private loopBackReach = new Map<string, { reached: Set<string>; complete: boolean }>();
  private loopBackSteps = 0;
  private loopBackIncompleteReported = false;
  private lowerCaseNames = new Map<WorkflowNode, { type: string; name: string }>();
  private mainInputTargets: { workflow: WorkflowJson; targets: Set<string> } | null = null;
  private similarityService: NodeSimilarityService;

  constructor(
    private nodeRepository: NodeRepository,
    private nodeValidator: typeof EnhancedConfigValidator
  ) {
    this.similarityService = new NodeSimilarityService(nodeRepository);
  }

  // Note: isStickyNote logic moved to shared utility: src/utils/node-classification.ts
  // Use isNonExecutableNode(node.type) instead

  /**
   * Validate a complete workflow
   */
  async validateWorkflow(
    workflow: WorkflowJson,
    options: {
      validateNodes?: boolean;
      validateConnections?: boolean;
      validateExpressions?: boolean;
      profile?: 'minimal' | 'runtime' | 'ai-friendly' | 'strict';
    } = {}
  ): Promise<WorkflowValidationResult> {
    // Store current workflow for access in helper methods
    this.currentWorkflow = workflow;
    this.loopBackReach = new Map();
    this.loopBackSteps = MAX_LOOP_BACK_STEPS;
    this.loopBackIncompleteReported = false;
    this.lowerCaseNames = new Map();
    this.mainInputTargets = null;

    const {
      validateNodes = true,
      validateConnections = true,
      validateExpressions = true,
      profile = 'runtime'
    } = options;

    const result: WorkflowValidationResult = {
      valid: true,
      errors: [],
      warnings: [],
      statistics: {
        totalNodes: 0,
        enabledNodes: 0,
        triggerNodes: 0,
        validConnections: 0,
        invalidConnections: 0,
        expressionsValidated: 0,
      },
      suggestions: []
    };

    try {
      // Handle null/undefined workflow
      if (!workflow) {
        result.errors.push({
          type: 'error',
          message: 'Invalid workflow structure: workflow is null or undefined'
        });
        result.valid = false;
        return result;
      }

      // Shape check before anything reads a node - see collectMalformedNodeErrors.
      if (Array.isArray(workflow.nodes)) {
        const malformedNodeErrors = collectMalformedNodeErrors(workflow.nodes);
        if (malformedNodeErrors.length > 0) {
          for (const message of malformedNodeErrors) {
            result.errors.push({ type: 'error', message });
          }
          result.valid = false;
          return result;
        }
      }

      // Update statistics after null check (exclude sticky notes from counts)
      const executableNodes = Array.isArray(workflow.nodes) ? workflow.nodes.filter(n => !isNonExecutableNode(n.type)) : [];
      result.statistics.totalNodes = executableNodes.length;
      result.statistics.enabledNodes = executableNodes.filter(n => !n.disabled).length;

      // Basic workflow structure validation
      this.validateWorkflowStructure(workflow, result);

      // Only continue if basic structure is valid
      if (workflow.nodes && Array.isArray(workflow.nodes) && workflow.connections && typeof workflow.connections === 'object') {
        // Shape check before any pass walks a connection - see collectMalformedConnectionErrors.
        const malformedConnectionErrors = collectMalformedConnectionErrors(workflow.connections);
        for (const message of malformedConnectionErrors) {
          result.errors.push({ type: 'error', message, code: 'MALFORMED_CONNECTION' });
        }

        // Validate each node if requested
        if (validateNodes && workflow.nodes.length > 0) {
          await this.validateAllNodes(workflow, result, profile);
        }

        // Canvas groups (n8n 2.28+). Reference-level checks only — whether the members form a
        // groupable shape is decided by n8n on write, and it names the group it rejects.
        this.validateNodeGroups(workflow, result);

        // Every pass below reads `connections`, so a malformed one leaves them either throwing
        // or describing a graph the workflow does not have. They sit out while the shape errors
        // stand; the node and group findings above do not read connections and are kept.
        // `validateConnections: false` does not make the gate optional - checkWorkflowPatterns
        // runs whatever that option says, and reaches workflowHasErrorHandling, which reads
        // `connections[name]?.main`.
        if (malformedConnectionErrors.length === 0) {
          // Validate connections if requested
          if (validateConnections) {
            this.validateConnections(workflow, result, profile);
          }

          // Validate expressions if requested
          if (validateExpressions && workflow.nodes.length > 0) {
            this.validateExpressions(workflow, result, profile);
          }

          // Check workflow patterns and best practices
          if (workflow.nodes.length > 0) {
            this.checkWorkflowPatterns(workflow, result, profile);
          }

          // Validate AI-specific nodes (AI Agent, Chat Trigger, AI tools)
          if (workflow.nodes.length > 0 && hasAINodes(workflow)) {
            this.validateAINodes(workflow, result);
          }

          // Add suggestions based on findings
          this.generateSuggestions(workflow, result, profile);
        }

        // Recovery hints only read the error messages collected above, never the workflow, so
        // they are still offered when the connection shape stopped the passes in between - and
        // the hint a connection error triggers spells out the [[{node, type, index}]] nesting,
        // which is the fix for the shape errors this gate reports.
        if (result.errors.length > 0) {
          this.addErrorRecoverySuggestions(result);
        }
      }

    } catch (error) {
      logger.error('Error validating workflow:', error);
      result.errors.push({
        type: 'error',
        message: `Workflow validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      });
    }

    result.valid = result.errors.length === 0;
    return result;
  }

  /**
   * Report AI-node problems in workflow validation format.
   *
   * info-severity issues are advisories, not defects — route them to the suggestions channel
   * instead of upgrading them to warnings.
   */
  private validateAINodes(workflow: WorkflowJson, result: WorkflowValidationResult): void {
    for (const issue of validateAISpecificNodes(workflow)) {
      if (issue.severity === 'info') {
        result.suggestions.push(issue.message);
        continue;
      }

      const validationIssue: ValidationIssue = {
        type: issue.severity === 'error' ? 'error' : 'warning',
        nodeId: issue.nodeId,
        nodeName: issue.nodeName,
        message: issue.message,
        details: issue.code ? { code: issue.code } : undefined
      };

      if (issue.severity === 'error') {
        result.errors.push(validationIssue);
      } else {
        result.warnings.push(validationIssue);
      }
    }
  }

  /**
   * Report canvas-group problems n8n would reject on write.
   *
   * Always warnings, never errors: a frame is presentation, and n8n-mcp repairs or ungroups what
   * the server refuses rather than blocking the write. Trigger membership uses node-type metadata
   * from the database, because a type's name does not reliably say whether it is a trigger.
   */
  private validateNodeGroups(workflow: WorkflowJson, result: WorkflowValidationResult): void {
    if (!Array.isArray(workflow.nodeGroups) || workflow.nodeGroups.length === 0) return;

    // SECURITY (GHSA-xvxq-x6hr-xc2c): one lookup per node type
    const triggerByType = new Map<string, boolean>();
    const issues = checkNodeGroups(
      { nodes: workflow.nodes as any, nodeGroups: workflow.nodeGroups },
      {
        isTrigger: node => {
          let trigger = triggerByType.get(node.type);
          if (trigger === undefined) {
            const nodeInfo = this.nodeRepository.getNode(
              NodeTypeNormalizer.normalizeToFullForm(node.type)
            );
            trigger = nodeInfo ? Boolean(nodeInfo.isTrigger) : isTriggerNode(node.type);
            triggerByType.set(node.type, trigger);
          }
          return trigger;
        }
      }
    );

    for (const issue of issues) {
      result.warnings.push({
        type: 'warning',
        code: issue.code,
        message: issue.message,
        details: { group: issue.group }
      });
    }
  }

  /**
   * Validate basic workflow structure
   */
  private validateWorkflowStructure(
    workflow: WorkflowJson,
    result: WorkflowValidationResult
  ): void {
    // Check for required fields
    if (!workflow.nodes) {
      result.errors.push({
        type: 'error',
        message: workflow.nodes === null ? 'nodes must be an array' : 'Workflow must have a nodes array'
      });
      return;
    }

    if (!Array.isArray(workflow.nodes)) {
      result.errors.push({
        type: 'error',
        message: 'nodes must be an array'
      });
      return;
    }

    if (!workflow.connections) {
      result.errors.push({
        type: 'error',
        message: workflow.connections === null ? 'connections must be an object' : 'Workflow must have a connections object'
      });
      return;
    }

    if (typeof workflow.connections !== 'object' || Array.isArray(workflow.connections)) {
      result.errors.push({
        type: 'error',
        message: 'connections must be an object'
      });
      return;
    }

    // Check for empty workflow - this should be a warning, not an error
    if (workflow.nodes.length === 0) {
      result.warnings.push({
        type: 'warning',
        message: 'Workflow is empty - no nodes defined'
      });
      return;
    }

    // Check for minimum viable workflow
    if (workflow.nodes.length === 1) {
      const singleNode = workflow.nodes[0];
      const normalizedType = NodeTypeNormalizer.normalizeToFullForm(singleNode.type);
      const isWebhook = normalizedType === 'nodes-base.webhook' ||
                       normalizedType === 'nodes-base.webhookTrigger';
      const isLangchainNode = normalizedType.startsWith('nodes-langchain.');

      // Langchain nodes can be validated standalone for AI tool purposes
      if (!isWebhook && !isLangchainNode) {
        result.errors.push({
          type: 'error',
          message: 'Single-node workflows are only valid for webhook endpoints. Add at least one more connected node to create a functional workflow.'
        });
      } else if (isWebhook && Object.keys(workflow.connections).length === 0) {
        result.warnings.push({
          type: 'warning',
          message: 'Webhook node has no connections. Consider adding nodes to process the webhook data.'
        });
      }
    }

    // Check for empty connections in multi-node workflows
    if (workflow.nodes.length > 1) {
      const hasEnabledNodes = workflow.nodes.some(n => !n.disabled);
      // A key with empty branches (`main: [[]]`, `main: [null]`) is not a connection (#1101).
      // A malformed output value counts, so its shape error speaks instead of this one.
      const hasConnections = Object.values(workflow.connections).some(outputs =>
        Object.values(outputs || {}).some(branches =>
          !Array.isArray(branches) || branches.some(branch => !Array.isArray(branch)
            ? branch != null
            : branch.some(target => typeof target?.node === 'string' && target.node.length > 0))
        )
      );
      
      if (hasEnabledNodes && !hasConnections) {
        result.errors.push({
          type: 'error',
          message: 'Multi-node workflow has no connections. Nodes must be connected to create a workflow. Use connections: { "Source Node Name": { "main": [[{ "node": "Target Node Name", "type": "main", "index": 0 }]] } }'
        });
      }
    }

    // Check for duplicate node names
    const nodeNames = new Set<string>();
    const nodeIds = new Set<string>();
    const nodeIdToIndex = new Map<string, number>(); // Track which node index has which ID

    for (let i = 0; i < workflow.nodes.length; i++) {
      const node = workflow.nodes[i];

      if (nodeNames.has(node.name)) {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: `Duplicate node name: "${node.name}"`
        });
      }
      nodeNames.add(node.name);

      // Missing/empty ids never collide: n8n keys nodes by name and
      // regenerates absent ids on import, so only compare non-empty ids.
      if (node.id && nodeIds.has(node.id)) {
        const firstNodeIndex = nodeIdToIndex.get(node.id);
        const firstNode = firstNodeIndex !== undefined ? workflow.nodes[firstNodeIndex] : undefined;

        result.errors.push({
          type: 'error',
          nodeId: node.id,
          message: `Duplicate node ID: "${node.id}". Node at index ${i} (name: "${node.name}", type: "${node.type}") conflicts with node at index ${firstNodeIndex} (name: "${firstNode?.name || 'unknown'}", type: "${firstNode?.type || 'unknown'}"). Each node must have a unique ID. Generate a new UUID using crypto.randomUUID() - Example: {id: "${crypto.randomUUID()}", name: "${node.name}", type: "${node.type}", ...}`
        });
      } else if (node.id) {
        nodeIds.add(node.id);
        nodeIdToIndex.set(node.id, i);
      }
    }

    // Count trigger nodes using shared trigger detection
    const triggerNodes = workflow.nodes.filter(n => isTriggerNode(n.type));
    result.statistics.triggerNodes = triggerNodes.length;

    // Check for at least one trigger node
    if (triggerNodes.length === 0 && workflow.nodes.filter(n => !n.disabled).length > 0) {
      result.warnings.push({
        type: 'warning',
        message: 'Workflow has no trigger nodes. It can only be executed manually.'
      });
    }
  }

  /**
   * Warn about a node on a deprecated typeVersion. A warning, not an error: the validator
   * cannot tell a node the caller is adding or editing (which n8n rejects) from an untouched
   * one in a saved workflow (which n8n accepts).
   */
  private checkDeprecatedNode(node: WorkflowNode, nodeInfo: any, result: WorkflowValidationResult): void {
    if (!nodeInfo || !isDeprecatedNodeVersion(nodeInfo, node.typeVersion)) return;

    result.warnings.push({
      type: 'warning',
      nodeId: node.id,
      nodeName: node.name,
      code: 'DEPRECATED_NODE',
      message: `${deprecatedNodeMessage(node.type)} ${deprecatedNodeReplacementHint(nodeInfo.toolVariantOf ?? nodeInfo.nodeType)}`
    });
  }

  /**
   * Validate all nodes in the workflow
   */
  private async validateAllNodes(
    workflow: WorkflowJson,
    result: WorkflowValidationResult,
    profile: string
  ): Promise<void> {
    // SECURITY (GHSA-xvxq-x6hr-xc2c): index of reported errors by node name and message
    const reportedErrors = new Map<unknown, Set<unknown>>();
    let reportedErrorsIndexed = 0;
    const hasReportedError = (nodeName: string, message: string): boolean => {
      for (; reportedErrorsIndexed < result.errors.length; reportedErrorsIndexed++) {
        const e = result.errors[reportedErrorsIndexed];
        let messages = reportedErrors.get(e.nodeName);
        if (!messages) {
          messages = new Set();
          reportedErrors.set(e.nodeName, messages);
        }
        messages.add(e.message);
      }
      return reportedErrors.get(nodeName)?.has(message) ?? false;
    };

    for (const node of workflow.nodes) {
      // Looked up once per node and reused below. The deprecation check runs before the
      // disabled skip: n8n checks disabled nodes too, and toggling one is an edit.
      const storedNodeInfo = this.nodeRepository.getNode(NodeTypeNormalizer.normalizeToFullForm(node.type));
      this.checkDeprecatedNode(node, storedNodeInfo, result);

      // Removed in n8n 3.0: name the documented replacement instead of guessing a similar
      // node, and attach no suggestions so autofix leaves it alone. Checked before the
      // disabled skip because n8n resolves every node's type when it loads a workflow, so
      // a disabled removed node still makes the workflow fail.
      const removed = storedNodeInfo ? undefined : getRemovedNode(node.type);
      if (removed) {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: removedNodeMessage(node.type, removed),
          code: 'NODE_REMOVED',
        });
        continue;
      }

      if (node.disabled || isNonExecutableNode(node.type)) continue;

      try {
        // Validate node name length
        if (node.name && node.name.length > 255) {
          result.warnings.push({
            type: 'warning',
            nodeId: node.id,
            nodeName: node.name,
            message: `Node name is very long (${node.name.length} characters). Consider using a shorter name for better readability.`
          });
        }

        // Validate node position
        if (!Array.isArray(node.position) || node.position.length !== 2) {
          result.errors.push({
            type: 'error',
            nodeId: node.id,
            nodeName: node.name,
            message: 'Node position must be an array with exactly 2 numbers [x, y]'
          });
        } else {
          const [x, y] = node.position;
          if (typeof x !== 'number' || typeof y !== 'number' || 
              !isFinite(x) || !isFinite(y)) {
            result.errors.push({
              type: 'error',
              nodeId: node.id,
              nodeName: node.name,
              message: 'Node position values must be finite numbers'
            });
          }
        }
        // Normalize node type for database lookup (DO NOT mutate the original workflow)
        // The normalizer converts to short form (nodes-base.*) for database queries,
        // but n8n API requires full form (n8n-nodes-base.*). Never modify the input workflow.
        const normalizedType = NodeTypeNormalizer.normalizeToFullForm(node.type);

        // Node definition using the normalized type (needed for typeVersion validation)
        let nodeInfo = storedNodeInfo;

        // Check if this is a dynamic Tool variant (e.g., googleDriveTool, googleSheetsTool)
        // n8n creates these at runtime when ANY node is used in an AI Agent's tool slot,
        // but they don't exist in npm packages. We infer validity if the base node exists.
        // See: https://github.com/czlonkowski/n8n-mcp/issues/522
        if (!nodeInfo && ToolVariantGenerator.isToolVariantNodeType(normalizedType)) {
          const baseNodeType = ToolVariantGenerator.getBaseNodeType(normalizedType);
          if (baseNodeType) {
            const baseNodeInfo = this.nodeRepository.getNode(baseNodeType);
            if (baseNodeInfo) {
              // Valid inferred tool variant - base node exists. This is
              // informational (the config is fine), so it rides the
              // suggestions channel rather than warnings.
              result.suggestions.push(
                `Node type "${node.type}" is inferred as a dynamic AI Tool variant of "${baseNodeType}". ` +
                  `This Tool variant is created by n8n at runtime when connecting "${baseNodeInfo.displayName}" to an AI Agent.`
              );

              // Create synthetic nodeInfo for validation continuity
              nodeInfo = {
                ...baseNodeInfo,
                nodeType: normalizedType,
                displayName: `${baseNodeInfo.displayName} Tool`,
                isToolVariant: true,
                toolVariantOf: baseNodeType,
                isInferred: true
              };
            }
          }
        }

        if (!nodeInfo) {
          // Use NodeSimilarityService to find suggestions
          const suggestions = await this.similarityService.findSimilarNodes(node.type, 3);

          // Community-prefixed types may simply be absent from this server's
          // node database while installed on the target instance, so they are
          // reported as warnings. Core-prefixed and prefix-less unknowns are
          // always real failures.
          const isCommunityType = !this.isCorePackageType(normalizedType) && normalizedType.includes('.');

          let message = `Unknown node type: "${node.type}".`;
          if (isCommunityType) {
            message += ' This looks like a community node that is not in this server\'s node database — the workflow can still run on an n8n instance where the package is installed.';
          }

          if (suggestions.length > 0) {
            message += '\n\nDid you mean one of these?';
            for (const suggestion of suggestions) {
              const confidence = Math.round(suggestion.confidence * 100);
              message += `\n• ${suggestion.nodeType} (${confidence}% match)`;
              if (suggestion.displayName) {
                message += ` - ${suggestion.displayName}`;
              }
              message += `\n  → ${suggestion.reason}`;
              if (suggestion.confidence >= 0.9) {
                message += ' (can be auto-fixed)';
              }
            }
          } else if (!isCommunityType) {
            message += ' No similar nodes found. Node types must include the package prefix (e.g., "n8n-nodes-base.webhook").';
          }

          const issue: any = {
            type: isCommunityType ? 'warning' : 'error',
            nodeId: node.id,
            nodeName: node.name,
            message
          };

          // Add suggestions as metadata for programmatic access
          if (suggestions.length > 0) {
            issue.suggestions = suggestions.map(s => ({
              nodeType: s.nodeType,
              confidence: s.confidence,
              reason: s.reason
            }));
          }

          if (isCommunityType) {
            result.warnings.push(issue);
          } else {
            result.errors.push(issue);
          }
          continue;
        }

        // Validate typeVersion for ALL versioned nodes (including langchain nodes)
        // CRITICAL: This MUST run BEFORE the langchain skip below!
        // Otherwise, langchain nodes with invalid typeVersion (e.g., 99999) would pass validation
        // but fail at runtime in n8n. This was the bug fixed in v2.17.4.
        if (nodeInfo.isVersioned) {
          // Coerce nodeInfo.version (stored as TEXT in SQLite, may be a non-numeric
          // npm-style string for community nodes — see #781) to a finite number for
          // safe comparisons. If we can't, skip the min/max checks rather than silently
          // comparing against NaN.
          const maxVersion = parseTypeVersion(nodeInfo.version);
          if (maxVersion === null && nodeInfo.version != null) {
            // Stale seed data: stored version isn't a valid typeVersion. We can't
            // tell whether `node.typeVersion` is in range, so surface the gap rather
            // than silently passing it through.
            result.warnings.push({
              type: 'warning',
              nodeId: node.id,
              nodeName: node.name,
              message: `Cannot validate typeVersion for ${node.type}: stored version "${nodeInfo.version}" is not a valid typeVersion. Min/max checks were skipped — re-sync this node or verify typeVersion against the node descriptor manually.`
            });
          }

          // Check if typeVersion is missing. Use an explicit nullish check so that
          // a literal 0 isn't treated as missing, and so that NaN falls through to
          // the "invalid" branch below (where it is reported as non-finite).
          if (node.typeVersion === undefined || node.typeVersion === null) {
            result.errors.push({
              type: 'error',
              nodeId: node.id,
              nodeName: node.name,
              message: `Missing required property 'typeVersion'. Add typeVersion: ${maxVersion ?? 1}`
            });
          }
          // Check if typeVersion is invalid (must be a finite, non-negative number; 0 is valid)
          else if (typeof node.typeVersion !== 'number' || !Number.isFinite(node.typeVersion) || node.typeVersion < 0) {
            result.errors.push({
              type: 'error',
              nodeId: node.id,
              nodeName: node.name,
              message: `Invalid typeVersion: ${node.typeVersion}. Must be a finite non-negative number`
            });
          }
          // Check if typeVersion is outdated (less than latest). Old
          // typeVersions are supported by design (that is the point of
          // versioning), so this is advisory only and gated to the
          // advisory profiles.
          else if (maxVersion !== null && node.typeVersion < maxVersion) {
            if (this.isAdvisoryProfile(profile)) {
              result.suggestions.push(
                `Outdated typeVersion for node "${node.name}": ${node.typeVersion}. Latest is ${maxVersion}.`
              );
            }
          }
          // Check if typeVersion exceeds maximum supported.
          // For core packages this is a real activation failure; for community
          // packages the DB snapshot may simply be older than the installed
          // package, so only warn.
          else if (maxVersion !== null && node.typeVersion > maxVersion) {
            if (this.isCorePackageType(normalizedType)) {
              result.errors.push({
                type: 'error',
                nodeId: node.id,
                nodeName: node.name,
                message: `typeVersion ${node.typeVersion} exceeds maximum supported version ${maxVersion}`
              });
            } else {
              result.warnings.push({
                type: 'warning',
                nodeId: node.id,
                nodeName: node.name,
                message: `typeVersion ${node.typeVersion} exceeds maximum supported version ${maxVersion} known to this server. The community package may be newer than this server's data — verify the version exists in your installed package.`
              });
            }
          }
        }

        // Skip PARAMETER validation for langchain nodes (but NOT typeVersion validation above!)
        // Langchain nodes have dedicated AI-specific validators in validateAISpecificNodes()
        // which handle their unique parameter structures (AI connections, tool ports, etc.)
        if (normalizedType.startsWith('nodes-langchain.')) {
          continue;
        }

        // Skip PARAMETER validation for inferred tool variants (Issue #522)
        // They have a different property structure (toolDescription added at runtime)
        // that doesn't match the base node's schema. TypeVersion validation above still runs.
        if ((nodeInfo as any).isInferred) {
          continue;
        }

        // Validate node configuration
        // Add @version to parameters for displayOptions evaluation (supports _cnd operators)
        const paramsWithVersion = {
          '@version': node.typeVersion || 1,
          ...node.parameters
        };
        const versionProperties = nodeInfo.isVersioned && node.typeVersion != null
          ? this.nodeRepository.getNodeVersion(normalizedType, String(node.typeVersion))?.propertiesSchema
          : null;
        const properties = versionProperties && nodeInfo.isToolVariant
          ? [...nodeInfo.properties.filter((property: any) => property.name === 'toolDescription'), ...versionProperties]
          : versionProperties || nodeInfo.properties;
        const nodeValidation = this.nodeValidator.validateWithMode(
          node.type,
          paramsWithVersion,
          properties || [],
          'operation',
          profile as any
        );

        // Add node-specific errors and warnings
        nodeValidation.errors.forEach((error: any) => {
          result.errors.push({
            type: 'error',
            nodeId: node.id,
            nodeName: node.name,
            message: typeof error === 'string' ? error : error.message || String(error)
          });
        });

        nodeValidation.warnings.forEach((warning: any) => {
          result.warnings.push({
            type: 'warning',
            nodeId: node.id,
            nodeName: node.name,
            message: typeof warning === 'string' ? warning : warning.message || String(warning)
          });
        });

        this.checkNativeAlternative(node, profile, result);
        this.checkHttpRequestCredential(node, profile, result);

        // The config validator above already runs the operator checks, but it keeps one
        // error per property; this direct call reports every operator, skipping the one the
        // config validator already surfaced so nothing appears twice.
        if (node.type === 'n8n-nodes-base.if' || node.type === 'n8n-nodes-base.switch' || node.type === 'n8n-nodes-base.filter') {
          for (const err of validateConditionNodeStructure(node as any)) {
            if (hasReportedError(node.name, err)) continue;
            result.errors.push({
              type: 'error',
              nodeId: node.id,
              nodeName: node.name,
              message: err
            });
          }
        }

      } catch (error) {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: `Failed to validate node: ${error instanceof Error ? error.message : 'Unknown error'}`
        });
      }
    }
  }

  /**
   * Validate workflow connections
   */
  private validateConnections(
    workflow: WorkflowJson,
    result: WorkflowValidationResult,
    profile: string = 'runtime'
  ): void {
    const nodeMap = new Map(workflow.nodes.map(n => [n.name, n]));
    const nodeIdMap = new Map(workflow.nodes.map(n => [n.id, n]));

    // Check all connections
    for (const [sourceName, outputs] of Object.entries(workflow.connections)) {
      const sourceNode = nodeMap.get(sourceName);
      
      if (!sourceNode) {
        // Check if this is an ID being used instead of a name
        const nodeById = nodeIdMap.get(sourceName);
        if (nodeById) {
          result.errors.push({
            type: 'error',
            nodeId: nodeById.id,
            nodeName: nodeById.name,
            message: `Connection uses node ID '${sourceName}' instead of node name '${nodeById.name}'. In n8n, connections must use node names, not IDs.`
          });
        } else {
          result.errors.push({
            type: 'error',
            message: `Connection from non-existent node: "${sourceName}"`
          });
        }
        result.statistics.invalidConnections++;
        continue;
      }

      // Detect unknown output keys and validate known ones
      for (const [outputKey, outputConnections] of Object.entries(outputs)) {
        if (!VALID_CONNECTION_TYPES.has(outputKey)) {
          // Flag unknown connection output key
          let suggestion = '';
          if (/^\d+$/.test(outputKey)) {
            suggestion = ` If you meant to use output index ${outputKey}, use main[${outputKey}] instead.`;
          }
          result.errors.push({
            type: 'error',
            nodeName: sourceName,
            message: `Unknown connection output key "${outputKey}" on node "${sourceName}". Valid keys are: ${[...VALID_CONNECTION_TYPES].join(', ')}.${suggestion}`,
            code: 'UNKNOWN_CONNECTION_KEY'
          });
          result.statistics.invalidConnections++;
          continue;
        }

        // Belt and braces since the shape gate: a non-array output no longer reaches this pass.
        if (!outputConnections || !Array.isArray(outputConnections)) continue;

        // Validate that the source node can actually output ai_tool
        if (outputKey === 'ai_tool') {
          this.validateAIToolSource(sourceNode, result);
        }

        // Validate that AI sub-nodes are not connected via main
        if (outputKey === 'main') {
          this.validateNotAISubNode(sourceNode, result);
        }

        this.validateConnectionOutputs(
          sourceName,
          outputConnections,
          nodeMap,
          nodeIdMap,
          result,
          outputKey,
          profile
        );
      }
    }

    // Trigger reachability analysis: BFS from all triggers to find unreachable nodes
    if (profile !== 'minimal') {
      this.validateTriggerReachability(workflow, result);
    } else {
      this.flagOrphanedNodes(workflow, result);
    }

    // Check for cycles (skip in minimal profile to reduce false positives).
    // Warning, not error: n8n imposes no static cycle rejection, and cycles
    // routinely terminate via mechanisms invisible to topology analysis
    // (empty-output pagination, error-retry, poll loops) — live-verified.
    if (profile !== 'minimal' && this.hasCycle(workflow)) {
      result.warnings.push({
        type: 'warning',
        message: 'Workflow contains a cycle with no recognized exit. Verify the loop can terminate (e.g. via a conditional branch, an error output, or a node that can return zero items).'
      });
    }
  }

  /**
   * Validate connection outputs
   */
  private validateConnectionOutputs(
    sourceName: string,
    outputs: ConnectionBranch[],
    nodeMap: Map<string, WorkflowNode>,
    nodeIdMap: Map<string, WorkflowNode>,
    result: WorkflowValidationResult,
    outputType: string,
    profile: string = 'runtime'
  ): void {
    // Get source node for special validation
    const sourceNode = nodeMap.get(sourceName);

    // Main-output-specific validation: error handling config and index bounds
    if (outputType === 'main' && sourceNode) {
      this.validateErrorOutputConfiguration(sourceName, sourceNode, outputs, nodeMap, result, profile);
      this.validateOutputIndexBounds(sourceNode, outputs, result);
      this.validateConditionalBranchUsage(sourceNode, outputs, result);
    }

    outputs.forEach((outputConnections, outputIndex) => {
      if (!outputConnections) return;

      outputConnections.forEach(connection => {
        // Check for negative index
        if (connection.index < 0) {
          result.errors.push({
            type: 'error',
            message: `Invalid connection index ${connection.index} from "${sourceName}". Connection indices must be non-negative.`
          });
          result.statistics.invalidConnections++;
          return;
        }

        // Validate connection type field
        if (connection.type && !VALID_CONNECTION_TYPES.has(connection.type)) {
          let suggestion = '';
          if (/^\d+$/.test(connection.type)) {
            suggestion = ` Numeric types are not valid - use "main", "error", or an AI connection type.`;
          }
          result.errors.push({
            type: 'error',
            nodeName: sourceName,
            message: `Invalid connection type "${connection.type}" in connection from "${sourceName}" to "${connection.node}". Expected "main", "error", or an AI connection type (ai_tool, ai_languageModel, etc.).${suggestion}`,
            code: 'INVALID_CONNECTION_TYPE'
          });
          result.statistics.invalidConnections++;
          return;
        }

        // Special validation for SplitInBatches node
        // Check both full form (n8n-nodes-base.*) and short form (nodes-base.*)
        const isSplitInBatches = sourceNode && (
          sourceNode.type === 'n8n-nodes-base.splitInBatches' ||
          sourceNode.type === 'nodes-base.splitInBatches'
        );
        if (isSplitInBatches) {
          this.validateSplitInBatchesConnection(
            sourceNode,
            outputIndex,
            connection,
            nodeMap,
            result
          );
        }

        // Check for self-referencing connections
        if (connection.node === sourceName) {
          // This is only a warning for non-loop nodes (not SplitInBatches)
          if (sourceNode && !isSplitInBatches) {
            result.warnings.push({
              type: 'warning',
              message: `Node "${sourceName}" has a self-referencing connection. This can cause infinite loops.`
            });
          }
        }

        const targetNode = nodeMap.get(connection.node);
        
        if (!targetNode) {
          // Check if this is an ID being used instead of a name
          const nodeById = nodeIdMap.get(connection.node);
          if (nodeById) {
            result.errors.push({
              type: 'error',
              nodeId: nodeById.id,
              nodeName: nodeById.name,
              message: `Connection target uses node ID '${connection.node}' instead of node name '${nodeById.name}' (from ${sourceName}). In n8n, connections must use node names, not IDs.`
            });
          } else {
            result.errors.push({
              type: 'error',
              message: `Connection to non-existent node: "${connection.node}" from "${sourceName}"`
            });
          }
          result.statistics.invalidConnections++;
        } else if (targetNode.disabled) {
          result.warnings.push({
            type: 'warning',
            message: `Connection to disabled node: "${connection.node}" from "${sourceName}"`
          });
        } else {
          result.statistics.validConnections++;

          // Input index bounds checking
          if (outputType === 'main') {
            this.validateInputIndexBounds(sourceName, targetNode, connection, result);
          }
        }
      });
    });
  }

  /**
   * A fan-out from main[0] that includes a node named like an error handler says nothing by
   * itself: the name is a naming choice, and Respond to Webhook or Email Send beside a
   * side-effect node is an ordinary success path; moving such a node to the error output would
   * make it run only on failure (#1111). It is worth a note only when the source routes
   * failures to an error output that nothing consumes, as a hint appended to that warning.
   */
  private describeHandlersOnSuccessOutput(
    outputs: ConnectionBranch[],
    nodeMap: Map<string, WorkflowNode>,
    errorOutputIndex: number
  ): string {
    if (!outputs[0] || outputs[0].length < 2) return '';
    const namedLikeHandlers = outputs[0].filter(conn => {
      const targetNode = nodeMap.get(conn.node);
      return !!targetNode && /error|fail|catch|exception/.test(targetNode.name.toLowerCase());
    });
    if (namedLikeHandlers.length === 0) return '';
    const isSingle = namedLikeHandlers.length === 1;
    const names = namedLikeHandlers.map(conn => `"${conn.node}"`).join(', ');
    return ` ${names} in main[0] ${isSingle ? 'is' : 'are'} named like an error handler: ` +
           `if ${isSingle ? 'it handles' : 'they handle'} failed items, connect ${isSingle ? 'it' : 'them'} to main[${errorOutputIndex}] instead; ` +
           `if ${isSingle ? 'it runs' : 'they run'} on success, leave the connection as it is.`;
  }

  /**
   * Validate error output configuration
   */
  private validateErrorOutputConfiguration(
    sourceName: string,
    sourceNode: WorkflowNode,
    outputs: ConnectionBranch[],
    nodeMap: Map<string, WorkflowNode>,
    result: WorkflowValidationResult,
    profile: string = 'runtime'
  ): void {
    // Check if node has onError: 'continueErrorOutput'
    const hasErrorOutputSetting = sourceNode.onError === 'continueErrorOutput';

    // The error output is the extra, LAST output after the node's natural main
    // outputs (index = natural count) — main[1] is a normal branch on IF/Switch/
    // SplitInBatches. Skip the mismatch checks when the count is unknown.
    const errorOutputIndex = this.getMainOutputCount(sourceNode);
    const hasErrorConnections =
      errorOutputIndex !== null &&
      outputs.length > errorOutputIndex &&
      !!outputs[errorOutputIndex] &&
      outputs[errorOutputIndex].length > 0;

    if (errorOutputIndex !== null) {
      // Both mismatch checks are lint, not validity: n8n runs either config.
      // An unwired error output just drops failed items (live-verified).
      if (hasErrorOutputSetting && !hasErrorConnections && profile !== 'minimal') {
        result.warnings.push({
          type: 'warning',
          nodeId: sourceNode.id,
          nodeName: sourceNode.name,
          message: `Node has onError: 'continueErrorOutput' but the error output (main[${errorOutputIndex}]) is not connected — failed items are silently dropped. Connect an error handler to main[${errorOutputIndex}] or change onError to 'continueRegularOutput' or 'stopWorkflow'.` +
                   this.describeHandlersOnSuccessOutput(outputs, nodeMap, errorOutputIndex)
        });
      }

      if (!hasErrorOutputSetting && hasErrorConnections) {
        result.warnings.push({
          type: 'warning',
          nodeId: sourceNode.id,
          nodeName: sourceNode.name,
          message: `Node has error output connections in main[${errorOutputIndex}] but missing onError: 'continueErrorOutput'. Add this property to properly handle errors.`
        });
      }
    }

  }

  /**
   * Validate that a node can actually output ai_tool connections.
   *
   * Valid ai_tool sources are:
   * 1. Langchain tool nodes (in AI_TOOL_VALIDATORS)
   * 2. Tool variant nodes (e.g., nodes-base.supabaseTool)
   * 3. Nodes whose dynamic outputs expression can emit ai_tool
   *    (vector stores with mode 'retrieve-as-tool')
   * 4. Nodes the database marks isAITool
   *
   * If a base node (e.g., nodes-base.supabase) is used with ai_tool connection
   * but it has a Tool variant available, this is an error. Community sources
   * additionally get the N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE notice.
   */
  private validateAIToolSource(
    sourceNode: WorkflowNode,
    result: WorkflowValidationResult
  ): void {
    const normalizedType = NodeTypeNormalizer.normalizeToFullForm(sourceNode.type);

    // Check if it's a known langchain tool node
    if (isAIToolSubNode(normalizedType)) {
      return; // Valid - it's a langchain tool
    }

    // Get node info from repository (single lookup, reused below)
    const nodeInfo = this.nodeRepository.getNode(normalizedType);

    // N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE gates community packages as tools
    // at all, so this applies even when the node declares usableAsTool. It tests
    // the database's community flag rather than the package name, which would
    // sweep in first-party @n8n/* packages (#955), and it fires on the tool (the
    // ai_tool source), not on the agent receiving the connection.
    if (nodeInfo?.isCommunity) {
      this.pushCommunityToolUsageWarning(sourceNode, result);
    }

    // Check if it's a Tool variant (ends with Tool and is in database as isToolVariant)
    if (ToolVariantGenerator.isToolVariantNodeType(normalizedType)) {
      // It looks like a Tool variant, verify it exists in database
      if (nodeInfo?.isToolVariant) {
        return; // Valid - it's a Tool variant
      }
    }

    if (!nodeInfo) {
      // Node not found in database - other validation reports unknown node
      // types, so no error here. A package-qualified non-core type is commonly
      // a user-installed community package the bundled database doesn't know;
      // it still needs the environment variable to serve as a tool, so keep
      // that guidance, which the pre-#955 target-side check emitted by accident.
      if (!this.isCorePackageType(normalizedType) && normalizedType.includes('.')) {
        this.pushCommunityToolUsageWarning(sourceNode, result);
      }
      return;
    }

    // Nodes may declare outputs as an expression evaluated against the node's
    // parameters, so a connection type can exist only for particular values —
    // vector stores expose ai_tool only when mode is 'retrieve-as-tool'. The
    // database stores the raw expression; scan it for ai_tool instead of
    // maintaining a list of the nodes that do this. The scan is deliberately
    // permissive: any expression that can produce ai_tool passes, even when the
    // current parameters would not produce it (the LangChain Code node lists
    // ai_tool in a connector lookup, for example). Beyond the retrieve-as-tool
    // mode gate checked below, under-warning beats reinstating the false
    // INVALID_AI_TOOL_SOURCE this replaced.
    const aiToolOutputExpression = this.findConditionalAIToolExpression(nodeInfo.outputs);
    if (aiToolOutputExpression) {
      // Valid - the node emits ai_tool for the right parameter values, but the
      // current parameters may not be those values.
      this.validateConditionalAIToolMode(sourceNode, aiToolOutputExpression, result);
      return;
    }

    // Check if this is a base node that has a Tool variant available
    if (nodeInfo.hasToolVariant) {
      const toolVariantType = ToolVariantGenerator.getToolVariantNodeType(normalizedType);
      const workflowToolVariantType = NodeTypeNormalizer.toWorkflowFormat(toolVariantType);

      result.errors.push({
        type: 'error',
        nodeId: sourceNode.id,
        nodeName: sourceNode.name,
        message: `Node "${sourceNode.name}" uses "${sourceNode.type}" which cannot output ai_tool connections. ` +
          `Use the Tool variant "${workflowToolVariantType}" instead for AI Agent integration.`,
        code: 'WRONG_NODE_TYPE_FOR_AI_TOOL',
        fix: {
          type: 'tool-variant-correction',
          currentType: sourceNode.type,
          suggestedType: workflowToolVariantType,
          description: `Change node type from "${sourceNode.type}" to "${workflowToolVariantType}"`
        }
      });
      return;
    }

    // Check if it's an AI-capable node (isAITool flag) but not a Tool variant
    if (nodeInfo.isAITool) {
      // This node is AI-capable, which is fine for ai_tool connections
      return;
    }

    // Node is not valid for ai_tool connections
    result.errors.push({
      type: 'error',
      nodeId: sourceNode.id,
      nodeName: sourceNode.name,
      message: `Node "${sourceNode.name}" of type "${sourceNode.type}" cannot output ai_tool connections. ` +
        `Only AI tool nodes (e.g., Calculator, HTTP Request Tool) or Tool variants (e.g., *Tool suffix nodes) can be connected to AI Agents as tools.`,
      code: 'INVALID_AI_TOOL_SOURCE'
    });
  }

  private pushCommunityToolUsageWarning(
    sourceNode: WorkflowNode,
    result: WorkflowValidationResult
  ): void {
    result.warnings.push({
      type: 'warning',
      nodeId: sourceNode.id,
      nodeName: sourceNode.name,
      message: `Community node "${sourceNode.name}" is being used as an AI tool. Ensure N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true is set on the n8n instance.`
    });
  }

  /**
   * Find a dynamic output expression that can produce an ai_tool output.
   * Returns the expression string so the caller can inspect the gating
   * parameter, or null when the node's outputs are static or never
   * include ai_tool.
   */
  private findConditionalAIToolExpression(outputs: unknown): string | null {
    // Community ingestion stores nodeDesc.outputs verbatim, so a conditional
    // expression can arrive as a bare string rather than a one-element array.
    const candidates =
      Array.isArray(outputs) ? outputs :
      typeof outputs === 'string' ? [outputs] :
      [];

    return candidates.find(
      (output): output is string =>
        typeof output === 'string' && output.startsWith('={{') && output.includes('ai_tool')
    ) ?? null;
  }

  /**
   * Warn when a node whose ai_tool output is gated on `mode` is not set to the
   * mode that exposes it. Stays silent when mode is itself an expression, which
   * cannot be evaluated statically.
   */
  private validateConditionalAIToolMode(
    sourceNode: WorkflowNode,
    outputExpression: string,
    result: WorkflowValidationResult
  ): void {
    if (!outputExpression.includes('retrieve-as-tool')) return;

    const mode = sourceNode.parameters?.mode;
    // null and undefined both mean "unset - the node's default mode applies"
    const isUnset = mode === undefined || mode === null;
    const isStaticMode = isUnset || (typeof mode === 'string' && !mode.startsWith('='));
    if (!isStaticMode || mode === 'retrieve-as-tool') return;

    // When mode is unset, the expression's own `?? '<default>'` fallback decides
    // which output exists. Warn only when that default is identifiable and
    // demonstrably not retrieve-as-tool - staying silent otherwise keeps this
    // false-positive-safe if a future node defaults differently.
    if (isUnset) {
      const defaultMode = outputExpression.match(/\?\?\s*'([^']+)'/)?.[1];
      if (defaultMode === undefined || defaultMode === 'retrieve-as-tool') return;
    }

    result.warnings.push({
      type: 'warning',
      nodeId: sourceNode.id,
      nodeName: sourceNode.name,
      message: `Node "${sourceNode.name}" connects to an AI Agent as a tool, but its ai_tool output only exists when mode is "retrieve-as-tool"` +
        (isUnset ? ' (mode is not set, so the default applies)' : ` (current mode: "${mode}")`) +
        `. Set mode to "retrieve-as-tool".`,
      code: 'AI_TOOL_MODE_MISMATCH'
    });
  }

  /**
   * Get the static output types for a node from the database.
   * Returns null if outputs contain expressions (dynamic) or node not found.
   */
  private getNodeOutputTypes(nodeType: string): string[] | null {
    const normalizedType = NodeTypeNormalizer.normalizeToFullForm(nodeType);
    const nodeInfo = this.nodeRepository.getNode(normalizedType);
    if (!nodeInfo || !nodeInfo.outputs) return null;

    const outputs = nodeInfo.outputs;
    if (!Array.isArray(outputs)) return null;

    // Skip if any output is an expression (dynamic — can't determine statically)
    for (const output of outputs) {
      if (typeof output === 'string' && output.startsWith('={{')) {
        return null;
      }
    }

    return outputs;
  }

  /**
   * Validate that AI sub-nodes (nodes that only output AI connection types)
   * are not connected via "main" connections.
   */
  private validateNotAISubNode(
    sourceNode: WorkflowNode,
    result: WorkflowValidationResult
  ): void {
    const outputTypes = this.getNodeOutputTypes(sourceNode.type);
    if (!outputTypes) return; // Unknown or dynamic — skip

    // Check if the node outputs ONLY AI types (no 'main')
    const hasMainOutput = outputTypes.some(t => t === 'main');
    if (hasMainOutput) return; // Node can legitimately output main

    // All outputs are AI types — this node should not be connected via main
    const aiTypes = outputTypes.filter(t => t !== 'main');
    const expectedType = aiTypes[0] || 'ai_languageModel';

    result.errors.push({
      type: 'error',
      nodeId: sourceNode.id,
      nodeName: sourceNode.name,
      message: `Node "${sourceNode.name}" (${sourceNode.type}) is an AI sub-node that outputs "${expectedType}" connections. ` +
        `It cannot be used with "main" connections. Connect it to an AI Agent or Chain via "${expectedType}" instead.`,
      code: 'AI_SUBNODE_MAIN_CONNECTION'
    });
  }

  /**
   * Derive the short node type name (e.g., "if", "switch", "set") from a workflow node.
   */
  private getShortNodeType(sourceNode: WorkflowNode): string {
    const normalizedType = NodeTypeNormalizer.normalizeToFullForm(sourceNode.type);
    return normalizedType.replace(/^(n8n-)?nodes-base\./, '');
  }

  /**
   * Whether a normalized (short-form) node type belongs to one of the core
   * packages shipped with n8n (n8n-nodes-base / @n8n/n8n-nodes-langchain).
   */
  private isCorePackageType(normalizedType: string): boolean {
    return normalizedType.startsWith('nodes-base.') || normalizedType.startsWith('nodes-langchain.');
  }

  /**
   * Advisory profiles surface best-practice guidance (error-handling nudges,
   * outdated-typeVersion notices, maintainability notes) that fail-loud runtime
   * defaults make optional. The leaner profiles suppress it as noise.
   */
  private isAdvisoryProfile(profile: string): boolean {
    return profile === 'ai-friendly' || profile === 'strict';
  }

  /**
   * A short JavaScript Code node whose whole job a native node does (map fields,
   * collect values, split a list, sort, ...). A warning under the advisory
   * profiles, a suggestion under runtime, nothing under minimal. Notes starting
   * with "Why Code:" opt the node out.
   */
  private checkNativeAlternative(node: WorkflowNode, profile: string, result: WorkflowValidationResult): void {
    if (profile === 'minimal' || node.type !== 'n8n-nodes-base.code') return;
    const parameters = node.parameters ?? {};
    if ((parameters.language ?? 'javaScript') !== 'javaScript') return;
    if (typeof node.notes === 'string' && /^\s*why code:/i.test(node.notes)) return;

    const alternative = findNativeAlternative(parameters.jsCode, parameters.mode);
    if (!alternative) return;

    // A Code node set to execute once sees only its first input item; so must the native node
    const runOnce = alternative.executeOnce || node.executeOnce === true ? ' with its "Execute Once" setting on' : '';
    const nativeNode = `the ${alternative.node} node (${alternative.nodeType})${runOnce} does this without code.`;
    const message = `Code node "${node.name}" only ${alternative.does}. ` +
      (alternative.when ? `If ${alternative.when}, ${nativeNode}` : nativeNode.charAt(0).toUpperCase() + nativeNode.slice(1)) +
      ' If this needs a Code node, start its notes with "Why Code:" and the reason.';
    if (this.isAdvisoryProfile(profile)) {
      result.warnings.push({ type: 'warning', nodeId: node.id, nodeName: node.name, message, code: 'NATIVE_ALTERNATIVE' });
    } else {
      result.suggestions.push(message);
    }
  }

  /**
   * An HTTP Request node signed with a service credential that a native node
   * uses: point at that node, unless it lacks the operation. A suggestion under
   * the advisory profiles only: the credential says nothing about whether the
   * node covers the endpoint.
   */
  private checkHttpRequestCredential(node: WorkflowNode, profile: string, result: WorkflowValidationResult): void {
    if (!this.isAdvisoryProfile(profile) || node.type !== 'n8n-nodes-base.httpRequest') return;
    const parameters = node.parameters ?? {};
    const credentialType = parameters.nodeCredentialType;
    if (parameters.authentication !== 'predefinedCredentialType' || typeof credentialType !== 'string') return;
    if (isGenericCredentialType(credentialType)) return;

    const nodes = this.actionNodesByCredential()?.get(credentialType);
    // A credential shared by many nodes (aws, googleApi) does not say which node fits
    if (!nodes || nodes.length === 0 || nodes.length > 3) return;

    const names = nodes.join(' or ');
    result.suggestions.push(
      `HTTP Request node "${node.name}" uses the ${credentialType} credential of the ${names} node. ` +
      `Use the ${names} node unless it lacks this operation.`
    );
  }

  private actionNodesByCredential(): Map<string, string[]> | undefined {
    const repository = this.nodeRepository;
    // Repository stubs may not have this method
    if (typeof repository.getActionNodesByCredentialType !== 'function') return undefined;
    let map = ACTION_NODES_BY_CREDENTIAL.get(repository);
    if (!map) {
      try {
        map = repository.getActionNodesByCredentialType();
      } catch (error) {
        // A hint must not turn into a node validation failure
        logger.debug('Could not build the credential map for the HTTP Request hint', error);
        map = new Map();
      }
      ACTION_NODES_BY_CREDENTIAL.set(repository, map);
    }
    return map;
  }

  /**
   * Natural (non-error) main output count for a node, from its DB description
   * with dynamic overrides for conditional nodes (IF/Filter/Switch).
   *
   * The error output added by onError: 'continueErrorOutput' is the extra,
   * LAST output, so its index equals this count. Returns null when the count
   * cannot be determined (unknown node, dynamic outputs expression, Switch
   * without determinable rules, no main outputs).
   */
  private getMainOutputCount(sourceNode: WorkflowNode): number | null {
    const normalizedType = NodeTypeNormalizer.normalizeToFullForm(sourceNode.type);
    const nodeInfo = this.nodeRepository.getNode(normalizedType);
    if (!nodeInfo || !nodeInfo.outputs) return null;

    // Conditional nodes first: the bundled Switch metadata carries its outputs as an
    // expression, so the count has to come from the node's own rules.
    const conditionalInfo = this.getConditionalOutputInfo(sourceNode);
    if (conditionalInfo) {
      return conditionalInfo.expectedOutputs;
    }
    if (this.getShortNodeType(sourceNode) === 'switch') {
      return null; // Switch without determinable rules
    }
    if (!Array.isArray(nodeInfo.outputs)) return null; // Dynamic outputs (expression string)

    // outputs can be strings like "main" or objects with { type: "main" }
    const mainOutputCount = nodeInfo.outputs.filter((o: any) =>
      typeof o === 'string' ? o === 'main' : (o.type === 'main' || !o.type)
    ).length;
    if (mainOutputCount === 0) return null;

    return mainOutputCount;
  }

  /**
   * Get the expected main output count for a conditional node (IF, Filter, Switch).
   * Returns null for non-conditional nodes or when the count cannot be determined.
   */
  private getConditionalOutputInfo(sourceNode: WorkflowNode): { shortType: string; expectedOutputs: number } | null {
    const shortType = this.getShortNodeType(sourceNode);

    // IF has true/false; Filter has one output (Discarded is only a name in the metadata).
    if (shortType === 'if') {
      return { shortType, expectedOutputs: 2 };
    }
    if (shortType === 'filter') {
      return { shortType, expectedOutputs: 1 };
    }
    if (shortType === 'switch') {
      // Switch v1 has four fixed outputs whatever its rules say.
      if ((sourceNode.typeVersion || 1) < 2) return { shortType, expectedOutputs: 4 };
      const params = sourceNode.parameters as any;
      // Expression mode routes by `output` into `numberOutputs` outputs; a retained rule
      // collection is ignored by n8n and must not set the count. Any other non-rules mode
      // is unknown here.
      if (params?.mode === 'expression') {
        const count = Number(params?.numberOutputs);
        return Number.isInteger(count) && count > 0 ? { shortType, expectedOutputs: count } : null;
      }
      if (params?.mode && params.mode !== 'rules') return null;
      const rules = params?.rules?.values ?? params?.rules?.rules;
      if (Array.isArray(rules)) {
        // Only `fallbackOutput: 'extra'` adds an output; 'none' or an output index does not.
        const fallbackOutput = params?.options?.fallbackOutput ?? params?.fallbackOutput;
        return { shortType, expectedOutputs: rules.length + (fallbackOutput === 'extra' ? 1 : 0) };
      }
      return null; // Cannot determine dynamic output count
    }
    return null;
  }

  /**
   * Validate that output indices don't exceed what the node type supports.
   */
  private validateOutputIndexBounds(
    sourceNode: WorkflowNode,
    outputs: ConnectionBranch[],
    result: WorkflowValidationResult
  ): void {
    const naturalOutputCount = this.getMainOutputCount(sourceNode);
    if (naturalOutputCount === null) return; // Unknown or dynamic — skip check

    let mainOutputCount = naturalOutputCount;

    // Account for continueErrorOutput adding an extra output
    if (sourceNode.onError === 'continueErrorOutput') {
      mainOutputCount += 1;
    }

    // Check if any output index exceeds bounds
    const maxOutputIndex = outputs.length - 1;
    if (maxOutputIndex >= mainOutputCount) {
      // Only flag if there are actual connections at the out-of-bounds indices
      for (let i = mainOutputCount; i < outputs.length; i++) {
        const branch = outputs[i];
        if (branch && branch.length > 0) {
          result.errors.push({
            type: 'error',
            nodeId: sourceNode.id,
            nodeName: sourceNode.name,
            message: `Output index ${i} on node "${sourceNode.name}" exceeds its output count (${mainOutputCount}). ` +
              (mainOutputCount > 0
                ? `This node has ${mainOutputCount} main output(s) (indices 0-${mainOutputCount - 1}).`
                : 'This node has no main outputs; add rules or a fallback output before connecting it.'),
            code: 'OUTPUT_INDEX_OUT_OF_BOUNDS'
          });
          result.statistics.invalidConnections++;
        }
      }
    }
  }

  /**
   * Detect when a conditional node (IF, Filter, Switch) has all connections
   * crammed into main[0] with higher-index outputs empty. This usually means
   * both branches execute together on one condition, while the other branches
   * have no effect.
   */
  private validateConditionalBranchUsage(
    sourceNode: WorkflowNode,
    outputs: ConnectionBranch[],
    result: WorkflowValidationResult
  ): void {
    const conditionalInfo = this.getConditionalOutputInfo(sourceNode);
    if (!conditionalInfo || conditionalInfo.expectedOutputs < 2) return;

    const { shortType, expectedOutputs } = conditionalInfo;

    // Check: main[0] has >= 2 connections AND all main[1+] are empty
    const main0Count = outputs[0]?.length || 0;
    if (main0Count < 2) return;

    const hasHigherIndexConnections = outputs.slice(1).some(
      conns => conns && conns.length > 0
    );
    if (hasHigherIndexConnections) return;

    // Build a context-appropriate warning message
    let message: string;
    if (shortType === 'if' || shortType === 'filter') {
      const isFilter = shortType === 'filter';
      const displayName = isFilter ? 'Filter' : 'IF';
      const trueLabel = isFilter ? 'matched' : 'true';
      const falseLabel = isFilter ? 'unmatched' : 'false';
      message = `${displayName} node "${sourceNode.name}" has ${main0Count} connections on the "${trueLabel}" branch (main[0]) ` +
        `but no connections on the "${falseLabel}" branch (main[1]). ` +
        `All ${main0Count} target nodes execute together on the "${trueLabel}" branch, ` +
        `while the "${falseLabel}" branch has no effect. ` +
        `Split connections: main[0] for ${trueLabel}, main[1] for ${falseLabel}.`;
    } else {
      message = `Switch node "${sourceNode.name}" has ${main0Count} connections on output 0 ` +
        `but no connections on any other outputs (1-${expectedOutputs - 1}). ` +
        `All ${main0Count} target nodes execute together on output 0, ` +
        `while other switch branches have no effect. ` +
        `Distribute connections across outputs to match switch rules.`;
    }

    result.warnings.push({
      type: 'warning',
      nodeId: sourceNode.id,
      nodeName: sourceNode.name,
      message,
      code: 'CONDITIONAL_BRANCH_FANOUT'
    });
  }

  /**
   * Validate that input index doesn't exceed what the target node accepts.
   */
  private validateInputIndexBounds(
    sourceName: string,
    targetNode: WorkflowNode,
    connection: { node: string; type: string; index: number },
    result: WorkflowValidationResult
  ): void {
    const normalizedType = NodeTypeNormalizer.normalizeToFullForm(targetNode.type);
    const nodeInfo = this.nodeRepository.getNode(normalizedType);
    if (!nodeInfo) return;

    const shortType = normalizedType.replace(/^(n8n-)?nodes-base\./, '');

    // Trigger nodes have 0 inputs
    if (nodeInfo.isTrigger || isTriggerNode(targetNode.type)) {
      if (connection.index >= 0) {
        result.errors.push({
          type: 'error',
          nodeName: targetNode.name,
          message: `Input index ${connection.index} on node "${targetNode.name}" exceeds its input count (0). ` +
            `Connection from "${sourceName}" targets input ${connection.index}, but trigger nodes have no main inputs.`,
          code: 'INPUT_INDEX_OUT_OF_BOUNDS'
        });
        result.statistics.invalidConnections++;
      }
      return;
    }

    // Merge/CompareDatasets: read dynamic numberInputs parameter
    if (shortType === 'merge' || shortType === 'compareDatasets') {
      const rawInputs = targetNode.parameters?.numberInputs;

      // Hard error ONLY when numberInputs is explicitly configured and exceeded.
      if (rawInputs != null && rawInputs !== '') {
        if (typeof rawInputs === 'string' && rawInputs.trim().startsWith('=')) {
          return; // Expression — input count unknown statically, skip check
        }
        const parsed = Number(rawInputs);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return; // Unparseable value — cannot verify, skip check
        }
        if (connection.index >= parsed) {
          result.errors.push({
            type: 'error',
            nodeName: targetNode.name,
            message: `Input index ${connection.index} on node "${targetNode.name}" exceeds its input count (${parsed}). ` +
              `Connection from "${sourceName}" targets input ${connection.index}, but this node has ${parsed} main input(s) (indices 0-${parsed - 1}).`,
            code: 'INPUT_INDEX_OUT_OF_BOUNDS'
          });
          result.statistics.invalidConnections++;
        }
        return;
      }

      // numberInputs absent: n8n falls back to its default (2) and silently
      // ignores connections to higher inputs — the workflow still runs
      // (live-verified), so this is a data-loss warning, not an error.
      const defaultInputs = 2;
      if (connection.index >= defaultInputs) {
        result.warnings.push({
          type: 'warning',
          nodeName: targetNode.name,
          message: `Input index ${connection.index} on node "${targetNode.name}" exceeds the default input count (${defaultInputs}) — ` +
            `numberInputs is not set, so n8n will ignore this connection and drop items from "${sourceName}". ` +
            `Set numberInputs to at least ${connection.index + 1} to use this input.`,
          code: 'MERGE_EXTRA_INPUTS_IGNORED'
        });
      }
      return;
    }

    // For all other nodes: skip input bounds check.
    // Many n8n nodes accept dynamic inputs that can't be determined from
    // metadata alone. The false positive cost outweighs the benefit.
  }

  /**
   * Flag nodes that are not referenced in any connection (source or target).
   * Used as a lightweight check when BFS reachability is not applicable.
   */
  private flagOrphanedNodes(
    workflow: WorkflowJson,
    result: WorkflowValidationResult
  ): void {
    const connectedNodes = new Set<string>();
    for (const [sourceName, outputs] of Object.entries(workflow.connections)) {
      // A source key with no targets (`main: [[]]`, `main: [null]`) is how n8n stores a node
      // whose last edge was removed; it does not make the node connected (#1101).
      let hasTarget = false;
      for (const outputConns of Object.values(outputs)) {
        if (!Array.isArray(outputConns)) continue;
        for (const conns of outputConns) {
          if (!conns) continue;
          for (const conn of conns) {
            if (conn) {
              connectedNodes.add(conn.node);
              hasTarget = true;
            }
          }
        }
      }
      if (hasTarget) connectedNodes.add(sourceName);
    }

    for (const node of workflow.nodes) {
      if (node.disabled || isNonExecutableNode(node.type)) continue;
      if (isTriggerNode(node.type)) continue;
      if (!connectedNodes.has(node.name)) {
        result.warnings.push({
          type: 'warning',
          nodeId: node.id,
          nodeName: node.name,
          message: 'Node is not connected to any other nodes'
        });
      }
    }
  }

  /**
   * BFS from all trigger nodes to detect unreachable nodes.
   * Replaces the simple "is node in any connection" check with proper graph traversal.
   */
  private validateTriggerReachability(
    workflow: WorkflowJson,
    result: WorkflowValidationResult
  ): void {
    // Build adjacency list (forward direction, plus reverse for ai_* edges)
    const adjacency = new Map<string, Set<string>>();
    for (const [sourceName, outputs] of Object.entries(workflow.connections)) {
      if (!adjacency.has(sourceName)) adjacency.set(sourceName, new Set());
      for (const [connectionType, outputConns] of Object.entries(outputs)) {
        if (Array.isArray(outputConns)) {
          for (const conns of outputConns) {
            if (!conns) continue;
            for (const conn of conns) {
              if (conn) {
                adjacency.get(sourceName)!.add(conn.node);
                // Also track that the target exists in the graph
                if (!adjacency.has(conn.node)) adjacency.set(conn.node, new Set());
                // AI connections are stored sub-node -> parent, so a reachable
                // parent must make its attached sub-nodes (model/memory/tool/
                // parser chains) reachable: traverse ai_* edges in reverse too.
                if (connectionType.startsWith('ai_')) {
                  adjacency.get(conn.node)!.add(sourceName);
                }
              }
            }
          }
        }
      }
    }

    // Identify trigger nodes
    const triggerNodes: string[] = [];
    for (const node of workflow.nodes) {
      if (isTriggerNode(node.type) && !node.disabled) {
        triggerNodes.push(node.name);
      }
    }

    // If no trigger nodes, fall back to simple orphaned check
    if (triggerNodes.length === 0) {
      this.flagOrphanedNodes(workflow, result);
      return;
    }

    // BFS from all trigger nodes
    // SECURITY (GHSA-xvxq-x6hr-xc2c): each name is queued once and read by index
    const reachable = new Set<string>(triggerNodes);
    const queue: string[] = [...reachable];

    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      const neighbors = adjacency.get(current);
      if (neighbors) {
        for (const neighbor of neighbors) {
          if (!reachable.has(neighbor)) {
            reachable.add(neighbor);
            queue.push(neighbor);
          }
        }
      }
    }

    // Flag unreachable nodes
    for (const node of workflow.nodes) {
      if (node.disabled || isNonExecutableNode(node.type)) continue;
      if (isTriggerNode(node.type)) continue;

      if (!reachable.has(node.name)) {
        result.warnings.push({
          type: 'warning',
          nodeId: node.id,
          nodeName: node.name,
          message: 'Node is not reachable from any trigger node'
        });
      }
    }
  }

  /**
   * Check if workflow has cycles with no recognized exit mechanism.
   * A cycle is allowed when ANY node ON the cycle can route items out of it:
   * loop nodes (SplitInBatches etc.), conditional routers (IF/Switch/Filter/
   * multi-output langchain routers like textClassifier), nodes with an error
   * output configured, or nodes with multiple wired main outputs.
   */
  private hasCycle(workflow: WorkflowJson): boolean {
    const visited = new Set<string>();
    // Position of each node on the current DFS path
    const pathPosition = new Map<string, number>();
    const path: string[] = [];
    // exitCounts[k]: potential cycle exits among path[0..k-1], filled on demand
    const exitCounts: number[] = [0];
    const nodeTypeMap = new Map<string, string>();
    const nodeMap = new Map<string, WorkflowNode>();

    // Build node maps (exclude sticky notes)
    workflow.nodes.forEach(node => {
      if (!isNonExecutableNode(node.type)) {
        nodeTypeMap.set(node.name, node.type);
        nodeMap.set(node.name, node);
      }
    });

    // Known legitimate loop node types
    const loopNodeTypes = [
      'n8n-nodes-base.splitInBatches',
      'nodes-base.splitInBatches',
      'n8n-nodes-base.itemLists',
      'nodes-base.itemLists',
      'n8n-nodes-base.loop',
      'nodes-base.loop'
    ];

    // Conditional node types that can serve as loop exit conditions
    const conditionalNodeTypes = [
      'n8n-nodes-base.if',
      'nodes-base.if',
      'n8n-nodes-base.switch',
      'nodes-base.switch',
      'n8n-nodes-base.filter',
      'nodes-base.filter',
      // Multi-output langchain routers
      '@n8n/n8n-nodes-langchain.textClassifier',
      'n8n-nodes-langchain.textClassifier',
      'nodes-langchain.textClassifier',
    ];

    const isPotentialCycleExit = (nodeName: string): boolean => {
      const nodeType = nodeTypeMap.get(nodeName) || '';
      if (loopNodeTypes.includes(nodeType) || conditionalNodeTypes.includes(nodeType)) {
        return true;
      }

      const node = nodeMap.get(nodeName);
      // A configured error output routes failed items out of the loop
      if (node?.onError === 'continueErrorOutput') return true;

      // Multiple wired main outputs = the node can route items out of the
      // cycle (covers community/langchain dual-output poll and router nodes)
      const connections = workflow.connections[nodeName];
      const mainOutputs = connections?.main;
      if (Array.isArray(mainOutputs)) {
        const wiredOutputs = mainOutputs.filter(conns => Array.isArray(conns) && conns.length > 0).length;
        if (wiredOutputs > 1) return true;
      }

      // Nodes whose description declares multiple natural main outputs
      const outputCount = node ? this.getMainOutputCount(node) : null;
      return outputCount !== null && outputCount > 1;
    };

    // Whether any node on the current path from position `start` onwards is a potential exit
    // SECURITY (GHSA-xvxq-x6hr-xc2c): exit counts along the current path
    const pathFromHasExit = (start: number): boolean => {
      while (exitCounts.length <= path.length) {
        const k = exitCounts.length - 1;
        exitCounts.push(exitCounts[k] + (isPotentialCycleExit(path[k]) ? 1 : 0));
      }
      return exitCounts[path.length] > exitCounts[start];
    };

    const hasCycleDFS = (nodeName: string): boolean => {
      visited.add(nodeName);
      pathPosition.set(nodeName, path.length);
      path.push(nodeName);

      const connections = workflow.connections[nodeName];
      if (connections) {
        const allTargets: string[] = [];

        for (const outputConns of Object.values(connections)) {
          if (Array.isArray(outputConns)) {
            outputConns.flat().forEach(conn => {
              if (conn) allTargets.push(conn.node);
            });
          }
        }

        for (const target of allTargets) {
          if (!visited.has(target)) {
            if (hasCycleDFS(target)) return true;
          } else if (pathPosition.has(target)) {
            // Back edge found: the cycle is the current path segment from the
            // target onwards. Evaluate the exit condition over the WHOLE
            // cycle, not just the nodes on the first DFS path into it.
            if (!pathFromHasExit(pathPosition.get(target)!)) {
              return true; // No exit mechanism anywhere on the cycle
            }
          }
        }
      }

      pathPosition.delete(nodeName);
      path.pop();
      if (exitCounts.length > path.length + 1) exitCounts.length = path.length + 1;
      return false;
    };

    // Check from all executable nodes (exclude sticky notes)
    for (const node of workflow.nodes) {
      if (!isNonExecutableNode(node.type) && !visited.has(node.name)) {
        if (hasCycleDFS(node.name)) return true;
      }
    }

    return false;
  }

  /**
   * Validate expressions in the workflow
   */
  private validateExpressions(
    workflow: WorkflowJson,
    result: WorkflowValidationResult,
    profile: string = 'runtime'
  ): void {
    // SECURITY (GHSA-xvxq-x6hr-xc2c): one name set shared by every node's expression context
    const nodeNameSet = new Set(workflow.nodes.map(n => n.name));

    for (const node of workflow.nodes) {
      if (node.disabled || isNonExecutableNode(node.type)) continue;

      // Skip expression validation for langchain nodes
      // They have AI-specific validators and different expression rules
      const normalizedType = NodeTypeNormalizer.normalizeToFullForm(node.type);
      if (normalizedType.startsWith('nodes-langchain.')) {
        continue;
      }

      // Create expression context
      const context = {
        availableNodes: { has: (name: string) => name !== node.name && nodeNameSet.has(name) },
        currentNodeName: node.name,
        hasInputData: this.nodeHasInput(node.name, workflow),
        isInLoop: false // Could be enhanced to detect loop nodes
      };

      // Validate expressions in parameters
      const exprValidation = ExpressionValidator.validateNodeExpressions(
        node.parameters,
        context
      );

      // Count actual expressions found, not just unique variables
      const expressionCount = this.countExpressionsInObject(node.parameters);
      result.statistics.expressionsValidated += expressionCount;

      // Add expression errors and warnings
      exprValidation.errors.forEach(error => {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: `Expression error: ${error}`
        });
      });

      exprValidation.warnings.forEach(warning => {
        result.warnings.push({
          type: 'warning',
          nodeId: node.id,
          nodeName: node.name,
          message: `Expression warning: ${warning}`
        });
      });

      // Validate expression format (check for missing = prefix and resource locator format)
      const formatContext = {
        nodeType: node.type,
        nodeName: node.name,
        nodeId: node.id
      };

      // The validator gates the missing-cachedResultName advisory by profile
      // (ai-friendly/strict only) — it is UI-guidance, not runtime-blocking (#715).
      const formatIssues = ExpressionFormatValidator.validateNodeParameters(
        node.parameters,
        formatContext,
        profile as ValidationProfile
      );

      // Add format errors and warnings
      formatIssues.forEach(issue => {
        const formattedMessage = ExpressionFormatValidator.formatErrorMessage(issue, formatContext);

        if (issue.severity === 'error') {
          result.errors.push({
            type: 'error',
            nodeId: node.id,
            nodeName: node.name,
            message: formattedMessage
          });
        } else {
          result.warnings.push({
            type: 'warning',
            nodeId: node.id,
            nodeName: node.name,
            message: formattedMessage
          });
        }
      });
    }
  }

  /**
   * Count expressions in an object recursively
   */
  private countExpressionsInObject(obj: any): number {
    let count = 0;

    if (typeof obj === 'string') {
      // Count expressions in string using linear-time scan instead of
      // the lazy regex `/\{\{[\s\S]+?\}\}/g` which CodeQL flagged as
      // polynomial-ReDoS.
      count += extractBracketExpressions(obj).length;
    } else if (Array.isArray(obj)) {
      // Recursively count in arrays
      for (const item of obj) {
        count += this.countExpressionsInObject(item);
      }
    } else if (obj && typeof obj === 'object') {
      // Recursively count in objects
      for (const value of Object.values(obj)) {
        count += this.countExpressionsInObject(value);
      }
    }
    
    return count;
  }

  /**
   * Check if a node has input connections
   */
  private nodeHasInput(nodeName: string, workflow: WorkflowJson): boolean {
    // SECURITY (GHSA-xvxq-x6hr-xc2c): collect main-input targets once per workflow
    if (this.mainInputTargets?.workflow !== workflow) {
      const targets = new Set<string>();
      for (const outputs of Object.values(workflow.connections)) {
        if (outputs.main) {
          for (const outputConnections of outputs.main) {
            outputConnections?.forEach(conn => targets.add(conn.node));
          }
        }
      }
      this.mainInputTargets = { workflow, targets };
    }
    return this.mainInputTargets.targets.has(nodeName);
  }

  /**
   * Check workflow patterns and best practices
   */
  private checkWorkflowPatterns(
    workflow: WorkflowJson,
    result: WorkflowValidationResult,
    profile: string = 'runtime'
  ): void {
    const advisoryProfile = this.isAdvisoryProfile(profile);

    // Missing error handling is advisory (fail-loud defaults are a valid
    // choice), so it only surfaces in the advisory profiles.
    if (advisoryProfile && workflow.nodes.length > 3 && !this.workflowHasErrorHandling(workflow)) {
      result.warnings.push({
        type: 'warning',
        message: ADD_ERROR_HANDLING_ADVISORY
      });
    }

    // Check node-level error handling properties for ALL executable nodes
    for (const node of workflow.nodes) {
      if (!isNonExecutableNode(node.type)) {
        this.checkNodeErrorHandling(node, workflow, result, profile);
      }
    }

    // Check for very long linear workflows (maintainability note only)
    if (advisoryProfile) {
      const linearChainLength = this.getLongestLinearChain(workflow);
      if (linearChainLength > 10) {
        result.suggestions.push(
          `Long linear chain detected (${linearChainLength} nodes). Consider breaking into sub-workflows.`
        );
      }
    }

    // Generate error handling suggestions based on all nodes
    this.generateErrorHandlingSuggestions(workflow, result);

    // Check for missing credentials
    for (const node of workflow.nodes) {
      if (node.credentials && Object.keys(node.credentials).length > 0) {
        for (const [credType, credConfig] of Object.entries(node.credentials)) {
          if (!credConfig || (typeof credConfig === 'object' && !('id' in credConfig))) {
            result.warnings.push({
              type: 'warning',
              nodeId: node.id,
              nodeName: node.name,
              message: `Missing credentials configuration for ${credType}`
            });
          }
        }
      }
    }

    // AI Agent advisories (no tools connected, community tools) are covered
    // by validateAISpecificNodes (exact agent type match, node name in the
    // message) and by validateAIToolSource (per-node community-package
    // notice) — no duplicate workflow-level checks here.
  }

  /**
   * Whether the workflow has any error handling: a node-level error strategy
   * (onError/continueOnFail/retryOnFail), an Error Trigger, or a wired error
   * output. n8n stores wired error outputs at main[naturalOutputCount] and
   * never under a top-level `error` connection key.
   */
  private workflowHasErrorHandling(workflow: WorkflowJson): boolean {
    // SECURITY (GHSA-xvxq-x6hr-xc2c): whether a node name has any wired main output, per name
    const hasWiredMainOutput = new Map<string, boolean>();
    return workflow.nodes.some(node => {
      if (node.disabled) return false;
      if (node.type.toLowerCase().includes('errortrigger')) return true;
      if (node.continueOnFail === true || node.retryOnFail === true) return true;
      // 'stopWorkflow' is n8n's default fail behavior — setting it explicitly is
      // not error handling and must not suppress the workflow-level advisory.
      if (node.onError === undefined || node.onError === 'stopWorkflow') return false;
      if (node.onError !== 'continueErrorOutput') return true;

      // continueErrorOutput only routes failures somewhere when the error
      // output is actually wired
      const mainOutputs = workflow.connections[node.name]?.main;
      if (!Array.isArray(mainOutputs)) return false;
      const errorOutputIndex = this.getMainOutputCount(node);
      if (errorOutputIndex === null) {
        let wired = hasWiredMainOutput.get(node.name);
        if (wired === undefined) {
          wired = mainOutputs.some(conns => Array.isArray(conns) && conns.length > 0);
          hasWiredMainOutput.set(node.name, wired);
        }
        return wired;
      }
      const errorConnections = mainOutputs[errorOutputIndex];
      return Array.isArray(errorConnections) && errorConnections.length > 0;
    });
  }

  /**
   * Whether the node ever executes on a main branch. AI sub-nodes (ai_*-only
   * outputs) and Tool variants run inside an agent's slots, so node-level
   * error-handling advisories (onError etc.) do not apply to them.
   */
  private nodeExecutesOnMainBranch(node: WorkflowNode): boolean {
    const normalizedType = NodeTypeNormalizer.normalizeToFullForm(node.type);
    if (isAIToolSubNode(normalizedType) || ToolVariantGenerator.isToolVariantNodeType(normalizedType)) {
      return false;
    }

    const nodeInfo = this.nodeRepository.getNode(normalizedType);
    if (nodeInfo?.isToolVariant) return false;
    if (!nodeInfo || nodeInfo.outputs == null) return true; // Unknown node — assume main
    if (!Array.isArray(nodeInfo.outputs)) return true; // Dynamic outputs expression
    return nodeInfo.outputs.some((o: any) =>
      typeof o === 'string' ? o === 'main' : (o.type === 'main' || !o.type)
    );
  }

  /**
   * Get the longest linear chain in the workflow
   */
  private getLongestLinearChain(workflow: WorkflowJson): number {
    const memo = new Map<string, number>();
    const visiting = new Set<string>();

    const getChainLength = (nodeName: string): number => {
      // If we're already visiting this node, we have a cycle
      if (visiting.has(nodeName)) return 0;
      
      if (memo.has(nodeName)) return memo.get(nodeName)!;

      visiting.add(nodeName);

      let maxLength = 0;
      const connections = workflow.connections[nodeName];
      
      if (connections?.main) {
        for (const outputConnections of connections.main) {
          if (outputConnections) {
            for (const conn of outputConnections) {
              const length = getChainLength(conn.node);
              maxLength = Math.max(maxLength, length);
            }
          }
        }
      }

      visiting.delete(nodeName);
      const result = maxLength + 1;
      memo.set(nodeName, result);
      return result;
    };

    let maxChain = 0;
    for (const node of workflow.nodes) {
      if (!this.nodeHasInput(node.name, workflow)) {
        maxChain = Math.max(maxChain, getChainLength(node.name));
      }
    }

    return maxChain;
  }


  /**
   * Generate suggestions based on validation results
   */
  private generateSuggestions(
    workflow: WorkflowJson,
    result: WorkflowValidationResult,
    profile: string = 'runtime'
  ): void {
    // Suggest adding trigger if missing
    if (result.statistics.triggerNodes === 0) {
      result.suggestions.push(
        'Add a trigger node (e.g., Webhook, Schedule Trigger) to automate workflow execution'
      );
    }

    // Suggest proper connection structure for workflows with connection errors
    const hasConnectionErrors = result.errors.some(e =>
      typeof e.message === 'string' && (
        e.message.includes('connection') ||
        e.message.includes('Connection') ||
        e.message.includes('Multi-node workflow has no connections')
      )
    );
    
    if (hasConnectionErrors) {
      result.suggestions.push(
        'Example connection structure: connections: { "Manual Trigger": { "main": [[{ "node": "Set", "type": "main", "index": 0 }]] } }'
      );
      result.suggestions.push(
        'Remember: Use node NAMES (not IDs) in connections. The name is what you see in the UI, not the node type.'
      );
    }

    // Suggest error handling. Skip when checkWorkflowPatterns already warned
    // about the same gap (advisory profiles) so a workflow gets the advice once.
    const alreadyWarnedAboutErrorHandling = result.warnings.some(
      w => w.message === ADD_ERROR_HANDLING_ADVISORY
    );
    if (
      profile !== 'minimal' &&
      !alreadyWarnedAboutErrorHandling &&
      !this.workflowHasErrorHandling(workflow)
    ) {
      result.suggestions.push(
        'Add error handling using the error output of nodes or an Error Trigger node'
      );
    }

    // Suggest optimization for large workflows
    if (workflow.nodes.length > 20) {
      result.suggestions.push(
        'Consider breaking this workflow into smaller sub-workflows for better maintainability'
      );
    }

    // Suggest minimum workflow structure
    if (workflow.nodes.length === 1 && Object.keys(workflow.connections).length === 0) {
      result.suggestions.push(
        'A minimal workflow needs: 1) A trigger node (e.g., Manual Trigger), 2) An action node (e.g., Set, HTTP Request), 3) A connection between them'
      );
    }
  }

  /**
   * Check node-level error handling configuration for a single node
   *
   * Validates error handling properties (onError, continueOnFail, retryOnFail)
   * and provides warnings for error-prone nodes (HTTP, webhooks, databases)
   * that lack proper error handling. Delegates webhook-specific validation
   * to checkWebhookErrorHandling() for clearer logic.
   *
   * @param node - The workflow node to validate
   * @param workflow - The complete workflow for context
   * @param result - Validation result to add errors/warnings to
   * @param profile - Validation profile (advisory warnings fire only under ai-friendly/strict)
   */
  private checkNodeErrorHandling(
    node: WorkflowNode,
    workflow: WorkflowJson,
    result: WorkflowValidationResult,
    profile: string = 'runtime'
  ): void {
    // Only skip if disabled is explicitly true (not just truthy)
    if (node.disabled === true) return;

    // Define node types that typically interact with external services (lowercase for comparison)
    const errorProneNodeTypes = [
      'httprequest',
      'webhook',
      'emailsend',
      'slack',
      'discord',
      'telegram',
      'postgres',
      'mysql',
      'mongodb',
      'redis',
      'github',
      'gitlab',
      'jira',
      'salesforce',
      'hubspot',
      'airtable',
      'googlesheets',
      'googledrive',
      'dropbox',
      's3',
      'ftp',
      'ssh',
      'mqtt',
      'kafka',
      'rabbitmq',
      'graphql',
      'openai',
      'anthropic'
    ];

    const normalizedType = node.type.toLowerCase();
    const isErrorProne = errorProneNodeTypes.some(type => normalizedType.includes(type));

    // CRITICAL: Check for node-level properties in wrong location (inside parameters)
    const nodeLevelProps = [
      // Error handling properties
      'onError', 'continueOnFail', 'retryOnFail', 'maxTries', 'waitBetweenTries', 'alwaysOutputData',
      // Other node-level properties
      'executeOnce', 'disabled', 'notes', 'notesInFlow', 'credentials'
    ];
    const misplacedProps: string[] = [];
    
    if (node.parameters) {
      for (const prop of nodeLevelProps) {
        if (node.parameters[prop] !== undefined) {
          misplacedProps.push(prop);
        }
      }
    }
    
    if (misplacedProps.length > 0) {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: `Node-level properties ${misplacedProps.join(', ')} are in the wrong location. They must be at the node level, not inside parameters.`,
          details: {
            fix: `Move these properties from node.parameters to the node level. Example:\n` +
                 `{\n` +
                 `  "name": "${node.name}",\n` +
                 `  "type": "${node.type}",\n` +
                 `  "parameters": { /* operation-specific params */ },\n` +
                 `  "onError": "continueErrorOutput",  // ✅ Correct location\n` +
                 `  "retryOnFail": true,               // ✅ Correct location\n` +
                 `  "executeOnce": true,               // ✅ Correct location\n` +
                 `  "disabled": false,                 // ✅ Correct location\n` +
                 `  "credentials": { /* ... */ }       // ✅ Correct location\n` +
                 `}`
          }
        });
    }

    // Validate error handling properties
    
    // Check for onError property (the modern approach)
    if (node.onError !== undefined) {
        const validOnErrorValues = ['continueRegularOutput', 'continueErrorOutput', 'stopWorkflow'];
        if (!validOnErrorValues.includes(node.onError)) {
          result.errors.push({
            type: 'error',
            nodeId: node.id,
            nodeName: node.name,
            message: `Invalid onError value: "${node.onError}". Must be one of: ${validOnErrorValues.join(', ')}`
          });
        }
    }

    // Check for deprecated continueOnFail
    if (node.continueOnFail !== undefined) {
        if (typeof node.continueOnFail !== 'boolean') {
          result.errors.push({
            type: 'error',
            nodeId: node.id,
            nodeName: node.name,
            message: 'continueOnFail must be a boolean value'
          });
        } else if (node.continueOnFail === true) {
          // Warn about using deprecated property
          result.warnings.push({
            type: 'warning',
            nodeId: node.id,
            nodeName: node.name,
            message: 'Using deprecated "continueOnFail: true". Use "onError: \'continueRegularOutput\'" instead for better control and UI compatibility.'
          });
        }
    }

    // Check for conflicting error handling properties
    if (node.continueOnFail !== undefined && node.onError !== undefined) {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: 'Cannot use both "continueOnFail" and "onError" properties. Use only "onError" for modern workflows.'
        });
    }

    if (node.retryOnFail !== undefined) {
        if (typeof node.retryOnFail !== 'boolean') {
          result.errors.push({
            type: 'error',
            nodeId: node.id,
            nodeName: node.name,
            message: 'retryOnFail must be a boolean value'
          });
        }

        // If retry is enabled, check retry configuration. An absent maxTries
        // simply means the documented default of 3 — not worth a finding.
        if (node.retryOnFail === true) {
          if (node.maxTries !== undefined) {
            if (typeof node.maxTries !== 'number' || node.maxTries < 1) {
              result.errors.push({
                type: 'error',
                nodeId: node.id,
                nodeName: node.name,
                message: 'maxTries must be a positive number when retryOnFail is enabled'
              });
            } else if (node.maxTries > 10) {
              result.warnings.push({
                type: 'warning',
                nodeId: node.id,
                nodeName: node.name,
                message: `maxTries is set to ${node.maxTries}. Consider if this many retries is necessary.`
              });
            }
          }

          if (node.waitBetweenTries !== undefined) {
            if (typeof node.waitBetweenTries !== 'number' || node.waitBetweenTries < 0) {
              result.errors.push({
                type: 'error',
                nodeId: node.id,
                nodeName: node.name,
                message: 'waitBetweenTries must be a non-negative number (milliseconds)'
              });
            } else if (node.waitBetweenTries > 300000) { // 5 minutes
              result.warnings.push({
                type: 'warning',
                nodeId: node.id,
                nodeName: node.name,
                message: `waitBetweenTries is set to ${node.waitBetweenTries}ms (${(node.waitBetweenTries/1000).toFixed(1)}s). This seems excessive.`
              });
            }
          }
        }
    }

    if (node.alwaysOutputData !== undefined && typeof node.alwaysOutputData !== 'boolean') {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: 'alwaysOutputData must be a boolean value'
        });
    }

    // Advisory warnings for error-prone nodes without error handling.
    // Fail-loud defaults are a valid choice, so these only fire in the
    // advisory profiles. onError applies to main-branch execution only, so
    // AI sub-nodes/Tool variants (no main output) and non-webhook triggers
    // are skipped. The branches are exclusive: one warning per node at most.
    // onError: 'stopWorkflow' is n8n's fail-loud default, not error handling
    // (consistent with workflowHasErrorHandling)
    const hasErrorHandling = (node.onError && node.onError !== 'stopWorkflow') ||
      node.continueOnFail || node.retryOnFail;
    const advisoryProfile = this.isAdvisoryProfile(profile);

    if (isErrorProne && !hasErrorHandling && advisoryProfile) {
        const nodeTypeSimple = normalizedType.split('.').pop() || normalizedType;

        // Special handling for specific node types
        if (normalizedType.includes('webhook')) {
          // Delegate to specialized webhook validation helper (webhooks are
          // triggers, so this must run before the trigger skip below)
          this.checkWebhookErrorHandling(node, normalizedType, result);
        } else if (!this.nodeExecutesOnMainBranch(node) || isTriggerNode(node.type)) {
          // onError is meaningless here — no advisory
        } else if (normalizedType.includes('httprequest')) {
          result.warnings.push({
            type: 'warning',
            nodeId: node.id,
            nodeName: node.name,
            message: 'HTTP Request node without error handling. Consider adding "onError: \'continueRegularOutput\'" for non-critical requests or "retryOnFail: true" for transient failures.'
          });
        } else if (errorProneNodeTypes.some(db => normalizedType.includes(db) && ['postgres', 'mysql', 'mongodb'].includes(db))) {
          result.warnings.push({
            type: 'warning',
            nodeId: node.id,
            nodeName: node.name,
            message: `Database operation without error handling. Consider adding "retryOnFail: true" for connection issues or "onError: \'continueRegularOutput\'" for non-critical queries.`
          });
        } else {
          result.warnings.push({
            type: 'warning',
            nodeId: node.id,
            nodeName: node.name,
            message: `${nodeTypeSimple} node without error handling. Consider using "onError" property for better error management.`
          });
        }
    }

    // Informational: both flags together is a defined, benign combination
    if (node.continueOnFail && node.retryOnFail) {
        result.suggestions.push(
          `Node "${node.name}": both continueOnFail and retryOnFail are enabled. The node will retry first, then continue on failure.`
        );
    }

    // Validate additional node-level properties
    
    // Check executeOnce
    if (node.executeOnce !== undefined && typeof node.executeOnce !== 'boolean') {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: 'executeOnce must be a boolean value'
        });
    }

    // Check disabled
    if (node.disabled !== undefined && typeof node.disabled !== 'boolean') {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: 'disabled must be a boolean value'
        });
    }

    // Check notesInFlow
    if (node.notesInFlow !== undefined && typeof node.notesInFlow !== 'boolean') {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: 'notesInFlow must be a boolean value'
        });
    }

    // Check notes
    if (node.notes !== undefined && typeof node.notes !== 'string') {
        result.errors.push({
          type: 'error',
          nodeId: node.id,
          nodeName: node.name,
          message: 'notes must be a string value'
        });
    }

    // Provide guidance for executeOnce
    if (node.executeOnce === true) {
        result.warnings.push({
          type: 'warning',
          nodeId: node.id,
          nodeName: node.name,
          message: 'executeOnce is enabled. This node will execute only once regardless of input items.'
        });
    }

    // Suggest alwaysOutputData for debugging
    if ((node.continueOnFail || node.retryOnFail) && !node.alwaysOutputData) {
        if (normalizedType.includes('httprequest') || normalizedType.includes('webhook')) {
          result.suggestions.push(
            `Consider enabling alwaysOutputData on "${node.name}" to capture error responses for debugging`
          );
        }
      }

  }

  /**
   * Check webhook-specific error handling requirements
   *
   * Webhooks have special error handling behavior:
   * - respondToWebhook nodes (response nodes) don't need error handling
   * - Webhook nodes with responseNode mode need nothing: n8n auto-returns 500
   *   when the workflow errors before the Respond to Webhook node
   * - Regular webhook nodes should have error handling to prevent blocking
   *
   * @param node - The webhook node to check
   * @param normalizedType - Normalized node type for comparison
   * @param result - Validation result to add errors/warnings to
   */
  private checkWebhookErrorHandling(
    node: WorkflowNode,
    normalizedType: string,
    result: WorkflowValidationResult
  ): void {
    // respondToWebhook nodes are response nodes (endpoints), not triggers
    // They're the END of execution, not controllers of flow - skip error handling check
    if (normalizedType.includes('respondtowebhook')) {
      return;
    }

    // responseNode mode needs no onError: n8n automatically returns a 500 if
    // the workflow errors before a Respond to Webhook node executes, and
    // onError on the trigger has no effect on downstream failures.
    if (node.parameters?.responseMode === 'responseNode') {
      return;
    }

    // Regular webhook nodes without responseNode mode
    result.warnings.push({
      type: 'warning',
      nodeId: node.id,
      nodeName: node.name,
      message: 'Webhook node without error handling. Consider adding "onError: \'continueRegularOutput\'" to prevent workflow failures from blocking webhook responses.'
    });
  }

  /**
   * Generate error handling suggestions based on all nodes
   */
  private generateErrorHandlingSuggestions(
    workflow: WorkflowJson,
    result: WorkflowValidationResult
  ): void {
    // Add general suggestions based on findings
    const nodesWithoutErrorHandling = workflow.nodes.filter(n => 
      !n.disabled && !n.onError && !n.continueOnFail && !n.retryOnFail
    ).length;

    if (nodesWithoutErrorHandling > 5 && workflow.nodes.length > 5) {
      result.suggestions.push(
        'Most nodes lack error handling. Use "onError" property for modern error handling: "continueRegularOutput" (continue on error), "continueErrorOutput" (use error output), or "stopWorkflow" (stop execution).'
      );
    }

    // Check for nodes using deprecated continueOnFail
    const nodesWithDeprecatedErrorHandling = workflow.nodes.filter(n => 
      !n.disabled && n.continueOnFail === true
    ).length;

    if (nodesWithDeprecatedErrorHandling > 0) {
      result.suggestions.push(
        'Replace "continueOnFail: true" with "onError: \'continueRegularOutput\'" for better UI compatibility and control.'
      );
    }
  }

  /**
   * Lower-cased node type and name, computed once per node per validation
   */
  private lowerCaseNodeNames(node: WorkflowNode): { type: string; name: string } {
    let names = this.lowerCaseNames.get(node);
    if (!names) {
      names = { type: node.type.toLowerCase(), name: node.name.toLowerCase() };
      this.lowerCaseNames.set(node, names);
    }
    return names;
  }

  /**
   * Validate SplitInBatches node connections for common mistakes
   */
  private validateSplitInBatchesConnection(
    sourceNode: WorkflowNode,
    outputIndex: number,
    connection: { node: string; type: string; index: number },
    nodeMap: Map<string, WorkflowNode>,
    result: WorkflowValidationResult
  ): void {
    const targetNode = nodeMap.get(connection.node);
    if (!targetNode) return;

    // Check if connections appear to be reversed
    // Output 0 = "done", Output 1 = "loop"
    
    if (outputIndex === 0) {
      // This is the "done" output (index 0)
      // Check if target looks like it should be in the loop
      const { type: targetType, name: targetName } = this.lowerCaseNodeNames(targetNode);
      
      // Common patterns that suggest this node should be inside the loop
      if (targetType.includes('function') || 
          targetType.includes('code') ||
          targetType.includes('item') ||
          targetName.includes('process') ||
          targetName.includes('transform') ||
          targetName.includes('handle')) {
        
        // Check if this node connects back to the SplitInBatches
        const hasLoopBack = this.checkForLoopBack(targetNode.name, sourceNode.name, nodeMap);
        
        if (hasLoopBack === null) {
          this.reportIncompleteLoopBackCheck(result);
        } else if (hasLoopBack) {
          result.errors.push({
            type: 'error',
            nodeId: sourceNode.id,
            nodeName: sourceNode.name,
            message: `SplitInBatches outputs appear reversed! Node "${targetNode.name}" is connected to output 0 ("done") but connects back to the loop. It should be connected to output 1 ("loop") instead. Remember: Output 0 = "done" (post-loop), Output 1 = "loop" (inside loop).`
          });
        } else {
          result.warnings.push({
            type: 'warning',
            nodeId: sourceNode.id,
            nodeName: sourceNode.name,
            message: `Node "${targetNode.name}" is connected to the "done" output (index 0) but appears to be a processing node. Consider connecting it to the "loop" output (index 1) if it should process items inside the loop.`
          });
        }
      }
    } else if (outputIndex === 1) {
      // This is the "loop" output (index 1)
      // Check if target looks like it should be after the loop
      const { type: targetType, name: targetName } = this.lowerCaseNodeNames(targetNode);
      
      // Common patterns that suggest this node should be after the loop
      if (targetType.includes('aggregate') ||
          targetType.includes('merge') ||
          targetType.includes('email') ||
          targetType.includes('slack') ||
          targetName.includes('final') ||
          targetName.includes('complete') ||
          targetName.includes('summary') ||
          targetName.includes('report')) {
        
        result.warnings.push({
          type: 'warning',
          nodeId: sourceNode.id,
          nodeName: sourceNode.name,
          message: `Node "${targetNode.name}" is connected to the "loop" output (index 1) but appears to be a post-processing node. Consider connecting it to the "done" output (index 0) if it should run after all iterations complete.`
        });
      }
      
      // Check if loop output doesn't eventually connect back
      const hasLoopBack = this.checkForLoopBack(targetNode.name, sourceNode.name, nodeMap);
      if (hasLoopBack === null) {
        this.reportIncompleteLoopBackCheck(result);
      } else if (!hasLoopBack) {
        result.warnings.push({
          type: 'warning',
          nodeId: sourceNode.id,
          nodeName: sourceNode.name,
          message: `The "loop" output connects to "${targetNode.name}" but doesn't connect back to the SplitInBatches node. The last node in the loop should connect back to complete the iteration.`
        });
      }
    }
  }

  /**
   * Check if a node eventually connects back to a target node.
   * Returns null when the step budget ran out before the answer was known.
   */
  private checkForLoopBack(
    startNode: string,
    targetNode: string,
    nodeMap: Map<string, WorkflowNode>
  ): boolean | null {
    // SECURITY (GHSA-xvxq-x6hr-xc2c): reuse reachability per start node, with a step budget
    let entry = this.loopBackReach.get(startNode);
    if (!entry) {
      const reached = new Set<string>();
      const complete = this.collectLoopBackReach(startNode, nodeMap, new Set(), 50, reached);
      entry = { reached, complete };
      this.loopBackReach.set(startNode, entry);
    }
    if (entry.reached.has(targetNode)) return true;
    return entry.complete ? false : null;
  }

  /**
   * Collect every node name a depth-first walk from startNode reaches through
   * connections, up to maxDepth levels. Returns false if the step budget ran out,
   * leaving `reached` holding the part of the walk done so far.
   */
  private collectLoopBackReach(
    startNode: string,
    nodeMap: Map<string, WorkflowNode>,
    visited: Set<string>,
    maxDepth: number,
    reached: Set<string>
  ): boolean {
    if (maxDepth <= 0) return true; // Prevent stack overflow
    if (visited.has(startNode)) return true;
    visited.add(startNode);

    const node = nodeMap.get(startNode);
    if (!node) return true;

    const connections = this.currentWorkflow?.connections[startNode];
    if (!connections) return true;
    if (this.loopBackSteps <= 0) return false;

    for (const outputs of Object.values(connections)) {
      if (--this.loopBackSteps < 0) return false;
      if (!Array.isArray(outputs)) continue;

      for (const outputConnections of outputs) {
        if (--this.loopBackSteps < 0) return false;
        if (!Array.isArray(outputConnections)) continue;

        for (const conn of outputConnections) {
          if (--this.loopBackSteps < 0) return false;
          reached.add(conn.node);
          if (!this.collectLoopBackReach(conn.node, nodeMap, visited, maxDepth - 1, reached)) return false;
        }
      }
    }
    return true;
  }

  /**
   * Add one workflow-level warning when a loop-back check could not be completed
   */
  private reportIncompleteLoopBackCheck(result: WorkflowValidationResult): void {
    if (this.loopBackIncompleteReported) return;
    this.loopBackIncompleteReported = true;
    result.warnings.push({
      type: 'warning',
      message: 'The workflow\'s loop structure is too large to check fully. Some SplitInBatches loop-back checks were skipped.'
    });
  }

  /**
   * Add AI-specific error recovery suggestions
   */
  private addErrorRecoverySuggestions(result: WorkflowValidationResult): void {
    // Categorize errors and provide specific recovery actions
    const errorTypes = {
      nodeType: result.errors.filter(e => e.message.includes('node type') || e.message.includes('Node type')),
      connection: result.errors.filter(e => e.message.includes('connection') || e.message.includes('Connection')),
      structure: result.errors.filter(e => e.message.includes('structure') || e.message.includes('nodes must be')),
      configuration: result.errors.filter(e => e.message.includes('property') || e.message.includes('field')),
      typeVersion: result.errors.filter(e => e.message.includes('typeVersion'))
    };

    // Add recovery suggestions based on error types
    if (errorTypes.nodeType.length > 0) {
      result.suggestions.unshift(
        '🔧 RECOVERY: Invalid node types detected. Use these patterns:',
        '   • For core nodes: "n8n-nodes-base.nodeName" (e.g., "n8n-nodes-base.webhook")',
        '   • For AI nodes: "@n8n/n8n-nodes-langchain.nodeName"',
        '   • Never use just the node name without package prefix'
      );
    }

    if (errorTypes.connection.length > 0) {
      result.suggestions.unshift(
        '🔧 RECOVERY: Connection errors detected. Fix with:',
        '   • Use node NAMES in connections, not IDs or types',
        '   • Structure: { "Source Node Name": { "main": [[{ "node": "Target Node Name", "type": "main", "index": 0 }]] } }',
        '   • Ensure all referenced nodes exist in the workflow'
      );
    }

    if (errorTypes.structure.length > 0) {
      result.suggestions.unshift(
        '🔧 RECOVERY: Workflow structure errors. Fix with:',
        '   • Ensure "nodes" is an array: "nodes": [...]',
        '   • Ensure "connections" is an object: "connections": {...}',
        '   • Add at least one node to create a valid workflow'
      );
    }

    if (errorTypes.configuration.length > 0) {
      result.suggestions.unshift(
        '🔧 RECOVERY: Node configuration errors. Fix with:',
        "   • Check required fields using validate_node with mode='minimal' first",
        '   • Use get_node to see what fields are needed',
        '   • Ensure operation-specific fields match the node\'s requirements'
      );
    }

    if (errorTypes.typeVersion.length > 0) {
      result.suggestions.unshift(
        '🔧 RECOVERY: TypeVersion errors. Fix with:',
        '   • Add "typeVersion": 1 (or latest version) to each node',
        '   • Use get_node to check the correct version for each node type'
      );
    }

    // Add general recovery workflow
    if (result.errors.length > 3) {
      result.suggestions.push(
        '📋 SUGGESTED WORKFLOW: Too many errors detected. Try this approach:',
        '   1. Fix structural issues first (nodes array, connections object)',
        '   2. Validate node types and fix invalid ones',
        '   3. Add required typeVersion to all nodes',
        '   4. Test connections step by step',
        "   5. Use validate_node with mode='minimal' on individual nodes to verify configuration"
      );
    }
  }
}
