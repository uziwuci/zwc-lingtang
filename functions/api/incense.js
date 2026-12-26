import { jsonResponse, errorResponse, parseJsonBody, requireDb } from '../../lib/http.js';
import { ALLOWED_STAT_KEYS, getAllStats, incrementStat } from '../../lib/db.js';

export async function onRequestGet({ env }) {
  const { db, response } = requireDb(env);
  if (response) return response;

  try {
    const stats = await getAllStats(db);
    return jsonResponse({ ok: true, ...stats });
  } catch (err) {
    console.error('GET /api/incense failed:', err);
    return errorResponse('读取香火统计失败', 500);
  }
}

export async function onRequestPost({ request, env }) {
  const { db, response } = requireDb(env);
  if (response) return response;

  const body = await parseJsonBody(request);
  if (body === null) {
    return errorResponse('请求格式错误', 400);
  }

  const action = typeof body.action === 'string' && body.action.trim()
    ? body.action.trim()
    : 'incense';

  if (!ALLOWED_STAT_KEYS.includes(action)) {
    return errorResponse('不支持的互动类型', 400);
  }

  try {
    const stats = await incrementStat(db, action);
    return jsonResponse({
      ok: true,
      action,
      ...stats,
      count: stats[action],
    });
  } catch (err) {
    console.error('POST /api/incense failed:', err);
    return errorResponse('记录香火失败，请稍后重试', 500);
  }
}
