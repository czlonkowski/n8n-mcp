import { readFileSync } from 'fs';
import path from 'path';
import { describe, it, expect, vi } from 'vitest';
import { createHostOriginGuard, isPlaceholderAuthToken } from '../../../src/utils/http-hardening';

describe('isPlaceholderAuthToken', () => {
  it('accepts a generated token', () => {
    expect(isPlaceholderAuthToken('q3Jt0m8Yb1rVwz5XkLh2NcPd7GfSa9Ue')).toBe(false);
  });

  it('refuses any literal AUTH_TOKEN assigned in the shipped templates and guides', () => {
    const root = path.resolve(__dirname, '../../..');
    for (const file of ['.env.example', '.env.docker', 'docker/README.md', 'docs/N8N_DEPLOYMENT.md', 'docs/HTTP_DEPLOYMENT.md', 'docs/DOCKER_TROUBLESHOOTING.md']) {
      const text = readFileSync(path.join(root, file), 'utf-8');
      for (const [, token] of text.matchAll(/\bAUTH_TOKEN"?[=:] ?"?([A-Za-z<][^"\n\\$]*?)(?="|\s*\\|\s*$|\s+#)/gm)) {
        expect(isPlaceholderAuthToken(token), `${file}: ${token}`).toBe(true);
      }
    }
  });
});

describe('createHostOriginGuard', () => {
  function status(env: Record<string, string>, headers: Record<string, string>, path = '/mcp'): number {
    let code = 0;
    const res = { status: (value: number) => { code = value; return { json: vi.fn() }; } };
    createHostOriginGuard(env)({ path, headers } as any, res as any, () => { code = 200; });
    return code;
  }

  it('checks nothing by default', () => {
    expect(status({}, { host: 'a.example', origin: 'https://b.example' })).toBe(200);
  });

  it('limits hosts, with or without a port', () => {
    const env = { N8N_MCP_ALLOWED_HOSTS: 'localhost, mcp.example:8443, [::1]' };
    for (const host of ['localhost', 'LOCALHOST:3000', 'mcp.example:8443', '[::1]:3000']) {
      expect(status(env, { host }), host).toBe(200);
    }
    for (const host of ['a.example', 'mcp.example', 'localhost.a.example:3000', '']) {
      expect(status(env, { host }), host).toBe(403);
    }
    expect(status(env, {})).toBe(403);
    expect(status(env, { host: '10.0.0.5:3000' }, '/health')).toBe(200);
  });

  it('limits browser origins and lets requests without one through', () => {
    const env = { N8N_MCP_ALLOWED_ORIGINS: 'https://client.example:443/, https://münchen.example' };
    expect(status(env, {})).toBe(200);
    expect(status(env, { origin: 'https://client.example' })).toBe(200);
    expect(status(env, { origin: 'https://xn--mnchen-3ya.example' })).toBe(200);
    expect(status(env, { origin: 'https://other.example' })).toBe(403);
    expect(status(env, { origin: 'null' })).toBe(403);
  });
});
