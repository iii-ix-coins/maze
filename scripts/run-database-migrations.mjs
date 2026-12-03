import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'database', 'migrations');
const databaseUrl = String(process.env.DATABASE_URL || '').trim();

if (!databaseUrl) {
    console.error('[db:migrate] DATABASE_URL is required. No connection string was found.');
    process.exit(2);
}

const files = fs.readdirSync(migrationsDir)
    .filter(name => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
    .sort();

if (!files.length) {
    console.log('[db:migrate] No SQL migrations found.');
    process.exit(0);
}

if (process.env.DB_MIGRATION_DRY_RUN === 'true') {
    console.log('[db:migrate] Dry run. The following migrations would be applied:');
    for (const file of files) console.log(` - ${file}`);
    process.exit(0);
}

const psql = process.env.PSQL_BIN || 'psql';
for (const file of files) {
    const version = file.replace(/\.sql$/i, '');
    const migrationPath = path.join(migrationsDir, file);
    const checksum = createHash('sha256').update(fs.readFileSync(migrationPath)).digest('hex');

    const tableCheck = spawnSync(psql, [databaseUrl, '-X', '-qAt', '-c', "SELECT COALESCE(to_regclass('platform.schema_migrations')::text, '')"], {
        cwd: root, encoding: 'utf8', windowsHide: true, env: process.env
    });
    if (tableCheck.error) {
        console.error(`[db:migrate] Could not start psql: ${tableCheck.error.message}`);
        process.exit(2);
    }
    if (tableCheck.status !== 0) {
        console.error(`[db:migrate] Could not inspect migration state for ${file}.`);
        process.exit(tableCheck.status || 1);
    }

    const hasMigrationTable = Boolean(tableCheck.stdout.trim());
    if (hasMigrationTable) {
        const appliedCheck = spawnSync(psql, [databaseUrl, '-X', '-qAt', '-c', `SELECT checksum FROM platform.schema_migrations WHERE version = '${version}' LIMIT 1`], {
            cwd: root, encoding: 'utf8', windowsHide: true, env: process.env
        });
        if (appliedCheck.error || appliedCheck.status !== 0) {
            console.error(`[db:migrate] Could not read applied migration state for ${file}.`);
            process.exit(appliedCheck.status || 1);
        }
        const appliedChecksum = appliedCheck.stdout.trim();
        if (appliedChecksum) {
            if (appliedChecksum !== checksum) {
                console.error(`[db:migrate] Checksum mismatch for already-applied ${file}. Do not edit an applied migration; create a new migration instead.`);
                process.exit(3);
            }
            console.log(`[db:migrate] Skipping already applied ${file}.`);
            continue;
        }
    }

    console.log(`[db:migrate] Applying ${file}...`);
    const startedAt = Date.now();
    const result = spawnSync(psql, [databaseUrl, '-X', '-v', 'ON_ERROR_STOP=1', '-f', migrationPath], {
        cwd: root,
        stdio: 'inherit',
        windowsHide: true,
        env: process.env
    });
    if (result.error) {
        console.error(`[db:migrate] Could not start psql: ${result.error.message}`);
        process.exit(2);
    }
    if (result.status !== 0) {
        console.error(`[db:migrate] Migration ${file} failed with exit code ${result.status}.`);
        process.exit(result.status || 1);
    }

    const executionMs = Date.now() - startedAt;
    const recordSql = `INSERT INTO platform.schema_migrations (version, checksum, execution_ms) VALUES ('${version}', '${checksum}', ${executionMs}) ON CONFLICT (version) DO NOTHING`;
    const recordResult = spawnSync(psql, [databaseUrl, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', recordSql], {
        cwd: root, stdio: 'inherit', windowsHide: true, env: process.env
    });
    if (recordResult.error || recordResult.status !== 0) {
        console.error(`[db:migrate] Migration ${file} ran, but its version record could not be written. Re-run is safe because the migration is idempotent.`);
        process.exit(recordResult.status || 1);
    }
}

console.log(`[db:migrate] Migration check completed for ${files.length} file(s).`);
