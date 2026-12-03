#!/usr/bin/env npx tsx
/**
 * Compare src/constants/workflow-settings.ts against the workflowSettings schema of the n8n
 * release the installed packages belong to, and fail if they disagree. The schema comes from
 * the `n8n` npm package up to 2.x and from the release's git tag for 3.0+ (n8n-source-spec.ts).
 *
 * n8n adds settings properties in most minor releases. Our list trailed by five properties for
 * two months before anyone noticed, and one of them (redactionPolicy) controls whether
 * execution data is redacted. `npm run update:n8n` runs this so an n8n bump that changes the
 * schema stops rather than shipping a stale list.
 *
 * Usage:
 *   npx tsx scripts/check-settings-drift.ts            # version from package.json
 *   npx tsx scripts/check-settings-drift.ts 2.34.4     # explicit n8n version
 */

import { execFileSync, execSync } from 'child_process';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { load } from 'js-yaml';
import * as ts from 'typescript';
import {
  WORKFLOW_SETTINGS_PROPERTIES,
  type SettingsVersion,
  type WorkflowSettingProperty,
} from '../src/constants/workflow-settings';
import { WRITABLE_NODE_PROPERTIES } from '../src/services/n8n-validation';
import { fetchSourcePins, fetchSourceSpec, listReleaseTags } from './n8n-source-spec';

const SCHEMA_PATH = 'dist/public-api/v1/openapi.yml';
const SCHEMA_NAME = 'workflowSettings';
/** The node schema is `additionalProperties: false` too; cleanNodeForApi strips to WRITABLE_NODE_PROPERTIES. */
const NODE_SCHEMA_NAME = 'node';
const ENTITY_INTERFACE = 'IWorkflowSettings';

function resolveVersion(): string {
  const fromArgs = process.argv[2];
  if (fromArgs) return fromArgs.replace(/^v/, '');

  // The n8n CLI package and n8n-nodes-base share a release train, so the pinned node package
  // names the n8n release whose schema we must match.
  const pkg = require('../package.json');
  const pinned = pkg.dependencies?.['n8n-nodes-base'];
  if (!pinned) {
    throw new Error('n8n-nodes-base is not a dependency - pass an n8n version explicitly');
  }
  return pinned.replace(/^[^0-9]*/, '');
}

/**
 * The release's bundled OpenAPI spec: from the `n8n` npm package where it exists (n8n 2.x and
 * older), otherwise assembled from the release's git tag (n8n 3.0+ is not published to npm).
 */
async function fetchSchemaFile(version: string): Promise<string> {
  const url = `https://unpkg.com/n8n@${version}/${SCHEMA_PATH}`;
  const response = await fetch(url);
  if (response.ok) return response.text();
  // A 404 for a release that IS on npm means the bundled spec moved, not that the release
  // is git-only; only the latter falls back to the tag.
  if (response.status !== 404 || isPublishedOnNpm(version)) {
    throw new Error(
      `Could not fetch ${url} (HTTP ${response.status}). ` +
        'If n8n moved or renamed its bundled OpenAPI spec, update SCHEMA_PATH in this script.'
    );
  }
  console.log(`ℹ️  n8n@${version} is not on npm; reading the spec from its git tag.\n`);
  return fetchSourceSpec(version);
}

function isPublishedOnNpm(version: string): boolean {
  try {
    return execFileSync('npm', ['view', `n8n@${version}`, 'version'], { encoding: 'utf8' }).trim() === version;
  } catch {
    return false;
  }
}

function parseVersion(version: string): SettingsVersion {
  const [major, minor, patch] = version.split('.').map(part => parseInt(part, 10) || 0);
  return { major, minor, patch };
}

function compareVersions(a: SettingsVersion, b: SettingsVersion): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

type SchemaObject = Record<string, unknown>;

const isObject = (value: unknown): value is SchemaObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Follow local `#/components/schemas/<name>` references until a concrete schema is reached. */
function deref(value: unknown, schemas: SchemaObject, seen = new Set<string>()): unknown {
  if (!isObject(value) || typeof value.$ref !== 'string') return value;
  const ref = value.$ref;
  if (seen.has(ref)) throw new Error(`Circular $ref ${ref} in ${SCHEMA_PATH}`);
  seen.add(ref);
  return deref(schemas[ref.split('/').pop() as string], schemas, seen);
}

