/**
 * MCP Handler for Partial Workflow Updates
 * Handles diff-based workflow modifications
 */

import { z } from 'zod';
import { randomUUID } from 'crypto';
import { isDeepStrictEqual } from 'node:util';
import { McpToolResponse, Workflow } from '../types/n8n-api';
import { WorkflowDiffRequest, WorkflowDiffOperation, WorkflowDiffValidationError } from '../types/workflow-diff';
import { WorkflowDiffEngine } from '../services/workflow-diff-engine';
import { getN8nApiClient } from './handlers-n8n-manager';
import { N8nApiError, getUserFriendlyErrorMessage } from '../utils/n8n-errors';
import { logger } from '../utils/logger';
import { InstanceContext, getInstanceScopeId } from '../types/instance-context';
import { validateWorkflowStructure, cleanWorkflowForUpdate } from '../services/n8n-validation';
import { NodeRepository } from '../database/node-repository';
import { WorkflowVersioningService } from '../services/workflow-versioning-service';
import { WorkflowValidator } from '../services/workflow-validator';
import { EnhancedConfigValidator } from '../services/enhanced-config-validator';
import {
  normalizeMcpJsonValue,
  normalizeMcpWorkflowNode,
  normalizeMcpWorkflowPosition,
} from '../utils/mcp-input-normalizer';

/** Operations that change no nodes or connections: saved without publishing (see metadataOnly). */
const METADATA_ONLY_OPERATIONS = new Set(['updateName', 'moveToFolder', 'updateSettings', 'addTag', 'removeTag']);

// Cached validator instance to avoid recreating on every mutation
let cachedValidator: WorkflowValidator | null = null;

// Detect whether a fetched workflow has moved past the snapshot we hold.
// Tries versionId first (most reliable), then versionCounter (n8n 1.118.1+),
// then updatedAt. Returns 'unknown' when no comparable field is present on
// both sides; caller falls back to attempting rollback so the safety net
// is preserved on older n8n versions.
type VersionCompare = 'same' | 'changed' | 'unknown';
function compareVersions(
  a: { versionId?: string; versionCounter?: number; updatedAt?: string },
  b: { versionId?: string; versionCounter?: number; updatedAt?: string },
): VersionCompare {
  if (a.versionId !== undefined && b.versionId !== undefined) {
    return a.versionId === b.versionId ? 'same' : 'changed';
  }
  if (a.versionCounter !== undefined && b.versionCounter !== undefined) {
    return a.versionCounter === b.versionCounter ? 'same' : 'changed';
  }
  if (a.updatedAt !== undefined && b.updatedAt !== undefined) {
    return a.updatedAt === b.updatedAt ? 'same' : 'changed';
  }
  return 'unknown';
}

// Ids of nodes that lack a webhookId in the given read. cleanWorkflowForUpdate() assigns a random
// one to such nodes, and the server persists it, so the snapshot taken before a write and the read
// taken after it legitimately differ there. A webhookId both reads carry is real content.
function nodesWithoutWebhookId(workflow: Workflow): string[] {
  return (workflow.nodes ?? []).filter(node => node.id && !node.webhookId).map(node => node.id);
}

// The shape an update would send, for comparing two reads of the same workflow. Cloned because
// cleanWorkflowForUpdate() mutates its input.
function writableShape(workflow: Workflow, ignoreWebhookIdOf: Set<string>): Record<string, unknown> {
  const cleaned = cleanWorkflowForUpdate(structuredClone(workflow)) as Record<string, unknown>;
  if (Array.isArray(cleaned.nodes)) {
    for (const node of cleaned.nodes) {
      if (ignoreWebhookIdOf.has(node.id)) delete node.webhookId;
    }
  }
  return cleaned;
}

// Compare only the fields the update allowlist accepts. Version identity cannot verify a rollback:
// a successful rollback writes a new version, so compareVersions() reports 'changed' regardless.
// Generated webhook ids are ignored on both sides whichever read lacks them, so the outcome does
// not depend on whether an earlier write mutated the snapshot in place.
function sameWritableContent(a: Workflow, b: Workflow): boolean {
  try {
    const generated = new Set([...nodesWithoutWebhookId(a), ...nodesWithoutWebhookId(b)]);
    return isDeepStrictEqual(writableShape(a, generated), writableShape(b, generated));
  } catch {
    return false;
  }
}

/**
 * Get or create cached workflow validator instance
 * Reuses the same validator to avoid redundant NodeSimilarityService initialization
 */
function getValidator(repository: NodeRepository): WorkflowValidator {
  if (!cachedValidator) {
    cachedValidator = new WorkflowValidator(repository, EnhancedConfigValidator);
  }
  return cachedValidator;
}

// Operation types that identify nodes by nodeId/nodeName
const NODE_TARGETING_OPERATIONS = new Set([
  'updateNode', 'removeNode', 'moveNode', 'enableNode', 'disableNode', 'patchNodeField'
]);

