import { createHash, timingSafeEqual } from 'node:crypto';
import { openCommentsStore, readJsonBody } from './_comments-store.js';

function validPassword(password) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || typeof password !== 'string') return false;
  const digest = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(password), digest(expected));
}

export default async function adminHandler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Robots-Tag', 'noindex');

  const headerAuthorized = validPassword(request.headers['x-admin-password']);
  const body = request.method === 'POST' || !headerAuthorized ? readJsonBody(request) : null;
  if (!headerAuthorized && !validPassword(body?.password)) {
    return response.status(401).json({ error: '管理密码不正确。' });
  }

  try {
    if (request.method === 'GET') {
      const sql = await openCommentsStore();
      const comments = await sql`SELECT id, path, nickname, content, status, created_at FROM comments
        WHERE status = 'pending' ORDER BY created_at ASC, id ASC`;
      return response.status(200).json({ comments });
    }

    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST');
      return response.status(405).json({ error: '不支持此请求方法。' });
    }

    if (!body) return response.status(400).json({ error: '请提交有效的 JSON 对象。' });
    const { action, id } = body;
    if (action !== 'approve' && action !== 'delete') {
      return response.status(400).json({ error: '审核操作无效。' });
    }
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      return response.status(400).json({ error: '评论 ID 无效。' });
    }

    const sql = await openCommentsStore();
    const updated = action === 'approve'
      ? await sql`UPDATE comments SET status = 'approved' WHERE id = ${id} AND status = 'pending' RETURNING id`
      : await sql`DELETE FROM comments WHERE id = ${id} RETURNING id`;
    if (!updated.length) return response.status(404).json({ error: '评论不存在或已处理。' });
    return response.status(200).json({ ok: true });
  } catch {
    return response.status(500).json({ error: '审核服务暂不可用，请稍后再试。' });
  }
}
