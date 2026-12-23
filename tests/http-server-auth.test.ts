import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { EventEmitter } from 'events';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockedFunction } from 'vitest';

// Import the actual functions we'll be testing
import { loadAuthToken, startFixedHTTPServer } from '../src/http-server';

// Mock dependencies
vi.mock('../src/utils/logger', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn()
  },
  Logger: vi.fn().mockImplementation(() => ({
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn()
  })),
  LogLevel: {
    ERROR: 0,
    WARN: 1,
    INFO: 2,
    DEBUG: 3
  }
}));

vi.mock('dotenv');

// Mock other dependencies to prevent side effects
vi.mock('../src/mcp/server', () => ({
  N8NDocumentationMCPServer: vi.fn().mockImplementation(() => ({
    executeTool: vi.fn()
  }))
}));

vi.mock('../src/mcp/tools', () => ({
  n8nDocumentationToolsFinal: []
}));

vi.mock('../src/mcp/tools-n8n-manager', () => ({
  n8nManagementTools: []
}));

vi.mock('../src/utils/version', () => ({
  PROJECT_VERSION: '2.7.4'
}));

vi.mock('../src/config/n8n-api', () => ({
  isN8nApiConfigured: vi.fn().mockReturnValue(false)
}));

vi.mock('../src/utils/url-detector', () => ({
  getStartupBaseUrl: vi.fn().mockReturnValue('http://localhost:3000'),
  formatEndpointUrls: vi.fn().mockReturnValue({
    health: 'http://localhost:3000/health',
    mcp: 'http://localhost:3000/mcp'
  }),
  detectBaseUrl: vi.fn().mockReturnValue('http://localhost:3000')
}));

// Create mock server instance
const mockServer = {
  on: vi.fn(),
  close: vi.fn((callback) => callback())
};

// Mock Express to prevent server from starting
const mockExpressApp = {
  use: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  listen: vi.fn((port: any, host: any, callback: any) => {
    // Call the callback immediately to simulate server start
    if (callback) callback();
    return mockServer;
  }),
  set: vi.fn()
};

vi.mock('express', () => {
  const express: any = vi.fn(() => mockExpressApp);
  express.json = vi.fn();
  express.urlencoded = vi.fn();
  express.static = vi.fn();
  express.Request = {};
  express.Response = {};
  express.NextFunction = {};
  return { default: express };
});

