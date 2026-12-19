import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { openCommentsStore, readJsonBody } from './_comments-store.js';

const articlePath = /^\/\d{1,3}$/;
const advertising = /https?:\/\/|www\.|微信|qq|赌博|色情|加群|代刷|博彩/i;
const ipSalt = 'bdyw-comments-ip-v1';
const aiSource = '(?:chatgpt|gpt|大语言模型|大模型|人工智能|机器|ai)';
const writing = '(?:自动)?(?:生成(?:出来)?|写(?:出来|成)?|代写|撰写|起草)';
const article = '(?:(?:这|那|本|该|此)(?:一?篇)?(?:文章|帖子|博文|博客|稿子|内容|正文)|本文|原文|全文|这篇|文章|帖子|博文|博客|稿子|正文)';
const author = '(?:作者|博主|楼主|站长|你)';
const suspicion = '(?:该不会是|是不是|会不会是|难道是|不会是)';
const claim = `(?:${aiSource}${writing}的?|${suspicion}${aiSource}|一眼(?:就是)?ai|ai味(?:道)?(?:(?:太|很|有点|特别)(?:重|浓)|十足)?)`;
const ending = '(?:一样|都一样)?(?:吗|么|吧|啊|呀|呢|了){0,3}$';
const cue = `(?:一眼就看出(?:来)?|一看就是|看起来|看上去|看着|读起来|明显|疑似|感觉|觉得|怀疑|好像|像是|像|肯定|就是|全是|纯|有股|有点|有|是|由|被|用|拿|让|请|${suspicion})`;
const standaloneClaim = new RegExp(`^(?:这(?:是)?|又是|我?${cue}{1,4})?${claim}${ending}`);
const contextualClaim = new RegExp(`(?:${article}|${author}(?:的?${article})?)的?${cue}{0,5}${claim}${ending}`);
const sourceWritesArticle = new RegExp(`^(?:又是|这是|像是|${suspicion})?${aiSource}${writing}(?:了|的)?${article}${ending}`);

function questionsAuthorship(content) {
  const normalized = content.normalize('NFKC').toLowerCase();
  return [normalized, ...normalized.split(/[，。！？、；,!?;\r\n]+/u)].some(clause => {
    const compact = clause.replace(/[\s\p{P}\p{Cf}~`]+/gu, '');
    return standaloneClaim.test(compact) || contextualClaim.test(compact) || sourceWritesArticle.test(compact);
  });
}

function validPath(path) {
  return typeof path === 'string' && articlePath.test(path);
}

function validText(text, maxLength) {
  return text.length > 0 && text.length <= maxLength * 2 && [...text].length <= maxLength
    && !text.includes('\0') && text.isWellFormed();
}

function hashClientIp(request) {
  const forwarded = request.headers['x-vercel-forwarded-for'] ?? request.headers['x-forwarded-for'];
  const address = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  const ip = isIP(address) ? address : request.socket?.remoteAddress ?? '';
  return createHash('sha256').update(ip + ipSalt).digest('hex');
}

export default async function commentsHandler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  try {
    if (request.method === 'GET') {
      const path = request.query.path;
      if (!validPath(path)) return response.status(400).json({ error: '文章路径无效。' });

      const sql = await openCommentsStore();
      const comments = await sql`SELECT id, nickname, content, created_at FROM comments
        WHERE path = ${path} AND status = 'approved' ORDER BY created_at ASC, id ASC`;
      return response.status(200).json({ comments });
    }

    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST');
      return response.status(405).json({ error: '不支持此请求方法。' });
    }

    const body = readJsonBody(request);
    if (!body) return response.status(400).json({ error: '请提交有效的 JSON 对象。' });
    if (body.website != null && body.website !== '') return response.status(201).json({ ok: true });
    if (!validPath(body.path)) return response.status(400).json({ error: '文章路径无效。' });

    const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!validText(nickname, 30)) return response.status(400).json({ error: '请输入 1–30 字的有效昵称。' });
    if (!validText(content, 1000)) return response.status(400).json({ error: '请输入 1–1000 字的有效评论。' });
    if (questionsAuthorship(content)) return response.status(201).json({ ok: true });
    if ([nickname, content].some(text => advertising.test(text.normalize('NFKC')))) {
      return response.status(400).json({ error: '昵称或评论含有链接或敏感广告词，请修改后再提交。' });
    }

    const sql = await openCommentsStore();
    const ipHash = hashClientIp(request);
    const [, inserted] = await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(1, hashtext(${ipHash}))`,
      sql`INSERT INTO comments (path, nickname, content, status, ip_hash, created_at)
        SELECT ${body.path}, ${nickname}, ${content}, 'pending', ${ipHash}, statement_timestamp()
        WHERE (SELECT count(*) FROM comments WHERE ip_hash = ${ipHash}
          AND status IN ('pending', 'approved')
          AND created_at > statement_timestamp() - interval '10 minutes') < 3
        RETURNING id`,
    ], { isolationLevel: 'ReadCommitted' });
    if (!inserted.length) {
      response.setHeader('Retry-After', '600');
      return response.status(429).json({ error: '10 分钟内最多提交 3 条评论，请稍后再试。' });
    }
    return response.status(201).json({ ok: true });
  } catch {
    return response.status(500).json({ error: '评论服务暂不可用，请稍后再试。' });
  }
}
