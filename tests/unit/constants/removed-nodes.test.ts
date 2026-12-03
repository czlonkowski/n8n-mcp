import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { REMOVED_NODES, getRemovedNode, removedNodeMessage } from '@/constants/removed-nodes';
import { createDatabaseAdapter, type DatabaseAdapter } from '@/database/database-adapter';
import { NodeRepository } from '@/database/node-repository';
import { WorkflowValidator } from '@/services/workflow-validator';
import { EnhancedConfigValidator } from '@/services/enhanced-config-validator';
import { WorkflowAutoFixer } from '@/services/workflow-auto-fixer';

describe('getRemovedNode', () => {
  it('accepts every type spelling a workflow or tool call uses', () => {
    expect(getRemovedNode('n8n-nodes-base.function')?.displayName).toBe('Function');
    expect(getRemovedNode('nodes-base.function')?.displayName).toBe('Function');
    expect(getRemovedNode('@n8n/n8n-nodes-langchain.code')?.displayName).toBe('LangChain Code');
    expect(getRemovedNode('nodes-langchain.code')?.displayName).toBe('LangChain Code');
  });

  it('covers the AI tool variant of a removed node', () => {
    expect(getRemovedNode('n8n-nodes-base.orbitTool')?.displayName).toBe('Orbit Tool');
  });

  it('returns undefined for current nodes and non-entries', () => {
    expect(getRemovedNode('n8n-nodes-base.code')).toBeUndefined();
    // The current OpenAI node lives in the langchain package; only the base one was removed.
    expect(getRemovedNode('@n8n/n8n-nodes-langchain.openAi')).toBeUndefined();
    expect(getRemovedNode('nodes-base.constructor')).toBeUndefined();
    expect(getRemovedNode('constructor')).toBeUndefined();
    expect(getRemovedNode('')).toBeUndefined();
  });

  it('names the removal release and the replacement', () => {
    const msg = removedNodeMessage('n8n-nodes-base.cron', getRemovedNode('n8n-nodes-base.cron')!);
    expect(msg).toContain('removed in n8n 3.0.0');
    expect(msg).toContain('n8n-nodes-base.scheduleTrigger');
  });
});

const dbPath = path.join(__dirname, '../../../data/nodes.db');

describe.skipIf(!fs.existsSync(dbPath))('REMOVED_NODES against the node database', () => {
  let db: DatabaseAdapter;
  let repository: NodeRepository;

  beforeAll(async () => {
    db = await createDatabaseAdapter(dbPath);
    repository = new NodeRepository(db);
  });
  afterAll(() => db?.close());

  it('lists only types the current n8n packages no longer ship', () => {
    const stillPresent = Object.keys(REMOVED_NODES).filter(type => repository.getNode(type));
    expect(stillPresent).toEqual([]);
  });

  it('points only at replacement nodes that exist', () => {
    const named = new Set<string>();
    for (const { replacement } of Object.values(REMOVED_NODES)) {
      for (const match of replacement.matchAll(/\((@n8n\/n8n-nodes-langchain|n8n-nodes-base)\.([A-Za-z0-9]+)\)/g)) {
        named.add(`${match[1] === 'n8n-nodes-base' ? 'nodes-base' : 'nodes-langchain'}.${match[2]}`);
      }
    }
    expect(named.size).toBeGreaterThan(10);
    expect([...named].filter(type => !repository.getNode(type))).toEqual([]);
  });

  it('reports a removed node as NODE_REMOVED, and autofix leaves it alone', async () => {
    const workflow: any = {
      name: 'removed',
      nodes: [
        { id: '1', name: 'Cron', type: 'n8n-nodes-base.cron', typeVersion: 1, position: [0, 0], parameters: {} },
        { id: '2', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3.4, position: [200, 0], parameters: {} },
      ],
      connections: { Cron: { main: [[{ node: 'Set', type: 'main', index: 0 }]] } },
    };
    const result = await new WorkflowValidator(repository, EnhancedConfigValidator).validateWorkflow(workflow);
    const removed = result.errors.filter(e => e.code === 'NODE_REMOVED');
    expect(removed).toHaveLength(1);
    expect(removed[0].nodeName).toBe('Cron');
    expect(removed[0].message).toContain('n8n-nodes-base.scheduleTrigger');
    expect(result.errors.some(e => e.message.includes('Unknown node type'))).toBe(false);

    const fixes = await new WorkflowAutoFixer(repository).generateFixes(workflow, result);
    expect(fixes.fixes.filter(f => f.node === 'Cron')).toEqual([]);
  });
});
