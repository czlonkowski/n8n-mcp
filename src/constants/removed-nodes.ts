/**
 * Nodes n8n 3.0 removed, with the replacement n8n's v3.0 breaking-changes page recommends
 * (https://docs.n8n.io/changelog/v30-breaking-changes.md, "Removed nodes").
 *
 * The node database is built from the current n8n packages, so these types are no longer in it.
 * Without this table a workflow using one fails validation as an unknown type, with
 * similarity suggestions that guess at a replacement. Workflows that use them fail on n8n 3.x
 * (published ones do not activate), so validation reports them as errors with the documented
 * replacement. The replacements need reconfiguration, so autofix does not swap them.
 */

import { NodeTypeNormalizer } from '../utils/node-type-normalizer';

export const REMOVED_NODES_SINCE = '3.0.0';

export interface RemovedNode {
  /** Display name the node had. */
  displayName: string;
  /** What to use instead, in n8n's wording. */
  replacement: string;
}

/** Keyed by the database form of the type (`nodes-base.x`, `nodes-langchain.x`). */
export const REMOVED_NODES: Readonly<Record<string, RemovedNode>> = {
  'nodes-base.function': {
    displayName: 'Function',
    replacement: 'a Code node (n8n-nodes-base.code) in "Run Once for All Items" mode',
  },
  'nodes-base.functionItem': {
    displayName: 'Function Item',
    replacement: 'a Code node (n8n-nodes-base.code) in "Run Once for Each Item" mode',
  },
  'nodes-base.itemLists': {
    displayName: 'Item Lists',
    replacement:
      'the node for the operation: Split Out, Aggregate, Sort, Limit, Remove Duplicates or Summarize',
  },
  'nodes-base.cron': {
    displayName: 'Cron',
    replacement: 'the Schedule Trigger node (n8n-nodes-base.scheduleTrigger)',
  },
  'nodes-base.interval': {
    displayName: 'Interval',
    replacement: 'the Schedule Trigger node (n8n-nodes-base.scheduleTrigger)',
  },
  'nodes-base.htmlExtract': {
    displayName: 'HTML Extract',
    replacement: 'the HTML node (n8n-nodes-base.html), operation "Extract HTML Content"',
  },
  'nodes-base.iCal': {
    displayName: 'iCalendar',
    replacement: 'the Convert to File node (n8n-nodes-base.convertToFile), operation "Convert to ICS"',
  },
  'nodes-base.moveBinaryData': {
    displayName: 'Convert to/from binary data',
    replacement:
      'the Convert to File (n8n-nodes-base.convertToFile) or Extract from File (n8n-nodes-base.extractFromFile) node',
  },
  'nodes-base.readBinaryFile': {
    displayName: 'Read Binary File',
    replacement: 'the Read/Write Files from Disk node (n8n-nodes-base.readWriteFile)',
  },
  'nodes-base.readBinaryFiles': {
    displayName: 'Read Binary Files',
    replacement: 'the Read/Write Files from Disk node (n8n-nodes-base.readWriteFile)',
  },
  'nodes-base.writeBinaryFile': {
    displayName: 'Write Binary File',
    replacement: 'the Read/Write Files from Disk node (n8n-nodes-base.readWriteFile)',
  },
  'nodes-base.readPDF': {
    displayName: 'Read PDF',
    replacement: 'the Extract from File node (n8n-nodes-base.extractFromFile), operation "Extract From PDF"',
  },
  'nodes-base.workflowTrigger': {
    displayName: 'Workflow Trigger',
    replacement: 'the n8n Trigger node (n8n-nodes-base.n8nTrigger)',
  },
  'nodes-base.orbit': {
    displayName: 'Orbit',
    replacement: 'nothing: the Orbit service shut down',
  },
  'nodes-base.openAi': {
    displayName: 'OpenAI (legacy)',
    replacement: 'the OpenAI node in the AI section (@n8n/n8n-nodes-langchain.openAi)',
  },
  'nodes-base.aiTransform': {
    displayName: 'AI Transform',
    replacement:
      'a Code node (n8n-nodes-base.code). On a 2.x instance, Settings > Migration Report converts existing AI Transform nodes and keeps their generated JavaScript',
  },
  'nodes-langchain.openAiAssistant': {
    displayName: 'OpenAI Assistant',
    replacement: 'the OpenAI node (@n8n/n8n-nodes-langchain.openAi), resource "Assistant"',
  },
  'nodes-langchain.lmOpenAi': {
    displayName: 'OpenAI Model',
    replacement: 'the OpenAI Chat Model node (@n8n/n8n-nodes-langchain.lmChatOpenAi)',
  },
  'nodes-langchain.toolHttpRequest': {
    displayName: 'HTTP Request Tool (legacy)',
    replacement:
      'the HTTP Request node connected to the AI Agent\'s Tool input (n8n-nodes-base.httpRequestTool)',
  },
  'nodes-langchain.manualChatTrigger': {
    displayName: 'Manual Chat Trigger',
    replacement: 'the Chat Trigger node (@n8n/n8n-nodes-langchain.chatTrigger)',
  },
  'nodes-langchain.memoryChatRetriever': {
    displayName: 'Chat Messages Retriever',
    replacement:
      'the Chat Memory Manager node (@n8n/n8n-nodes-langchain.memoryManager), or loading previous sessions in the Chat Trigger node',
  },
  'nodes-langchain.documentBinaryInputLoader': {
    displayName: 'Binary Input Loader',
    replacement: 'the Default Data Loader node (@n8n/n8n-nodes-langchain.documentDefaultDataLoader)',
  },
  'nodes-langchain.documentJsonInputLoader': {
    displayName: 'JSON Input Loader',
    replacement: 'the Default Data Loader node (@n8n/n8n-nodes-langchain.documentDefaultDataLoader)',
  },
  'nodes-langchain.documentGithubLoader': {
    displayName: 'GitHub Document Loader',
    replacement:
      'the Default Data Loader node (@n8n/n8n-nodes-langchain.documentDefaultDataLoader), fed by the GitHub node',
  },
  'nodes-langchain.vectorStoreInMemoryInsert': {
    displayName: 'In Memory Vector Store Insert',
    replacement: 'the Simple Vector Store node (@n8n/n8n-nodes-langchain.vectorStoreInMemory), operation "Insert Documents"',
  },
  'nodes-langchain.vectorStoreInMemoryLoad': {
    displayName: 'In Memory Vector Store Load',
    replacement:
      'the Simple Vector Store node (@n8n/n8n-nodes-langchain.vectorStoreInMemory), operation "Get Many" or "Retrieve Documents"',
  },
  'nodes-langchain.vectorStorePineconeInsert': {
    displayName: 'Pinecone: Insert',
    replacement: 'the Pinecone Vector Store node (@n8n/n8n-nodes-langchain.vectorStorePinecone), operation "Insert Documents"',
  },
  'nodes-langchain.vectorStorePineconeLoad': {
    displayName: 'Pinecone: Load',
    replacement:
      'the Pinecone Vector Store node (@n8n/n8n-nodes-langchain.vectorStorePinecone), operation "Get Many" or "Retrieve Documents"',
  },
  'nodes-langchain.vectorStoreSupabaseInsert': {
    displayName: 'Supabase: Insert',
    replacement: 'the Supabase Vector Store node (@n8n/n8n-nodes-langchain.vectorStoreSupabase), operation "Insert Documents"',
  },
  'nodes-langchain.vectorStoreSupabaseLoad': {
    displayName: 'Supabase: Load',
    replacement:
      'the Supabase Vector Store node (@n8n/n8n-nodes-langchain.vectorStoreSupabase), operation "Get Many" or "Retrieve Documents"',
  },
  'nodes-langchain.vectorStoreZep': {
    displayName: 'Zep Vector Store',
    replacement: 'another vector store node; there is no direct replacement',
  },
  'nodes-langchain.vectorStoreZepInsert': {
    displayName: 'Zep Vector Store: Insert',
    replacement: 'another vector store node; there is no direct replacement',
  },
  'nodes-langchain.vectorStoreZepLoad': {
    displayName: 'Zep Vector Store: Load',
    replacement: 'another vector store node; there is no direct replacement',
  },
  'nodes-langchain.memoryZep': {
    displayName: 'Zep',
    replacement: 'another memory node; there is no direct replacement',
  },
  'nodes-langchain.memoryMotorhead': {
    displayName: 'Motorhead',
    replacement: 'another memory node; there is no direct replacement',
  },
  'nodes-langchain.code': {
    displayName: 'LangChain Code',
    replacement: 'nothing: there is no direct replacement',
  },
  'nodes-langchain.toolSerpApi': {
    displayName: 'SerpApi (Google Search)',
    replacement:
      'the HTTP Request node connected as a tool, calling the SerpApi REST API, or a verified community node',
  },
};