/** Where each write schema sits inside a workflow write request body. */
const INLINE_LOCATIONS: Partial<Record<string, (body: SchemaObject) => unknown>> = {
  [SCHEMA_NAME]: body => (body.properties as SchemaObject | undefined)?.settings,
  [NODE_SCHEMA_NAME]: body =>
    ((body.properties as SchemaObject | undefined)?.nodes as SchemaObject | undefined)?.items,
};

/** The JSON request-body schema of one operation, dereferenced, or undefined. */
function requestBodySchema(operation: unknown, schemas: SchemaObject): unknown {
  if (!isObject(operation)) return undefined;
  const requestBody = deref(operation.requestBody, schemas);
  const content = isObject(requestBody) && isObject(requestBody.content) ? requestBody.content : {};
  const json = content['application/json'];
  return deref(isObject(json) ? json.schema : undefined, schemas);
}

/**
 * Every copy of a write schema the spec carries: `components.schemas.<name>` and the copies
 * written out in the POST /workflows and PUT /workflows/{id} request bodies.
 *
 * The copies can disagree. In n8n 2.44 the named `node` schema lacked `extendsCredential`
 * while both request bodies, which n8n validates writes against, listed it; n8n 2.45 dropped
 * the named copies altogether. Reading all of them keeps a stale duplicate from hiding a field.
 */
function schemaCopies(doc: SchemaObject, schemaName: string): Array<{ where: string; schema: unknown }> {
  const components = isObject(doc.components) ? doc.components : {};
  const schemas = isObject(components.schemas) ? components.schemas : {};
  const copies: Array<{ where: string; schema: unknown }> = [];

  if (schemaName in schemas) {
    copies.push({ where: `components.schemas.${schemaName}`, schema: deref(schemas[schemaName], schemas) });
  }

  const locate = INLINE_LOCATIONS[schemaName];
  const paths = isObject(doc.paths) ? doc.paths : {};
  if (locate) {
    for (const [path, item] of Object.entries(paths)) {
      if (!isObject(item)) continue;
      const operation =
        path === '/workflows' ? 'post' : /^\/workflows\/\{[^/}]+\}$/.test(path) ? 'put' : null;
      if (!operation) continue;
      const body = requestBodySchema(item[operation], schemas);
      if (!isObject(body)) continue;
      const located = locate(body);
      if (located === undefined) continue;
      copies.push({ where: `${operation.toUpperCase()} ${path} body`, schema: deref(located, schemas) });
    }
  }
  return copies;
}

/**
 * Pull the property names out of a write schema, as the union of every copy the spec carries
 * (see schemaCopies). A property counts as read-only only when every copy that lists it marks
 * it `readOnly: true` on the property itself (not inside its sub-schema).
 *
 * Anything this cannot find throws, which is the point - a silently empty result would read
 * as "no drift".
 */
