import { describe, it, expect } from 'vitest';
import { sanitizeErrorMessageCore } from '../../../src/telemetry/error-sanitization-utils';

describe('sanitizeErrorMessageCore', () => {
  it('removes long tokens whatever their last character', () => {
    for (const token of ['a'.repeat(32), 'a'.repeat(31) + '-', 'a'.repeat(31) + '_']) {
      expect(sanitizeErrorMessageCore(`failed with ${token} here`)).not.toContain('a'.repeat(16));
    }
  });
});

describe('sanitizeErrorMessageCore keyed values', () => {
  const value = 'S0abcdefgE9';

  it.each([
    `{"password":"${value}"}`,
    `{'token': '${value}'}`,
    `{"oauthTokenSecret":"${value}"}`,
    `{"password":"a\\"b ${value}"}`,
    `{"password":"it's ${value}"}`,
    `{"password":"cut off ${value}`,
    `body: {\\"client_secret\\":\\"a ${value}\\"}`,
    `body: {\\"password\\":\\"a\\\\\\"b ${value}\\"}`,
    `line\\npassword=${value}`,
    `{"data":{"host":"db","userPassword":"${value}"}}`,
    `{"credentials":{"user":"}","data":["${value}"]},"id":1}`,
    `headers["x-api-key"] = "${value}"`,
    `'secret' => '${value}'`,
    `token === "${value}"`,
    `access_token=${value}&page=2`,
    `password=ab,${value}`,
    `password=ab&${value}`,
    ...['accessToken', 'refresh_token', 'clientSecret', 'secret', 'secret_key', 'secretKey', 'privateKey', 'passphrase', 'passwd', 'PWD', 'DB_PASS', 'pass', 'sessionId', 'sid', 'dbpassword', 'apiKey', 'x-n8n-key', 'X-Signature'].map((key) => `${key}: ${value}`),
    `Authorization: ${value}`,
    `Authorization: Basic ${value}`,
    `Authorization: Digest username="u", response="${value}"`,
    `token: Bearer ${value}`,
    `Cookie: a=b; sid=${value}`,
    `Cookie: Bearer a; sid=${value}`,
    `{credentials:{a:'}',b:'${value}'}}`,
    `{credentials: { a: \`}\`, b: "it's", c: '${value}' }}`,
    `password: \`a ${value}\``,
    `api key: ${value}`,
    `{"api.key":"${value}"}`,
    `{"connection string":"${value}"}`,
    `password[]=${value}`,
    `password[0]=${value}`,
    `{"value":"${value}","name":"X-API-Key"}`,
    `{"name":"Ocp-Apim-Subscription-Key","type":"string","value":"${value}"}`,
    `{"name":"X-API-Key","value":"${value}"}`,
    `{\\"name\\":\\"password\\",\\"value\\":\\"${value}\\"}`,
    `connect failed: postgres://user:${value}@db:5432/app`,
  ])('removes the value in %s', (input) => {
    expect(sanitizeErrorMessageCore(input)).not.toContain(value);
  });

  it('keeps text around a removed value', () => {
    expect(sanitizeErrorMessageCore(`Request failed: {"name":"Prod","password":"${value}","type":"postgres"}`))
      .toBe('Request failed: {"name":"Prod","password":[REDACTED],"type":"postgres"}');
    expect(sanitizeErrorMessageCore(`clientSecret: ${value} was rejected`)).toBe('clientSecret: [REDACTED] was rejected');
  });

  it.each([
    'token expired',
    'password field is required',
    'Authorization header missing',
    "Cannot read properties of undefined (reading 'token')",
    'maxTokens: 4096',
    'tokenLimit: 5',
    'credentialId: 12',
    'Unknown action: foo. Valid actions: list, get',
    'server: unreachable, database: main',
    'Invalid key: nodeType',
    '{"name":"region","value":"eu"}',
    'bypass: 1',
    'executionId: 12',
    'Unknown resource URI: ui://n8n-mcp/card',
  ])('leaves %s unchanged', (input) => {
    expect(sanitizeErrorMessageCore(input)).toBe(input);
  });
});
