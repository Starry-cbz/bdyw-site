import { neon } from '@neondatabase/serverless';

export async function openCommentsStore() {
  const sql = neon(process.env.DATABASE_URL);
  await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(1928243917)`,
    sql`CREATE TABLE IF NOT EXISTS comments (
      id SERIAL PRIMARY KEY,
      path TEXT NOT NULL,
      nickname TEXT NOT NULL,
      content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      ip_hash TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`,
    sql`CREATE INDEX IF NOT EXISTS comments_path_status_idx ON comments (path, status)`,
    sql`CREATE INDEX IF NOT EXISTS comments_ip_created_at_idx ON comments (ip_hash, created_at)
      WHERE status IN ('pending', 'approved')`,
  ], { isolationLevel: 'ReadCommitted' });
  return sql;
}

export function readJsonBody(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) return null;
  try {
    const body = request.body;
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}