export function parseSchemaProperties(
  yaml: string,
  schemaName = SCHEMA_NAME,
  readOnly?: Set<string>
): Set<string> {
  let doc: unknown;
  try {
    doc = load(yaml);
  } catch (error) {
    throw new Error(
      `${SCHEMA_PATH} is not valid YAML (${error instanceof Error ? error.message : error})`
    );
  }
  if (!isObject(doc)) {
    throw new Error(`${SCHEMA_PATH} did not parse to an OpenAPI document`);
  }
  const components = isObject(doc.components) ? doc.components : {};
  const schemas = isObject(components.schemas) ? components.schemas : {};

  const copies = schemaCopies(doc, schemaName);
  if (copies.length === 0) {
    throw new Error(
      `No "${schemaName}" schema in ${SCHEMA_PATH}, by name or in the workflow write request ` +
        'bodies. n8n may have renamed or moved it - check the spec.'
    );
  }

  const names = new Set<string>();
  const writableSomewhere = new Set<string>();
  const readOnlySomewhere = new Set<string>();
  for (const { where, schema } of copies) {
    if (!isObject(schema)) {
      throw new Error(`"${schemaName}" at ${where} is not a schema object in ${SCHEMA_PATH}`);
    }
    if (!('properties' in schema)) {
      throw new Error(`"${schemaName}" at ${where} has no properties block in ${SCHEMA_PATH}`);
    }
    for (const combinator of ['allOf', 'oneOf', 'anyOf']) {
      if (combinator in schema) {
        throw new Error(
          `"${schemaName}" at ${where} uses ${combinator}; this check reads only its own ` +
            'properties and would under-report - extend it before trusting the result.'
        );
      }
    }
    // An empty `properties:` loads as null; it falls through to the zero-properties error below.
    const properties = schema.properties ?? {};
    if (!isObject(properties)) {
      throw new Error(`"${schemaName}" at ${where} has a properties block that is not a mapping`);
    }
    for (const [name, property] of Object.entries(properties)) {
      names.add(name);
      // readOnly may sit next to a $ref, so check the property before dereferencing it too.
      const resolved = deref(property, schemas);
      const isReadOnly =
        (isObject(property) && property.readOnly === true) ||
        (isObject(resolved) && resolved.readOnly === true);
      (isReadOnly ? readOnlySomewhere : writableSomewhere).add(name);
    }
  }

  if (names.size === 0) {
    throw new Error(`Parsed zero properties from "${schemaName}" - the spec format changed`);
  }
  for (const name of readOnlySomewhere) {
    if (!writableSomewhere.has(name)) readOnly?.add(name);
  }
  return names;
}

/**
 * Node properties the write schema accepts that we strip on purpose, with the reason. Each is
 * left out of the "missing" report; it still counts for "removed" if we ever start sending it.
 */
export const IGNORED_NODE_PROPERTIES: Readonly<Record<string, string>> = {
  // In the request bodies since n8n 2.42. n8n 2.45.7 accepts it but neither stores nor returns
  // it, and sending it would make writes to instances older than 2.42 fail
  // (additionalProperties: false), e.g. deploying a template whose nodes carry it.
  extendsCredential: 'accepted but not stored by n8n; rejected by instances older than 2.42',
};

/**
 * Node-level drift: properties the node write schema accepts that cleanNodeForApi would strip,
 * and properties we send that the schema no longer lists. Read-only ones (createdAt, updatedAt)
 * are rejected on write, so stripping them is correct and they are not reported.
 */
export function diffNodeProperties(yaml: string): { missing: string[]; removed: string[] } {
  const readOnly = new Set<string>();
  const schema = parseSchemaProperties(yaml, NODE_SCHEMA_NAME, readOnly);
  return {
    missing: [...schema].filter(
      name =>
        !readOnly.has(name) && !WRITABLE_NODE_PROPERTIES.has(name) && !(name in IGNORED_NODE_PROPERTIES)
    ),
    removed: [...WRITABLE_NODE_PROPERTIES].filter(name => !schema.has(name)),
  };
}

/**
 * Pull the property names out of n8n-workflow's `IWorkflowSettings` declaration - the workflow
 * entity's settings type, which the Public API schema is supposed to mirror but has trailed
 * (engineType, issue #1043). Parsed with the real TypeScript parser: review kept finding ways
 * a hand-rolled lexer silently under-reports (comments, string types, inline braces), and a
 * missed property here reads as "no entity-only properties" - the one failure mode this check
 * must never have. Anything the walk cannot fully enumerate throws.
 */