/**
 * The removal entry for a node type in any accepted form (`n8n-nodes-base.function`,
 * `nodes-base.function`, `@n8n/n8n-nodes-langchain.code`), or for the AI tool variant of a
 * removed node (`n8n-nodes-base.orbitTool`), or undefined.
 */
export function getRemovedNode(nodeType: string): RemovedNode | undefined {
  if (typeof nodeType !== 'string' || !nodeType) return undefined;
  const normalized = NodeTypeNormalizer.normalizeToFullForm(nodeType);
  const own = (key: string) =>
    Object.prototype.hasOwnProperty.call(REMOVED_NODES, key) ? REMOVED_NODES[key] : undefined;
  const direct = own(normalized);
  if (direct) return direct;
  if (normalized.endsWith('Tool')) {
    const base = own(normalized.slice(0, -4));
    if (base) return { ...base, displayName: `${base.displayName} Tool` };
  }
  return undefined;
}

/** One-sentence explanation used by validation and get_node. */
export function removedNodeMessage(nodeType: string, removed: RemovedNode): string {
  return (
    `"${nodeType}" (${removed.displayName}) was removed in n8n ${REMOVED_NODES_SINCE}; ` +
    `workflows that use it fail on n8n 3.x. Use ${removed.replacement} instead.`
  );
}
