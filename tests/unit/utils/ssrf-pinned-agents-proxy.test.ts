import http from 'http';
import type { AddressInfo } from 'net';
import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SSRFProtection } from '../../../src/utils/ssrf-protection';

// #1284: these use real sockets and the real axios proxy code, because the bug
// was in how axios hands our agents' options to the connection it opens to the
// proxy. TEST-NET-1 is never routable, so a proxy connection that is wrongly
// pinned to it cannot reach the local proxy below.
const PINNED = [{ address: '192.0.2.1', family: 4 as const }];

describe('pinned agents behind an HTTP proxy', () => {
  let proxy: http.Server;
  let proxyPort: number;
  let seen: string[];

  beforeEach(async () => {
    seen = [];
    proxy = http.createServer((req, res) => {
      seen.push(`${req.method} ${req.url}`);
      res.end('via proxy');
    });
    proxy.on('connect', (req, socket) => {
      seen.push(`CONNECT ${req.url}`);
      socket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    });
    await new Promise<void>(resolve => proxy.listen(0, 'localhost', resolve));
    proxyPort = (proxy.address() as AddressInfo).port;

    for (const name of ['http_proxy', 'https_proxy', 'all_proxy', 'no_proxy']) {
      vi.stubEnv(name, '');
      vi.stubEnv(name.toUpperCase(), '');
    }
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await new Promise(resolve => proxy.close(resolve));
  });

  const get = (url: string) =>
    axios.get(url, {
      ...SSRFProtection.createPinnedAgents(PINNED),
      maxRedirects: 0,
      timeout: 1000,
      proxy: undefined,
    });

  it('opens the CONNECT tunnel for an https target on the proxy itself', async () => {
    vi.stubEnv('HTTPS_PROXY', `http://localhost:${proxyPort}`);

    await expect(get('https://n8n.example.test/api/v1/workflows')).rejects.toThrow();

    expect(seen).toEqual(['CONNECT n8n.example.test:443']);
  });

  it.each(['HTTP_PROXY', 'http_proxy', 'ALL_PROXY'])(
    'sends an http target to the proxy set in %s',
    async name => {
      vi.stubEnv(name, `http://localhost:${proxyPort}`);

      const response = await get('http://n8n.example.test/api/v1/workflows');

      expect(response.data).toBe('via proxy');
      expect(seen).toEqual(['GET http://n8n.example.test/api/v1/workflows']);
    }
  );

  it('keeps every other host and port pinned while a proxy is configured', () => {
    vi.stubEnv('HTTP_PROXY', `http://localhost:${proxyPort}`);
    const lookupFor = (host: string, port: number) => {
      const connect = vi
        .spyOn(http.Agent.prototype as any, 'createConnection')
        .mockReturnValue({} as any);
      const { httpAgent } = SSRFProtection.createPinnedAgents(PINNED);
      (httpAgent as any).createConnection({ host, port });
      const options = connect.mock.calls[0]?.[0] as any;
      connect.mockRestore();
      return options.lookup;
    };
    const resolve = (lookup: any) => {
      let address: string | undefined;
      lookup('ignored.example.test', {}, (_err: unknown, result: string) => {
        address = result;
      });
      return address;
    };

    expect(resolve(lookupFor('n8n.example.test', 80))).toBe('192.0.2.1');
    expect(resolve(lookupFor('rebind.example.test', proxyPort))).toBe('192.0.2.1');
    expect(resolve(lookupFor('localhost', 5678))).toBe('192.0.2.1');
    expect(lookupFor('localhost', proxyPort)).toBeUndefined();
  });
});