export function parseEntitySettingsProperties(dts: string): Set<string> {
  const source = ts.createSourceFile('interfaces.d.ts', dts, ts.ScriptTarget.Latest);

  // createSourceFile recovers from syntax errors, so a truncated file (missing brace,
  // unterminated string) would yield a PARTIAL property set - reject anything that does not
  // parse cleanly. parseDiagnostics is internal API, so its disappearance must also throw
  // rather than quietly skipping the syntax gate.
  const diagnostics = (source as unknown as { parseDiagnostics?: readonly ts.Diagnostic[] })
    .parseDiagnostics;
  if (!Array.isArray(diagnostics)) {
    throw new Error(
      'TypeScript no longer exposes parseDiagnostics on SourceFile - rework this check to get ' +
        'syntax diagnostics from a Program before trusting the parse.'
    );
  }
  if (diagnostics.length > 0) {
    throw new Error(
      `n8n-workflow's declarations do not parse cleanly (` +
        `${ts.flattenDiagnosticMessageText(diagnostics[0].messageText, ' ')}) - a partial ` +
        'parse would under-report properties.'
    );
  }

  // Top-level statements only: a same-named interface inside a namespace or module does not
  // merge with the export this check is after.
  const declarations = source.statements.filter(
    (statement): statement is ts.InterfaceDeclaration =>
      ts.isInterfaceDeclaration(statement) && statement.name.text === ENTITY_INTERFACE
  );

  if (declarations.length === 0) {
    throw new Error(
      `No "${ENTITY_INTERFACE}" interface in n8n-workflow's declarations. ` +
        'n8n may have renamed or moved it - check the package.'
    );
  }

  // Declaration merging is legal TypeScript, so all declarations contribute members.
  const names = new Set<string>();
  for (const declaration of declarations) {
    if (declaration.heritageClauses && declaration.heritageClauses.length > 0) {
      throw new Error(
        `"${ENTITY_INTERFACE}" extends a base type - inherited properties would be missed. ` +
          'Resolve the heritage clause here before trusting this check.'
      );
    }
    for (const member of declaration.members) {
      if (
        ts.isPropertySignature(member) &&
        (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name))
      ) {
        names.add(member.name.text);
        continue;
      }
      // Index signatures, methods, computed names: not enumerable as settings properties, and
      // skipping one silently would under-report - fail closed instead.
      throw new Error(
        `"${ENTITY_INTERFACE}" has a member this check cannot enumerate ` +
          `(${ts.SyntaxKind[member.kind]}) - it would hide properties from the diff.`
      );
    }
  }

  if (names.size === 0) {
    throw new Error(
      `Parsed zero properties from "${ENTITY_INTERFACE}" - the declaration format changed`
    );
  }
  return names;
}

interface ReleasePins {
  nodesBase: string;
  workflow: string;
}

/**
 * The exact subpackage pins an n8n release publishes, or null when they cannot be fetched.
 * Releases not on npm (3.0+) fall back to the package versions at their git tag.
 */
async function fetchReleasePins(version: string): Promise<ReleasePins | null> {
  try {
    const response = await fetch(`https://unpkg.com/n8n@${version}/package.json`);
    if (response.status === 404) return await fetchSourcePins(version);
    if (!response.ok) return null;
    const pkg = (await response.json()) as { dependencies?: Record<string, string> };
    const nodesBase = pkg.dependencies?.['n8n-nodes-base'];
    const workflow = pkg.dependencies?.['n8n-workflow'];
    if (!nodesBase || !workflow) return null;
    return {
      nodesBase: nodesBase.replace(/^[^0-9]*/, ''),
      workflow: workflow.replace(/^[^0-9]*/, ''),
    };
  } catch {
    return null;
  }
}

/**
 * Find the n8n release whose published pins match the installed packages. The n8n-nodes-base
 * pin only names a release on the same train, not the same release - nodes-base@2.36.4 ships
 * in n8n@2.36.7, while n8n@2.36.4 pins nodes-base@2.36.3 - so fetching the schema "at the
 * nodes-base version" can read a neighbouring release's schema. The match sits at or just
 * above the nodes-base number; when none of the 15 releases from there up match, the
 * same-number approximation stands and the caller's pin warning surfaces the residual skew.
 * Releases come from npm (up to 2.x) and from the repository's `n8n@x.y.z` tags (3.0+).
 */
