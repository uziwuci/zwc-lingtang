import { jsonResponse, errorResponse, parseJsonBody, requireDb } from '../../../../lib/http.js';
import { requireAdmin } from '../../../../lib/auth.js';
import {
  ALLOWED_MESSAGE_STATUSES,
  updateMessageStatus,
  deleteMessageById,
  getMessageStatusCounts,
} from '../../../../lib/db.js';

function parseId(rawId) {
  const id = Number.parseInt(String(rawId ?? ''), 10);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

export async function onRequestPatch({ request, env, params }) {
  const { response: authErr } = await requireAdmin(request, env);
  if (authErr) return authErr;

  const { db, response: dbErr } = requireDb(env);
  if (dbErr) return dbErr;

  const id = parseId(params?.id);
  if (!id) {
    return errorResponse('无效的留言 ID', 400);
  }

  const body = await parseJsonBody(request);
  if (body === null) {
    return errorResponse('请求格式错误', 400);
  }

  const status = typeof body.status === 'string' ? body.status.trim() : '';
  if (!ALLOWED_MESSAGE_STATUSES.includes(status)) {
    return errorResponse('状态必须是 approved、pending 或 hidden', 400);
  }

  try {
    const updated = await updateMessageStatus(db, id, status);
    if (!updated) {
      return errorResponse('未找到该留言', 404);
    }
    const counts = await getMessageStatusCounts(db);
    return jsonResponse({ ok: true, message: updated, counts });
  } catch (err) {
    console.error('PATCH /api/admin/messages/:id failed:', err);
    return errorResponse('更新留言状态失败', 500);
  }
}

export async function onRequestDelete({ request, env, params }) {
  const { response: authErr } = await requireAdmin(request, env);
  if (authErr) return authErr;

  const { db, response: dbErr } = requireDb(env);
  if (dbErr) return dbErr;

  const id = parseId(params?.id);
  if (!id) {
    return errorResponse('无效的留言 ID', 400);
  }

  try {
    const deleted = await deleteMessageById(db, id);
    if (!deleted) {
      return errorResponse('未找到该留言', 404);
    }
    const counts = await getMessageStatusCounts(db);
    return jsonResponse({ ok: true, deleted_id: id, counts });
  } catch (err) {
    console.error('DELETE /api/admin/messages/:id failed:', err);
    return errorResponse('删除留言失败', 500);
  }
}
