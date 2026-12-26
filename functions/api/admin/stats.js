import { jsonResponse, errorResponse, parseJsonBody, requireDb } from '../../../lib/http.js';
import { requireAdmin } from '../../../lib/auth.js';
import { ALLOWED_STAT_KEYS, getAllStats, setStatCount, getMessageStatusCounts } from '../../../lib/db.js';

export async function onRequestGet({ request, env }) {
  const { response: authErr } = await requireAdmin(request, env);
  if (authErr) return authErr;

  const { db, response: dbErr } = requireDb(env);
  if (dbErr) return dbErr;

  try {
    const [stats, messageCounts] = await Promise.all([
      getAllStats(db),
      getMessageStatusCounts(db),
    ]);
    return jsonResponse({ ok: true, stats, message_counts: messageCounts });
  } catch (err) {
    console.error('GET /api/admin/stats failed:', err);
    return errorResponse('读取统计数据失败', 500);
  }
}

export async function onRequestPut({ request, env }) {
  const { response: authErr } = await requireAdmin(request, env);
  if (authErr) return authErr;

  const { db, response: dbErr } = requireDb(env);
  if (dbErr) return dbErr;

  const body = await parseJsonBody(request);
  if (body === null) {
    return errorResponse('请求格式错误', 400);
  }

  try {
    if (body.reset === true) {
      const keys = Array.isArray(body.keys) && body.keys.length > 0
        ? body.keys.filter((k) => ALLOWED_STAT_KEYS.includes(k))
        : ALLOWED_STAT_KEYS;
      if (keys.length === 0) {
        return errorResponse('无效的统计项', 400);
      }
      for (const key of keys) {
        await setStatCount(db, key, 0);
      }
    } else {
      let updated = false;
      for (const key of ALLOWED_STAT_KEYS) {
        if (Object.prototype.hasOwnProperty.call(body, key)) {
          const val = Number(body[key]);
          if (!Number.isFinite(val) || val < 0 || val > 999999999) {
            return errorResponse(`字段 ${key} 必须是 0 到 999999999 之间的整数`, 400);
          }
          await setStatCount(db, key, Math.floor(val));
          updated = true;
        }
      }
      if (!updated) {
        return errorResponse('请提供需要修改的统计项（incense / flower / kowtow）或 reset: true', 400);
      }
    }

    const [stats, messageCounts] = await Promise.all([
      getAllStats(db),
      getMessageStatusCounts(db),
    ]);
    return jsonResponse({ ok: true, stats, message_counts: messageCounts });
  } catch (err) {
    console.error('PUT /api/admin/stats failed:', err);
    return errorResponse('更新统计数据失败', 500);
  }
}