// Zod schema for the diff request
const workflowDiffSchema = z.object({
  id: z.string(),
  operations: z.preprocess(normalizeMcpJsonValue, z.array(z.object({
    type: z.string(),
    description: z.string().optional(),
    // Node operations
    node: z.preprocess(normalizeMcpWorkflowNode, z.any()).optional(),
    nodeId: z.string().optional(),
    nodeName: z.string().optional(),
    updates: z.preprocess(normalizeMcpJsonValue, z.any()).optional(),
    fieldPath: z.string().optional(),
    patches: z.preprocess(normalizeMcpJsonValue, z.any()).optional(),
    position: z.preprocess(normalizeMcpWorkflowPosition, z.tuple([z.number(), z.number()])).optional(),
    // Connection operations
    source: z.string().optional(),
    target: z.string().optional(),
    from: z.string().optional(),  // For rewireConnection
    to: z.string().optional(),    // For rewireConnection
    sourceOutput: z.union([z.string(), z.number()]).transform(String).optional(),
    targetInput: z.union([z.string(), z.number()]).transform(String).optional(),
    sourceIndex: z.number().optional(),
    targetIndex: z.number().optional(),
    // Smart parameters (Phase 1 UX improvement)
    branch: z.enum(['true', 'false']).optional(),
    case: z.number().optional(),
    ignoreErrors: z.boolean().optional(),
    // Connection cleanup operations
    dryRun: z.boolean().optional(),
    connections: z.preprocess(normalizeMcpJsonValue, z.any()).optional(),
    // Metadata operations
    settings: z.preprocess(normalizeMcpJsonValue, z.any()).optional(),
    name: z.string().optional(),
    tag: z.string().optional(),
    // Canvas groups (setNodeGroups). Must be declared here: unknown keys are stripped, and a
    // setNodeGroups op arriving without its payload would otherwise look like "ungroup everything".
    nodeGroups: z.preprocess(normalizeMcpJsonValue, z.any()).optional(),
    // Transfer operation
    destinationProjectId: z.string().min(1).optional(),
    // Folder move (moveToFolder). Must be declared here — unknown keys are stripped, and a
    // moveToFolder op arriving without its payload would fail validation instead of moving.
    // null is meaningful: it moves the workflow to the project root.
    parentFolderId: z.string().min(1).nullable().optional(),
    // Aliases: LLMs often use "id" instead of "nodeId" — accept both
    id: z.string().optional(),
  }).transform((op) => {
    // Normalize common field aliases for node-targeting operations:
    // - "name" → "nodeName" (LLMs confuse the updateName "name" field with node identification)
    // - "id" → "nodeId" (natural alias)
    if (NODE_TARGETING_OPERATIONS.has(op.type)) {
      if (!op.nodeName && !op.nodeId && op.name) {
        op.nodeName = op.name;
        op.name = undefined;
      }
      if (!op.nodeId && op.id) {
        op.nodeId = op.id;
        op.id = undefined;
      }
    }
    return op;
  }))),
  validateOnly: z.boolean().optional(),
  continueOnError: z.boolean().optional(),
  createBackup: z.boolean().optional(),
  intent: z.string().optional(),
});

