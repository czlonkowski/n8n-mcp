import { WorkflowSanitizer } from './workflow-sanitizer';

// A key (bare, quoted, or quoted inside an escaped string) and its separator.
// The value is read separately, so a value that contains keys is scanned too.
const KEY_AND_SEPARATOR = /(?<![\w$-])([\w$-]+)(?:\\*["'])?(?:\[?[\w$-]*\])?\s*[=:]+>?\s*/g;
const QUOTED_VALUE_START = /(\\*)(["'`])/y;
const PARAMETER_NAME = /(?<![\w$-])name\\*["']?\s*:\s*\\*["']([^"'\\]{1,256})\\*["']/;
const SPACED_KEY = /\b(?:api|access|private|secret|signing|encryption)[\s.]key$|\bconnection[\s.]string$/i;
const AUTH_SCHEME = /(bearer|basic|digest|token|apikey)\s+/iy;
const MULTI_PART_VALUE_KEY = /authorization|cookie/i;
const COOKIE_KEY = /cookie/i;

/** Index just past the quoted value whose content starts at `from`. */
function quotedEnd(text: string, from: number, escape: string, quote: string): number {
  for (let i = text.indexOf(quote, from); i !== -1; i = text.indexOf(quote, i + 1)) {
    let backslashes = 0;
    while (i - backslashes - 1 >= from && text[i - backslashes - 1] === '\\') backslashes++;
    // At nesting depth n a closing quote has exactly n backslashes; one with
    // more is part of the value. An even run is escaped backslashes at depth 0.
    if (escape === '' ? backslashes % 2 === 0 : backslashes <= escape.length) return i + 1;
  }
  return text.length;
}

/** Index just past the object or array that starts at `from`. */
function nestedEnd(text: string, from: number): number {
  let depth = 0;
  let backslashes = 0;
  let previous = '';
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      backslashes++;
      continue;
    }
    // A single quote or backtick opens a string only where a key or value can
    // start, so an apostrophe elsewhere does not.
    if (c === '"' || ((c === "'" || c === '`') && '{[,:'.includes(previous))) {
      i = quotedEnd(text, i + 1, '\\'.repeat(backslashes), c) - 1;
    } else if (c === '{' || c === '[') {
      depth++;
    } else if ((c === '}' || c === ']') && --depth === 0) {
      return i + 1;
    }
    backslashes = 0;
    if (!/\s/.test(c)) previous = c;
  }
  return text.length;
}

function lineEnd(text: string, from: number): number {
  const end = text.indexOf('\n', from);
  return end === -1 ? text.length : end;
}

function wordEnd(text: string, from: number): number {
  let end = from;
  while (end < text.length && !/\s/.test(text[end])) end++;
  return end;
}

function isSecretKey(text: string, keyStart: number, key: string): boolean {
  if (WorkflowSanitizer.isSecretKeyName(key)) return true;
  const keyEnd = keyStart + key.length;
  // `api key: ...`
  if (/^(?:key|string)$/i.test(key) && SPACED_KEY.test(text.slice(Math.max(0, keyStart - 20), keyEnd))) return true;
  // The value of `{ "name": "X-API-Key", "value": ... }`, in any property order.
  if (/^value$/i.test(key)) {
    const close = text.indexOf('}', keyEnd);
    const object = text.slice(text.lastIndexOf('{', keyStart) + 1, close === -1 ? text.length : close);
    const name = PARAMETER_NAME.exec(object)?.[1];
    if (name !== undefined && WorkflowSanitizer.isSecretParamName(name)) return true;
  }
  // `\npassword=` in serialized text: the first letter belongs to the escape.
  return text[keyStart - 1] === '\\' && /^[nrt]/.test(key) && WorkflowSanitizer.isSecretKeyName(key.slice(1));
}

/** Where the value at `start` ends, and the auth scheme to keep before the redaction. */
function readValue(text: string, start: number, key: string): { prefix: string; end: number } {
  QUOTED_VALUE_START.lastIndex = start;
  const quoted = QUOTED_VALUE_START.exec(text);
  if (quoted) {
    return { prefix: '', end: quotedEnd(text, start + quoted[0].length, quoted[1], quoted[2]) };
  }
  if (text[start] === '{' || text[start] === '[') {
    return { prefix: '', end: nestedEnd(text, start) };
  }

  AUTH_SCHEME.lastIndex = start;
  const scheme = AUTH_SCHEME.exec(text);
  const tokenStart = start + (scheme ? scheme[0].length : 0);
  const isBearer = scheme !== null && scheme[1].toLowerCase() === 'bearer' && !COOKIE_KEY.test(key);
  return {
    prefix: scheme ? `${scheme[1]} ` : '',
    end: MULTI_PART_VALUE_KEY.test(key) && !isBearer ? lineEnd(text, tokenStart) : wordEnd(text, tokenStart),
  };
}

/**
 * Redact the values assigned to secret-named keys in free text. When the end
 * of a value is unclear, more is redacted rather than less.
 */
export function redactKeyedSecrets(text: string): string {
  let output = '';
  let copied = 0;
  KEY_AND_SEPARATOR.lastIndex = 0;

  for (let match = KEY_AND_SEPARATOR.exec(text); match; match = KEY_AND_SEPARATOR.exec(text)) {
    const key = match[1];
    const start = match.index + match[0].length;
    if (start >= text.length || !isSecretKey(text, match.index, key)) continue;

    const { prefix, end } = readValue(text, start, key);

    output += `${text.slice(copied, start)}${prefix}[REDACTED]`;
    copied = end;
    KEY_AND_SEPARATOR.lastIndex = end;
  }

  return output + text.slice(copied);
}
