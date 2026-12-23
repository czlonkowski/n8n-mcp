import type { RequestHandler } from 'express';
import { logger } from './logger';

// SECURITY (GHSA-c7r7-v66x-x6vv): example tokens from the templates and
// documentation, compared in lower case. They are public and never valid.
const PLACEHOLDER_AUTH_TOKENS = new Set([
  'replace_this_auth_token_32_chars_min_abcdefgh',
  'your-secure-token-here',
  'your-secure-token-32-chars-min',
  'your-secure-32-char-token',
  'your-auth-token-here',
  'your_auth_token_here',
  'your_auth_token',
  'your-token',
  'your-auth-token',
  'your-token-here',
  'your-secure-token',
  'your-secure-auth-token-here',
  'your-secure-token-min-32-chars',
  'your-secure-token-minimum-32-characters',
  'your-generated-token-here',
  'your-generated-secure-token-here',
  'development-token-change-in-production',
  'docker-test-token',
  'secure-random-32-char-token',
  'test-secure-token-123456789',
  'test-token-minimum-32-chars-long',
]);

export const PLACEHOLDER_AUTH_TOKEN_MESSAGE =
  'CRITICAL SECURITY ERROR: Cannot start with a placeholder AUTH_TOKEN from the documentation. Generate secure token: openssl rand -base64 32';

export function isPlaceholderAuthToken(token: string): boolean {
  const value = token.trim().toLowerCase();
  // `<...>` is an unfilled template field.
  return PLACEHOLDER_AUTH_TOKENS.has(value) || /^<.*>$/.test(value);
}

/** The form a browser sends: no default port, no path, punycode host. */
function normalizeOrigin(item: string): string {
  try {
    const { origin } = new URL(item);
    return origin === 'null' ? item : origin;
  } catch {
    return item;
  }
}

function parseList(value: string | undefined, normalize = (item: string) => item): Set<string> | null {
  const items = (value ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .map(normalize);
  return items.length > 0 ? new Set(items) : null;
}

/**
 * Optional Host and Origin allowlists for the HTTP servers, read from
 * N8N_MCP_ALLOWED_HOSTS and N8N_MCP_ALLOWED_ORIGINS (comma-separated).
 * An unset variable disables its check. Requests without an Origin header
 * do not come from a browser page and pass the origin check. `/health` is
 * exempt because container probes call it by IP address.
 */
export function createHostOriginGuard(env: Record<string, string | undefined> = process.env): RequestHandler {
  const hosts = parseList(env.N8N_MCP_ALLOWED_HOSTS);
  const origins = parseList(env.N8N_MCP_ALLOWED_ORIGINS, normalizeOrigin);

  return (req, res, next) => {
    if (req.path === '/health') {
      next();
      return;
    }
    if (hosts) {
      // An entry without a port matches the host on any port.
      const host = (req.headers.host ?? '').toLowerCase();
      if (!hosts.has(host) && !hosts.has(host.replace(/:\d+$/, ''))) {
        logger.warn('Request refused: Host is not in N8N_MCP_ALLOWED_HOSTS', { host: host.slice(0, 200) });
        res.status(403).json({ error: 'Forbidden host' });
        return;
      }
    }
    const origin = req.headers.origin;
    if (origins && origin !== undefined && !origins.has(origin.toLowerCase())) {
      logger.warn('Request refused: Origin is not in N8N_MCP_ALLOWED_ORIGINS', { origin: origin.slice(0, 200) });
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    next();
  };
}