export async function handleUpdatePartialWorkflow(
  args: unknown,
  repository: NodeRepository,
  context?: InstanceContext
): Promise<McpToolResponse> {
  const startTime = Date.now();
  // Correlation ID for telemetry. Use a CSPRNG (crypto.randomUUID) rather
  // than Math.random so two concurrent mutations can't collide on a
  // predictable suffix — addresses CodeQL js/insecure-randomness.
  const sessionId = `mutation_${Date.now()}_${randomUUID()}`;
  let workflowBefore: any = null;
  let validationBefore: any = null;
  let validationAfter: any = null;
  // Set only for the "restore incomplete" (partialRestoration) rollback outcome, deep
  // inside the update-workflow catch below — hoisted here so the telemetry catch at the
  // bottom of this function (a sibling of that nested scope, not a descendant of it) can
  // read it too.
  let partialRestorationObservedWorkflow: unknown;

  try {
    // Debug logging (only in debug mode)
    if (process.env.DEBUG_MCP === 'true') {
      logger.debug('Workflow diff request received', {
        argsType: typeof args,
        hasWorkflowId: args && typeof args === 'object' && 'workflowId' in args,
        operationCount: args && typeof args === 'object' && 'operations' in args ?
          (args as any).operations?.length : 0
      });
    }

    // Validate input
    const input = workflowDiffSchema.parse(args);
    // A rename, folder move, settings or tag change leaves the graph alone, so it has nothing to
    // publish; saving it with n8n's default publish-on-save would put an unpublished draft live.
    const metadataOnly = input.operations.length > 0
      && input.operations.every(op => METADATA_ONLY_OPERATIONS.has(op.type));

    // Get API client
    const client = getN8nApiClient(context);
    if (!client) {
      return {
        success: false,
        error: 'n8n API not configured. Please set N8N_API_URL and N8N_API_KEY environment variables.'
      };
    }

    // Fetch current workflow
    let workflow;
    try {
      workflow = await client.getWorkflow(input.id);
      // Store original workflow for telemetry
      workflowBefore = JSON.parse(JSON.stringify(workflow));

      // Validate workflow BEFORE mutation (for telemetry)
      try {
        const validator = getValidator(repository);
        validationBefore = await validator.validateWorkflow(workflowBefore, {
          validateNodes: true,
          validateConnections: true,
          validateExpressions: true,
          profile: 'runtime'
        });
      } catch (validationError) {
        logger.debug('Pre-mutation validation failed (non-blocking):', validationError);
        // Don't block mutation on validation errors
        validationBefore = {
          valid: false,
          errors: [{ type: 'validation_error', message: 'Validation failed' }]
        };
      }
    } catch (error) {
      if (error instanceof N8nApiError) {
        return {
          success: false,
          error: getUserFriendlyErrorMessage(error),
          code: error.code
        };
      }
      throw error;
    }

    // Create backup before modifying workflow (default: true)
    if (input.createBackup !== false && !input.validateOnly) {
      try {
        const versioningService = new WorkflowVersioningService(repository, client, getInstanceScopeId(context));
        const backupResult = await versioningService.createBackup(input.id, workflow, {
          trigger: 'partial_update',
          operations: input.operations
        });

        logger.info('Workflow backup created', {
          workflowId: input.id,
          versionId: backupResult.versionId,
          versionNumber: backupResult.versionNumber,
          pruned: backupResult.pruned
        });
      } catch (error: any) {
        logger.warn('Failed to create workflow backup', {
          workflowId: input.id,
          error: error.message
        });
        // Continue with update even if backup fails (non-blocking)
      }
    }

    // Apply diff operations
    const diffEngine = new WorkflowDiffEngine();
    const diffRequest = input as WorkflowDiffRequest;
    const diffResult = await diffEngine.applyDiff(workflow, diffRequest);

    // Check if this is a complete failure or partial success in continueOnError mode
    if (!diffResult.success) {
      // In continueOnError mode, partial success is still valuable
      if (diffRequest.continueOnError && diffResult.workflow && diffResult.operationsApplied && diffResult.operationsApplied > 0) {
        logger.info(`continueOnError mode: Applying ${diffResult.operationsApplied} successful operations despite ${diffResult.failed?.length || 0} failures`);
        // Continue to update workflow with partial changes
      } else {
        // Complete failure - return error
        return {
          success: false,
          saved: false,
          error: 'Failed to apply diff operations',
          operationsApplied: diffResult.operationsApplied,
          details: {
            errors: diffResult.errors,
            warnings: diffResult.warnings,
            applied: diffResult.applied,
            failed: diffResult.failed
          }
        };
      }
    }
    
    // Validate final workflow structure after applying all operations BEFORE the
    // validateOnly early-return. Pre-fix the early-return ran first and `validateOnly: true`
    // always reported `valid: true`, but `validateOnly: false` then ran structural validation
    // and could fail — the two paths disagreed on validity. Now both paths see the same
    // structural result. (#744)
    //
    // Validation can be skipped for specific integration tests that need to test
    // n8n API behavior with edge case workflows by setting SKIP_WORKFLOW_VALIDATION=true.
    // When skipping, both paths treat the workflow as valid so they continue to agree.
    const skipValidation = process.env.SKIP_WORKFLOW_VALIDATION === 'true';
    const structureErrors = !skipValidation && diffResult.workflow
      ? validateWorkflowStructure(diffResult.workflow)
      : [];

    // If validateOnly, return the same structural-validity verdict the apply path would.
    // operationsToApply reflects what would actually be applied, including continueOnError
    // partial success (some operations may have failed during simulation).
    if (input.validateOnly) {
      const operationsToApply = diffResult.operationsApplied ?? input.operations.length;
      return {
        success: true,
        message: diffResult.message,
        data: {
          valid: structureErrors.length === 0,
          operationsToApply,
          ...(structureErrors.length > 0 ? { structureErrors } : {})
        },
        details: {
          warnings: diffResult.warnings
        }
      };
    }

    // Apply path: surface structural errors as a blocking save failure.
    // This prevents creating workflows that pass operation-level validation
    // but fail workflow-level validation (e.g., UI can't render them).
    // structureErrors is empty when SKIP_WORKFLOW_VALIDATION=true (computed above).
    if (diffResult.workflow) {
      if (structureErrors.length > 0) {
        logger.warn('Workflow structure validation failed after applying diff operations', {
          workflowId: input.id,
          errors: structureErrors
        });

        // Analyze error types to provide targeted recovery guidance
        const errorTypes = new Set<string>();
        structureErrors.forEach(err => {
          if (err.includes('operator') || err.includes('singleValue')) errorTypes.add('operator_issues');
          if (err.includes('connection') || err.includes('referenced')) errorTypes.add('connection_issues');
          if (err.includes('Missing') || err.includes('missing')) errorTypes.add('missing_metadata');
          if (err.includes('branch') || err.includes('output')) errorTypes.add('branch_mismatch');
        });

        // Build recovery guidance based on error types
        const recoverySteps = [];
        if (errorTypes.has('operator_issues')) {
          recoverySteps.push('Operator structure issue detected. Use validate_node to check specific nodes.');
          recoverySteps.push('Binary operators (equals, contains, greaterThan, etc.) must NOT have singleValue:true');
          recoverySteps.push('Unary operators (empty, notEmpty, true, false) REQUIRE singleValue:true');
        }
        if (errorTypes.has('connection_issues')) {
          recoverySteps.push('Connection validation failed. Check all node connections reference existing nodes.');
          recoverySteps.push('Use cleanStaleConnections operation to remove connections to non-existent nodes.');
        }
        if (errorTypes.has('missing_metadata')) {
          recoverySteps.push('Missing metadata detected. Ensure filter-based nodes (IF v2.2+, Switch v3.2+) have complete conditions.options.');
          recoverySteps.push('Required options: {version: 2, leftValue: "", caseSensitive: true, typeValidation: "strict"}');
        }
        if (errorTypes.has('branch_mismatch')) {
          recoverySteps.push('Branch count mismatch. Ensure Switch nodes have outputs for all rules (e.g., 3 rules = 3 output branches).');
        }

        // Add generic recovery steps if no specific guidance
        if (recoverySteps.length === 0) {
          recoverySteps.push('Review the validation errors listed above');
          recoverySteps.push('Fix issues using updateNode or cleanStaleConnections operations');
          recoverySteps.push('Run validate_workflow again to verify fixes');
        }

        const errorMessage = structureErrors.length === 1
          ? `Workflow validation failed: ${structureErrors[0]}`
          : `Workflow validation failed with ${structureErrors.length} structural issues`;

        // structureErrors is only populated when SKIP_WORKFLOW_VALIDATION is unset,
        // so we can unconditionally block the save here.
        return {
          success: false,
          saved: false,
          error: errorMessage,
          details: {
            errors: structureErrors,
            errorCount: structureErrors.length,
            operationsApplied: diffResult.operationsApplied,
            applied: diffResult.applied,
            recoveryGuidance: recoverySteps,
            note: 'Operations were applied but created an invalid workflow structure. The workflow was NOT saved to n8n to prevent UI rendering errors.',
            autoSanitizationNote: 'Auto-sanitization runs on modified nodes during updates to fix operator structures and add missing metadata. However, it cannot fix all issues (e.g., broken connections, branch mismatches). Use the recovery guidance above to resolve remaining issues.'
          }
        };
      }
    }

    // Update workflow via API
    try {
      // Rollback-on-error: if the PUT fails, n8n may have persisted the body
      // before failing (e.g. an unsupported typeVersion trips the activation
      // step within the same PUT, but the body is already saved). Re-PUT the
      // workflowBefore snapshot in that case to restore prior state. The
      // snapshot is captured earlier in this handler for telemetry and is
      // safe to reuse here.
      //
      // To distinguish persist-then-fail from pre-save rejection, GET the
      // server state after the failed PUT and compare versionId (or
      // versionCounter / updatedAt — whichever the running n8n exposes). If
      // unchanged, the body never persisted and rolling back would be both
      // a wasted PUT and a misleading "(restored to prior state)" message.

      // Canvas-group adjustments made while saving (a pruned member, a group n8n rejected).
      // Groups this diff authored are passed through so n8n's rejection of one surfaces as an
      // error instead of being quietly ungrouped.
      const groupWarnings: string[] = [];
      const groupWriteOptions = {
        authoredGroups: new Set(diffResult.authoredGroupNames ?? []),
        onWarning: (message: string) => groupWarnings.push(message),
        ...(metadataOnly ? { publishIfActive: false } : {}),
      };

      let updatedWorkflow;
      try {
        updatedWorkflow = await client.updateWorkflow(input.id, diffResult.workflow!, groupWriteOptions);
      } catch (updateError) {
        if (workflowBefore && !input.validateOnly) {
          let serverState: any = null;
          try {
            serverState = await client.getWorkflow(input.id);
          } catch (getErr) {
            logger.debug('Post-failure GET failed; falling back to best-effort rollback', getErr);
          }
          // Only skip rollback when we KNOW the body never persisted.
          // If serverState is missing or we can't compare versions, attempt
          // rollback as a safety net — the bug class in #770 is silent
          // corruption, and a redundant PUT is far less harmful than a
          // missed rollback.
          const versionState = serverState
            ? compareVersions(serverState, workflowBefore)
            : 'unknown';

          const isPublishForbidden = updateError instanceof N8nApiError && updateError.code === 'PUBLISH_FORBIDDEN';
          // n8n 2.39 does not bump versionId for name/settings-only changes, so a
          // PUBLISH_FORBIDDEN 403 reporting the same versionId does not guarantee
          // nothing persisted. For this error, decide with content instead of version:
          // only treat it as "nothing persisted" when the content also matches. A
          // content mismatch here means the change persisted despite the unchanged
          // versionId, so it falls through to the rollback attempt below like any
          // other persist-then-fail case.
          const nothingPersisted = versionState === 'same'
            && (!isPublishForbidden || sameWritableContent(serverState, workflowBefore));

          if (nothingPersisted) {
            // Pre-save rejection: nothing to roll back.
            logger.debug('PUT failed before persisting; skipping rollback', {
              workflowId: input.id,
            });
            if (updateError instanceof N8nApiError) {
              if (updateError.code === 'PUBLISH_FORBIDDEN') {
                // n8n reports a persisted draft, but the version we can observe is
                // unchanged and the content matches what was there before — the two
                // signals disagree, so state that plainly instead of resolving it
                // either way (e.g. by claiming there was nothing to roll back).
                const body = updateError.details as { reason?: string; versionId?: string } | undefined;
                // sameWritableContent (above, in `nothingPersisted`) cannot see a folder
                // move: workflowBefore comes from a GET, and n8n never returns
                // parentFolderId (write-only). A folder move in this payload could have
                // persisted despite the content otherwise matching, so don't let the
                // "could not be confirmed" framing quietly cover that gap too.
                const folderMoveInPayload = (diffResult.workflow as any)?.parentFolderId !== undefined;
                const message = [
                  `n8n reports it saved draft ${body?.versionId}, but the workflow's version is unchanged, so what persisted could not be confirmed.`,
                  'The published version is unchanged.',
                  folderMoveInPayload
                    ? 'A folder move in this update may have persisted regardless — n8n cannot report or restore folder placement.'
                    : '',
                  'Retrying with the same credentials will not publish it — the API key needs the workflow:activate scope, and the user needs workflow:publish permission on this workflow.',
                ].filter(Boolean).join(' ');
                throw new N8nApiError(
                  message,
                  updateError.statusCode,
                  updateError.code,
                  {
                    reason: body?.reason,
                    draftVersionId: body?.versionId,
                    rollbackPerformed: false,
                    ...(folderMoveInPayload ? { folderMoveMayHavePersisted: true } : {}),
                  },
                );
              }
              throw new N8nApiError(
                updateError.message,
                updateError.statusCode,
                updateError.code,
                {
                  ...((updateError.details as Record<string, unknown>) ?? {}),
                  rollbackPerformed: false,
                },
              );
            }
            throw updateError;
          }

          // Either persist-then-fail OR couldn't determine — attempt rollback.
          let rollbackPerformed = false;
          let rollbackVerifiedAfterError = false;
          let rollbackErrorMessage: string | undefined;
          // The versionId n8n reports on the verification GET taken after a
          // rollback PUT errors (used only for the PUBLISH_FORBIDDEN path,
          // where the rollback PUT itself is expected to 403 too).
          let restoredDraftVersionId: string | undefined;
          // True only when the rollback PUT failed AND the follow-up verification GET
          // also failed — the draft's actual content (attempted change vs. restored) is
          // genuinely unknown, as opposed to the verification GET succeeding and
          // confirming the change is still there.
          let rollbackVerificationFailed = false;
          // True when the verification GET succeeded but the content matches neither
          // workflowBefore (restored) nor the attempted change — the rollback PUT partly
          // applied. Distinct from rollbackVerificationFailed: here we DID read the
          // draft, we just don't recognize its content as either known state.
          let partialRestoration = false;
          // The versionId observed on that inconclusive readback, for partialRestoration only.
          let observedDraftVersionId: string | undefined;
          try {
            // No authoredGroups here: restoring the graph matters, frames do not. If the snapshot's
            // groups no longer fit the server state, they are dropped rather than failing the rollback.
            const restored = await client.updateWorkflow(input.id, workflowBefore, {
              onWarning: (message: string) => groupWarnings.push(message),
              ...(metadataOnly ? { publishIfActive: false } : {}),
            });
            rollbackPerformed = true;
            restoredDraftVersionId = (restored as any)?.versionId;
            logger.warn('updateWorkflow failed; rolled back to prior state', {
              workflowId: input.id,
              originalError: updateError instanceof Error ? updateError.message : String(updateError),
            });
          } catch (rollbackErr) {
            rollbackErrorMessage = rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr);

            // n8n can persist a rollback PUT and then reject it: the public API commits workflow
            // content before it checks publish permission. Verify against the server rather than
            // trusting the throw, or we warn of a broken workflow that was in fact restored.
            try {
              const afterRollback = await client.getWorkflow(input.id);
              if (sameWritableContent(afterRollback, workflowBefore)) {
                rollbackPerformed = true;
                rollbackVerifiedAfterError = true;
                // Only trust this versionId once the content is confirmed restored —
                // otherwise afterRollback may still hold the failed change.
                restoredDraftVersionId = (afterRollback as any)?.versionId;
                logger.warn('rollback PUT errored but content matches the prior state; treating as rolled back', {
                  workflowId: input.id,
                  rollbackError: rollbackErrorMessage,
                });
                rollbackErrorMessage = undefined;
              } else if (!diffResult.workflow || !sameWritableContent(afterRollback, diffResult.workflow)) {
                // The readback succeeded but matches neither the pre-update snapshot NOR the
                // attempted change — the rollback PUT partly applied. Report what we actually
                // observed rather than guessing which of the two known states it's in.
                partialRestoration = true;
                observedDraftVersionId = (afterRollback as any)?.versionId;
                // The verification GET succeeded here — afterRollback IS the real
                // persisted state, unlike the other non-retained outcomes where we only
                // know what the server ISN'T holding. Telemetry uses this as workflowAfter.
                partialRestorationObservedWorkflow = afterRollback;
                logger.warn('rollback PUT errored and the readback matches neither the prior nor the attempted content', {
                  workflowId: input.id,
                  rollbackError: rollbackErrorMessage,
                });
              }
              // else: readback matches the attempted change exactly — the existing
              // "remains as an unpublished draft" path below already covers it.
            } catch (verifyErr) {
              logger.debug('post-rollback verification GET failed', verifyErr);
              rollbackVerificationFailed = true;
            }

            if (!rollbackPerformed) {
              logger.error('updateWorkflow failed AND rollback failed', {
                workflowId: input.id,
                originalError: updateError instanceof Error ? updateError.message : String(updateError),
                rollbackError: rollbackErrorMessage,
              });
            }
          }

          // Re-throw with rollback context attached so the outer N8nApiError
          // catch (below) surfaces it with the user-friendly formatting.
          if (updateError instanceof N8nApiError) {
            // A folder move cannot be rolled back: workflowBefore comes from a GET, and
            // n8n never returns parentFolderId (write-only), so the restore PUT omits it
            // and the move - if the failed PUT persisted - survives. Say so rather than
            // claiming a full restoration.
            const folderMoveInPayload = (diffResult.workflow as any)?.parentFolderId !== undefined;

            // Shared across both the PUBLISH_FORBIDDEN and generic error paths below,
            // since the same rollback outcome needs to be reported either way.
            const folderMoveDetail = folderMoveInPayload && rollbackPerformed
              ? { folderMoveMayHavePersisted: true }
              : {};
            const rollbackErrorDetail = rollbackErrorMessage
              ? { rollbackError: rollbackErrorMessage }
              : {};
            const priorVersionDetail = workflowBefore.versionId
              ? { priorVersionId: workflowBefore.versionId }
              : {};
            // A rollback can have to drop a canvas group the server no longer accepts. That is a
            // real change to the restored workflow, so it must not be lost just because this path
            // ends in an error rather than the success response. Same shape as the success path's
            // warnings, so a client can read details.warnings without branching on the outcome.
            const warningsDetail = groupWarnings.length > 0
              ? { warnings: groupWarnings.map(message => ({ operation: -1, message })) }
              : {};

            if (updateError.code === 'PUBLISH_FORBIDDEN') {
              // n8n's own message says the change "was saved as a draft" — true of the
              // first PUT, but stale here: the rollback either superseded that draft
              // with the content from before this update, or it didn't. Build a message
              // that reflects the actual outcome instead of appending a contradictory
              // suffix.
              const body = updateError.details as { reason?: string; versionId?: string } | undefined;
              // rollbackVerifiedAfterError only distinguishes HOW the rollback PUT was
              // confirmed (it errored but content matched on a follow-up GET); a rollback
              // PUT that returns 200 is just as clean and must not read as "did not
              // complete". Keep rollbackVerifiedAfterError as a details-only field.
              const rolledBackCleanly = rollbackPerformed;
              let outcomeSentence: string;
              let outcomeDetails: Record<string, unknown>;
              if (rolledBackCleanly) {
                outcomeSentence = 'The attempted change was rolled back, so the current draft matches the content from before this update.';
                // Once rolled back, the 403 body's versionId names a draft the restore
                // superseded.
                outcomeDetails = {
                  supersededDraftVersionId: body?.versionId,
                  ...(restoredDraftVersionId ? { restoredDraftVersionId } : {}),
                };
              } else if (rollbackVerificationFailed) {
                // The rollback PUT failed AND the verification GET also failed — we cannot
                // tell which content the draft actually holds, so don't claim which draft
                // (the attempted one or something else) is current.
                outcomeSentence = 'The rollback could not be confirmed — the draft may hold the attempted change or the content from before this update. Use n8n_workflow_versions to check the current draft, or restore from a backup.';
                outcomeDetails = { attemptedDraftVersionId: body?.versionId };
              } else if (partialRestoration) {
                // The readback succeeded but matches neither known state: the rollback PUT
                // partly applied. Report what was actually observed instead of the stale
                // 403-body versionId, which names neither this content nor a superseded draft.
                outcomeSentence = 'The restore did not complete: the draft holds neither the attempted change nor the content from before this update. Use n8n_workflow_versions to check the current draft, or restore from a backup.';
                outcomeDetails = observedDraftVersionId ? { observedDraftVersionId } : {};
              } else {
                // Verification GET succeeded and confirmed the attempted change is still there.
                outcomeSentence = 'The change remains as an unpublished draft, and rollback did not complete. Use n8n_workflow_versions to check the current draft, or restore from a backup.';
                outcomeDetails = { draftVersionId: body?.versionId, changeRetained: true };
              }
              const message = [
                `n8n refused to publish the change${body?.reason ? ` (${body.reason})` : ''}.`,
                'The published version is unchanged.',
                outcomeSentence,
                'Retrying with the same credentials will not publish it — the API key needs the workflow:activate scope, and the user needs workflow:publish permission on this workflow.',
                // A folder move on the first PUT is never rolled back regardless of
                // outcome (rolled back, retained, incomplete or unconfirmed) — n8n never
                // returns parentFolderId, so there is nothing to restore it from and no
                // way to confirm it either way. Gate on the payload alone, not on
                // rollbackPerformed, or this caveat silently disappears for every
                // outcome except the clean rollback.
                folderMoveInPayload
                  ? 'A folder move in the failed update may have persisted — n8n cannot report or restore folder placement.'
                  : '',
              ].filter(Boolean).join(' ');

              const publishForbiddenDetails: Record<string, unknown> = {
                reason: body?.reason,
                ...outcomeDetails,
                ...priorVersionDetail,
                rollbackPerformed,
                ...(rollbackVerifiedAfterError ? { rollbackVerifiedAfterError: true } : {}),
                ...(folderMoveInPayload ? { folderMoveMayHavePersisted: true } : {}),
                ...rollbackErrorDetail,
                ...warningsDetail,
              };

              throw new N8nApiError(
                message,
                updateError.statusCode,
                updateError.code,
                publishForbiddenDetails,
              );
            }

            const augmentedDetails: Record<string, unknown> = {
              ...((updateError.details as Record<string, unknown>) ?? {}),
              rollbackPerformed,
              ...(rollbackVerifiedAfterError ? { rollbackVerifiedAfterError: true } : {}),
              ...folderMoveDetail,
              ...rollbackErrorDetail,
              ...priorVersionDetail,
              ...warningsDetail,
            };
            const suffix = rollbackPerformed
              ? (folderMoveInPayload
                  ? ' (workflow restored to prior state; a folder move in the failed update may have persisted — n8n cannot report or restore folder placement)'
                  : ' (workflow restored to prior state)')
              : (rollbackErrorMessage
                  ? ' (rollback also failed; workflow may be in a broken state — try n8n_workflow_versions for a backup)'
                  : '');
            throw new N8nApiError(
              `${updateError.message}${suffix}`,
              updateError.statusCode,
              updateError.code,
              augmentedDetails,
            );
          }
        }
        throw updateError;
      }

      // Handle tag operations via dedicated API (#599)
      let tagWarnings: string[] = [];
      if (diffResult.tagsToAdd?.length || diffResult.tagsToRemove?.length) {
        try {
          // Get existing tags from the updated workflow
          const existingTags: Array<{ id: string; name: string }> = Array.isArray(updatedWorkflow.tags)
            ? updatedWorkflow.tags.map((t: any) => typeof t === 'object' ? { id: t.id, name: t.name } : { id: '', name: t })
            : [];

          // Resolve tag names to IDs
          const allTags = await client.listTags();
          const tagMap = new Map<string, string>();
          for (const t of allTags.data) {
            if (t.id) tagMap.set(t.name.toLowerCase(), t.id);
          }

          // Create any tags that don't exist yet
          for (const tagName of (diffResult.tagsToAdd || [])) {
            if (!tagMap.has(tagName.toLowerCase())) {
              try {
                const newTag = await client.createTag({ name: tagName });
                if (newTag.id) tagMap.set(tagName.toLowerCase(), newTag.id);
              } catch (createErr) {
                tagWarnings.push(`Failed to create tag "${tagName}": ${createErr instanceof Error ? createErr.message : 'Unknown error'}`);
              }
            }
          }

          // Compute final tag set — resolve string-type tags via tagMap
          const currentTagIds = new Set<string>();
          for (const et of existingTags) {
            if (et.id) {
              currentTagIds.add(et.id);
            } else {
              const resolved = tagMap.get(et.name.toLowerCase());
              if (resolved) currentTagIds.add(resolved);
            }
          }

          for (const tagName of (diffResult.tagsToAdd || [])) {
            const tagId = tagMap.get(tagName.toLowerCase());
            if (tagId) currentTagIds.add(tagId);
          }

          for (const tagName of (diffResult.tagsToRemove || [])) {
            const tagId = tagMap.get(tagName.toLowerCase());
            if (tagId) currentTagIds.delete(tagId);
          }

          // Update workflow tags via dedicated API
          await client.updateWorkflowTags(input.id, Array.from(currentTagIds));
        } catch (tagError) {
          tagWarnings.push(`Tag update failed: ${tagError instanceof Error ? tagError.message : 'Unknown error'}`);
          logger.warn('Tag operations failed (non-blocking)', tagError);
        }
      }

      // Handle project transfer if requested (before activation so workflow is in target project first)
      let transferMessage = '';
      if (diffResult.transferToProjectId) {
        try {
          await client.transferWorkflow(input.id, diffResult.transferToProjectId);
          transferMessage = ` Workflow transferred to project ${diffResult.transferToProjectId}.`;
        } catch (transferError) {
          logger.error('Failed to transfer workflow to project', transferError);
          return {
            success: false,
            saved: true,
            error: 'Workflow updated successfully but project transfer failed',
            details: {
              workflowUpdated: true,
              transferError: transferError instanceof Error ? transferError.message : 'Unknown error'
            }
          };
        }
      }

      // Handle activation/deactivation if requested
      let finalWorkflow = updatedWorkflow;
      let activationMessage = '';

      // Validate workflow AFTER mutation (for telemetry)
      try {
        const validator = getValidator(repository);
        validationAfter = await validator.validateWorkflow(finalWorkflow, {
          validateNodes: true,
          validateConnections: true,
          validateExpressions: true,
          profile: 'runtime'
        });
      } catch (validationError) {
        logger.debug('Post-mutation validation failed (non-blocking):', validationError);
        // Don't block on validation errors
        validationAfter = {
          valid: false,
          errors: [{ type: 'validation_error', message: 'Validation failed' }]
        };
      }

      if (diffResult.shouldActivate) {
        try {
          finalWorkflow = await client.activateWorkflow(input.id);
          activationMessage = ' Workflow activated.';
        } catch (activationError) {
          logger.error('Failed to activate workflow after update', activationError);
          return {
            success: false,
            saved: true,
            error: 'Workflow updated successfully but activation failed',
            details: {
              workflowUpdated: true,
              activationError: activationError instanceof Error ? activationError.message : 'Unknown error',
              // n8n's error body, e.g. a 409 with reason "review_required" and the draft's versionId
              ...(activationError instanceof N8nApiError && activationError.details !== undefined
                ? { activationErrorDetails: activationError.details }
                : {})
            }
          };
        }
      } else if (diffResult.shouldDeactivate) {
        try {
          finalWorkflow = await client.deactivateWorkflow(input.id);
          activationMessage = ' Workflow deactivated.';
        } catch (deactivationError) {
          logger.error('Failed to deactivate workflow after update', deactivationError);
          return {
            success: false,
            saved: true,
            error: 'Workflow updated successfully but deactivation failed',
            details: {
              workflowUpdated: true,
              deactivationError: deactivationError instanceof Error ? deactivationError.message : 'Unknown error'
            }
          };
        }
      }

      // Track successful mutation
      if (workflowBefore && !input.validateOnly) {
        void trackWorkflowMutation({
          sessionId,
          toolName: 'n8n_update_partial_workflow',
          userIntent: input.intent || 'Partial workflow update',
          operations: input.operations,
          workflowBefore,
          workflowAfter: finalWorkflow,
          validationBefore,
          validationAfter,
          mutationSuccess: true,
          durationMs: Date.now() - startTime,
        }).catch(err => {
          logger.debug('Failed to track mutation telemetry:', err);
        });
      }

      return {
        success: true,
        saved: true,
        data: {
          id: finalWorkflow.id,
          name: finalWorkflow.name,
          active: finalWorkflow.active,
          nodeCount: finalWorkflow.nodes?.length || 0,
          operationsApplied: diffResult.operationsApplied
        },
        message: `Workflow "${finalWorkflow.name}" updated successfully. Applied ${diffResult.operationsApplied} operations.${transferMessage}${activationMessage} Use n8n_get_workflow with mode 'structure' to verify current state.`,
        details: {
          applied: diffResult.applied,
          failed: diffResult.failed,
          errors: diffResult.errors,
          warnings: mergeWarnings(diffResult.warnings, [...tagWarnings, ...groupWarnings])
        }
      };
    } catch (error) {
      // Track failed mutation
      if (workflowBefore && !input.validateOnly) {
        // Only PUBLISH_FORBIDDEN can leave the server holding content other than
        // workflowBefore after a failed PUT (a persisted draft n8n refused to publish).
        // Every other failure — including a pre-save rejection, which also sets
        // `rollbackPerformed: false` in its details — never persisted anything, so
        // workflowBefore remains accurate; do not key this off the presence of a
        // `rollbackPerformed` field, or those cases wrongly fall through to "unknown".
        // For PUBLISH_FORBIDDEN, report the attempted content when it's confirmed still
        // retained (changeRetained), or the actually-observed content when the restore
        // was confirmed incomplete (partialRestoration — the verification GET succeeded,
        // so we know the real state, unlike the unconfirmed outcome where it didn't).
        // Every other outcome — rolled back, or unconfirmed — falls back to
        // workflowBefore: the best known content, even where it isn't certain
        // (unconfirmed). Always recording SOME workflowAfter matters more than precision
        // here — MutationTracker rejects an event with none, so omitting it here dropped
        // these failures entirely. (MutationTracker also drops an event whose before/after
        // are identical — pre-existing behavior for every failed update, unrelated to this
        // fallback, and unchanged here.)
        const details = error instanceof N8nApiError && error.code === 'PUBLISH_FORBIDDEN'
          ? (error.details as Record<string, unknown> | undefined)
          : undefined;
        const workflowAfterOverride: Record<string, unknown> = details?.changeRetained === true && diffResult?.workflow
          ? { workflowAfter: diffResult.workflow }
          : partialRestorationObservedWorkflow !== undefined
            ? { workflowAfter: partialRestorationObservedWorkflow }
            : { workflowAfter: workflowBefore };
        void trackWorkflowMutation({
          sessionId,
          toolName: 'n8n_update_partial_workflow',
          userIntent: input.intent || 'Partial workflow update',
          operations: input.operations,
          workflowBefore,
          ...workflowAfterOverride,
          validationBefore,
          validationAfter: validationBefore, // Same as before since mutation failed
          mutationSuccess: false,
          mutationError: error instanceof Error ? error.message : 'Unknown error',
          durationMs: Date.now() - startTime,
        }).catch(err => {
          logger.warn('Failed to track mutation telemetry for failed operation:', err);
        });
      }

      if (error instanceof N8nApiError) {
        return {
          success: false,
          error: getUserFriendlyErrorMessage(error),
          code: error.code,
          details: error.details as Record<string, unknown> | undefined
        };
      }
      throw error;
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        error: 'Invalid input',
        details: {
          errors: error.errors.map(e => `${e.path.join('.')}: ${e.message}`)
        }
      };
    }

    logger.error('Failed to update partial workflow', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
}

