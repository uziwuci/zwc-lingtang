import { jsonResponse, errorResponse, parseJsonBody, requireDb } from '../../../lib/http.js';
import { requireAdmin } from '../../../lib/auth.js';
import { normalizeBlockedWordsList } from '../../../lib/sanitize.js';
import { getSettings, saveSetting } from '../../../lib/db.js';

export async function onRequestGet({ request, env }) {
  const { response: authErr } = await requireAdmin(request, env);
  if (authErr) return authErr;

  const { db, response: dbErr } = requireDb(env);
  if (dbErr) return dbErr;

  try {
    const settings = await getSettings(db);
    return jsonResponse({ ok: true, settings });
  } catch (err) {
    console.error('GET /api/admin/settings failed:', err);
    return errorResponse('读取系统设置失败', 500);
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
    let changed = false;

    if (Object.prototype.hasOwnProperty.call(body, 'moderation_mode')) {
      const mode = String(body.moderation_mode || '').trim();
      if (mode !== 'direct' && mode !== 'review') {
        return errorResponse('moderation_mode 必须是 direct 或 review', 400);
      }
      await saveSetting(db, 'moderation_mode', mode);
      changed = true;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'blocked_word_action')) {
      const action = String(body.blocked_word_action || '').trim();
      if (action !== 'reject' && action !== 'review') {
        return errorResponse('blocked_word_action 必须是 reject 或 review', 400);
      }
      await saveSetting(db, 'blocked_word_action', action);
      changed = true;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'blocked_words')) {
      const normalized = normalizeBlockedWordsList(body.blocked_words);
      if (normalized === null) {
        return errorResponse('blocked_words 必须是字符串数组', 400);
      }
      await saveSetting(db, 'blocked_words', JSON.stringify(normalized));
      changed = true;
    }

    if (!changed) {
      return errorResponse('未提供需要更新的配置项', 400);
    }

    const settings = await getSettings(db);
    return jsonResponse({ ok: true, settings });
  } catch (err) {
    console.error('PUT /api/admin/settings failed:', err);
    return errorResponse('保存设置失败', 500);
  }
}