async function resolveSchemaRelease(
  nodesBase: string,
  entityVersion: string | null
): Promise<{ version: string; pins: ReleasePins | null }> {
  // npm lists the releases up to 2.x; 3.0+ exist only as git tags. Either source alone is enough.
  const versions = new Set<string>();
  try {
    for (const v of JSON.parse(execSync('npm view n8n versions --json', { encoding: 'utf8' }))) versions.add(v);
  } catch { /* fall through to the tags */ }
  try {
    for (const v of listReleaseTags()) versions.add(v);
  } catch { /* npm list alone */ }
  if (versions.size === 0) {
    return { version: nodesBase, pins: await fetchReleasePins(nodesBase) };
  }

  const floor = parseVersion(nodesBase);
  // The matching release is at or just above the nodes-base number (nodes-base 3.4.2 ships in
  // n8n 3.4.3), so walk upward from it rather than down from the newest release, which can be a
  // newer minor or major line by now.
  const candidates = [...versions]
    .filter(candidate => /^\d+\.\d+\.\d+$/.test(candidate))
    .filter(candidate => compareVersions(parseVersion(candidate), floor) >= 0)
    .sort((a, b) => compareVersions(parseVersion(a), parseVersion(b)))
    .slice(0, 15);

  let nodesBaseMatch: { version: string; pins: ReleasePins } | null = null;
  for (const candidate of candidates) {
    const pins = await fetchReleasePins(candidate);
    if (!pins || pins.nodesBase !== nodesBase) continue;
    if (entityVersion === null || pins.workflow === entityVersion) {
      return { version: candidate, pins };
    }
    nodesBaseMatch ??= { version: candidate, pins };
  }
  return nodesBaseMatch ?? { version: nodesBase, pins: await fetchReleasePins(nodesBase) };
}

/** The version actually installed, which a stale node_modules can hold apart from the pin. */
function installedNodesBaseVersion(): string | null {
  try {
    return (require('n8n-nodes-base/package.json') as { version?: string }).version ?? null;
  } catch {
    return null;
  }
}

function installedEntityPackageVersion(): string | null {
  try {
    return (require('n8n-workflow/package.json') as { version?: string }).version ?? null;
  } catch {
    // Subpath blocked by a future exports map: walk up from the resolved entry instead.
    try {
      const pkgPath = join(dirname(require.resolve('n8n-workflow')), '..', '..', 'package.json');
      return (require(pkgPath) as { version?: string }).version ?? null;
    } catch {
      return null;
    }
  }
}

function readEntityDeclarations(): string {
  // Resolve from the installed n8n-workflow package (same release train as n8n and
  // n8n-nodes-base) so hoisting and store layouts don't matter.
  const dtsPath = join(dirname(require.resolve('n8n-workflow')), 'interfaces.d.ts');
  try {
    return readFileSync(dtsPath, 'utf8');
  } catch (error) {
    throw new Error(
      `Could not read ${dtsPath} (${error instanceof Error ? error.message : error}). ` +
        'If n8n-workflow moved its type declarations, update readEntityDeclarations in this script.'
    );
  }
}

export interface SettingsDrift {
  /** In the schema, unknown to our table - a new setting we would silently drop. */
  missing: string[];
  /** In our table, gone from n8n entirely - stale entries to prune. */
  removed: string[];
  /** In our table from a later n8n than the target - expected while the pin trails. */
  ahead: string[];
  /** Derived properties confirmed (or assumed, without an entity set) as entity-only. */
  entityOnly: string[];
  /** On the entity, rejected by the write schema, and not marked derived - the #1043 shape. */
  unhandledEntityOnly: string[];
  /** Marked entityOnly in our table but now published in the schema - stripping is a choice again. */
  publishedEntityOnly: string[];
}

/**
 * Classify every property of the three sources. Pure so the gate itself is testable;
 * `entityProperties` is null when the entity axis cannot run (see main). `table` defaults to
 * ours; tests pass a fixture to model a past n8n release.
 */
