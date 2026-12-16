// In-memory stand-in for a Cloudflare D1 binding, backed by node:sqlite and
// the real migrations.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

const migrations = new URL('../../migrations/', import.meta.url);
const bindable = (v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);

export function createD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const file of readdirSync(migrations).sort()) {
    if (file.endsWith('.sql')) db.exec(readFileSync(new URL(file, migrations), 'utf8'));
  }
  const run = (s) => {
    const r = db.prepare(s.sql).run(...s.params);
    return { results: [], success: true, meta: { changes: Number(r.changes) } };
  };
  class Statement {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }
    bind(...values) {
      return new Statement(this.sql, values.map(bindable));
    }
    async first() {
      return db.prepare(this.sql).get(...this.params) ?? null;
    }
    async all() {
      return { results: db.prepare(this.sql).all(...this.params), success: true, meta: {} };
    }
    async run() {
      return run(this);
    }
  }
  return {
    sqlite: db,
    prepare: (sql) => new Statement(sql),
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const results = statements.map(run);
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
