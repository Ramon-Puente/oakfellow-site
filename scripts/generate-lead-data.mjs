#!/usr/bin/env node
/**
 * Writes the service list the inquiry endpoint validates against, so a
 * service added in Pages CMS is accepted without code changes. Runs before
 * build, check and test.
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'src/content/services');
const out = path.join(root, 'src/lead/generated/services.json');

const services = [];
for (const name of (await readdir(dir)).sort()) {
  if (!/\.mdx?$/.test(name) || name.startsWith('_')) continue;
  const raw = await readFile(path.join(dir, name), 'utf8');
  const data = parseYaml(raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '') ?? {};
  services.push({ id: name.replace(/\.mdx?$/, ''), label: data.navLabel ?? data.title });
}

await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, `${JSON.stringify(services, null, 2)}\n`);
