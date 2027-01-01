import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { N8NDocumentationMCPServer } from '../../../src/mcp/server';
import { EnhancedConfigValidator } from '../../../src/services/enhanced-config-validator';

/**
 * `validate_node` with mode "minimal" must name the same required fields as the full mode.
 * It did not apply the defaults of the node, so it missed a field that is visible because of
 * a default, and named a field that a default already fills.
 */
describe('validate_node minimal mode', () => {
  const properties = [
    {
      name: 'errorType',
      displayName: 'Error Type',
      type: 'options',
      options: [{ value: 'errorMessage' }, { value: 'errorObject' }],
      default: 'errorMessage',
      required: true,
    },
    {
      name: 'errorMessage',
      displayName: 'Error Message',
      type: 'string',
      default: '',
      required: true,
      displayOptions: { show: { errorType: ['errorMessage'] } },
    },
    {
      name: 'errorObject',
      displayName: 'Error Object',
      type: 'json',
      default: '',
      required: true,
      displayOptions: { show: { errorType: ['errorObject'] } },
    },
  ];
  let server: N8NDocumentationMCPServer;
  let previousDbPath: string | undefined;

  beforeEach(async () => {
    previousDbPath = process.env.NODE_DB_PATH;
    process.env.NODE_DB_PATH = ':memory:';
    server = new N8NDocumentationMCPServer();
    await (server as any).initialized;
    (server as any).dbHealthChecked = true; // the in-memory database has no nodes
    (server as any).repository = {
      getNode: () => ({
        nodeType: 'nodes-base.stopAndError',
        displayName: 'Stop and Error',
        version: '1',
        properties,
      }),
    };
  });

  afterEach(() => {
    if (previousDbPath === undefined) delete process.env.NODE_DB_PATH;
    else process.env.NODE_DB_PATH = previousDbPath;
  });

  it.each([
    [{}, ['Error Message']],
    [{ errorMessage: ' ' }, ['Error Message']],
    [{ errorMessage: 'Stop' }, []],
    [{ errorType: 'errorObject' }, ['Error Object']],
    [{ errorType: 'errorObject', errorObject: '{}' }, []],
  ])('names the missing fields of %j as the full mode does', async (config, missing) => {
    const minimal = await (server as any).validateNodeMinimal('nodes-base.stopAndError', config);
    const full = EnhancedConfigValidator.validateWithMode('nodes-base.stopAndError', config, properties);

    expect(minimal.missingRequiredFields).toEqual(missing);
    expect(minimal.valid).toBe(missing.length === 0);
    expect(full.errors.filter((error) => error.type === 'missing_required')).toHaveLength(missing.length);
  });
});
