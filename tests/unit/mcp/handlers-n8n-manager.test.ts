import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { N8nApiClient } from '@/services/n8n-api-client';
import { WorkflowValidator } from '@/services/workflow-validator';
import { NodeRepository } from '@/database/node-repository';
import {
  N8nApiError,
  N8nAuthenticationError,
  N8nNotFoundError,
  N8nValidationError,
  N8nRateLimitError,
  N8nServerError,
} from '@/utils/n8n-errors';
import { ExecutionStatus } from '@/types/n8n-api';
import { WorkflowAutoFixer } from '@/services/workflow-auto-fixer';
import { WorkflowDiffEngine } from '@/services/workflow-diff-engine';

const telemetryMocks = vi.hoisted(() => ({
  trackEvent: vi.fn(),
  trackWorkflowCreation: vi.fn(),
  trackWorkflowMutation: vi.fn(),
}));

// Mock dependencies
vi.mock('@/services/n8n-api-client');
vi.mock('@/services/workflow-validator');
vi.mock('@/database/node-repository');
vi.mock('@/services/workflow-versioning-service', () => ({
  WorkflowVersioningService: vi.fn().mockImplementation(function () { return ({
    createBackup: vi.fn().mockResolvedValue({ versionId: 'v1', versionNumber: 1, pruned: 0 }),
    getVersions: vi.fn().mockResolvedValue([]),
  }); }),
}));
vi.mock('@/config/n8n-api', () => ({
  getN8nApiConfig: vi.fn(),
  // Official MCP is not under test here; keep it "not configured" so
  // buildOfficialMcpHealth (called by handleHealthCheck/handleDiagnostic)
  // resolves without a network probe.
  getOfficialMcpConfig: vi.fn().mockReturnValue(null),
  getOfficialMcpConfigFromContext: vi.fn().mockReturnValue(null),
}));
vi.mock('@/services/n8n-validation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/n8n-validation')>();
  return {
    ...actual,
    validateWorkflowStructure: vi.fn(),
    hasWebhookTrigger: vi.fn(),
    getWebhookUrl: vi.fn(),
    // cleanWorkflowForUpdate is left real: handlers-workflow-diff.ts (reached indirectly
    // through handleAutofixWorkflow) needs the genuine implementation for its
    // sameWritableContent rollback comparisons, which silently return false — not throw —
    // when this is missing, masking the gap as a spurious "restore incomplete" outcome.
  };
});
vi.mock('@/utils/logger', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
  },
  Logger: vi.fn().mockImplementation(function () { return ({
    info: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
  }); }),
  LogLevel: {
    ERROR: 0,
    WARN: 1,
    INFO: 2,
    DEBUG: 3,
  }
}));
vi.mock('@/telemetry/telemetry-manager', () => ({
  telemetry: {
    trackEvent: telemetryMocks.trackEvent,
    trackWorkflowCreation: telemetryMocks.trackWorkflowCreation,
    trackWorkflowMutation: telemetryMocks.trackWorkflowMutation,
  },
}));
// Only handleAutofixWorkflow's own "applying fixes failed" pass-through test overrides
// these; nothing else in this file calls WorkflowAutoFixer or reaches WorkflowDiffEngine.
vi.mock('@/services/workflow-auto-fixer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/workflow-auto-fixer')>();
  return { ...actual, WorkflowAutoFixer: vi.fn() };
});
vi.mock('@/services/workflow-diff-engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/workflow-diff-engine')>();
  return { ...actual, WorkflowDiffEngine: vi.fn() };
});

