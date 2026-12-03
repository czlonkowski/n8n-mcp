import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { dump } from 'js-yaml';
import { bundleSpec } from '../../../scripts/n8n-source-spec';
import { parseSchemaProperties } from '../../../scripts/check-settings-drift';

describe('n8n-source-spec bundleSpec', () => {
  let dir: string;
  const write = (file: string, content: string) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'spec-test-'));
    // n8n 3.x layout: an empty `paths` in the base file, every route in the decorator file.
    write('openapi.yml', 'openapi: 3.0.0\ninfo: { title: t, version: "1" }\npaths: {}\n');
    write('openapi.decorator-routes.generated.yml', [
      'openapi: 3.0.0',
      'paths:',
      '  /workflows:',
      '    post:',
      '      $ref: ./handlers/workflows/createWorkflow.yml',
      '  /workflows/{id}:',
      '    put:',
      '      $ref: ./handlers/workflows/updateWorkflow.yml',
    ].join('\n'));
    const op = (extra = '') => [
      'requestBody:',
      '  content:',
      '    application/json:',
      '      schema:',
      '        type: object',
      '        properties:',
      '          settings:',
      '            $ref: ../../shared/schemas.yml#/workflowSettings',
      '          nodes:',
      '            type: array',
      '            items:',
      '              $ref: ../../shared/node.yml',
      extra,
    ].join('\n');
    write('handlers/workflows/createWorkflow.yml', op());
    write('handlers/workflows/updateWorkflow.yml', op());
    write('shared/schemas.yml', [
      'workflowSettings:',
      '  type: object',
      '  properties:',
      '    timezone: { type: string }',
      '    callerPolicy: { type: string }',
    ].join('\n'));
    write('shared/node.yml', [
      'type: object',
      'properties:',
      '  name: { type: string }',
      '  createdAt:',
      '    $ref: ./timestamp.yml',
      '    readOnly: true',
      '  tree:',
      '    $ref: ./tree.yml',
    ].join('\n'));
    write('shared/timestamp.yml', 'type: string\nformat: date-time\n');
    // A schema that refers to itself, like n8n's promotion credential expression values.
    write('shared/tree.yml', 'type: object\nproperties:\n  children:\n    type: array\n    items:\n      $ref: ./tree.yml\n');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('merges decorator-file paths and inlines file and fragment references', () => {
    const yaml = dump(bundleSpec(dir));
    expect(parseSchemaProperties(yaml)).toEqual(new Set(['timezone', 'callerPolicy']));
  });

  it('keeps readOnly written next to a $ref', () => {
    const readOnly = new Set<string>();
    const names = parseSchemaProperties(dump(bundleSpec(dir)), 'node', readOnly);
    expect(names).toEqual(new Set(['name', 'createdAt', 'tree']));
    expect(readOnly).toEqual(new Set(['createdAt']));
  });

  it('stops a recursive schema at the repeat with a marker', () => {
    const spec = bundleSpec(dir) as any;
    const tree = spec.paths['/workflows'].post.requestBody.content['application/json']
      .schema.properties.nodes.items.properties.tree;
    expect(tree.properties.children.items).toEqual({ 'x-circular-ref': './tree.yml' });
  });

  it('throws on a reference to a missing file', () => {
    write('shared/node.yml', 'type: object\nproperties:\n  name:\n    $ref: ./gone.yml\n');
    expect(() => bundleSpec(dir)).toThrow(/gone\.yml referenced but missing/);
  });

  it('throws when two spec files define the same operation', () => {
    write('openapi.yml', 'openapi: 3.0.0\npaths:\n  /workflows:\n    post:\n      responses: {}\n');
    expect(() => bundleSpec(dir)).toThrow(/"post" of \/workflows is defined in more than one spec file/);
  });
});