describe('HTTP Server Authentication', () => {
  const originalEnv = process.env;
  let tempDir: string;
  let authTokenFile: string;

  beforeEach(() => {
    // Reset modules and environment
    vi.clearAllMocks();
    vi.resetModules();
    process.env = { ...originalEnv };
    
    // Create temporary directory for test files
    tempDir = join(tmpdir(), `http-server-auth-test-${Date.now()}`);
    mkdirSync(tempDir, { recursive: true });
    authTokenFile = join(tempDir, 'auth-token');
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
    
    // Clean up temporary directory
    try {
      rmSync(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('loadAuthToken', () => {
    it('should load token when AUTH_TOKEN environment variable is set', () => {
      process.env.AUTH_TOKEN = 'test-token-from-env';
      delete process.env.AUTH_TOKEN_FILE;

      const token = loadAuthToken();
      expect(token).toBe('test-token-from-env');
    });

    it('should load token from file when only AUTH_TOKEN_FILE is set', () => {
      delete process.env.AUTH_TOKEN;
      process.env.AUTH_TOKEN_FILE = authTokenFile;
      
      // Write test token to file
      writeFileSync(authTokenFile, 'test-token-from-file\n');

      const token = loadAuthToken();
      expect(token).toBe('test-token-from-file');
    });

    it('should trim whitespace when reading token from file', () => {
      delete process.env.AUTH_TOKEN;
      process.env.AUTH_TOKEN_FILE = authTokenFile;
      
      // Write token with whitespace
      writeFileSync(authTokenFile, '  test-token-with-spaces  \n\n');

      const token = loadAuthToken();
      expect(token).toBe('test-token-with-spaces');
    });

    it('should prefer AUTH_TOKEN when both variables are set', () => {
      process.env.AUTH_TOKEN = 'env-token';
      process.env.AUTH_TOKEN_FILE = authTokenFile;
      writeFileSync(authTokenFile, 'file-token');

      const token = loadAuthToken();
      expect(token).toBe('env-token');
    });

    it('should return null when AUTH_TOKEN_FILE points to non-existent file', async () => {
      delete process.env.AUTH_TOKEN;
      process.env.AUTH_TOKEN_FILE = join(tempDir, 'non-existent-file');

      // Import logger to check calls
      const { logger } = await import('../src/utils/logger');
      
      // Clear any previous mock calls
      vi.clearAllMocks();
      
      const token = loadAuthToken();
      expect(token).toBeNull();
      expect(logger.error).toHaveBeenCalled();
      const errorCall = (logger.error as MockedFunction<any>).mock.calls[0];
      expect(errorCall[0]).toContain('Failed to read AUTH_TOKEN_FILE');
      // Check that the second argument exists and is truthy (the error object)
      expect(errorCall[1]).toBeTruthy();
    });

    it('should return null when no auth variables are set', () => {
      delete process.env.AUTH_TOKEN;
      delete process.env.AUTH_TOKEN_FILE;

      const token = loadAuthToken();
      expect(token).toBeNull();
    });
  });

  describe('validateEnvironment', () => {
    it('should exit process when no auth token is available', async () => {
      delete process.env.AUTH_TOKEN;
      delete process.env.AUTH_TOKEN_FILE;

      const mockExit = vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
        throw new Error('Process exited');
      });

      // validateEnvironment is called when starting the server
      await expect(async () => {
        await startFixedHTTPServer();
      }).rejects.toThrow('Process exited');

      expect(mockExit).toHaveBeenCalledWith(1);
      mockExit.mockRestore();
    });

    it.each(['production', 'development'] as const)('refuses to start with a placeholder token in %s', async (nodeEnv) => {
      process.env.AUTH_TOKEN = 'your-secure-token-here';
      process.env.NODE_ENV = nodeEnv;

      const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => {
        throw new Error('Process exited');
      });

      try {
        await expect(startFixedHTTPServer()).rejects.toThrow('Process exited');
        expect(mockExit).toHaveBeenCalledWith(1);
        expect(mockExpressApp.listen).not.toHaveBeenCalled();
      } finally {
        mockExit.mockRestore();
      }
    });

    it('should warn when token length is less than 32 characters', async () => {
      process.env.AUTH_TOKEN = 'short-token';

      // Import logger to check calls
      const { logger } = await import('../src/utils/logger');
      
      // Clear any previous mock calls
      vi.clearAllMocks();
      
      // Ensure the mock server is properly configured
      mockExpressApp.listen.mockReturnValue(mockServer);
      mockServer.on.mockReturnValue(undefined);
      
      // Start the server which will trigger validateEnvironment
      await startFixedHTTPServer();
      
      expect(logger.warn).toHaveBeenCalledWith(
        'AUTH_TOKEN should be at least 32 characters for security'
      );
    });
  });

  describe('POST /mcp body size', () => {
    const token = 'body-size-test-token-with-more-than-32-characters';
    const limit = 10 * 1024 * 1024;

    async function getMcpHandler() {
      process.env.AUTH_TOKEN = token;
      process.env.NODE_ENV = 'development';
      mockExpressApp.listen.mockReturnValue(mockServer);
      await startFixedHTTPServer();
      const call = mockExpressApp.post.mock.calls.find((c: any[]) => c[0] === '/mcp');
      return call![1] as (req: any, res: any) => Promise<void>;
    }

    function makeReq(headers: Record<string, string>) {
      const req: any = new EventEmitter();
      req.headers = headers;
      req.ip = '127.0.0.1';
      req.get = (name: string) => headers[name.toLowerCase()];
      req.pause = vi.fn();
      req.destroy = vi.fn();
      return req;
    }

    function makeRes() {
      const res: any = new EventEmitter();
      res.headersSent = false;
      res.setHeader = vi.fn();
      res.status = vi.fn(() => res);
      res.json = vi.fn(() => {
        res.headersSent = true;
        res.emit('finish');
        return res;
      });
      return res;
    }

    it('rejects a declared body above the limit with 413', async () => {
      const handler = await getMcpHandler();
      const req = makeReq({ authorization: `Bearer ${token}`, 'content-length': String(limit + 1) });
      const res = makeRes();

      await handler(req, res);

      expect(res.status).toHaveBeenCalledWith(413);
      expect(req.listenerCount('data')).toBe(0);
      expect(req.destroy).toHaveBeenCalled();
    });

    it('stops reading a streamed body once it passes the limit', async () => {
      const handler = await getMcpHandler();
      const req = makeReq({ authorization: `Bearer ${token}` });
      const res = makeRes();

      await handler(req, res);
      const chunk = Buffer.alloc(1024 * 1024, 0x20);
      for (let i = 0; i < 12; i++) req.emit('data', chunk);
      req.emit('end');

      expect(res.status).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(413);
      expect(res.json).toHaveBeenCalledTimes(1);
      expect(req.pause).toHaveBeenCalled();
      expect(req.destroy).toHaveBeenCalled();
    });

    it('checks the token before reading the body', async () => {
      const handler = await getMcpHandler();
      const req = makeReq({ authorization: 'Bearer wrong-token', 'content-length': String(limit + 1) });
      const res = makeRes();

      await handler(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(req.listenerCount('data')).toBe(0);
    });

    it('handles a body under the limit', async () => {
      const handler = await getMcpHandler();
      const body = JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/list', params: {} });
      const req = makeReq({ authorization: `Bearer ${token}`, 'content-length': String(Buffer.byteLength(body)) });
      const res = makeRes();

      await handler(req, res);
      req.emit('data', Buffer.from(body));
      req.emit('end');
      await new Promise(resolve => setImmediate(resolve));

      expect(res.status).not.toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ id: 7, result: expect.anything() }));
    });
  });

  describe('Integration test scenarios', () => {
    it('should authenticate successfully when token is loaded from file', () => {
      // This is more of an integration test placeholder
      // In a real scenario, you'd start the server and make HTTP requests
      
      writeFileSync(authTokenFile, 'very-secure-token-with-more-than-32-characters');
      process.env.AUTH_TOKEN_FILE = authTokenFile;
      delete process.env.AUTH_TOKEN;

      const token = loadAuthToken();
      expect(token).toBe('very-secure-token-with-more-than-32-characters');
    });

    it('should load token when using Docker secrets pattern', () => {
      // Docker secrets are typically mounted at /run/secrets/
      const dockerSecretPath = join(tempDir, 'run', 'secrets', 'auth_token');
      mkdirSync(join(tempDir, 'run', 'secrets'), { recursive: true });
      writeFileSync(dockerSecretPath, 'docker-secret-token');
      
      process.env.AUTH_TOKEN_FILE = dockerSecretPath;
      delete process.env.AUTH_TOKEN;

      const token = loadAuthToken();
      expect(token).toBe('docker-secret-token');
    });
  });
});