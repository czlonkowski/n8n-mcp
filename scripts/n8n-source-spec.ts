/**
 * Read an n8n release's Public API spec and package pins from the n8n GitHub repository.
 *
 * Up to 2.x the runnable `n8n` package on npm carried both: `dist/public-api/v1/openapi.yml`
 * and the exact subpackage versions in its package.json. n8n stopped publishing that package
 * with 3.0 (Docker-only self-hosting), so for those releases the same information comes from
 * the release tag `n8n@<version>`:
 * - the spec is split across `packages/cli/src/public-api/v1/openapi.yml` (the base document),
 *   `openapi.decorator-routes.generated.yml` (the paths, all of them on 3.x) and the files they
 *   `$ref`; bundleSpec inlines them into one document.
 * - the pins are the `version` fields of the workspace packages at that tag.
 */

import { execFileSync } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { dump, load } from 'js-yaml';

const REPO = 'https://github.com/n8n-io/n8n';
const RAW = 'https://raw.githubusercontent.com/n8n-io/n8n';
const SPEC_DIR = 'packages/cli/src/public-api/v1';
const SPEC_FILES = ['openapi.yml', 'openapi.decorator-routes.generated.yml'];
/** Network calls fail fast instead of hanging update:n8n; git never prompts for credentials. */
const GIT_TIMEOUT_MS = 120_000;
const FETCH_TIMEOUT_MS = 15_000;
const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0' };

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const releaseTag = (version: string): string => `n8n@${version}`;

/** n8n release versions that have a git tag (x.y.z only, no pre-release suffixes). */
export function listReleaseTags(): string[] {
  const output = execFileSync('git', ['ls-remote', '--tags', REPO, 'refs/tags/n8n@*'], {
    encoding: 'utf8',
    env: GIT_ENV,
    timeout: GIT_TIMEOUT_MS,
  });
  return output
    .split('\n')
    .map(line => line.split('refs/tags/n8n@')[1])
    .filter((version): version is string => !!version && /^\d+\.\d+\.\d+$/.test(version));
}

/** The workspace package versions at a release tag, or null when the tag or files are missing. */
export async function fetchSourcePins(
  version: string
): Promise<{ nodesBase: string; workflow: string } | null> {
  const read = async (pkg: string): Promise<string | null> => {
    try {
      const response = await fetch(`${RAW}/${releaseTag(version)}/packages/${pkg}/package.json`, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) return null;
      return ((await response.json()) as { version?: string }).version ?? null;
    } catch {
      return null;
    }
  };
  const [nodesBase, workflow] = await Promise.all([read('nodes-base'), read('workflow')]);
  return nodesBase && workflow ? { nodesBase, workflow } : null;
}

function pointer(doc: unknown, fragment: string): unknown {
  return fragment
    .replace(/^\//, '')
    .split('/')
    .filter(Boolean)
    .reduce<unknown>(
      (node, key) => (isObject(node) ? node[key.replace(/~1/g, '/').replace(/~0/g, '~')] : undefined),
      doc
    );
}

/**
 * Inline every `$ref` (relative file references and `#/...` fragments) starting from the files
 * in `specDir`, and merge their `paths`. Sibling keys next to a `$ref` (`readOnly`,
 * `description`) are kept on top of the resolved value. A missing target throws: a silently
 * truncated spec would read as "no drift". A reference cycle becomes an `x-circular-ref` marker.
 */
export function bundleSpec(specDir: string): Json {
  const cache = new Map<string, unknown>();
  const loadFile = (file: string): unknown => {
    if (!cache.has(file)) {
      if (!existsSync(file)) throw new Error(`Spec file ${file} referenced but missing`);
      cache.set(file, load(readFileSync(file, 'utf8')));
    }
    return cache.get(file);
  };

  const inline = (node: unknown, file: string, stack: string[]): unknown => {
    if (Array.isArray(node)) return node.map(item => inline(item, file, stack));
    if (!isObject(node)) return node;
    if (typeof node.$ref === 'string') {
      const [relative, fragment = ''] = node.$ref.split('#');
      const target = relative ? resolve(dirname(file), relative) : file;
      const key = `${target}#${fragment}`;
      // Recursive schemas exist on purpose (promotion credential expression trees). Inlining
      // stops at the repeat and leaves a marker in place of the value; property names around
      // it, which is what the drift check reads, are unaffected.
      if (stack.includes(key)) return { 'x-circular-ref': node.$ref };
      const value = fragment ? pointer(loadFile(target), fragment) : loadFile(target);
      if (value === undefined) throw new Error(`Unresolvable $ref ${node.$ref} in ${file}`);
      const resolved = inline(value, target, [...stack, key]);
      const { $ref: _ref, ...siblings } = node;
      return Object.keys(siblings).length && isObject(resolved)
        ? { ...resolved, ...(inline(siblings, file, stack) as Json) }
        : resolved;
    }
    const out: Json = {};
    for (const [key, value] of Object.entries(node)) out[key] = inline(value, file, stack);
    return out;
  };

  const [baseFile, ...extraFiles] = SPEC_FILES.map(name => join(specDir, name));
  const base = loadFile(baseFile);
  if (!isObject(base)) throw new Error(`${baseFile} did not parse to an OpenAPI document`);
  const bundled = inline(base, baseFile, []) as Json;
  const paths: Json = isObject(bundled.paths) ? { ...bundled.paths } : {};

  for (const file of extraFiles) {
    if (!existsSync(file)) continue;
    const doc = inline(loadFile(file), file, []);
    if (!isObject(doc) || !isObject(doc.paths)) continue;
    for (const [path, item] of Object.entries(doc.paths)) {
      if (!isObject(item)) continue;
      const merged: Json = isObject(paths[path]) ? { ...(paths[path] as Json) } : {};
      for (const [key, value] of Object.entries(item)) {
        // Operations or path-level fields (parameters, summary) in both files would silently
        // overwrite each other; n8n keeps each path in one file, so a collision means the
        // layout changed and this merge needs revisiting.
        if (key in merged) {
          throw new Error(`"${key}" of ${path} is defined in more than one spec file`);
        }
        merged[key] = value;
      }
      paths[path] = merged;
    }
  }
  bundled.paths = paths;
  return bundled;
}

/** The bundled Public API spec of an n8n release, as YAML, read from its git tag. */
export function fetchSourceSpec(version: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'n8n-spec-'));
  try {
    const git = (args: string[], cwd?: string) =>
      execFileSync('git', args, { cwd, env: GIT_ENV, timeout: GIT_TIMEOUT_MS, stdio: ['ignore', 'ignore', 'pipe'] });
    git(['clone', '--quiet', '--filter=blob:none', '--no-checkout', '--depth', '1',
      '--branch', releaseTag(version), `${REPO}.git`, dir]);
    git(['sparse-checkout', 'set', '--no-cone', `/${SPEC_DIR}/`], dir);
    git(['checkout', '--quiet'], dir);
    return dump(bundleSpec(join(dir, SPEC_DIR)), { noRefs: true, lineWidth: -1 });
  } catch (error) {
    const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim();
    throw new Error(
      `Could not read the Public API spec at ${REPO}/tree/${releaseTag(version)}/${SPEC_DIR}` +
        ` (${stderr || (error instanceof Error ? error.message : error)}).`
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
