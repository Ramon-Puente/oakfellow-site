import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = parseYaml(await readFile(path.join(root, '.pages.yml'), 'utf8'));

const flatten = (items) => items.flatMap((item) => (item.type === 'group' ? flatten(item.items) : [item]));
const entries = flatten(config.content);
const collections = entries.filter((e) => e.type === 'collection');
const files = entries.filter((e) => e.type === 'file');

/** Resolves `component:` references so nested fields can be inspected. */
const resolve = (field) => (field.component ? { ...config.components[field.component], ...field } : field);

function walkFields(fields, visit) {
  for (const raw of fields ?? []) {
    const field = resolve(raw);
    visit(field);
    walkFields(field.fields, visit);
  }
}

const frontmatter = (raw) => parseYaml(raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '') ?? {};

/** Keys in `data` that have no matching field, as dotted paths. */
function uncovered(data, fields, prefix = '') {
  const byName = new Map((fields ?? []).map((f) => [f.name, resolve(f)]));
  const missing = [];
  for (const [key, value] of Object.entries(data)) {
    const field = byName.get(key);
    if (!field) missing.push(prefix + key);
    else if (field.fields) {
      const items = Array.isArray(value) ? value : [value];
      for (const item of items) {
        if (item && typeof item === 'object')
          missing.push(...uncovered(item, field.fields, `${prefix}${key}.`));
      }
    }
  }
  return [...new Set(missing)];
}

test('every content folder is editable in Pages CMS', async () => {
  const folders = (await readdir(path.join(root, 'src/content'), { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => `src/content/${d.name}`);
  const configured = new Set(collections.map((c) => c.path));
  assert.deepEqual(
    folders.filter((f) => !configured.has(f)),
    [],
  );
});

test('every frontmatter key in existing content has a CMS field', async () => {
  for (const collection of collections) {
    const dir = path.join(root, collection.path);
    for (const name of await readdir(dir)) {
      if (!/\.mdx?$/.test(name) || name.startsWith('_')) continue;
      const data = frontmatter(await readFile(path.join(dir, name), 'utf8'));
      assert.deepEqual(uncovered(data, collection.fields), [], `${collection.path}/${name}`);
    }
  }
});

test('every settings file is editable in Pages CMS', async () => {
  const settings = (await readdir(path.join(root, 'src/data/settings')))
    .filter((name) => name.endsWith('.json'))
    .map((name) => `src/data/settings/${name}`);
  const configured = new Set(files.map((f) => f.path));
  assert.deepEqual(
    settings.filter((f) => !configured.has(f)),
    [],
  );
});

test('every settings key has a CMS field', async () => {
  for (const file of files) {
    const data = JSON.parse(await readFile(path.join(root, file.path), 'utf8'));
    assert.deepEqual(uncovered(data, file.fields), [], file.path);
  }
});

test('references and components point at things that exist', () => {
  const names = new Set(collections.map((c) => c.name));
  for (const entry of entries) {
    for (const raw of entry.fields ?? []) {
      if (raw.component) assert.ok(config.components[raw.component], `unknown component ${raw.component}`);
    }
    walkFields(entry.fields, (field) => {
      if (field.type === 'reference') {
        assert.ok(
          names.has(field.options?.collection),
          `${entry.name}.${field.name} → ${field.options?.collection}`,
        );
      }
    });
  }
});

test('select values stay strings (YAML reads bare yes/no as booleans)', () => {
  for (const entry of entries) {
    walkFields(entry.fields, (field) => {
      if (field.type !== 'select') return;
      for (const v of field.options.values) {
        const value = typeof v === 'object' ? v.value : v;
        assert.equal(typeof value, 'string', `${entry.name}.${field.name}: ${value}`);
      }
    });
  }
});

test('collection names are unique', () => {
  const names = entries.map((e) => e.name);
  assert.equal(new Set(names).size, names.length);
});
