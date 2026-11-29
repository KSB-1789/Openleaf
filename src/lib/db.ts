import mysql, { type Pool } from 'mysql2/promise';

let pool: Pool | null = null;
let schemaReady: Promise<void> | null = null;

function getPool(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Openleaf database is not configured.');
    pool = mysql.createPool(url);
  }
  return pool;
}

export async function ensureOpenleafSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = getPool();
      await db.query(`
        CREATE TABLE IF NOT EXISTS openleaf_users (
          open_id VARCHAR(191) PRIMARY KEY,
          display_name VARCHAR(255) NOT NULL,
          email VARCHAR(320) NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS openleaf_projects (
          project_id VARCHAR(191) NOT NULL,
          open_id VARCHAR(191) NOT NULL,
          project_name VARCHAR(255) NOT NULL,
          files_json LONGTEXT NOT NULL,
          active_file VARCHAR(512) NOT NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (open_id, project_id),
          CONSTRAINT openleaf_projects_user_fk FOREIGN KEY (open_id)
            REFERENCES openleaf_users(open_id) ON DELETE CASCADE,
          INDEX openleaf_projects_user_idx (open_id, updated_at)
        )
      `);
      const [primaryKeyRows] = await db.query(
        `SELECT COLUMN_NAME AS columnName
         FROM information_schema.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'openleaf_projects'
           AND CONSTRAINT_NAME = 'PRIMARY'
         ORDER BY ORDINAL_POSITION`
      );
      const primaryColumns = (primaryKeyRows as Array<{ columnName: string }>).map((row) => row.columnName);
      if (primaryColumns.join(',') !== 'open_id,project_id') {
        await db.query(
          `ALTER TABLE openleaf_projects
             DROP PRIMARY KEY,
             ADD PRIMARY KEY (open_id, project_id)`
        );
      }
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;
}

export function getDb(): Pool {
  return getPool();
}
