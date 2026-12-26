import { jsonResponse, errorResponse, requireDb } from '../../lib/http.js';
import { getAllStats } from '../../lib/db.js';

export async function onRequestGet({ env }) {
  const { db, response } = requireDb(env);
  if (response) return response;

  try {
    const stats = await getAllStats(db);
    return jsonResponse({ ok: true, ...stats });
  } catch (err) {
    console.error('GET /api/stats failed:', err);
    return errorResponse('读取统计数据失败', 500);
  }
}