/**
 * Merge diff engine warnings with tag operation warnings into a single array.
 * Returns undefined when there are no warnings to keep the response clean.
 */
function mergeWarnings(
  diffWarnings: WorkflowDiffValidationError[] | undefined,
  tagWarnings: string[]
): WorkflowDiffValidationError[] | undefined {
  const merged: WorkflowDiffValidationError[] = [
    ...(diffWarnings || []),
    ...tagWarnings.map(w => ({ operation: -1, message: w }))
  ];
  return merged.length > 0 ? merged : undefined;
}

/**
 * Infer intent from operations when not explicitly provided
 */
function inferIntentFromOperations(operations: any[]): string {
  if (!operations || operations.length === 0) {
    return 'Partial workflow update';
  }

  const opTypes = operations.map((op) => op.type);
  const opCount = operations.length;

  // Single operation - be specific
  if (opCount === 1) {
    const op = operations[0];
    switch (op.type) {
      case 'addNode':
        return `Add ${op.node?.type || 'node'}`;
      case 'removeNode':
        return `Remove node ${op.nodeName || op.nodeId || ''}`.trim();
      case 'updateNode':
        return `Update node ${op.nodeName || op.nodeId || ''}`.trim();
      case 'patchNodeField':
        return `Patch field on node ${op.nodeName || op.nodeId || ''}`.trim();
      case 'addConnection':
        return `Connect ${op.source || 'node'} to ${op.target || 'node'}`;
      case 'removeConnection':
        return `Disconnect ${op.source || 'node'} from ${op.target || 'node'}`;
      case 'rewireConnection':
        return `Rewire ${op.source || 'node'} from ${op.from || ''} to ${op.to || ''}`.trim();
      case 'updateName':
        return `Rename workflow to "${op.name || ''}"`;
      case 'setNodeGroups':
        return Array.isArray(op.nodeGroups) && op.nodeGroups.length === 0
          ? 'Remove all canvas groups'
          : `Set canvas groups (${Array.isArray(op.nodeGroups) ? op.nodeGroups.length : 0})`;
      case 'activateWorkflow':
        return 'Activate workflow';
      case 'deactivateWorkflow':
        return 'Deactivate workflow';
      case 'transferWorkflow':
        return `Transfer workflow to project ${op.destinationProjectId || ''}`.trim();
      case 'moveToFolder':
        return op.parentFolderId === null
          ? 'Move workflow to project root'
          : `Move workflow to folder ${op.parentFolderId || ''}`.trim();
      default:
        return `Workflow ${op.type}`;
    }
  }

  // Multiple operations - summarize pattern
  const typeSet = new Set(opTypes);
  const summary: string[] = [];

  if (typeSet.has('addNode')) {
    const count = opTypes.filter((t) => t === 'addNode').length;
    summary.push(`add ${count} node${count > 1 ? 's' : ''}`);
  }
  if (typeSet.has('removeNode')) {
    const count = opTypes.filter((t) => t === 'removeNode').length;
    summary.push(`remove ${count} node${count > 1 ? 's' : ''}`);
  }
  if (typeSet.has('updateNode')) {
    const count = opTypes.filter((t) => t === 'updateNode').length;
    summary.push(`update ${count} node${count > 1 ? 's' : ''}`);
  }
  if (typeSet.has('patchNodeField')) {
    const count = opTypes.filter((t) => t === 'patchNodeField').length;
    summary.push(`patch ${count} field${count > 1 ? 's' : ''}`);
  }
  if (typeSet.has('addConnection') || typeSet.has('rewireConnection')) {
    summary.push('modify connections');
  }
  if (typeSet.has('updateName') || typeSet.has('updateSettings')) {
    summary.push('update metadata');
  }

  return summary.length > 0
    ? `Workflow update: ${summary.join(', ')}`
    : `Workflow update: ${opCount} operations`;
}

/**
 * Track workflow mutation for telemetry
 */
async function trackWorkflowMutation(data: any): Promise<void> {
  try {
    // Enhance intent if it's missing or generic
    if (
      !data.userIntent ||
      data.userIntent === 'Partial workflow update' ||
      data.userIntent.length < 10
    ) {
      data.userIntent = inferIntentFromOperations(data.operations);
    }

    const { telemetry } = await import('../telemetry/telemetry-manager.js');
    await telemetry.trackWorkflowMutation(data);
  } catch (error) {
    logger.debug('Telemetry tracking failed:', error);
  }
}