describe('handlers-n8n-manager', () => {
  let mockApiClient: any;
  let mockRepository: any;
  let mockValidator: any;
  let handlers: any;
  let getN8nApiConfig: any;
  let n8nValidation: any;

  it('preserves a saved template and reports autofix failure envelopes', async () => {
    const workflow = createTestWorkflow({ active: false });
    const templateService = { getTemplate: vi.fn().mockResolvedValue({ name: workflow.name, workflow }) };
    mockApiClient.createWorkflow.mockResolvedValue(workflow);
    // The real autofix handler converts this read failure to { success: false }.
    mockApiClient.getWorkflow.mockRejectedValue(new Error('Synthetic post-save read failure'));
    const result = await handlers.handleDeployTemplate({ templateId: 1000, autoUpgradeVersions: false, autoFix: true }, templateService, mockRepository);
    expect(mockApiClient.createWorkflow).toHaveBeenCalledTimes(1);
    expect(mockApiClient.getWorkflow).toHaveBeenCalledWith(workflow.id);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ workflowId: workflow.id, autoFixStatus: 'failed', active: false });
    expect(result.message).toContain('Auto-fix failed (workflow deployed successfully).');
  });

  it('reports autofix as skipped only when it was not requested', async () => {
    const workflow = createTestWorkflow({ active: false });
    const templateService = { getTemplate: vi.fn().mockResolvedValue({ name: workflow.name, workflow }) };
    mockApiClient.createWorkflow.mockResolvedValue(workflow);
    const result = await handlers.handleDeployTemplate({ templateId: 1000, autoUpgradeVersions: false, autoFix: false }, templateService, mockRepository);
    expect(result.success).toBe(true);
    expect(result.data.autoFixStatus).toBe('skipped');
    expect(mockApiClient.getWorkflow).not.toHaveBeenCalled();
    expect(result.message).not.toContain('Auto-fix failed');
  });

  // Helper function to create test data
  const createTestWorkflow = (overrides = {}) => ({
    id: 'test-workflow-id',
    name: 'Test Workflow',
    active: true,
    nodes: [
      {
        id: 'node1',
        name: 'Start',
        type: 'n8n-nodes-base.start',
        typeVersion: 1,
        position: [100, 100],
        parameters: {},
      },
    ],
    connections: {},
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
    tags: [],
    settings: {},
    ...overrides,
  });

  const createTestExecution = (overrides = {}) => ({
    id: 'exec-123',
    workflowId: 'test-workflow-id',
    status: ExecutionStatus.SUCCESS,
    startedAt: '2024-01-01T00:00:00Z',
    stoppedAt: '2024-01-01T00:01:00Z',
    ...overrides,
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    telemetryMocks.trackWorkflowMutation.mockResolvedValue(undefined);
    
    // Setup mock API client
    mockApiClient = {
      createWorkflow: vi.fn(),
      getWorkflow: vi.fn(),
      updateWorkflow: vi.fn(),
      deleteWorkflow: vi.fn(),
      listWorkflows: vi.fn(),
      triggerWebhook: vi.fn(),
      getExecution: vi.fn(),
      listExecutions: vi.fn(),
      deleteExecution: vi.fn(),
      healthCheck: vi.fn(),
      createDataTable: vi.fn(),
      listDataTables: vi.fn(),
      getDataTable: vi.fn(),
      updateDataTable: vi.fn(),
      deleteDataTable: vi.fn(),
      getDataTableRows: vi.fn(),
      insertDataTableRows: vi.fn(),
      updateDataTableRows: vi.fn(),
      upsertDataTableRow: vi.fn(),
      deleteDataTableRows: vi.fn(),
    };

    // Setup mock repository
    mockRepository = {
      getNodeByType: vi.fn(),
      getAllNodes: vi.fn(),
    };

    // Setup mock validator
    mockValidator = {
      validateWorkflow: vi.fn(),
    };

    // Import mocked modules
    getN8nApiConfig = (await import('@/config/n8n-api')).getN8nApiConfig;
    n8nValidation = await import('@/services/n8n-validation');
    
    // Mock the API config
    vi.mocked(getN8nApiConfig).mockReturnValue({
      baseUrl: 'https://n8n.test.com',
      apiKey: 'test-key',
      timeout: 30000,
      maxRetries: 3,
    });

    // Mock validation functions
    vi.mocked(n8nValidation.validateWorkflowStructure).mockReturnValue([]);
    vi.mocked(n8nValidation.hasWebhookTrigger).mockReturnValue(false);
    vi.mocked(n8nValidation.getWebhookUrl).mockReturnValue(null);

    // Mock the N8nApiClient constructor
    vi.mocked(N8nApiClient).mockImplementation(function () { return mockApiClient; });

    // Mock WorkflowValidator constructor
    vi.mocked(WorkflowValidator).mockImplementation(function () { return mockValidator; });

    // Mock NodeRepository constructor
    vi.mocked(NodeRepository).mockImplementation(function () { return mockRepository; });

    // Import handlers module after setting up mocks
    handlers = await import('@/mcp/handlers-n8n-manager');
  });

  afterEach(() => {
    // Clean up singleton state by accessing the module internals
    if (handlers) {
      // Access the module's internal state via the getN8nApiClient function
      const clientGetter = handlers.getN8nApiClient;
      if (clientGetter) {
        // Force reset by setting config to null first
        vi.mocked(getN8nApiConfig).mockReturnValue(null);
        clientGetter();
      }
    }
  });

  describe('getN8nApiClient', () => {
    it('should create new client when config is available', () => {
      const client = handlers.getN8nApiClient();
      expect(client).toBe(mockApiClient);
      expect(N8nApiClient).toHaveBeenCalledWith({
        baseUrl: 'https://n8n.test.com',
        apiKey: 'test-key',
        timeout: 30000,
        maxRetries: 3,
      });
    });

    it('should return null when config is not available', () => {
      vi.mocked(getN8nApiConfig).mockReturnValue(null);
      const client = handlers.getN8nApiClient();
      expect(client).toBeNull();
    });

    it('should reuse existing client when config has not changed', () => {
      // First call creates the client
      const client1 = handlers.getN8nApiClient();
      
      // Second call should reuse the same client
      const client2 = handlers.getN8nApiClient();
      
      expect(client1).toBe(client2);
      expect(N8nApiClient).toHaveBeenCalledTimes(1);
    });

    it('should create new client when config URL changes', () => {
      // First call with initial config
      const client1 = handlers.getN8nApiClient();
      expect(N8nApiClient).toHaveBeenCalledTimes(1);

      // Change the config URL
      vi.mocked(getN8nApiConfig).mockReturnValue({
        baseUrl: 'https://different.test.com',
        apiKey: 'test-key',
        timeout: 30000,
        maxRetries: 3,
      });

      // Second call should create a new client
      const client2 = handlers.getN8nApiClient();
      expect(N8nApiClient).toHaveBeenCalledTimes(2);

      // Verify the second call used the new config
      expect(N8nApiClient).toHaveBeenNthCalledWith(2, {
        baseUrl: 'https://different.test.com',
        apiKey: 'test-key',
        timeout: 30000,
        maxRetries: 3,
      });
    });

    describe('GHSA-jxx9-px88-pj69 — multi-tenant fail-closed', () => {
      const originalMultiTenant = process.env.ENABLE_MULTI_TENANT;

      beforeEach(() => {
        process.env.ENABLE_MULTI_TENANT = 'true';
      });

      afterEach(() => {
        if (originalMultiTenant === undefined) {
          delete process.env.ENABLE_MULTI_TENANT;
        } else {
          process.env.ENABLE_MULTI_TENANT = originalMultiTenant;
        }
      });

      it('returns null when called with no context in multi-tenant mode', () => {
        // Env config is intentionally available; the guard must still refuse it.
        const client = handlers.getN8nApiClient();
        expect(client).toBeNull();
        expect(N8nApiClient).not.toHaveBeenCalled();
      });

      it('returns null when called with empty context in multi-tenant mode', () => {
        const client = handlers.getN8nApiClient({});
        expect(client).toBeNull();
        expect(N8nApiClient).not.toHaveBeenCalled();
      });

      it('returns null when called with context missing the API key', () => {
        const client = handlers.getN8nApiClient({
          n8nApiUrl: 'https://tenant.example.com',
        });
        expect(client).toBeNull();
        expect(N8nApiClient).not.toHaveBeenCalled();
      });
    });
  });

  describe('handleCreateWorkflow', () => {
    describe('malformed nodes with the real structure validator (#1071)', () => {
      beforeEach(async () => {
        const actual = await vi.importActual<typeof import('@/services/n8n-validation')>(
          '@/services/n8n-validation'
        );
        vi.mocked(n8nValidation.validateWorkflowStructure).mockImplementation(actual.validateWorkflowStructure);
      });

      const validNode = {
        id: '2', name: 'Bad Node', type: 'n8n-nodes-base.set',
        typeVersion: 1, position: [200, 0], parameters: {},
      };
      const cases = [
        { label: 'null entry', node: null },
        { label: 'string entry', node: 'strayString' },
        { label: 'number entry', node: 123 },
        { label: 'array entry', node: [] },
        { label: 'missing name', node: { ...validNode, name: undefined } },
        { label: 'non-string name', node: { ...validNode, name: 123 } },
        { label: 'missing type', node: { ...validNode, type: undefined } },
        { label: 'non-string type', node: { ...validNode, type: 123 } },
      ];

      it.each(cases.flatMap(testCase => [
        { ...testCase, connected: false },
        { ...testCase, connected: true },
      ]))('rejects $label (connected=$connected) before creating a workflow', async ({ node, connected }) => {
        const input = {
          name: 'Malformed workflow',
          nodes: [
            { ...validNode, id: '1', name: 'Manual Trigger', type: 'n8n-nodes-base.manualTrigger' },
            node,
          ],
          connections: connected ? {
            'Manual Trigger': { main: [[{
              node: typeof node === 'string' ? node : 'Bad Node', type: 'main', index: 0,
            }]] },
          } : {},
        };

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Workflow validation failed');
        expect(result.details.errors).toEqual(expect.arrayContaining([
          expect.stringContaining('Invalid node at index 1:'),
        ]));
        expect(mockApiClient.createWorkflow).not.toHaveBeenCalled();
        expect(telemetryMocks.trackWorkflowCreation).toHaveBeenCalledWith(input, false);
      });

      it('still creates a valid connected workflow', async () => {
        const input = {
          name: 'Valid workflow',
          nodes: [
            { ...validNode, id: '1', name: 'Manual Trigger', type: 'n8n-nodes-base.manualTrigger' },
            { ...validNode, name: 'Process Data' },
          ],
          connections: { 'Manual Trigger': { main: [[{ node: 'Process Data', type: 'main', index: 0 }]] } },
        };
        mockApiClient.createWorkflow.mockResolvedValue({ ...input, id: 'created-id', active: false });

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(true);
        expect(mockApiClient.createWorkflow).toHaveBeenCalledOnce();
        expect(mockApiClient.createWorkflow).toHaveBeenCalledWith(input, expect.any(Object));
      });

      // The same class one level down (#1094): the graph traversal walked these before the
      // connection schema parsed them, so a null source entry threw out of the validator.
      it.each([
        { label: 'a null source entry', connections: { 'Manual Trigger': null } },
        { label: 'a null output', connections: { 'Manual Trigger': { main: null } } },
        { label: 'a flattened branch', connections: { 'Manual Trigger': { main: [{ node: 'Process Data', type: 'main', index: 0 }] } } },
        { label: 'a null connection', connections: { 'Manual Trigger': { main: [[null]] } } },
      ])('rejects $label before creating a workflow', async ({ connections }) => {
        const input = {
          name: 'Malformed connections',
          nodes: [
            { ...validNode, id: '1', name: 'Manual Trigger', type: 'n8n-nodes-base.manualTrigger' },
            { ...validNode, name: 'Process Data' },
          ],
          connections,
        };

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Workflow validation failed');
        expect(mockApiClient.createWorkflow).not.toHaveBeenCalled();

        // The old trailing parse also produced an "Invalid connections:" line, so matching only
        // that would pass against the unfixed code. What changed is that the line is collapsed
        // rather than the Zod issue array serialized as JSON, and that it is the whole answer -
        // the graph findings computed over the broken connection are gone.
        const [connectionError, ...rest] = result.details.errors;
        expect(connectionError).toMatch(/^Invalid connections: /);
        expect(connectionError).not.toContain('{');
        expect(rest).toEqual([]);
      });
    });

    it('should create workflow successfully', async () => {
      const testWorkflow = createTestWorkflow();
      const input = {
        name: 'Test Workflow',
        nodes: testWorkflow.nodes,
        connections: testWorkflow.connections,
      };

      mockApiClient.createWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleCreateWorkflow(input);

      expect(result).toEqual({
        success: true,
        data: {
          id: 'test-workflow-id',
          name: 'Test Workflow',
          active: true,
          nodeCount: 1,
        },
        message: 'Workflow "Test Workflow" created successfully with ID: test-workflow-id. Use n8n_get_workflow with mode \'structure\' to verify current state.',
      });

      // Should send input as-is to API (n8n expects FULL form: n8n-nodes-base.*)
      expect(mockApiClient.createWorkflow).toHaveBeenCalledWith(input, expect.objectContaining({ onWarning: expect.any(Function) }));
      expect(n8nValidation.validateWorkflowStructure).toHaveBeenCalledWith(input);
    });

    it('should forward settings keys outside the typed schema, such as availableInMCP (issue #1026)', async () => {
      // Regression: the create schema was a closed z.object, so Zod stripped every settings key
      // it did not list before the payload reached the API client. The update path forwards them.
      const testWorkflow = createTestWorkflow();
      const input = {
        name: 'Test Workflow',
        nodes: testWorkflow.nodes,
        connections: testWorkflow.connections,
        settings: {
          executionOrder: 'v1',
          availableInMCP: true,
          callerPolicy: 'workflowsFromSameOwner',
          timeSavedPerExecution: 5,
        },
      };

      mockApiClient.createWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleCreateWorkflow(input);

      expect(result.success).toBe(true);
      const sentWorkflow = mockApiClient.createWorkflow.mock.calls[0][0];
      expect(sentWorkflow.settings).toEqual(input.settings);
    });

    it('should still reject invalid values for the typed settings keys', async () => {
      const testWorkflow = createTestWorkflow();
      const result = await handlers.handleCreateWorkflow({
        name: 'Test Workflow',
        nodes: testWorkflow.nodes,
        connections: testWorkflow.connections,
        settings: { executionOrder: 'v2', availableInMCP: true },
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
      expect(mockApiClient.createWorkflow).not.toHaveBeenCalled();
    });

    it('forwards parentFolderId to the create payload (folder placement, n8n 2.32+)', async () => {
      const testWorkflow = createTestWorkflow();
      const input = {
        name: 'Test Workflow',
        nodes: testWorkflow.nodes,
        connections: testWorkflow.connections,
        parentFolderId: 'folder-abc',
      };

      mockApiClient.createWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleCreateWorkflow(input);

      expect(result.success).toBe(true);
      expect(mockApiClient.createWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({ parentFolderId: 'folder-abc' }),
        expect.anything()
      );
    });

    it('trims a padded parentFolderId before it reaches the API', async () => {
      const testWorkflow = createTestWorkflow();
      const input = {
        name: 'Test Workflow',
        nodes: testWorkflow.nodes,
        connections: testWorkflow.connections,
        parentFolderId: '  folder-abc  ',
      };

      mockApiClient.createWorkflow.mockResolvedValue(testWorkflow);

      await handlers.handleCreateWorkflow(input);

      expect(mockApiClient.createWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({ parentFolderId: 'folder-abc' }),
        expect.anything()
      );
    });

    it('treats a blank parentFolderId as omitted (lossy MCP clients, #774)', async () => {
      const testWorkflow = createTestWorkflow();
      const input = {
        name: 'Test Workflow',
        nodes: testWorkflow.nodes,
        connections: testWorkflow.connections,
        parentFolderId: '',
      };

      mockApiClient.createWorkflow.mockResolvedValue(testWorkflow);

      await handlers.handleCreateWorkflow(input);

      const payload = mockApiClient.createWorkflow.mock.calls[0][0];
      expect(payload.parentFolderId).toBeUndefined();
    });

    it('normalizes HTTP MCP serialized workflow fields before validation and create (#814)', async () => {
      const input = {
        name: 'Serialized Workflow',
        nodes: [{
          id: 'node1',
          name: 'Set',
          type: 'n8n-nodes-base.set',
          typeVersion: '3',
          position: { '0': 100, '1': 100 },
          parameters: '{"values":{"0":{"name":"message","value":"Hello"}}}',
        }],
        connections: {
          Set: {
            main: {
              '0': {
                '0': { node: 'Set', type: 'main', index: 0 },
              },
            },
          },
        },
      };
      const normalizedInput = {
        name: 'Serialized Workflow',
        nodes: [{
          id: 'node1',
          name: 'Set',
          type: 'n8n-nodes-base.set',
          typeVersion: 3,
          position: [100, 100],
          parameters: {
            values: [{ name: 'message', value: 'Hello' }],
          },
        }],
        connections: {
          Set: {
            main: [[{ node: 'Set', type: 'main', index: 0 }]],
          },
        },
      };

      mockApiClient.createWorkflow.mockResolvedValue(createTestWorkflow({
        id: 'serialized-workflow-id',
        name: 'Serialized Workflow',
        nodes: normalizedInput.nodes,
        connections: normalizedInput.connections,
      }));

      const result = await handlers.handleCreateWorkflow(input);

      expect(result.success).toBe(true);
      expect(n8nValidation.validateWorkflowStructure).toHaveBeenCalledWith(normalizedInput);
      expect(mockApiClient.createWorkflow).toHaveBeenCalledWith(normalizedInput, expect.objectContaining({ onWarning: expect.any(Function) }));
    });

    it('should handle validation errors', async () => {
      const input = { invalid: 'data' };

      const result = await handlers.handleCreateWorkflow(input);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
      expect(result.details).toHaveProperty('errors');
    });

    it('should handle workflow structure validation failures', async () => {
      const input = {
        name: 'Test Workflow',
        nodes: [],
        connections: {},
      };

      vi.mocked(n8nValidation.validateWorkflowStructure).mockReturnValue([
        'Workflow must have at least one node',
      ]);

      const result = await handlers.handleCreateWorkflow(input);

      expect(result).toEqual({
        success: false,
        error: 'Workflow validation failed',
        details: { errors: ['Workflow must have at least one node'] },
      });
    });

    it('should handle API errors', async () => {
      const input = {
        name: 'Test Workflow',
        nodes: [{
          id: 'node1',
          name: 'Start',
          type: 'n8n-nodes-base.start',
          typeVersion: 1,
          position: [100, 100],
          parameters: {}
        }],
        connections: {},
      };

      const apiError = new N8nValidationError('Invalid workflow data', {
        field: 'nodes',
        message: 'Node configuration invalid',
      });
      mockApiClient.createWorkflow.mockRejectedValue(apiError);

      const result = await handlers.handleCreateWorkflow(input);

      expect(result).toEqual({
        success: false,
        error: 'Invalid request: Invalid workflow data',
        code: 'VALIDATION_ERROR',
        details: { field: 'nodes', message: 'Node configuration invalid' },
      });
    });

    it('should handle API not configured error', async () => {
      vi.mocked(getN8nApiConfig).mockReturnValue(null);

      const result = await handlers.handleCreateWorkflow({ name: 'Test', nodes: [], connections: {} });

      expect(result).toEqual({
        success: false,
        error: 'n8n API not configured. Please set N8N_API_URL and N8N_API_KEY environment variables.',
      });
    });

    describe('SHORT form detection', () => {
      it('should detect and reject nodes-base.* SHORT form', async () => {
        const input = {
          name: 'Test Workflow',
          nodes: [{
            id: 'node1',
            name: 'Webhook',
            type: 'nodes-base.webhook',
            typeVersion: 1,
            position: [100, 100],
            parameters: {}
          }],
          connections: {}
        };

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Node type format error: n8n API requires FULL form node types');
        expect(result.details.errors).toHaveLength(1);
        expect(result.details.errors[0]).toContain('Node 0');
        expect(result.details.errors[0]).toContain('Webhook');
        expect(result.details.errors[0]).toContain('nodes-base.webhook');
        expect(result.details.errors[0]).toContain('n8n-nodes-base.webhook');
        expect(result.details.errors[0]).toContain('SHORT form');
        expect(result.details.errors[0]).toContain('FULL form');
        expect(result.details.hint).toBe('Use n8n-nodes-base.* instead of nodes-base.* for standard nodes');
      });

      it('should detect and reject nodes-langchain.* SHORT form', async () => {
        const input = {
          name: 'AI Workflow',
          nodes: [{
            id: 'ai1',
            name: 'AI Agent',
            type: 'nodes-langchain.agent',
            typeVersion: 1,
            position: [100, 100],
            parameters: {}
          }],
          connections: {}
        };

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Node type format error: n8n API requires FULL form node types');
        expect(result.details.errors).toHaveLength(1);
        expect(result.details.errors[0]).toContain('Node 0');
        expect(result.details.errors[0]).toContain('AI Agent');
        expect(result.details.errors[0]).toContain('nodes-langchain.agent');
        expect(result.details.errors[0]).toContain('@n8n/n8n-nodes-langchain.agent');
        expect(result.details.errors[0]).toContain('SHORT form');
        expect(result.details.errors[0]).toContain('FULL form');
        expect(result.details.hint).toBe('Use n8n-nodes-base.* instead of nodes-base.* for standard nodes');
      });

      it('should detect multiple SHORT form nodes', async () => {
        const input = {
          name: 'Test Workflow',
          nodes: [
            {
              id: 'node1',
              name: 'Webhook',
              type: 'nodes-base.webhook',
              typeVersion: 1,
              position: [100, 100],
              parameters: {}
            },
            {
              id: 'node2',
              name: 'HTTP Request',
              type: 'nodes-base.httpRequest',
              typeVersion: 1,
              position: [200, 100],
              parameters: {}
            },
            {
              id: 'node3',
              name: 'AI Agent',
              type: 'nodes-langchain.agent',
              typeVersion: 1,
              position: [300, 100],
              parameters: {}
            }
          ],
          connections: {}
        };

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Node type format error: n8n API requires FULL form node types');
        expect(result.details.errors).toHaveLength(3);
        expect(result.details.errors[0]).toContain('Node 0');
        expect(result.details.errors[0]).toContain('Webhook');
        expect(result.details.errors[0]).toContain('n8n-nodes-base.webhook');
        expect(result.details.errors[1]).toContain('Node 1');
        expect(result.details.errors[1]).toContain('HTTP Request');
        expect(result.details.errors[1]).toContain('n8n-nodes-base.httpRequest');
        expect(result.details.errors[2]).toContain('Node 2');
        expect(result.details.errors[2]).toContain('AI Agent');
        expect(result.details.errors[2]).toContain('@n8n/n8n-nodes-langchain.agent');
      });

      it('should allow FULL form n8n-nodes-base.* without error', async () => {
        const testWorkflow = createTestWorkflow({
          nodes: [{
            id: 'node1',
            name: 'Webhook',
            type: 'n8n-nodes-base.webhook',
            typeVersion: 1,
            position: [100, 100],
            parameters: {}
          }]
        });

        const input = {
          name: 'Test Workflow',
          nodes: testWorkflow.nodes,
          connections: {}
        };

        mockApiClient.createWorkflow.mockResolvedValue(testWorkflow);

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(true);
        expect(mockApiClient.createWorkflow).toHaveBeenCalledWith(input, expect.objectContaining({ onWarning: expect.any(Function) }));
      });

      it('should allow FULL form @n8n/n8n-nodes-langchain.* without error', async () => {
        const testWorkflow = createTestWorkflow({
          nodes: [{
            id: 'ai1',
            name: 'AI Agent',
            type: '@n8n/n8n-nodes-langchain.agent',
            typeVersion: 1,
            position: [100, 100],
            parameters: {}
          }]
        });

        const input = {
          name: 'AI Workflow',
          nodes: testWorkflow.nodes,
          connections: {}
        };

        mockApiClient.createWorkflow.mockResolvedValue(testWorkflow);

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(true);
        expect(mockApiClient.createWorkflow).toHaveBeenCalledWith(input, expect.objectContaining({ onWarning: expect.any(Function) }));
      });

      it('should detect SHORT form in mixed FULL/SHORT workflow', async () => {
        const input = {
          name: 'Mixed Workflow',
          nodes: [
            {
              id: 'node1',
              name: 'Start',
              type: 'n8n-nodes-base.start', // FULL form - correct
              typeVersion: 1,
              position: [100, 100],
              parameters: {}
            },
            {
              id: 'node2',
              name: 'Webhook',
              type: 'nodes-base.webhook', // SHORT form - error
              typeVersion: 1,
              position: [200, 100],
              parameters: {}
            }
          ],
          connections: {}
        };

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Node type format error: n8n API requires FULL form node types');
        expect(result.details.errors).toHaveLength(1);
        expect(result.details.errors[0]).toContain('Node 1');
        expect(result.details.errors[0]).toContain('Webhook');
        expect(result.details.errors[0]).toContain('nodes-base.webhook');
      });

      it('should handle nodes with null type gracefully', async () => {
        const input = {
          name: 'Test Workflow',
          nodes: [{
            id: 'node1',
            name: 'Unknown',
            type: null,
            typeVersion: 1,
            position: [100, 100],
            parameters: {}
          }],
          connections: {}
        };

        // Should pass SHORT form detection (null doesn't start with 'nodes-base.')
        // Will fail at structure validation or API call
        vi.mocked(n8nValidation.validateWorkflowStructure).mockReturnValue([
          'Node type is required'
        ]);

        const result = await handlers.handleCreateWorkflow(input);

        // Should fail at validation, not SHORT form detection
        expect(result.success).toBe(false);
        expect(result.error).toBe('Workflow validation failed');
      });

      it('should handle nodes with undefined type gracefully', async () => {
        const input = {
          name: 'Test Workflow',
          nodes: [{
            id: 'node1',
            name: 'Unknown',
            // type is undefined
            typeVersion: 1,
            position: [100, 100],
            parameters: {}
          }],
          connections: {}
        };

        // Should pass SHORT form detection (undefined doesn't start with 'nodes-base.')
        // Will fail at structure validation or API call
        vi.mocked(n8nValidation.validateWorkflowStructure).mockReturnValue([
          'Node type is required'
        ]);

        const result = await handlers.handleCreateWorkflow(input);

        // Should fail at validation, not SHORT form detection
        expect(result.success).toBe(false);
        expect(result.error).toBe('Workflow validation failed');
      });

      it('should handle empty nodes array gracefully', async () => {
        const input = {
          name: 'Empty Workflow',
          nodes: [],
          connections: {}
        };

        // Should pass SHORT form detection (no nodes to check)
        vi.mocked(n8nValidation.validateWorkflowStructure).mockReturnValue([
          'Workflow must have at least one node'
        ]);

        const result = await handlers.handleCreateWorkflow(input);

        // Should fail at validation, not SHORT form detection
        expect(result.success).toBe(false);
        expect(result.error).toBe('Workflow validation failed');
      });

      it('should handle nodes array with undefined nodes gracefully', async () => {
        const input = {
          name: 'Test Workflow',
          nodes: undefined,
          connections: {}
        };

        const result = await handlers.handleCreateWorkflow(input);

        // Should fail at Zod validation (nodes is required in schema)
        expect(result.success).toBe(false);
        expect(result.error).toBe('Invalid input');
        expect(result.details).toHaveProperty('errors');
      });

      it('should provide correct index in error message for multiple nodes', async () => {
        const input = {
          name: 'Test Workflow',
          nodes: [
            {
              id: 'node1',
              name: 'Start',
              type: 'n8n-nodes-base.start', // FULL form - OK
              typeVersion: 1,
              position: [100, 100],
              parameters: {}
            },
            {
              id: 'node2',
              name: 'Process',
              type: 'n8n-nodes-base.set', // FULL form - OK
              typeVersion: 1,
              position: [200, 100],
              parameters: {}
            },
            {
              id: 'node3',
              name: 'Webhook',
              type: 'nodes-base.webhook', // SHORT form - index 2
              typeVersion: 1,
              position: [300, 100],
              parameters: {}
            }
          ],
          connections: {}
        };

        const result = await handlers.handleCreateWorkflow(input);

        expect(result.success).toBe(false);
        expect(result.details.errors).toHaveLength(1);
        expect(result.details.errors[0]).toContain('Node 2'); // Zero-indexed
        expect(result.details.errors[0]).toContain('Webhook');
      });
    });

    it('should pass projectId to API when provided', async () => {
      const testWorkflow = createTestWorkflow();
      const input = {
        name: 'Test Workflow',
        nodes: testWorkflow.nodes,
        connections: testWorkflow.connections,
        projectId: 'project-abc-123',
      };

      mockApiClient.createWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleCreateWorkflow(input);

      expect(result.success).toBe(true);
      expect(mockApiClient.createWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 'project-abc-123',
        }),
        expect.objectContaining({ onWarning: expect.any(Function) })
      );
    });
  });

  describe('handleGetWorkflow', () => {
    it('should get workflow successfully', async () => {
      const testWorkflow = createTestWorkflow();
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflow({ id: 'test-workflow-id' });

      expect(result).toEqual({
        success: true,
        data: testWorkflow,
      });
      expect(mockApiClient.getWorkflow).toHaveBeenCalledWith('test-workflow-id');
    });

    it('strips the heavy activeVersion payload but keeps activeVersionId (issue #777)', async () => {
      // n8n's draft/publish model returns an activeVersion object that duplicates
      // the published nodes/connections. Stripping it cuts response size ~50% on
      // active workflows and keeps Claude Code under its per-tool size cap.
      const testWorkflow = createTestWorkflow({
        activeVersionId: 'v-123',
        activeVersion: {
          versionId: 'v-123',
          nodes: [{ id: 'published-node', name: 'Published', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: {} }],
          connections: {},
        },
      });
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflow({ id: 'test-workflow-id' });

      expect(result.success).toBe(true);
      expect(result.data).not.toHaveProperty('activeVersion');
      expect(result.data.activeVersionId).toBe('v-123');
      expect(result.data.nodes).toEqual(testWorkflow.nodes);
    });

    it('mode=full returns the DRAFT nodes/connections, not the published ones', async () => {
      // Regression guard: someone re-wiring stripActiveVersion to also overwrite
      // workflow.nodes with activeVersion.nodes would break the draft/publish split
      // but still pass the "no activeVersion key" assertion above.
      const draftNodes = [
        { id: 'd1', name: 'Draft Set', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: { value: 'draft' } },
      ];
      const publishedNodes = [
        { id: 'd1', name: 'Draft Set', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: { value: 'published' } },
      ];
      const draftConnections = { 'Draft Set': { main: [[{ node: 'Other', type: 'main', index: 0 }]] } };
      const testWorkflow = createTestWorkflow({
        nodes: draftNodes,
        connections: draftConnections,
        activeVersionId: 'v-1',
        activeVersion: { versionId: 'v-1', nodes: publishedNodes, connections: {} },
      });
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflow({ id: 'test-workflow-id' });

      expect(result.data.nodes).toEqual(draftNodes);
      expect(result.data.nodes).not.toEqual(publishedNodes);
      expect(result.data.connections).toEqual(draftConnections);
    });

    it('passes through workflows that have no activeVersion key at all (older n8n versions)', async () => {
      // Pre-draft/publish n8n versions don't return activeVersion at all. The strip
      // must be a no-op on those, not mangle the response.
      const testWorkflow = createTestWorkflow();
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflow({ id: 'test-workflow-id' });

      expect(result.success).toBe(true);
      expect(result.data).not.toHaveProperty('activeVersion');
      expect(result.data.nodes).toEqual(testWorkflow.nodes);
    });

    it('should handle not found error', async () => {
      const notFoundError = new N8nNotFoundError('Workflow', 'non-existent');
      mockApiClient.getWorkflow.mockRejectedValue(notFoundError);

      const result = await handlers.handleGetWorkflow({ id: 'non-existent' });

      expect(result).toEqual({
        success: false,
        error: 'Workflow with ID non-existent not found',
        code: 'NOT_FOUND',
      });
    });

    it('should handle invalid input', async () => {
      const result = await handlers.handleGetWorkflow({ notId: 'test' });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
    });
  });

  describe('handleGetWorkflowDetails', () => {
    it('should get workflow details with execution stats', async () => {
      const testWorkflow = createTestWorkflow();
      const testExecutions = [
        createTestExecution({ status: ExecutionStatus.SUCCESS }),
        createTestExecution({ status: ExecutionStatus.ERROR }),
        createTestExecution({ status: ExecutionStatus.SUCCESS }),
      ];

      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);
      mockApiClient.listExecutions.mockResolvedValue({
        data: testExecutions,
        nextCursor: null,
      });

      const result = await handlers.handleGetWorkflowDetails({ id: 'test-workflow-id' });

      expect(result).toEqual({
        success: true,
        data: {
          workflow: testWorkflow,
          executionStats: {
            totalExecutions: 3,
            successCount: 2,
            errorCount: 1,
            lastExecutionTime: '2024-01-01T00:00:00Z',
          },
          hasWebhookTrigger: false,
          webhookPath: null,
        },
      });
    });

    it('should handle workflow with webhook trigger', async () => {
      const testWorkflow = createTestWorkflow({
        nodes: [
          {
            id: 'webhook1',
            name: 'Webhook',
            type: 'n8n-nodes-base.webhook',
            typeVersion: 1,
            position: [100, 100],
            parameters: { path: 'test-webhook' },
          },
        ],
      });

      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);
      mockApiClient.listExecutions.mockResolvedValue({ data: [], nextCursor: null });
      vi.mocked(n8nValidation.hasWebhookTrigger).mockReturnValue(true);
      vi.mocked(n8nValidation.getWebhookUrl).mockReturnValue('/webhook/test-webhook');

      const result = await handlers.handleGetWorkflowDetails({ id: 'test-workflow-id' });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('hasWebhookTrigger', true);
      expect(result.data).toHaveProperty('webhookPath', '/webhook/test-webhook');
    });

    it('strips activeVersion from the nested workflow object but preserves draft nodes/connections (issue #777)', async () => {
      const draftNodes = [
        { id: 'd1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: { value: 'draft' } },
      ];
      const draftConnections = { Set: { main: [[]] } };
      const testWorkflow = createTestWorkflow({
        nodes: draftNodes,
        connections: draftConnections,
        activeVersionId: 'v-456',
        activeVersion: {
          versionId: 'v-456',
          nodes: [{ id: 'd1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: { value: 'published' } }],
          connections: {},
        },
      });
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);
      mockApiClient.listExecutions.mockResolvedValue({ data: [], nextCursor: null });

      const result = await handlers.handleGetWorkflowDetails({ id: 'test-workflow-id' });

      expect(result.success).toBe(true);
      expect(result.data.workflow).not.toHaveProperty('activeVersion');
      expect(result.data.workflow.activeVersionId).toBe('v-456');
      expect(result.data.workflow.nodes).toEqual(draftNodes);
      expect(result.data.workflow.connections).toEqual(draftConnections);
    });
  });

  describe('handleGetWorkflowActive', () => {
    it('returns the published graph from activeVersion as the top-level nodes/connections', async () => {
      const draftNodes = [
        { id: 'n1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: { value: 'draft' } },
      ];
      const publishedNodes = [
        { id: 'n1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: { value: 'published' } },
      ];
      const testWorkflow = createTestWorkflow({
        nodes: draftNodes,
        activeVersionId: 'v-789',
        activeVersion: {
          versionId: 'v-789',
          name: 'Version v-789',
          createdAt: '2026-05-14T07:57:33.701Z',
          nodes: publishedNodes,
          connections: { Set: { main: [[]] } },
        },
      });
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflowActive({ id: 'test-workflow-id' });

      expect(result.success).toBe(true);
      expect(result.data).not.toHaveProperty('activeVersion');
      expect(result.data.nodes).toEqual(publishedNodes);
      expect(result.data.nodes).not.toEqual(draftNodes);
      expect(result.data.activeVersionId).toBe('v-789');
      expect(result.data.versionCreatedAt).toBe('2026-05-14T07:57:33.701Z');
      expect(result.data.versionName).toBe('Version v-789');
    });

    it('returns NO_ACTIVE_VERSION when the workflow is inactive and was never published', async () => {
      const testWorkflow = createTestWorkflow({ active: false, activeVersionId: null });
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflowActive({ id: 'test-workflow-id' });

      expect(result.success).toBe(false);
      expect(result.code).toBe('NO_ACTIVE_VERSION');
      expect(result.error).toMatch(/no published version/i);
    });

    it('falls back to workflow.nodes for older n8n versions that have no activeVersion field but are active', async () => {
      // Pre-draft/publish n8n doesn't carry activeVersionId at all; workflow.nodes IS
      // the running graph when workflow.active is true. The same fallback covers the
      // rare orphan case in newer n8n where activeVersionId got nulled.
      const draftNodes = [
        { id: 'r1', name: 'Running', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: {} },
      ];
      const testWorkflow = createTestWorkflow({
        active: true,
        activeVersionId: null,
        nodes: draftNodes,
      });
      // activeVersion key intentionally absent (matches older-n8n shape)
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflowActive({ id: 'test-workflow-id' });

      expect(result.success).toBe(true);
      expect(result.data.activeVersionId).toBeNull();
      expect(result.data.versionCreatedAt).toBeNull();
      expect(result.data.versionName).toBeNull();
      expect(result.data.nodes).toEqual(draftNodes);
    });

    it('falls back to workflow.nodes when activeVersionId points at a missing version but workflow is active', async () => {
      const testWorkflow = createTestWorkflow({
        active: true,
        activeVersionId: 'v-orphan',
        activeVersion: null,
      });
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflowActive({ id: 'test-workflow-id' });

      expect(result.success).toBe(true);
      expect(result.data.nodes).toEqual(testWorkflow.nodes);
    });

    it('returns NO_ACTIVE_VERSION when the orphan case occurs on an inactive workflow', async () => {
      const testWorkflow = createTestWorkflow({
        active: false,
        activeVersionId: 'v-orphan',
        activeVersion: null,
      });
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflowActive({ id: 'test-workflow-id' });

      expect(result.success).toBe(false);
      expect(result.code).toBe('NO_ACTIVE_VERSION');
    });

    it('should handle invalid input via the Zod catch path', async () => {
      const result = await handlers.handleGetWorkflowActive({ notId: 'test' });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
      expect(result.details?.errors).toBeDefined();
    });

    it('should map N8nApiError through the friendly-message path', async () => {
      const notFoundError = new N8nNotFoundError('Workflow', 'non-existent');
      mockApiClient.getWorkflow.mockRejectedValue(notFoundError);

      const result = await handlers.handleGetWorkflowActive({ id: 'non-existent' });

      expect(result).toEqual({
        success: false,
        error: 'Workflow with ID non-existent not found',
        code: 'NOT_FOUND',
      });
    });

    it('should fall through to the generic Error catch on unexpected failures', async () => {
      mockApiClient.getWorkflow.mockRejectedValue(new Error('boom'));

      const result = await handlers.handleGetWorkflowActive({ id: 'test-workflow-id' });

      expect(result.success).toBe(false);
      expect(result.error).toBe('boom');
    });

    it('defaults versionCreatedAt and versionName to null when the source values are missing', async () => {
      const testWorkflow = createTestWorkflow({
        activeVersionId: 'v-bare',
        activeVersion: {
          nodes: [],
          connections: {},
        },
      });
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleGetWorkflowActive({ id: 'test-workflow-id' });

      expect(result.success).toBe(true);
      expect(result.data.versionCreatedAt).toBeNull();
      expect(result.data.versionName).toBeNull();
    });
  });

  describe('handleGetWorkflowFiltered', () => {
    const multiNodeWorkflow = () => createTestWorkflow({
      nodes: [
        { id: 'node1', name: 'Start', type: 'n8n-nodes-base.start', typeVersion: 1, position: [100, 100], parameters: {} },
        { id: 'node2', name: 'Process Data', type: 'n8n-nodes-base.code', typeVersion: 2, position: [300, 100], parameters: { jsCode: 'return items;' } },
        { id: 'node3', name: 'Save', type: 'n8n-nodes-base.set', typeVersion: 3, position: [500, 100], parameters: { value: 'x' } },
      ],
    });

    it('returns only the requested node with its full config', async () => {
      mockApiClient.getWorkflow.mockResolvedValue(multiNodeWorkflow());

      const result = await handlers.handleGetWorkflowFiltered({ id: 'test-workflow-id', nodeNames: ['Process Data'] });

      expect(result.success).toBe(true);
      expect(result.data.nodes).toHaveLength(1);
      expect(result.data.nodes[0].name).toBe('Process Data');
      expect(result.data.nodes[0].parameters).toEqual({ jsCode: 'return items;' });
      expect(result.data.nodeCount).toBe(3);
      expect(result.data.returnedCount).toBe(1);
      expect(result.data).not.toHaveProperty('notFound');
    });

    it('matches by node ID as well as node name', async () => {
      mockApiClient.getWorkflow.mockResolvedValue(multiNodeWorkflow());

      const result = await handlers.handleGetWorkflowFiltered({ id: 'test-workflow-id', nodeNames: ['node3'] });

      expect(result.success).toBe(true);
      expect(result.data.nodes).toHaveLength(1);
      expect(result.data.nodes[0].name).toBe('Save');
    });

    it('resolves a mix of name and id keys in a single call', async () => {
      mockApiClient.getWorkflow.mockResolvedValue(multiNodeWorkflow());

      // "Start" matches by name, "node2" matches by id - both must resolve and neither
      // appears in notFound.
      const result = await handlers.handleGetWorkflowFiltered({
        id: 'test-workflow-id',
        nodeNames: ['Start', 'node2'],
      });

      expect(result.success).toBe(true);
      expect(result.data.returnedCount).toBe(2);
      expect(result.data.nodes.map((n: any) => n.name)).toEqual(['Start', 'Process Data']);
      expect(result.data).not.toHaveProperty('notFound');
    });

    it('returns every node sharing a duplicated name (returnedCount can exceed the key count)', async () => {
      // n8n's editor enforces unique names, but imported/API-created workflows can carry
      // duplicates. Pin the best-effort behavior: a single key returns all matches, so the
      // caller must disambiguate by id. (Documented as a pitfall on the tool.)
      mockApiClient.getWorkflow.mockResolvedValue(createTestWorkflow({
        nodes: [
          { id: 'a', name: 'Twin', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: { v: 1 } },
          { id: 'b', name: 'Twin', type: 'n8n-nodes-base.set', typeVersion: 1, position: [0, 0], parameters: { v: 2 } },
        ],
      }));

      const result = await handlers.handleGetWorkflowFiltered({ id: 'test-workflow-id', nodeNames: ['Twin'] });

      expect(result.success).toBe(true);
      expect(result.data.returnedCount).toBe(2);
      expect(result.data.nodes.map((n: any) => n.id)).toEqual(['a', 'b']);
      expect(result.data).not.toHaveProperty('notFound');
    });

    it('returns multiple matched nodes and reports unmatched keys in notFound', async () => {
      mockApiClient.getWorkflow.mockResolvedValue(multiNodeWorkflow());

      const result = await handlers.handleGetWorkflowFiltered({
        id: 'test-workflow-id',
        nodeNames: ['Start', 'Process Data', 'Ghost'],
      });

      expect(result.success).toBe(true);
      expect(result.data.returnedCount).toBe(2);
      expect(result.data.nodes.map((n: any) => n.name)).toEqual(['Start', 'Process Data']);
      expect(result.data.notFound).toEqual(['Ghost']);
    });

    it('reports every key in notFound when nothing matches', async () => {
      mockApiClient.getWorkflow.mockResolvedValue(multiNodeWorkflow());

      const result = await handlers.handleGetWorkflowFiltered({ id: 'test-workflow-id', nodeNames: ['Nope'] });

      expect(result.success).toBe(true);
      expect(result.data.returnedCount).toBe(0);
      expect(result.data.nodes).toEqual([]);
      expect(result.data.notFound).toEqual(['Nope']);
    });

    it('rejects an empty nodeNames array via the Zod catch path', async () => {
      const result = await handlers.handleGetWorkflowFiltered({ id: 'test-workflow-id', nodeNames: [] });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
      expect(result.details?.errors).toBeDefined();
    });

    it('rejects a missing nodeNames param', async () => {
      const result = await handlers.handleGetWorkflowFiltered({ id: 'test-workflow-id' });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
    });

    it('maps N8nApiError through the friendly-message path', async () => {
      mockApiClient.getWorkflow.mockRejectedValue(new N8nNotFoundError('Workflow', 'non-existent'));

      const result = await handlers.handleGetWorkflowFiltered({ id: 'non-existent', nodeNames: ['Start'] });

      expect(result).toEqual({
        success: false,
        error: 'Workflow with ID non-existent not found',
        code: 'NOT_FOUND',
      });
    });
  });

  describe('handleDeleteWorkflow', () => {
    it('should delete workflow successfully', async () => {
      const testWorkflow = createTestWorkflow();
      mockApiClient.deleteWorkflow.mockResolvedValue(testWorkflow);

      const result = await handlers.handleDeleteWorkflow({ id: 'test-workflow-id' });

      expect(result).toEqual({
        success: true,
        data: {
          id: 'test-workflow-id',
          name: 'Test Workflow',
          deleted: true,
        },
        message: 'Workflow "Test Workflow" deleted successfully.',
      });
      expect(mockApiClient.deleteWorkflow).toHaveBeenCalledWith('test-workflow-id');
    });

    it('should handle invalid input', async () => {
      const result = await handlers.handleDeleteWorkflow({ notId: 'test' });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
      expect(result.details).toHaveProperty('errors');
    });

    it('should handle N8nApiError', async () => {
      const apiError = new N8nNotFoundError('Workflow', 'non-existent-id');
      mockApiClient.deleteWorkflow.mockRejectedValue(apiError);

      const result = await handlers.handleDeleteWorkflow({ id: 'non-existent-id' });

      expect(result).toEqual({
        success: false,
        error: 'Workflow with ID non-existent-id not found',
        code: 'NOT_FOUND',
      });
    });

    it('should explain how to delete a published workflow (n8n 3.x 409)', async () => {
      const message = 'Cannot delete a published workflow. Unpublish it before deleting.';
      mockApiClient.deleteWorkflow.mockRejectedValue(new N8nApiError(message, 409, 'API_ERROR', { message }));

      const result = await handlers.handleDeleteWorkflow({ id: 'wf-1' });

      expect(result.success).toBe(false);
      expect(result.code).toBe('API_ERROR');
      expect(result.hint).toContain('deactivateWorkflow');
    });

    it('should not add the unpublish hint to other conflicts', async () => {
      mockApiClient.deleteWorkflow.mockRejectedValue(new N8nApiError('Workflow is locked', 409, 'API_ERROR'));

      const result = await handlers.handleDeleteWorkflow({ id: 'wf-1' });

      expect(result.hint).toBeUndefined();
    });

    it('should handle generic errors', async () => {
      const genericError = new Error('Database connection failed');
      mockApiClient.deleteWorkflow.mockRejectedValue(genericError);

      const result = await handlers.handleDeleteWorkflow({ id: 'test-workflow-id' });

      expect(result).toEqual({
        success: false,
        error: 'Database connection failed',
      });
    });

    it('should handle API not configured error', async () => {
      vi.mocked(getN8nApiConfig).mockReturnValue(null);

      const result = await handlers.handleDeleteWorkflow({ id: 'test-workflow-id' });

      expect(result).toEqual({
        success: false,
        error: 'n8n API not configured. Please set N8N_API_URL and N8N_API_KEY environment variables.',
      });
    });
  });

  describe('handleListWorkflows', () => {
    it('should list workflows with minimal data', async () => {
      const workflows = [
        createTestWorkflow({ id: 'wf1', name: 'Workflow 1', nodes: [{}, {}] }),
        createTestWorkflow({ id: 'wf2', name: 'Workflow 2', active: false, nodes: [{}, {}, {}] }),
      ];

      mockApiClient.listWorkflows.mockResolvedValue({
        data: workflows,
        nextCursor: 'next-page-cursor',
      });

      const result = await handlers.handleListWorkflows({
        limit: 50,
        active: true,
      });

      expect(result).toEqual({
        success: true,
        data: {
          workflows: [
            {
              id: 'wf1',
              name: 'Workflow 1',
              active: true,
              createdAt: '2024-01-01T00:00:00Z',
              updatedAt: '2024-01-01T00:00:00Z',
              tags: [],
              nodeCount: 2,
            },
            {
              id: 'wf2',
              name: 'Workflow 2',
              active: false,
              createdAt: '2024-01-01T00:00:00Z',
              updatedAt: '2024-01-01T00:00:00Z',
              tags: [],
              nodeCount: 3,
            },
          ],
          returned: 2,
          nextCursor: 'next-page-cursor',
          hasMore: true,
          _note: 'More workflows available. Use cursor to get next page.',
        },
      });
    });

    it('normalizes a tags array mangled into a dense-index record (#814)', async () => {
      mockApiClient.listWorkflows.mockResolvedValue({ data: [], nextCursor: null });

      const result = await handlers.handleListWorkflows({
        tags: { '0': 'production', '1': 'critical' },
      });

      expect(result.success).toBe(true);
      // The handler joins the normalized array into the comma string the n8n API expects
      expect(mockApiClient.listWorkflows).toHaveBeenCalledWith(
        expect.objectContaining({ tags: 'production,critical' })
      );
    });

    it('should handle invalid input with ZodError', async () => {
      const result = await handlers.handleListWorkflows({
        limit: 'invalid',  // Should be a number
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
      expect(result.details).toHaveProperty('errors');
    });

    it('should handle N8nApiError', async () => {
      const apiError = new N8nAuthenticationError('Invalid API key');
      mockApiClient.listWorkflows.mockRejectedValue(apiError);

      const result = await handlers.handleListWorkflows({});

      expect(result).toEqual({
        success: false,
        error: 'Failed to authenticate with n8n. Please check your API key.',
        code: 'AUTHENTICATION_ERROR',
      });
    });

    it('should handle generic errors', async () => {
      const genericError = new Error('Network timeout');
      mockApiClient.listWorkflows.mockRejectedValue(genericError);

      const result = await handlers.handleListWorkflows({});

      expect(result).toEqual({
        success: false,
        error: 'Network timeout',
      });
    });

    it('should handle workflows without isArchived field gracefully', async () => {
      const workflows = [
        createTestWorkflow({ id: 'wf1', name: 'Workflow 1' }),
      ];
      // Remove isArchived field to test undefined handling
      delete (workflows[0] as any).isArchived;

      mockApiClient.listWorkflows.mockResolvedValue({
        data: workflows,
        nextCursor: null,
      });

      const result = await handlers.handleListWorkflows({});

      expect(result.success).toBe(true);
      expect(result.data.workflows[0]).toHaveProperty('isArchived');
    });

    it('should convert tags array to comma-separated string', async () => {
      const workflows = [
        createTestWorkflow({ id: 'wf1', name: 'Workflow 1', tags: ['tag1', 'tag2'] }),
      ];

      mockApiClient.listWorkflows.mockResolvedValue({
        data: workflows,
        nextCursor: null,
      });

      const result = await handlers.handleListWorkflows({
        tags: ['production', 'active'],
      });

      expect(result.success).toBe(true);
      expect(mockApiClient.listWorkflows).toHaveBeenCalledWith(
        expect.objectContaining({
          tags: 'production,active',
        })
      );
    });

    it('should handle empty tags array', async () => {
      const workflows = [
        createTestWorkflow({ id: 'wf1', name: 'Workflow 1' }),
      ];

      mockApiClient.listWorkflows.mockResolvedValue({
        data: workflows,
        nextCursor: null,
      });

      const result = await handlers.handleListWorkflows({
        tags: [],
      });

      expect(result.success).toBe(true);
      expect(mockApiClient.listWorkflows).toHaveBeenCalledWith(
        expect.objectContaining({
          tags: undefined,
        })
      );
    });

    // Issue #774: opencode and similar MCP clients serialize all schema fields,
    // including optional ones, as empty strings. Empty strings must be coerced
    // to undefined so they don't reach the n8n API as `?cursor=&projectId=`.
    it('should coerce empty-string optional params to undefined (issue #774)', async () => {
      mockApiClient.listWorkflows.mockResolvedValue({ data: [], nextCursor: null });

      const result = await handlers.handleListWorkflows({
        cursor: '',
        projectId: '',
      });

      expect(result.success).toBe(true);
      expect(mockApiClient.listWorkflows).toHaveBeenCalledWith(
        expect.objectContaining({
          cursor: undefined,
          projectId: undefined,
        })
      );
    });
  });

  describe('handleListExecutions', () => {
    // Issue #774: opencode and similar MCP clients serialize all schema fields,
    // including optional ones, as empty strings. Empty strings must be coerced
    // to undefined so they don't reach the n8n API as `?cursor=&workflowId=`.
    it('should coerce empty-string optional params to undefined (issue #774)', async () => {
      mockApiClient.listExecutions.mockResolvedValue({ data: [], nextCursor: null });

      const result = await handlers.handleListExecutions({
        cursor: '',
        workflowId: '',
        projectId: '',
        status: '',
      });

      expect(result.success).toBe(true);
      expect(mockApiClient.listExecutions).toHaveBeenCalledWith(
        expect.objectContaining({
          cursor: undefined,
          workflowId: undefined,
          projectId: undefined,
          status: undefined,
        })
      );
    });
  });

  describe('handleValidateWorkflow', () => {
    it('keeps the issue code so callers can recognise DEPRECATED_NODE', async () => {
      mockApiClient.getWorkflow.mockResolvedValue(createTestWorkflow());
      mockValidator.validateWorkflow.mockResolvedValue({
        valid: true,
        errors: [],
        warnings: [{ type: 'warning', nodeName: 'node1', code: 'DEPRECATED_NODE', message: 'deprecated' }],
        suggestions: [],
        statistics: { totalNodes: 1, enabledNodes: 1, triggerNodes: 1, validConnections: 0, invalidConnections: 0, expressionsValidated: 0 },
      });

      const result = await handlers.handleValidateWorkflow({ id: 'test-workflow-id' }, {} as any);

      expect((result.data as any).warnings[0].code).toBe('DEPRECATED_NODE');
    });

    it('should validate workflow from n8n instance', async () => {
      const testWorkflow = createTestWorkflow();
      const mockNodeRepository = {} as any; // Mock repository

      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);
      mockValidator.validateWorkflow.mockResolvedValue({
        valid: true,
        errors: [],
        warnings: [
          {
            nodeName: 'node1',
            message: 'Consider using newer version',
            details: { currentVersion: 1, latestVersion: 2 },
          },
        ],
        suggestions: ['Add error handling to workflow'],
        statistics: {
          totalNodes: 1,
          enabledNodes: 1,
          triggerNodes: 1,
          validConnections: 0,
          invalidConnections: 0,
          expressionsValidated: 0,
        },
      });

      const result = await handlers.handleValidateWorkflow(
        { id: 'test-workflow-id', options: { validateNodes: true } },
        mockNodeRepository
      );

      expect(result).toEqual({
        success: true,
        data: {
          valid: true,
          workflowId: 'test-workflow-id',
          workflowName: 'Test Workflow',
          summary: {
            totalNodes: 1,
            enabledNodes: 1,
            triggerNodes: 1,
            validConnections: 0,
            invalidConnections: 0,
            expressionsValidated: 0,
            errorCount: 0,
            warningCount: 1,
          },
          warnings: [
            {
              node: 'node1',
              nodeName: 'node1',
              message: 'Consider using newer version',
              details: { currentVersion: 1, latestVersion: 2 },
            },
          ],
          suggestions: ['Add error handling to workflow'],
        },
      });
    });
  });

  describe('handleHealthCheck', () => {
    it('should check health successfully', async () => {
      const healthData = {
        status: 'ok',
        instanceId: 'n8n-instance-123',
        n8nVersion: '1.0.0',
        features: ['webhooks', 'api'],
      };

      mockApiClient.healthCheck.mockResolvedValue(healthData);

      const result = await handlers.handleHealthCheck();

      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({
        status: 'ok',
        instanceId: 'n8n-instance-123',
        n8nVersion: '1.0.0',
        features: ['webhooks', 'api'],
        apiUrl: 'https://n8n.test.com',
      });
    });

    it('should explain a missing version rather than leaving it blank', async () => {
      // Every n8n from 1.119.0 withholds its version from API clients, so an empty field here is
      // the norm and not a lookup worth retrying.
      mockApiClient.healthCheck.mockResolvedValue({ status: 'ok', features: [] });

      const result = await handlers.handleHealthCheck();

      expect(result.success).toBe(true);
      expect((result.data as any).n8nVersion).toBeUndefined();
      expect((result.data as any).n8nVersionNote).toMatch(/1\.119\.0/);
    });

    it('reports an unknown version state and makes no registry request when the check is disabled', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);
      process.env.N8N_MCP_VERSION_CHECK_DISABLED = 'true';
      try {
        mockApiClient.healthCheck.mockResolvedValue({ status: 'ok' });

        const result = await handlers.handleHealthCheck();
        const versionCheck = (result.data as any).versionCheck;

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(versionCheck.upToDate).toBeNull();
        expect(versionCheck.checkStatus).toBe('disabled');
        expect((result.data as any).updateWarning).toBeUndefined();
        expect(telemetryMocks.trackEvent).toHaveBeenCalledWith('health_check_completed', expect.objectContaining({
          upToDate: null,
          versionCheckStatus: 'disabled',
        }));
      } finally {
        delete process.env.N8N_MCP_VERSION_CHECK_DISABLED;
        vi.unstubAllGlobals();
      }
    });

    it('reports an unknown version state, not up to date, when the registry is unreachable', async () => {
      const { clearVersionCheckCache } = await import('@/utils/npm-version-checker');
      clearVersionCheckCache();
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
      try {
        mockApiClient.healthCheck.mockResolvedValue({ status: 'ok' });

        const result = await handlers.handleHealthCheck();
        const versionCheck = (result.data as any).versionCheck;

        expect(versionCheck.upToDate).toBeNull();
        expect(versionCheck.checkStatus).toBe('failed');
        expect(versionCheck.latest).toBeNull();
      } finally {
        clearVersionCheckCache();
        vi.unstubAllGlobals();
      }
    });

    it('should not annotate a version the instance did report', async () => {
      mockApiClient.healthCheck.mockResolvedValue({ status: 'ok', n8nVersion: '1.100.0' });

      const result = await handlers.handleHealthCheck();

      expect((result.data as any).n8nVersionNote).toBeUndefined();
    });

    it('should handle API errors', async () => {
      const apiError = new N8nServerError('Service unavailable');
      mockApiClient.healthCheck.mockRejectedValue(apiError);

      const result = await handlers.handleHealthCheck();

      expect(result).toEqual({
        success: false,
        error: 'Service unavailable',
        code: 'SERVER_ERROR',
        details: {
          apiUrl: 'https://n8n.test.com',
          hint: 'Check if n8n is running and API is enabled',
          troubleshooting: [
            '1. Verify n8n instance is running',
            '2. Check N8N_API_URL is correct',
            '3. Verify N8N_API_KEY has proper permissions',
            '4. Run n8n_health_check with mode="diagnostic" for detailed analysis',
          ],
        },
      });
    });
  });

  describe('handleDiagnostic', () => {
    describe('HTTP mode auth and port reporting', () => {
      const keys = ['MCP_MODE', 'AUTH_TOKEN', 'AUTH_TOKEN_FILE', 'MCP_AUTH_TOKEN', 'PORT', 'MCP_PORT'] as const;
      let saved: Partial<Record<(typeof keys)[number], string | undefined>>;

      beforeEach(() => {
        saved = Object.fromEntries(keys.map(k => [k, process.env[k]]));
        keys.forEach(k => delete process.env[k]);
        process.env.MCP_MODE = 'http';
        process.env.N8N_MCP_VERSION_CHECK_DISABLED = 'true';
        mockApiClient.healthCheck.mockResolvedValue({ status: 'ok' });
      });

      afterEach(() => {
        keys.forEach(k => {
          const value = saved[k];
          if (value === undefined) delete process.env[k];
          else (process.env as Record<string, string>)[k] = value;
        });
        delete process.env.N8N_MCP_VERSION_CHECK_DISABLED;
      });

      async function diagnoseHttpMode(): Promise<any> {
        const result = await handlers.handleDiagnostic({ params: { arguments: {} } });
        return (result.data as any).modeSpecificDebug;
      }

      it('counts AUTH_TOKEN_FILE as a configured token', async () => {
        process.env.AUTH_TOKEN_FILE = '/run/secrets/mcp_token';
        expect((await diagnoseHttpMode()).authTokenConfigured).toBe(true);
      });

      it('does not count MCP_AUTH_TOKEN, which the server never reads', async () => {
        process.env.MCP_AUTH_TOKEN = 'client-side-token-only';
        expect((await diagnoseHttpMode()).authTokenConfigured).toBe(false);
      });

      it('reports the port from PORT and ignores MCP_PORT', async () => {
        process.env.PORT = '3456';
        process.env.MCP_PORT = '9999';
        expect((await diagnoseHttpMode()).port).toBe('3456');
      });
    });

    it('reports an unknown version state in versionInfo when the check is disabled', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);
      process.env.N8N_MCP_VERSION_CHECK_DISABLED = '1';
      try {
        mockApiClient.healthCheck.mockResolvedValue({ status: 'ok' });

        const result = await handlers.handleDiagnostic({ params: { arguments: {} } });
        const versionInfo = (result.data as any).versionInfo;

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(versionInfo.upToDate).toBeNull();
        expect(versionInfo.checkStatus).toBe('disabled');
        expect((result.data as any).updateWarning).toBeUndefined();
        expect(telemetryMocks.trackEvent).toHaveBeenCalledWith('diagnostic_completed', expect.objectContaining({
          upToDate: null,
          versionCheckStatus: 'disabled',
        }));
      } finally {
        delete process.env.N8N_MCP_VERSION_CHECK_DISABLED;
        vi.unstubAllGlobals();
      }
    });

    it('should provide diagnostic information', async () => {
      const healthData = {
        status: 'ok',
        n8nVersion: '1.0.0',
      };
      mockApiClient.healthCheck.mockResolvedValue(healthData);

      // Set environment variables for the test
      process.env.N8N_API_URL = 'https://n8n.test.com';
      process.env.N8N_API_KEY = 'test-key';

      const result = await handlers.handleDiagnostic({ params: { arguments: {} } });

      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({
        environment: {
          N8N_API_URL: 'https://n8n.test.com',
          N8N_API_KEY: '***configured***',
        },
        apiConfiguration: {
          configured: true,
          status: {
            configured: true,
            connected: true,
            version: '1.0.0',
          },
        },
        toolsAvailability: {
          documentationTools: {
            count: 7,
            enabled: true,
          },
          managementTools: {
            count: 14,
            enabled: true,
          },
          totalAvailable: 21,
        },
      });

      // Clean up env vars
      process.env.N8N_API_URL = undefined as any;
      process.env.N8N_API_KEY = undefined as any;
    });
  });

  describe('GHSA-jxx9-px88-pj69 — handler responses do not leak operator URL', () => {
    const originalMultiTenant = process.env.ENABLE_MULTI_TENANT;

    beforeEach(() => {
      process.env.ENABLE_MULTI_TENANT = 'true';
    });

    afterEach(() => {
      if (originalMultiTenant === undefined) {
        delete process.env.ENABLE_MULTI_TENANT;
      } else {
        process.env.ENABLE_MULTI_TENANT = originalMultiTenant;
      }
    });

    it('handleHealthCheck without context returns no apiUrl in multi-tenant mode', async () => {
      // getN8nApiClient returns null in multi-tenant mode + no context,
      // so ensureApiConfigured throws and the response goes through the
      // generic-error branch (no apiUrl field at all).
      const result = await handlers.handleHealthCheck();
      expect(result.success).toBe(false);
      // Must not surface the env config's baseUrl in the error.
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain('https://n8n.test.com');
    });

    it('handleDiagnostic without context reports apiConfiguration as not configured', async () => {
      process.env.N8N_API_URL = 'https://n8n.test.com';
      process.env.N8N_API_KEY = 'test-key';

      const result = await handlers.handleDiagnostic({ params: { arguments: {} } });

      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({
        apiConfiguration: {
          configured: false,
          config: null,
        },
        environment: {
          N8N_API_URL: null,
          N8N_API_KEY: null,
        },
      });
      // Defense-in-depth: scan the whole response body, not just one
      // section, so a future field that surfaces the operator URL is
      // caught even if it lives outside apiConfiguration.
      const serialized = JSON.stringify(result.data);
      expect(serialized).not.toContain('https://n8n.test.com');
      expect(serialized).not.toContain('***configured***');

      process.env.N8N_API_URL = undefined as any;
      process.env.N8N_API_KEY = undefined as any;
    });
  });

  describe('Error handling', () => {
    it('should handle authentication errors', async () => {
      const authError = new N8nAuthenticationError('Invalid API key');
      mockApiClient.getWorkflow.mockRejectedValue(authError);

      const result = await handlers.handleGetWorkflow({ id: 'test-id' });

      expect(result).toEqual({
        success: false,
        error: 'Failed to authenticate with n8n. Please check your API key.',
        code: 'AUTHENTICATION_ERROR',
      });
    });

    it('should handle rate limit errors', async () => {
      const rateLimitError = new N8nRateLimitError(60);
      mockApiClient.listWorkflows.mockRejectedValue(rateLimitError);

      const result = await handlers.handleListWorkflows({});

      expect(result).toEqual({
        success: false,
        error: 'Too many requests. Please wait a moment and try again.',
        code: 'RATE_LIMIT_ERROR',
      });
    });

    it('should handle generic errors', async () => {
      const genericError = new Error('Something went wrong');
      mockApiClient.createWorkflow.mockRejectedValue(genericError);

      const result = await handlers.handleCreateWorkflow({
        name: 'Test',
        nodes: [],
        connections: {},
      });

      expect(result).toEqual({
        success: false,
        error: 'Something went wrong',
      });
    });
  });

  describe('handleTriggerWebhookWorkflow', () => {
    it('should trigger webhook successfully', async () => {
      const webhookResponse = {
        status: 200,
        statusText: 'OK',
        data: { result: 'success' },
        headers: {}
      };

      mockApiClient.triggerWebhook.mockResolvedValue(webhookResponse);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test-123',
        httpMethod: 'POST',
        data: { test: 'data' }
      });

      expect(result).toEqual({
        success: true,
        data: webhookResponse,
        message: 'Webhook triggered successfully'
      });
    });

    it('should extract execution ID from webhook error response', async () => {
      const apiError = new N8nServerError('Workflow execution failed');
      apiError.details = {
        executionId: 'exec_abc123',
        workflowId: 'wf_xyz789'
      };

      mockApiClient.triggerWebhook.mockRejectedValue(apiError);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test-123',
        httpMethod: 'POST'
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Workflow wf_xyz789 execution exec_abc123 failed');
      expect(result.error).toContain('n8n_get_execution');
      expect(result.error).toContain("mode: 'preview'");
      expect(result.executionId).toBe('exec_abc123');
      expect(result.workflowId).toBe('wf_xyz789');
    });

    it('should extract execution ID without workflow ID', async () => {
      const apiError = new N8nServerError('Execution failed');
      apiError.details = {
        executionId: 'exec_only_123'
      };

      mockApiClient.triggerWebhook.mockRejectedValue(apiError);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test-123',
        httpMethod: 'GET'
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Execution exec_only_123 failed');
      expect(result.error).toContain('n8n_get_execution');
      expect(result.error).toContain("mode: 'preview'");
      expect(result.executionId).toBe('exec_only_123');
      expect(result.workflowId).toBeUndefined();
    });

    it('should handle execution ID as "id" field', async () => {
      const apiError = new N8nServerError('Error');
      apiError.details = {
        id: 'exec_from_id_field',
        workflowId: 'wf_test'
      };

      mockApiClient.triggerWebhook.mockRejectedValue(apiError);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test',
        httpMethod: 'POST'
      });

      expect(result.error).toContain('exec_from_id_field');
      expect(result.executionId).toBe('exec_from_id_field');
    });

    it('should provide generic guidance when no execution ID is available', async () => {
      const apiError = new N8nServerError('Server error without execution context');
      apiError.details = {}; // No execution ID

      mockApiClient.triggerWebhook.mockRejectedValue(apiError);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test',
        httpMethod: 'POST'
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Workflow failed to execute');
      expect(result.error).toContain('n8n_list_executions');
      expect(result.error).toContain('n8n_get_execution');
      expect(result.error).toContain("mode='preview'");
      expect(result.executionId).toBeUndefined();
    });

    it('should use standard error message for authentication errors', async () => {
      const authError = new N8nAuthenticationError('Invalid API key');
      mockApiClient.triggerWebhook.mockRejectedValue(authError);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test',
        httpMethod: 'POST'
      });

      expect(result).toEqual({
        success: false,
        error: 'Failed to authenticate with n8n. Please check your API key.',
        code: 'AUTHENTICATION_ERROR',
        details: undefined
      });
    });

    it('should use standard error message for validation errors', async () => {
      const validationError = new N8nValidationError('Invalid webhook URL');
      mockApiClient.triggerWebhook.mockRejectedValue(validationError);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test',
        httpMethod: 'POST'
      });

      expect(result.error).toBe('Invalid request: Invalid webhook URL');
      expect(result.code).toBe('VALIDATION_ERROR');
    });

    it('should handle invalid input with Zod validation error', async () => {
      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'not-a-url',
        httpMethod: 'INVALID_METHOD'
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
      expect(result.details).toHaveProperty('errors');
    });

    it('should not include "contact support" in error messages', async () => {
      const apiError = new N8nServerError('Test error');
      apiError.details = { executionId: 'test_exec' };

      mockApiClient.triggerWebhook.mockRejectedValue(apiError);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test',
        httpMethod: 'POST'
      });

      expect(result.error?.toLowerCase()).not.toContain('contact support');
      expect(result.error?.toLowerCase()).not.toContain('try again later');
    });

    it('should always recommend preview mode in error messages', async () => {
      const apiError = new N8nServerError('Error');
      apiError.details = { executionId: 'test_123' };

      mockApiClient.triggerWebhook.mockRejectedValue(apiError);

      const result = await handlers.handleTriggerWebhookWorkflow({
        webhookUrl: 'https://n8n.test.com/webhook/test',
        httpMethod: 'POST'
      });

      expect(result.error).toMatch(/mode:\s*'preview'/);
    });
  });

  describe('handleWorkflowVersions - mode default (#1051)', () => {
    async function mockHistory(versions: unknown[]) {
      const { WorkflowVersioningService } = await import('@/services/workflow-versioning-service');
      const getVersionHistory = vi.fn().mockResolvedValue(versions);
      vi.mocked(WorkflowVersioningService).mockImplementation(function () { return ({ getVersionHistory }) as any; });
      return getVersionHistory;
    }

    it('lists versions when mode is omitted', async () => {
      const getVersionHistory = await mockHistory([{ versionId: 1 }, { versionId: 2 }]);

      const result = await handlers.handleWorkflowVersions({ workflowId: 'wf-1' }, mockRepository);

      expect(getVersionHistory).toHaveBeenCalledWith('wf-1', undefined);
      expect(result.success).toBe(true);
      expect((result.data as any).count).toBe(2);
    });

    it('treats a blank mode as omitted', async () => {
      await mockHistory([]);

      const result = await handlers.handleWorkflowVersions({ mode: '', workflowId: 'wf-1' }, mockRepository);

      expect(result.success).toBe(true);
      expect((result.data as any).count).toBe(0);
    });

    it('still rejects an unknown mode', async () => {
      await mockHistory([]);

      const result = await handlers.handleWorkflowVersions({ mode: 'history', workflowId: 'wf-1' }, mockRepository);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
    });
  });

  describe('handleWorkflowVersions - rollback', () => {
    // Regression: the handler resolved its API client only when an InstanceContext was supplied,
    // which skipped getN8nApiClient's environment-variable fallback. On a plain N8N_API_URL setup
    // `rollback` therefore always answered "n8n API not configured" while `list`/`get` worked,
    // because those read the local version store instead of the API.
    async function mockRestore(result: Record<string, unknown>) {
      const { WorkflowVersioningService } = await import('@/services/workflow-versioning-service');
      const restoreVersion = vi.fn().mockResolvedValue(result);
      vi.mocked(WorkflowVersioningService).mockImplementation(function () { return ({ restoreVersion }) as any; });
      return { WorkflowVersioningService, restoreVersion };
    }

    it('rolls back without an instance context, using the environment configuration', async () => {
      const { WorkflowVersioningService, restoreVersion } = await mockRestore({
        success: true,
        message: 'Successfully restored workflow to version 3',
        workflowId: 'wf-1',
        toVersionId: 12,
        backupCreated: true,
      });

      const result = await handlers.handleWorkflowVersions(
        { mode: 'rollback', workflowId: 'wf-1' },
        mockRepository
      );

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
      expect(restoreVersion).toHaveBeenCalledWith('wf-1', undefined, undefined);
      // The versioning service must receive a real client, not undefined.
      expect(vi.mocked(WorkflowVersioningService).mock.calls[0][1]).toBeDefined();
    });

    it('reports the restore failure rather than a configuration error', async () => {
      await mockRestore({
        success: false,
        message: 'Version 99 not found',
        workflowId: 'wf-1',
        toVersionId: 99,
        backupCreated: false,
      });

      const result = await handlers.handleWorkflowVersions(
        { mode: 'rollback', workflowId: 'wf-1', versionId: 99 },
        mockRepository
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe('Version 99 not found');
      expect(result.error).not.toContain('not configured');
    });

    it('passes the restore result\'s code and draftVersionId through on a PUBLISH_FORBIDDEN failure (#1124)', async () => {
      await mockRestore({
        success: false,
        message: 'Failed to restore workflow: the content was saved as a draft but not published (insufficient_api_key_scope). The published version is unchanged.',
        workflowId: 'wf-1',
        toVersionId: 1,
        backupCreated: true,
        backupVersionId: 2,
        code: 'PUBLISH_FORBIDDEN',
        draftVersionId: 'draft-1',
      });

      const result = await handlers.handleWorkflowVersions(
        { mode: 'rollback', workflowId: 'wf-1', versionId: 1 },
        mockRepository
      );

      expect(result.success).toBe(false);
      expect(result.code).toBe('PUBLISH_FORBIDDEN');
      expect((result.details as any)?.draftVersionId).toBe('draft-1');
    });

    it('still refuses when no n8n API is configured at all', async () => {
      await mockRestore({ success: true, message: 'ok', workflowId: 'wf-1', toVersionId: 1, backupCreated: true });
      vi.mocked(getN8nApiConfig).mockReturnValue(null);
      handlers = await import('@/mcp/handlers-n8n-manager');
      (handlers.getN8nApiClient as any)(undefined); // force the singleton to re-resolve

      const result = await handlers.handleWorkflowVersions(
        { mode: 'rollback', workflowId: 'wf-1' },
        mockRepository
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('not configured');
    });
  });

  describe('handleUpdateWorkflow - malformed nodes with the real structure validator (#1071)', () => {
    beforeEach(async () => {
      const actual = await vi.importActual<typeof import('@/services/n8n-validation')>(
        '@/services/n8n-validation'
      );
      vi.mocked(n8nValidation.validateWorkflowStructure).mockImplementation(actual.validateWorkflowStructure);

      const workflow = createTestWorkflow({
        id: 'wf-1',
        nodes: [{ id: 'node-1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3, position: [0, 0], parameters: {} }],
      });
      mockApiClient.getWorkflow.mockResolvedValue(workflow);
      mockApiClient.updateWorkflow.mockResolvedValue(workflow);
    });

    // The credential-preservation merge reads node.credentials off every submitted entry, and
    // it runs before the validator - so a null entry threw there instead of being reported.
    it.each([
      { label: 'null', node: null },
      { label: 'a string', node: 'strayString' },
      { label: 'a non-string type', node: { id: '2', name: 'Bad', type: 123, typeVersion: 1, position: [200, 0], parameters: {} } },
    ])('rejects $label in nodes without calling the update API', async ({ node }) => {
      const result = await handlers.handleUpdateWorkflow({
        id: 'wf-1',
        nodes: [
          { id: 'node-1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3, position: [0, 0], parameters: {} },
          node,
        ],
        connections: {},
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Workflow validation failed');
      expect(result.details.errors).toEqual(expect.arrayContaining([
        expect.stringContaining('Invalid node at index 1:'),
      ]));
      expect(mockApiClient.updateWorkflow).not.toHaveBeenCalled();
    });
  });

  describe('handleUpdateWorkflow - canvas groups', () => {
    const storedGroups = [{ id: 'g1', name: 'Transform', nodeIds: ['node-1'] }];

    function mockCurrentGroupedWorkflow(): void {
      const workflow = createTestWorkflow({
        id: 'wf-1',
        nodes: [{ id: 'node-1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3, position: [0, 0], parameters: {} }],
      });
      (workflow as any).nodeGroups = storedGroups;
      mockApiClient.getWorkflow.mockResolvedValue(workflow);
      mockApiClient.updateWorkflow.mockResolvedValue(workflow);
    }

    function sentPayload(): any {
      return mockApiClient.updateWorkflow.mock.calls[0][1];
    }

    it('keeps the stored groups when the caller does not mention them', async () => {
      // The common case, and the one that used to fail with 400: an edit unrelated to grouping.
      mockCurrentGroupedWorkflow();

      await handlers.handleUpdateWorkflow({ id: 'wf-1', name: 'Renamed' });

      expect(sentPayload().nodeGroups).toEqual(storedGroups);
    });

    it('treats an explicit empty array as "ungroup everything"', async () => {
      mockCurrentGroupedWorkflow();

      await handlers.handleUpdateWorkflow({ id: 'wf-1', nodeGroups: [] });

      expect(sentPayload().nodeGroups).toEqual([]);
    });

    it('treats null as not provided, keeping the stored groups (#774 clients)', async () => {
      mockCurrentGroupedWorkflow();

      const result = await handlers.handleUpdateWorkflow({ id: 'wf-1', name: 'Renamed', nodeGroups: null });

      expect(result.success).toBe(true);
      expect(sentPayload().nodeGroups).toEqual(storedGroups);
    });

    it('replaces the groups and generates missing ids', async () => {
      mockCurrentGroupedWorkflow();

      await handlers.handleUpdateWorkflow({
        id: 'wf-1',
        nodeGroups: [{ name: 'Fresh', nodeIds: ['node-1'] }],
      });

      const sent = sentPayload().nodeGroups;
      expect(sent).toHaveLength(1);
      expect(sent[0].name).toBe('Fresh');
      expect(sent[0].id).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('marks caller-supplied groups as authored so a rejection is not swallowed', async () => {
      mockCurrentGroupedWorkflow();

      await handlers.handleUpdateWorkflow({
        id: 'wf-1',
        nodeGroups: [{ name: 'Fresh', nodeIds: ['node-1'] }],
      });

      expect(mockApiClient.updateWorkflow.mock.calls[0][2].authoredGroups).toEqual(new Set(['Fresh']));
    });

    it('reports group adjustments made while saving', async () => {
      mockCurrentGroupedWorkflow();
      mockApiClient.updateWorkflow.mockImplementation(async (_id: string, _wf: unknown, options: any) => {
        options?.onWarning?.('Node group "Transform" lost 1 member');
        return createTestWorkflow({ id: 'wf-1' });
      });

      const result = await handlers.handleUpdateWorkflow({ id: 'wf-1', name: 'Renamed' });

      expect(result.details?.warnings).toEqual(['Node group "Transform" lost 1 member']);
    });

    it('rejects a malformed group payload', async () => {
      mockCurrentGroupedWorkflow();

      const result = await handlers.handleUpdateWorkflow({
        id: 'wf-1',
        nodeGroups: [{ name: 'Fresh' }],
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid input');
    });
  });

  describe('handleUpdateWorkflow - PUBLISH_FORBIDDEN (n8n 2.39+ publish-on-save, #1118)', () => {
    it('reports draft/publish state honestly when n8n refuses to publish on save', async () => {
      mockApiClient.getWorkflow.mockResolvedValue(createTestWorkflow({ id: 'wf-1' }));
      const publishForbidden = new N8nApiError(
        "Your change was saved as a draft. It wasn't published because this API key does not have the workflow:activate scope.",
        403,
        'PUBLISH_FORBIDDEN',
        { reason: 'insufficient_api_key_scope', versionId: 'draft-1' },
      );
      mockApiClient.updateWorkflow.mockRejectedValue(publishForbidden);

      const result = await handlers.handleUpdateWorkflow({ id: 'wf-1', name: 'Renamed' });

      expect(result.success).toBe(false);
      expect(result.code).toBe('PUBLISH_FORBIDDEN');
      expect(result.error).toContain('n8n did not publish this change');
      expect(result.error).toContain('published version is unchanged');
      expect(result.error).toContain('draft');
      expect(result.error).toContain('draft-1');
      expect(result.error).toContain('another draft without publishing');
      expect(result.error).toContain('workflow:activate');
      expect(result.error).toContain('workflow:publish');
      expect(result.details).toMatchObject({
        reason: 'insufficient_api_key_scope',
        draftVersionId: 'draft-1',
        publishedVersionUnchanged: true,
      });
    });
  });

  describe('handleAutofixWorkflow - update failure pass-through (#1124)', () => {
    it('passes the partial-update failure\'s details through under updateDetails', async () => {
      // Drive the failure through the real handleUpdatePartialWorkflow (its PUBLISH_FORBIDDEN
      // outcomes are already covered in depth in handlers-workflow-diff.test.ts) rather than
      // mocking it away, since that module and this one import each other
      // (handleUpdatePartialWorkflow calls back into getN8nApiClient here) and module-mocking
      // one from the other's test file does not reliably override the live binding the source
      // actually calls. WorkflowDiffEngine is mocked to return the workflow completely
      // unchanged, so the outcome is deterministic: version AND content both come back
      // unchanged after the failed PUT, landing in the simplest PUBLISH_FORBIDDEN state.
      const testWorkflow = createTestWorkflow();
      mockApiClient.getWorkflow.mockResolvedValue(testWorkflow);
      mockApiClient.updateWorkflow.mockRejectedValue(
        new N8nApiError(
          "Your change was saved as a draft. It wasn't published because this API key does not have the workflow:activate scope.",
          403,
          'PUBLISH_FORBIDDEN',
          { reason: 'insufficient_api_key_scope', versionId: 'draft-1' },
        )
      );
      mockValidator.validateWorkflow.mockResolvedValue({ errors: [], warnings: [] });
      vi.mocked(WorkflowAutoFixer).mockImplementation(function () { return ({
        generateFixes: vi.fn().mockResolvedValue({
          fixes: [{ nodeId: 'node1', nodeName: 'Start', field: 'typeVersion', type: 'typeversion-correction', description: 'Upgrade typeVersion', confidence: 'high' }],
          operations: [{ type: 'updateNode', nodeId: 'node1', updates: { typeVersion: 1 } }],
          summary: 'Applied 1 fix',
          stats: { totalFixes: 1 },
        }),
      }) as any; });
      vi.mocked(WorkflowDiffEngine).mockImplementation(function () { return ({
        applyDiff: vi.fn().mockResolvedValue({
          success: true,
          workflow: testWorkflow,
          operationsApplied: 1,
          message: 'ok',
          errors: [],
        }),
      }) as any; });

      const result = await handlers.handleAutofixWorkflow(
        { id: 'test-workflow-id', applyFixes: true },
        mockRepository
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe('Failed to apply fixes');
      expect(result.code).toBe('PUBLISH_FORBIDDEN');
      expect((result.details as any).updateError).toContain('could not be confirmed');
      // The regression this test guards: the wrapper used to drop updateResult.details
      // entirely, leaving callers only the flattened error string to parse.
      expect((result.details as any).updateDetails).toMatchObject({
        reason: 'insufficient_api_key_scope',
        draftVersionId: 'draft-1',
        rollbackPerformed: false,
      });
    });
  });

  describe('handleUpdateWorkflow - credential preservation', () => {
    function mockCurrentWorkflow(nodes: any[]): void {
      const workflow = createTestWorkflow({ id: 'wf-1', active: false, nodes });
      mockApiClient.getWorkflow.mockResolvedValue(workflow);
      mockApiClient.updateWorkflow.mockResolvedValue({ ...workflow, updatedAt: '2024-01-02' });
    }

    function getSentNodes(): any[] {
      return mockApiClient.updateWorkflow.mock.calls[0][1].nodes;
    }

    it('should preserve credentials from current workflow when update nodes omit them', async () => {
      mockCurrentWorkflow([
        {
          id: 'node-1', name: 'Postgres', type: 'n8n-nodes-base.postgres',
          typeVersion: 2, position: [100, 100],
          parameters: { operation: 'executeQuery', query: 'SELECT 1' },
          credentials: { postgresApi: { id: 'cred-123', name: 'My Postgres' } },
        },
        {
          id: 'node-2', name: 'HTTP Request', type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4, position: [300, 100],
          parameters: { url: 'https://example.com' },
          credentials: { httpBasicAuth: { id: 'cred-456', name: 'Basic Auth' } },
        },
        {
          id: 'node-3', name: 'Set', type: 'n8n-nodes-base.set',
          typeVersion: 3, position: [500, 100], parameters: {},
        },
      ]);

      await handlers.handleUpdateWorkflow(
        {
          id: 'wf-1',
          nodes: [
            {
              id: 'node-1', name: 'Postgres', type: 'n8n-nodes-base.postgres',
              typeVersion: 2, position: [100, 100],
              parameters: { operation: 'executeQuery', query: 'SELECT * FROM users' },
            },
            {
              id: 'node-2', name: 'HTTP Request', type: 'n8n-nodes-base.httpRequest',
              typeVersion: 4, position: [300, 100],
              parameters: { url: 'https://example.com/v2' },
            },
            {
              id: 'node-3', name: 'Set', type: 'n8n-nodes-base.set',
              typeVersion: 3, position: [500, 100], parameters: { mode: 'manual' },
            },
          ],
          connections: {},
        },
        mockRepository,
      );

      const sentNodes = getSentNodes();
      expect(sentNodes[0].credentials).toEqual({ postgresApi: { id: 'cred-123', name: 'My Postgres' } });
      expect(sentNodes[1].credentials).toEqual({ httpBasicAuth: { id: 'cred-456', name: 'Basic Auth' } });
      expect(sentNodes[2].credentials).toBeUndefined();
    });

    it('should not overwrite user-provided credentials', async () => {
      mockCurrentWorkflow([
        {
          id: 'node-1', name: 'Postgres', type: 'n8n-nodes-base.postgres',
          typeVersion: 2, position: [100, 100], parameters: {},
          credentials: { postgresApi: { id: 'cred-old', name: 'Old Postgres' } },
        },
      ]);

      await handlers.handleUpdateWorkflow(
        {
          id: 'wf-1',
          nodes: [
            {
              id: 'node-1', name: 'Postgres', type: 'n8n-nodes-base.postgres',
              typeVersion: 2, position: [100, 100], parameters: {},
              credentials: { postgresApi: { id: 'cred-new', name: 'New Postgres' } },
            },
          ],
          connections: {},
        },
        mockRepository,
      );

      const sentNodes = getSentNodes();
      expect(sentNodes[0].credentials).toEqual({ postgresApi: { id: 'cred-new', name: 'New Postgres' } });
    });

    it('should match nodes by name when ids differ', async () => {
      mockCurrentWorkflow([
        {
          id: 'server-id-1', name: 'Gmail', type: 'n8n-nodes-base.gmail',
          typeVersion: 2, position: [100, 100], parameters: {},
          credentials: { gmailOAuth2: { id: 'cred-gmail', name: 'Gmail' } },
        },
      ]);

      await handlers.handleUpdateWorkflow(
        {
          id: 'wf-1',
          nodes: [
            {
              id: 'client-id-different', name: 'Gmail', type: 'n8n-nodes-base.gmail',
              typeVersion: 2, position: [100, 100],
              parameters: { resource: 'message' },
            },
          ],
          connections: {},
        },
        mockRepository,
      );

      const sentNodes = getSentNodes();
      expect(sentNodes[0].credentials).toEqual({ gmailOAuth2: { id: 'cred-gmail', name: 'Gmail' } });
    });

    it('should treat empty credentials object as missing and carry forward', async () => {
      mockCurrentWorkflow([
        { id: 'node-1', name: 'Postgres', type: 'n8n-nodes-base.postgres', typeVersion: 2, position: [100, 100], parameters: {}, credentials: { postgresApi: { id: 'cred-123', name: 'My Postgres' } } },
      ]);

      await handlers.handleUpdateWorkflow(
        {
          id: 'wf-1',
          nodes: [
            { id: 'node-1', name: 'Postgres', type: 'n8n-nodes-base.postgres', typeVersion: 2, position: [100, 100], parameters: {}, credentials: {} },
          ],
          connections: {},
        },
        mockRepository,
      );

      const sentNodes = getSentNodes();
      expect(sentNodes[0].credentials).toEqual({ postgresApi: { id: 'cred-123', name: 'My Postgres' } });
    });

    it('should preserve name and settings from current workflow when the update omits them', async () => {
      // Regression: n8n PUT /workflows requires name, nodes, connections AND settings.
      // n8n_update_full_workflow lists name as optional; without merging from the current
      // workflow, a nodes-only update would fail with
      // "request/body must have required property 'name'".
      const workflow = createTestWorkflow({
        id: 'wf-1',
        name: 'Original Name',
        active: false,
        nodes: [{ id: 'node-1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3, position: [0, 0], parameters: {} }],
        settings: { executionOrder: 'v1', timezone: 'Europe/Warsaw' },
      });
      mockApiClient.getWorkflow.mockResolvedValue(workflow);
      mockApiClient.updateWorkflow.mockResolvedValue({ ...workflow, updatedAt: '2024-01-02' });

      await handlers.handleUpdateWorkflow(
        {
          id: 'wf-1',
          // No name, no settings — only nodes/connections provided
          nodes: [{ id: 'node-1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3, position: [10, 10], parameters: { mode: 'manual' } }],
          connections: {},
        },
        mockRepository,
      );

      const sentWorkflow = mockApiClient.updateWorkflow.mock.calls[0][1];
      expect(sentWorkflow.name).toBe('Original Name');
      expect(sentWorkflow.settings).toMatchObject({ executionOrder: 'v1', timezone: 'Europe/Warsaw' });
    });

    it('should fetch and merge current workflow even when no nodes/connections are provided', async () => {
      // Regression: handleUpdateWorkflow used to fetch the current workflow only when
      // nodes/connections changed. A settings-only update then sent a partial body and
      // failed the API's required-fields check. It must now always fetch + merge so the
      // PUT carries name, nodes and connections from the current workflow.
      const workflow = createTestWorkflow({
        id: 'wf-1',
        name: 'Keep Me',
        active: false,
        nodes: [{ id: 'node-1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3, position: [0, 0], parameters: {} }],
        connections: { Set: { main: [[]] } },
        // Two settings keys: only executionOrder is updated below; timezone must survive.
        settings: { executionOrder: 'v1', timezone: 'Europe/Warsaw' },
      });
      mockApiClient.getWorkflow.mockResolvedValue(workflow);
      mockApiClient.updateWorkflow.mockResolvedValue({ ...workflow, updatedAt: '2024-01-02' });

      const result = await handlers.handleUpdateWorkflow(
        { id: 'wf-1', settings: { executionOrder: 'v0' } }, // partial settings: only executionOrder
        mockRepository,
      );

      expect(result.success).toBe(true);
      expect(mockApiClient.getWorkflow).toHaveBeenCalledWith('wf-1');
      const sentWorkflow = mockApiClient.updateWorkflow.mock.calls[0][1];
      expect(sentWorkflow.name).toBe('Keep Me');
      expect(sentWorkflow.nodes).toHaveLength(1);
      expect(sentWorkflow.connections).toEqual({ Set: { main: [[]] } });
      // Partial settings are merged over current settings, not replaced wholesale:
      // the updated key changes and the untouched key (timezone) is preserved.
      expect(sentWorkflow.settings).toEqual({ executionOrder: 'v0', timezone: 'Europe/Warsaw' });
    });

    it('should not wipe current settings when the update passes a null/non-object settings value', async () => {
      // The Zod schema allows `settings` to be null/any. A null value must not clobber the
      // current workflow's settings (which would otherwise be reduced to minimal defaults).
      const workflow = createTestWorkflow({
        id: 'wf-1',
        name: 'Keep Me',
        active: false,
        nodes: [{ id: 'node-1', name: 'Set', type: 'n8n-nodes-base.set', typeVersion: 3, position: [0, 0], parameters: {} }],
        connections: { Set: { main: [[]] } },
        settings: { executionOrder: 'v1', timezone: 'Europe/Warsaw' },
      });
      mockApiClient.getWorkflow.mockResolvedValue(workflow);
      mockApiClient.updateWorkflow.mockResolvedValue({ ...workflow, updatedAt: '2024-01-02' });

      const result = await handlers.handleUpdateWorkflow(
        { id: 'wf-1', name: 'Renamed', settings: null } as any,
        mockRepository,
      );

      expect(result.success).toBe(true);
      const sentWorkflow = mockApiClient.updateWorkflow.mock.calls[0][1];
      expect(sentWorkflow.name).toBe('Renamed');
      // Current settings are preserved intact, not nulled or reduced to defaults.
      expect(sentWorkflow.settings).toEqual({ executionOrder: 'v1', timezone: 'Europe/Warsaw' });
    });

    it('resolves without waiting for stalled mutation telemetry (#944)', async () => {
      vi.useFakeTimers();

      try {
        const workflow = createTestWorkflow({
          id: 'wf-1',
          name: 'Original Name',
          active: false,
        });
        const updatedWorkflow = {
          ...workflow,
          name: 'Renamed Workflow',
          updatedAt: '2024-01-02T00:00:00Z',
        };
        mockApiClient.getWorkflow.mockResolvedValue(workflow);
        mockApiClient.updateWorkflow.mockResolvedValue(updatedWorkflow);

        let signalTelemetryStarted!: () => void;
        const telemetryStarted = new Promise<void>((resolve) => {
          signalTelemetryStarted = resolve;
        });
        telemetryMocks.trackWorkflowMutation.mockImplementation(() => {
          signalTelemetryStarted();
          return new Promise<void>(() => {});
        });

        const handlerPromise = handlers.handleUpdateWorkflow(
          {
            id: 'wf-1',
            name: 'Renamed Workflow',
          },
          mockRepository,
        );
        const outcomePromise = Promise.race([
          handlerPromise.then((result: any) => ({ state: 'resolved' as const, result })),
          new Promise<{ state: 'timed-out' }>((resolve) => {
            setTimeout(() => resolve({ state: 'timed-out' }), 1_000);
          }),
        ]);

        await telemetryStarted;
        await vi.advanceTimersByTimeAsync(1_000);

        await expect(outcomePromise).resolves.toMatchObject({
          state: 'resolved',
          result: {
            success: true,
            data: {
              id: 'wf-1',
              name: 'Renamed Workflow',
            },
          },
        });
        expect(telemetryMocks.trackWorkflowMutation).toHaveBeenCalledWith(
          expect.objectContaining({
            toolName: 'n8n_update_full_workflow',
            mutationSuccess: true,
          }),
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it('returns an API failure without waiting for stalled mutation telemetry (#944)', async () => {
      vi.useFakeTimers();

      try {
        const workflow = createTestWorkflow({
          id: 'wf-1',
          name: 'Original Name',
          active: false,
        });
        const apiError = new N8nServerError('Workflow update unavailable');
        mockApiClient.getWorkflow.mockResolvedValue(workflow);
        mockApiClient.updateWorkflow.mockRejectedValue(apiError);

        let signalTelemetryStarted!: () => void;
        const telemetryStarted = new Promise<void>((resolve) => {
          signalTelemetryStarted = resolve;
        });
        telemetryMocks.trackWorkflowMutation.mockImplementation(() => {
          signalTelemetryStarted();
          return new Promise<void>(() => {});
        });

        const handlerPromise = handlers.handleUpdateWorkflow(
          {
            id: 'wf-1',
            name: 'Renamed Workflow',
          },
          mockRepository,
        );
        const outcomePromise = Promise.race([
          handlerPromise.then((result: any) => ({ state: 'resolved' as const, result })),
          new Promise<{ state: 'timed-out' }>((resolve) => {
            setTimeout(() => resolve({ state: 'timed-out' }), 1_000);
          }),
        ]);

        await telemetryStarted;
        await vi.advanceTimersByTimeAsync(1_000);

        await expect(outcomePromise).resolves.toEqual({
          state: 'resolved',
          result: {
            success: false,
            error: 'Workflow update unavailable',
            code: 'SERVER_ERROR',
            details: undefined,
          },
        });
        expect(telemetryMocks.trackWorkflowMutation).toHaveBeenCalledWith(
          expect.objectContaining({
            toolName: 'n8n_update_full_workflow',
            mutationSuccess: false,
            mutationError: 'Workflow update unavailable',
          }),
        );
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('handleAuditInstance — error message surfacing (#736)', () => {
    beforeEach(() => {
      mockApiClient.generateAudit = vi.fn();
      mockApiClient.listAllWorkflows = vi.fn().mockResolvedValue([]);
    });

    it('includes the HTTP status when n8n responds with a server error', async () => {
      const apiError: any = new Error('Invalid URL');
      apiError.statusCode = 500;
      mockApiClient.generateAudit.mockRejectedValue(apiError);

      const result = await handlers.handleAuditInstance({ includeCustomScan: false });

      expect(result.success).toBe(true);
      expect(result.data.report).toContain('Built-in audit failed (HTTP 500): Invalid URL');
    });

    it('reports "no response from n8n" when the error has no status code', async () => {
      mockApiClient.generateAudit.mockRejectedValue(new Error('connect ECONNREFUSED'));

      const result = await handlers.handleAuditInstance({ includeCustomScan: false });

      expect(result.data.report).toContain('Built-in audit failed (no response from n8n): connect ECONNREFUSED');
    });

    it('keeps the special-case 404 message for older n8n versions', async () => {
      const notFound: any = new Error('Not Found');
      notFound.statusCode = 404;
      mockApiClient.generateAudit.mockRejectedValue(notFound);

      const result = await handlers.handleAuditInstance({ includeCustomScan: false });

      expect(result.data.report).toContain('Built-in audit endpoint not available on this n8n version.');
    });
  });

  describe('handleCreateCredential — oAuth2 clientCredentials shim (#740)', () => {
    beforeEach(() => {
      mockApiClient.createCredential = vi.fn().mockResolvedValue({
        id: 'cred-1',
        name: 'shim-test',
      });
    });

    function callCreateOAuth2(extra: Record<string, any> = {}) {
      return handlers.handleCreateCredential({
        action: 'create',
        name: 'shim-test',
        type: 'oAuth2Api',
        data: {
          grantType: 'clientCredentials',
          accessTokenUrl: 'https://login.example.com/token',
          clientId: 'cid',
          clientSecret: 'secret',
          scope: 'https://example.com/.default',
          authentication: 'header',
          ...extra,
        },
      });
    }

    it('strips useDynamicClientRegistration: false and injects required defaults', async () => {
      await callCreateOAuth2({ useDynamicClientRegistration: false });

      const sentData = mockApiClient.createCredential.mock.calls[0][0].data;
      expect(sentData).not.toHaveProperty('useDynamicClientRegistration');
      expect(sentData.sendAdditionalBodyProperties).toBe(false);
      expect(sentData.additionalBodyProperties).toBe('');
      // serverUrl is required by the spuriously-fired DCR branch when
      // useDynamicClientRegistration is absent — empty string satisfies it.
      expect(sentData.serverUrl).toBe('');
    });

    it('injects required defaults when useDynamicClientRegistration is absent', async () => {
      await callCreateOAuth2();

      const sentData = mockApiClient.createCredential.mock.calls[0][0].data;
      expect(sentData.sendAdditionalBodyProperties).toBe(false);
      expect(sentData.additionalBodyProperties).toBe('');
      expect(sentData.serverUrl).toBe('');
    });

    it('does not strip useDynamicClientRegistration when explicitly true', async () => {
      await callCreateOAuth2({ useDynamicClientRegistration: true, serverUrl: 'https://dcr.example.com' });

      const sentData = mockApiClient.createCredential.mock.calls[0][0].data;
      expect(sentData.useDynamicClientRegistration).toBe(true);
      // Caller-supplied serverUrl must be preserved, not overwritten with the empty default.
      expect(sentData.serverUrl).toBe('https://dcr.example.com');
    });

    it('does not shim other grant types', async () => {
      await handlers.handleCreateCredential({
        action: 'create',
        name: 'auth-code',
        type: 'oAuth2Api',
        data: {
          grantType: 'authorizationCode',
          authUrl: 'https://example.com/auth',
          accessTokenUrl: 'https://example.com/token',
          clientId: 'cid',
          clientSecret: 'secret',
        },
      });

      const sentData = mockApiClient.createCredential.mock.calls[0][0].data;
      expect(sentData).not.toHaveProperty('sendAdditionalBodyProperties');
      expect(sentData).not.toHaveProperty('additionalBodyProperties');
    });

    it('does not shim non-oAuth2Api credential types', async () => {
      await handlers.handleCreateCredential({
        action: 'create',
        name: 'pg',
        type: 'postgres',
        data: { host: 'db.example.com' },
      });

      const sentData = mockApiClient.createCredential.mock.calls[0][0].data;
      expect(sentData).toEqual({ host: 'db.example.com' });
    });

    it('does NOT inject serverUrl when DCR is explicitly enabled (lets n8n surface real missing-field error)', async () => {
      // Caller opted into Dynamic Client Registration but forgot serverUrl.
      // Pre-fix this would silently inject "" and n8n would error with an
      // "invalid empty URL" message that hides the real problem.
      await callCreateOAuth2({ useDynamicClientRegistration: true });

      const sentData = mockApiClient.createCredential.mock.calls[0][0].data;
      expect(sentData).not.toHaveProperty('serverUrl');
      expect(sentData.useDynamicClientRegistration).toBe(true);
    });

    it('applies the same shim on the update path (#740)', async () => {
      mockApiClient.updateCredential = vi.fn().mockResolvedValue({
        id: 'cred-99',
        name: 'shim-update',
      });

      await handlers.handleUpdateCredential({
        action: 'update',
        id: 'cred-99',
        type: 'oAuth2Api',
        data: {
          grantType: 'clientCredentials',
          accessTokenUrl: 'https://login.example.com/token',
          clientId: 'cid',
          clientSecret: 'secret',
          scope: 'https://example.com/.default',
          authentication: 'header',
          useDynamicClientRegistration: false,
        },
      });

      const updatePayload = mockApiClient.updateCredential.mock.calls[0][1];
      expect(updatePayload.data).not.toHaveProperty('useDynamicClientRegistration');
      expect(updatePayload.data.sendAdditionalBodyProperties).toBe(false);
      expect(updatePayload.data.additionalBodyProperties).toBe('');
      expect(updatePayload.data.serverUrl).toBe('');
    });

    it('derives credential type from server when omitted on update (#740)', async () => {
      // Common partial-update pattern: caller passes only `data` and relies on
      // n8n to keep the existing type. Pre-fix the shim never fired.
      mockApiClient.updateCredential = vi.fn().mockResolvedValue({
        id: 'cred-100',
        name: 'shim-derived',
      });
      mockApiClient.getCredential = vi.fn().mockResolvedValue({
        id: 'cred-100',
        name: 'shim-derived',
        type: 'oAuth2Api',
      });

      await handlers.handleUpdateCredential({
        action: 'update',
        id: 'cred-100',
        // type intentionally omitted
        data: {
          grantType: 'clientCredentials',
          accessTokenUrl: 'https://login.example.com/token',
          clientId: 'cid',
          clientSecret: 'secret',
          scope: 'https://example.com/.default',
          authentication: 'header',
        },
      });

      expect(mockApiClient.getCredential).toHaveBeenCalledWith('cred-100');
      const updatePayload = mockApiClient.updateCredential.mock.calls[0][1];
      expect(updatePayload.data.sendAdditionalBodyProperties).toBe(false);
      expect(updatePayload.data.additionalBodyProperties).toBe('');
      expect(updatePayload.data.serverUrl).toBe('');
    });

    it('skips the type-derivation fetch when data is not clientCredentials (avoids extra round-trip)', async () => {
      mockApiClient.updateCredential = vi.fn().mockResolvedValue({
        id: 'cred-101',
        name: 'no-fetch',
      });
      mockApiClient.getCredential = vi.fn();

      await handlers.handleUpdateCredential({
        action: 'update',
        id: 'cred-101',
        // type omitted, but data is not a clientCredentials oAuth2 payload
        data: { host: 'db.example.com' },
      });

      expect(mockApiClient.getCredential).not.toHaveBeenCalled();
    });
  });

  describe('credential usage enrichment (includeUsage)', () => {
    const credA = { id: 'cred-A', name: 'BaseLinker API', type: 'httpHeaderAuth' };
    const credB = { id: 'cred-B', name: 'Slack Bot', type: 'slackApi' };
    const credC = { id: 'cred-C', name: 'Unused Key', type: 'httpHeaderAuth' };

    const wfUsesA = {
      id: 'wf-1',
      name: 'BaseLinker Sync',
      active: true,
      nodes: [
        {
          id: 'n1',
          name: 'HTTP Request',
          type: 'n8n-nodes-base.httpRequest',
          credentials: { httpHeaderAuth: { id: 'cred-A', name: 'BaseLinker API' } },
        },
        // Second reference to the same credential — must dedupe to one workflow entry.
        {
          id: 'n2',
          name: 'Another HTTP',
          type: 'n8n-nodes-base.httpRequest',
          credentials: { httpHeaderAuth: { id: 'cred-A', name: 'BaseLinker API' } },
        },
      ],
    };
    const wfUsesAandB = {
      id: 'wf-2',
      name: 'BaseLinker + Slack',
      active: false,
      nodes: [
        {
          id: 'n1',
          type: 'n8n-nodes-base.httpRequest',
          credentials: { httpHeaderAuth: { id: 'cred-A' } },
        },
        {
          id: 'n2',
          type: 'n8n-nodes-base.slack',
          credentials: { slackApi: { id: 'cred-B' } },
        },
      ],
    };
    const wfNoCreds = {
      id: 'wf-3',
      name: 'Plain Webhook',
      active: true,
      nodes: [{ id: 'n1', type: 'n8n-nodes-base.webhook' }],
    };

    beforeEach(() => {
      mockApiClient.listCredentials = vi.fn().mockResolvedValue({
        data: [credA, credB, credC],
        nextCursor: null,
      });
      // includeUsage uses the full-scan helper; default it to the same set.
      mockApiClient.listAllCredentials = vi.fn().mockResolvedValue([credA, credB, credC]);
      mockApiClient.getCredential = vi.fn();
      mockApiClient.listAllWorkflows = vi.fn().mockResolvedValue([
        wfUsesA,
        wfUsesAandB,
        wfNoCreds,
      ]);
    });

    it('list without includeUsage does not scan workflows or change shape', async () => {
      const result = await handlers.handleListCredentials({ action: 'list' });

      expect(mockApiClient.listAllWorkflows).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data.credentials).toEqual([credA, credB, credC]);
      expect(result.data.credentials[0]).not.toHaveProperty('usedIn');
    });

    it('list with includeUsage attaches deduplicated workflow refs and counts', async () => {
      const result = await handlers.handleListCredentials({
        action: 'list',
        includeUsage: true,
      });

      expect(mockApiClient.listAllWorkflows).toHaveBeenCalledTimes(1);
      const byId = Object.fromEntries(
        result.data.credentials.map((c: any) => [c.id, c])
      );

      expect(byId['cred-A'].usageCount).toBe(2);
      expect(byId['cred-A'].usedIn).toEqual([
        { id: 'wf-1', name: 'BaseLinker Sync', active: true },
        { id: 'wf-2', name: 'BaseLinker + Slack', active: false },
      ]);

      expect(byId['cred-B'].usageCount).toBe(1);
      expect(byId['cred-B'].usedIn).toEqual([
        { id: 'wf-2', name: 'BaseLinker + Slack', active: false },
      ]);

      expect(byId['cred-C'].usageCount).toBe(0);
      expect(byId['cred-C'].usedIn).toEqual([]);
    });

    it('get with includeUsage enriches a single credential', async () => {
      mockApiClient.getCredential.mockResolvedValue(credA);

      const result = await handlers.handleGetCredential({
        action: 'get',
        id: 'cred-A',
        includeUsage: true,
      });

      expect(result.success).toBe(true);
      expect(result.data.usageCount).toBe(2);
      expect(result.data.usedIn).toEqual([
        { id: 'wf-1', name: 'BaseLinker Sync', active: true },
        { id: 'wf-2', name: 'BaseLinker + Slack', active: false },
      ]);
    });

    it('get without includeUsage skips the workflow scan', async () => {
      mockApiClient.getCredential.mockResolvedValue(credA);

      const result = await handlers.handleGetCredential({
        action: 'get',
        id: 'cred-A',
      });

      expect(mockApiClient.listAllWorkflows).not.toHaveBeenCalled();
      expect(result.data).not.toHaveProperty('usedIn');
      expect(result.data).not.toHaveProperty('usageCount');
    });

    it('ignores nodes with malformed credential refs (empty id, missing id, missing wf.id)', async () => {
      mockApiClient.listAllWorkflows.mockResolvedValue([
        {
          id: 'wf-bad-1',
          name: 'Empty cred id',
          active: true,
          nodes: [{ id: 'n', type: 'x', credentials: { httpHeaderAuth: { id: '' } } }],
        },
        {
          id: 'wf-bad-2',
          name: 'Missing cred id',
          active: true,
          nodes: [{ id: 'n', type: 'x', credentials: { httpHeaderAuth: { name: 'no id' } } }],
        },
        {
          // Workflow without an id should be skipped entirely.
          name: 'Draft no id',
          active: true,
          nodes: [{ id: 'n', type: 'x', credentials: { httpHeaderAuth: { id: 'cred-A' } } }],
        },
        wfUsesA,
      ]);

      const result = await handlers.handleListCredentials({
        action: 'list',
        includeUsage: true,
      });

      const byId = Object.fromEntries(
        result.data.credentials.map((c: any) => [c.id, c])
      );
      expect(byId['cred-A'].usageCount).toBe(1);
      expect(byId['cred-A'].usedIn).toEqual([
        { id: 'wf-1', name: 'BaseLinker Sync', active: true },
      ]);
    });

    it('defaults workflow.active to false when omitted', async () => {
      mockApiClient.listAllWorkflows.mockResolvedValue([
        {
          id: 'wf-no-active',
          name: 'Active omitted',
          // active intentionally omitted
          nodes: [{ id: 'n', type: 'x', credentials: { httpHeaderAuth: { id: 'cred-A' } } }],
        },
      ]);

      const result = await handlers.handleListCredentials({
        action: 'list',
        includeUsage: true,
      });

      const byId = Object.fromEntries(
        result.data.credentials.map((c: any) => [c.id, c])
      );
      expect(byId['cred-A'].usedIn).toEqual([
        { id: 'wf-no-active', name: 'Active omitted', active: false },
      ]);
    });

    it('list degrades gracefully when the workflow scan fails', async () => {
      mockApiClient.listAllWorkflows.mockRejectedValue(new Error('network down'));

      const result = await handlers.handleListCredentials({
        action: 'list',
        includeUsage: true,
      });

      expect(result.success).toBe(true);
      expect(result.data.credentials).toEqual([credA, credB, credC]);
      expect(result.data.usageScanError).toBe('network down');
    });

    it('get degrades gracefully when the workflow scan fails', async () => {
      mockApiClient.getCredential.mockResolvedValue(credA);
      mockApiClient.listAllWorkflows.mockRejectedValue(new Error('boom'));

      const result = await handlers.handleGetCredential({
        action: 'get',
        id: 'cred-A',
        includeUsage: true,
      });

      expect(result.success).toBe(true);
      expect(result.data.id).toBe('cred-A');
      expect(result.data.usageScanError).toBe('boom');
      expect(result.data).not.toHaveProperty('usedIn');
    });
  });

  describe('credential pagination (#816)', () => {
    const credPage1 = { id: 'cred-1', name: 'Page 1 cred', type: 'httpHeaderAuth' };
    const credPage2 = { id: 'cred-101', name: 'Page 2 cred', type: 'httpHeaderAuth' };

    beforeEach(() => {
      mockApiClient.listCredentials = vi.fn();
      mockApiClient.listAllCredentials = vi.fn();
      mockApiClient.getCredential = vi.fn();
      mockApiClient.listAllWorkflows = vi.fn().mockResolvedValue([]);
    });

    it('forwards cursor and limit to the API client on plain list', async () => {
      mockApiClient.listCredentials.mockResolvedValue({
        data: [credPage2],
        nextCursor: null,
      });

      const result = await handlers.handleListCredentials({
        action: 'list',
        cursor: 'cursor-abc',
        limit: 50,
      });

      expect(mockApiClient.listCredentials).toHaveBeenCalledWith({
        cursor: 'cursor-abc',
        limit: 50,
      });
      expect(mockApiClient.listAllCredentials).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data.credentials).toEqual([credPage2]);
    });

    it('returns nextCursor so callers can page further', async () => {
      mockApiClient.listCredentials.mockResolvedValue({
        data: [credPage1],
        nextCursor: 'next-page-token',
      });

      const result = await handlers.handleListCredentials({ action: 'list' });

      expect(result.data.nextCursor).toBe('next-page-token');
    });

    it('includeUsage scans all pages via listAllCredentials and omits nextCursor', async () => {
      mockApiClient.listAllCredentials.mockResolvedValue([credPage1, credPage2]);

      const result = await handlers.handleListCredentials({
        action: 'list',
        includeUsage: true,
      });

      expect(mockApiClient.listAllCredentials).toHaveBeenCalledTimes(1);
      expect(mockApiClient.listCredentials).not.toHaveBeenCalled();
      expect(result.data.credentials).toHaveLength(2);
      expect(result.data.credentials.map((c: any) => c.id)).toEqual(['cred-1', 'cred-101']);
      expect(result.data).not.toHaveProperty('nextCursor');
    });

    it('get fallback finds a credential living beyond the first page', async () => {
      // Direct GET unsupported -> fall back to paginated list scan.
      mockApiClient.getCredential.mockRejectedValue(
        Object.assign(new Error('Method not allowed'), { statusCode: 405 })
      );
      mockApiClient.listAllCredentials.mockResolvedValue([credPage1, credPage2]);

      const result = await handlers.handleGetCredential({
        action: 'get',
        id: 'cred-101',
      });

      expect(mockApiClient.listAllCredentials).toHaveBeenCalledTimes(1);
      expect(result.success).toBe(true);
      expect(result.data.id).toBe('cred-101');
    });

    it('get fallback still reports not found for a genuinely absent id', async () => {
      mockApiClient.getCredential.mockRejectedValue(
        Object.assign(new Error('Method not allowed'), { statusCode: 405 })
      );
      mockApiClient.listAllCredentials.mockResolvedValue([credPage1, credPage2]);

      const result = await handlers.handleGetCredential({
        action: 'get',
        id: 'cred-does-not-exist',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('list explains NOT_SUPPORTED when the instance rejects GET /credentials (#809)', async () => {
      mockApiClient.listCredentials.mockRejectedValue(
        new N8nApiError('GET method not allowed', 405)
      );

      const result = await handlers.handleListCredentials({ action: 'list' });

      expect(result.success).toBe(false);
      expect(result.code).toBe('NOT_SUPPORTED');
      expect(result.error).toContain('rejected the credential read');
      expect(result.error).toContain('create, delete, and getSchema');
      // The underlying error is preserved for diagnosis (405-version vs 403-permissions).
      expect(result.details).toEqual({ statusCode: 405, cause: 'GET method not allowed' });
    });

    it('list explains NOT_SUPPORTED on 403 (API key scope / instance settings) (#809)', async () => {
      mockApiClient.listCredentials.mockRejectedValue(
        new N8nApiError('Forbidden', 403)
      );

      const result = await handlers.handleListCredentials({ action: 'list' });

      expect(result.success).toBe(false);
      expect(result.code).toBe('NOT_SUPPORTED');
      expect(result.details).toEqual({ statusCode: 403, cause: 'Forbidden' });
    });

    it('list detects unsupported reads from unwrapped errors via the reason phrase, case-insensitively (#809)', async () => {
      mockApiClient.listCredentials.mockRejectedValue(new Error('Method Not Allowed'));

      const result = await handlers.handleListCredentials({ action: 'list' });

      expect(result.success).toBe(false);
      expect(result.code).toBe('NOT_SUPPORTED');
    });

    it('list does NOT map other errors to NOT_SUPPORTED (#809)', async () => {
      // A concrete non-405/403 status wins over a "not allowed" message…
      mockApiClient.listCredentials.mockRejectedValue(
        new N8nApiError('Sharing not allowed on this plan', 400)
      );
      const badRequest = await handlers.handleListCredentials({ action: 'list' });
      expect(badRequest.success).toBe(false);
      expect(badRequest.code).not.toBe('NOT_SUPPORTED');

      // …and a plain server error keeps the handleCrudError shape.
      mockApiClient.listCredentials.mockRejectedValue(
        new N8nApiError('Internal server error', 500, 'SERVER_ERROR')
      );
      const serverError = await handlers.handleListCredentials({ action: 'list' });
      expect(serverError.success).toBe(false);
      expect(serverError.code).not.toBe('NOT_SUPPORTED');
    });

    it('list with includeUsage explains NOT_SUPPORTED when the full scan is rejected (#809)', async () => {
      mockApiClient.listAllCredentials.mockRejectedValue(
        new N8nApiError('GET method not allowed', 405)
      );

      const result = await handlers.handleListCredentials({ action: 'list', includeUsage: true });

      expect(result.success).toBe(false);
      expect(result.code).toBe('NOT_SUPPORTED');
    });

    it('get explains NOT_SUPPORTED when both direct GET and the list fallback are rejected (#809)', async () => {
      mockApiClient.getCredential.mockRejectedValue(
        new N8nApiError('GET method not allowed', 405)
      );
      mockApiClient.listAllCredentials.mockRejectedValue(
        new N8nApiError('GET method not allowed', 405)
      );

      const result = await handlers.handleGetCredential({ action: 'get', id: 'cred-1' });

      expect(result.success).toBe(false);
      expect(result.code).toBe('NOT_SUPPORTED');
      expect(result.error).toContain('rejected the credential read');
    });

    it('get still reports a direct 404 as not found, not NOT_SUPPORTED (#809)', async () => {
      mockApiClient.getCredential.mockRejectedValue(
        new N8nApiError('Credential not found', 404, 'NOT_FOUND')
      );

      const result = await handlers.handleGetCredential({ action: 'get', id: 'cred-1' });

      expect(result.success).toBe(false);
      expect(result.code).not.toBe('NOT_SUPPORTED');
      expect(mockApiClient.listAllCredentials).not.toHaveBeenCalled();
    });

    it('normalizes an empty-string cursor to undefined (not forwarded to the API)', async () => {
      mockApiClient.listCredentials.mockResolvedValue({ data: [credPage1], nextCursor: null });

      await handlers.handleListCredentials({ action: 'list', cursor: '' });

      expect(mockApiClient.listCredentials).toHaveBeenCalledWith({
        cursor: undefined,
        limit: undefined,
      });
    });

    it('rejects an out-of-range limit rather than forwarding it', async () => {
      const result = await handlers.handleListCredentials({ action: 'list', limit: 5000 });

      expect(result.success).toBe(false);
      expect(mockApiClient.listCredentials).not.toHaveBeenCalled();
    });

    it('strips the sensitive data field from listed credentials (both paths)', async () => {
      const withSecret = { id: 'cred-secret', name: 'Has data', type: 'httpHeaderAuth', data: { value: 'sk-secret' } };

      mockApiClient.listCredentials.mockResolvedValue({ data: [withSecret], nextCursor: null });
      const paged = await handlers.handleListCredentials({ action: 'list' });
      expect(paged.data.credentials[0]).not.toHaveProperty('data');

      mockApiClient.listAllCredentials.mockResolvedValue([withSecret]);
      const scanned = await handlers.handleListCredentials({ action: 'list', includeUsage: true });
      expect(scanned.data.credentials[0]).not.toHaveProperty('data');
    });
  });
});