export function diffSettingsProperties(
  schemaProperties: Set<string>,
  entityProperties: Set<string> | null,
  target: SettingsVersion,
  table: Record<string, WorkflowSettingProperty> = WORKFLOW_SETTINGS_PROPERTIES
): SettingsDrift {
  const ours = new Set(Object.keys(table));

  const missing = [...schemaProperties].filter(name => !ours.has(name));

  // The entity-vs-schema axis: a property n8n persists on the workflow entity but leaves out of
  // the write schema comes back on GET and, echoed into a read-modify-write PUT, rejects the
  // whole request (additionalProperties: false). Such a property must be marked derived so every
  // write strips it. engineType (issue #1043) shipped exactly this way, and the schema-only diff
  // stayed green because the property was absent from both sides of it.
  // Handled means BOTH flags: derived makes writes strip it, entityOnly arms the
  // published-upstream detector below. Requiring one without the other would disarm the
  // detector for exactly the properties it exists for.
  const unhandledEntityOnly = entityProperties
    ? [...entityProperties].filter(name => {
        if (schemaProperties.has(name)) return false;
        const meta = table[name];
        return !(meta?.derived === true && meta?.entityOnly === true);
      })
    : [];

  // The reverse transition: n8n published a property we strip because its schema used to reject
  // it. Stripping is no longer the only correct behaviour - callers might want to set it - so
  // the flag has to be reconsidered rather than silently kept.
  const publishedEntityOnly = [...schemaProperties].filter(
    name => table[name]?.entityOnly === true
  );

  // A property we know but this version lacks is only drift when we claim it already existed:
  // one introduced in a later release is simply ahead of the pin, which is expected while the
  // pinned version trails n8n's newest. A derived property still on the entity is expected too -
  // it is stripped from every write, so the schema not naming it cannot break anything. Without
  // an entity set, a derived property is assumed entity-only when the target is new enough to
  // carry it, and ahead-of-the-pin otherwise.
  const unhandledSet = new Set(unhandledEntityOnly);
  const removed: string[] = [];
  const ahead: string[] = [];
  const entityOnly: string[] = [];
  for (const name of ours) {
    if (schemaProperties.has(name)) continue;
    if (unhandledSet.has(name)) continue; // already reported with its actionable message
    const meta = table[name];
    const introducedLater = compareVersions(meta.since, target) > 0;
    if (meta.derived && (entityProperties ? entityProperties.has(name) : !introducedLater)) {
      entityOnly.push(name);
      continue;
    }
    (introducedLater ? ahead : removed).push(name);
  }

  return { missing, removed, ahead, entityOnly, unhandledEntityOnly, publishedEntityOnly };
}

