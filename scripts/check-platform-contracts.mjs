import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requiredFiles = [
  'database/migrations/0001_global_data_foundation.sql',
  'contracts/events/treasury-event.v1.schema.json',
  'shared/platform/event-envelope.js',
  'shared/platform/events/outbox-repository.js',
  'database/README.md',
];
const errors = [];
for (const relative of requiredFiles) {
  if (!fs.existsSync(path.join(root, relative))) errors.push(`Missing ${relative}`);
}
const schemaPath = path.join(root, 'contracts/events/treasury-event.v1.schema.json');
try {
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  if (schema.$schema !== 'https://json-schema.org/draft/2020-12/schema') errors.push('Treasury event schema: unsupported JSON Schema dialect');
  if (!Array.isArray(schema.required) || !schema.required.length) errors.push('Treasury event schema: required fields missing');
} catch (error) {
  errors.push(`Treasury event schema: ${error.message}`);
}
const sql = fs.readFileSync(path.join(root, 'database/migrations/0001_global_data_foundation.sql'), 'utf8');
for (const schema of ['identity', 'social', 'media', 'treasury', 'chain', 'market', 'platform']) {
  if (!sql.includes(`CREATE SCHEMA IF NOT EXISTS ${schema};`)) errors.push(`SQL migration is missing schema ${schema}`);
}
for (const table of ['platform.outbox_events', 'social.posts', 'social.post_authors', 'media.assets', 'treasury.ledger_entries', 'treasury.audit_events', 'chain.observed_transactions']) {
  if (!sql.includes(`CREATE TABLE IF NOT EXISTS ${table}`)) errors.push(`SQL migration is missing ${table}`);
}
if (/CREATE SCHEMA IF NOT EXISTS games|games\.|maze_seed|maze_config|source_game_id|replay_archives/.test(sql)) errors.push('Retired game persistence remains in the SQL migration');
if (!sql.includes('DEFERRABLE INITIALLY DEFERRED')) errors.push('Treasury deferred ledger validation is missing');
if (!sql.includes('prevent_posted_entry_mutation')) errors.push('Treasury posted-entry immutability is missing');
if (!sql.includes('prevent_posted_transaction_reopen')) errors.push('Treasury posted-transaction immutability is missing');
if (errors.length) {
  console.error('[platform:contracts] FAILED');
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log('[platform:contracts] OK: identity, social, media, treasury and chain contracts are present; legacy game persistence is absent.');