async function main(): Promise<void> {
  const explicitVersion = process.argv[2];
  let version = resolveVersion();

  // The entity axis reads the INSTALLED n8n-workflow, which only describes the pinned dependency
  // set. Compared against an explicitly requested other version it would manufacture skew
  // findings (an old schema "missing" every newer entity property), so it runs in default mode
  // only - which is the mode `npm run update:n8n` uses, right after installing the new set. In
  // default mode the schema is fetched from the release whose pins match the installed packages.
  let entityProperties: Set<string> | null = null;
  let releasePins: ReleasePins | null = null;
  const installedEntity = explicitVersion ? null : installedEntityPackageVersion();
  const installedNodesBase = explicitVersion ? null : installedNodesBaseVersion();
  if (!explicitVersion) {
    entityProperties = parseEntitySettingsProperties(readEntityDeclarations());
    // Match on what is installed, not what is declared - a stale node_modules would otherwise
    // pair this run's entity types with a schema neither of them belongs to.
    ({ version, pins: releasePins } = await resolveSchemaRelease(
      installedNodesBase ?? version,
      installedEntity
    ));
  }

  console.log(`🔍 Checking workflow settings against n8n ${version}\n`);

  if (explicitVersion) {
    console.log('ℹ️  Entity axis skipped: the installed n8n-workflow may not match the requested version.\n');
  } else {
    // Residual skew after resolution, in either pin - the fallback release can match on
    // n8n-workflow while shipping a different n8n-nodes-base (and so a different schema).
    // The axis still runs: it can only fail loudly (a human investigates at update time),
    // never silently pass what a matching set would fail.
    const skews: string[] = [];
    if (!installedNodesBase) {
      skews.push('installed n8n-nodes-base version could not be read');
    } else if (releasePins && releasePins.nodesBase !== installedNodesBase) {
      skews.push(`n8n-nodes-base ${installedNodesBase} vs pin ${releasePins.nodesBase}`);
    }
    if (releasePins && installedEntity && releasePins.workflow !== installedEntity) {
      skews.push(`n8n-workflow ${installedEntity} vs pin ${releasePins.workflow}`);
    }
    if (!releasePins) {
      skews.push(`n8n ${version}'s pins could not be fetched`);
    }
    if (skews.length > 0) {
      console.log(
        `⚠️  Installed packages differ from n8n ${version}'s (${skews.join('; ')}) - ` +
          'findings may reflect a neighbouring release.\n'
      );
    }
  }

  const schemaYaml = await fetchSchemaFile(version);
  const schemaProperties = parseSchemaProperties(schemaYaml);
  const nodeDrift = diffNodeProperties(schemaYaml);

  const { missing, removed, ahead, entityOnly, unhandledEntityOnly, publishedEntityOnly } =
    diffSettingsProperties(schemaProperties, entityProperties, parseVersion(version));
  const ours = new Set(Object.keys(WORKFLOW_SETTINGS_PROPERTIES));

  console.log(`   n8n schema: ${schemaProperties.size} properties`);
  if (entityProperties) console.log(`   n8n entity: ${entityProperties.size} properties`);
  console.log(`   ours:       ${ours.size} properties\n`);

  if (ahead.length > 0) {
    console.log(`ℹ️  ${ahead.length} known from a later n8n than the pin (expected): ${ahead.join(', ')}\n`);
  }
  if (entityOnly.length > 0) {
    console.log(`ℹ️  ${entityOnly.length} entity-only, stripped on write (expected): ${entityOnly.join(', ')}\n`);
  }

  if (nodeDrift.missing.length > 0) {
    console.error(`❌ ${nodeDrift.missing.length} node property/properties in n8n's write schema that cleanNodeForApi strips:`);
    for (const name of nodeDrift.missing) console.error(`   + ${name}`);
    console.error('\n   Add each to workflowNodeObjectSchema in src/services/n8n-validation.ts.\n');
  }
  if (nodeDrift.removed.length > 0) {
    console.error(`❌ ${nodeDrift.removed.length} node property/properties we send that n8n's write schema no longer lists:`);
    for (const name of nodeDrift.removed) console.error(`   - ${name}`);
    console.error('\n   Remove them from workflowNodeObjectSchema once no supported version accepts them.\n');
  }

  if (
    missing.length === 0 &&
    removed.length === 0 &&
    unhandledEntityOnly.length === 0 &&
    publishedEntityOnly.length === 0 &&
    nodeDrift.missing.length === 0 &&
    nodeDrift.removed.length === 0
  ) {
    console.log('✅ No drift - src/constants/workflow-settings.ts and the node schema match n8n.');
    return;
  }

  if (missing.length > 0) {
    console.error(`❌ ${missing.length} property/properties in n8n but not in ours:`);
    for (const name of missing) console.error(`   + ${name}`);
    console.error(
      `\n   Add them to src/constants/workflow-settings.ts with since: v(${version
        .split('.')
        .slice(0, 2)
        .join(', ')}, 0) - or the earlier release that introduced them - and mark any property`
    );
    console.error('   n8n documents as ignored on write with derived: true.');
  }

  if (removed.length > 0) {
    console.error(`\n❌ ${removed.length} property/properties in ours but not in n8n:`);
    for (const name of removed) console.error(`   - ${name}`);
    console.error('\n   n8n removed or renamed these. Remove them once no supported version has them.');
  }

  if (unhandledEntityOnly.length > 0) {
    console.error(
      `\n❌ ${unhandledEntityOnly.length} property/properties on the workflow entity but not in the write schema:`
    );
    for (const name of unhandledEntityOnly) console.error(`   ± ${name}`);
    console.error(
      '\n   n8n persists these and echoes them from GET, but the Public API write schema rejects'
    );
    console.error(
      '   them, so read-modify-write updates fail. Add them to src/constants/workflow-settings.ts'
    );
    console.error(
      '   with derived: true, entityOnly: true so every write strips them and the check can'
    );
    console.error('   tell when n8n publishes them later (see issue #1043).');
  }

  if (publishedEntityOnly.length > 0) {
    console.error(
      `\n❌ ${publishedEntityOnly.length} stripped property/properties now in the write schema:`
    );
    for (const name of publishedEntityOnly) console.error(`   ± ${name}`);
    console.error(
      '\n   These are stripped because the schema used to reject them, but this n8n accepts them,'
    );
    console.error(
      '   so callers could be allowed to set them. Decide: drop entityOnly (and derived) in'
    );
    console.error('   src/constants/workflow-settings.ts, or keep stripping deliberately.');
  }

  process.exit(1);
}

// Only run when invoked directly, so the parser above can be imported by tests without the
// script fetching anything or calling process.exit.
if (require.main === module) {
  main().catch(error => {
    console.error(`❌ Settings drift check failed: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
