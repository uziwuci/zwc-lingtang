import { jsonResponse, errorResponse, requireDb, parsePositiveInt } from '../../../lib/http.js';
import { requireAdmin } from '../../../lib/auth.js';
import { ALLOWED_MESSAGE_STATUSES, listAdminMessages } from '../../../lib/db.js';

export async function onRequestGet({ request, env }) {
  const { response: authErr } = await requireAdmin(request, env);
  if (authErr) return authErr;

  const { db, response: dbErr } = requireDb(env);
  if (dbErr) return dbErr;

  try {
    const url = new URL(request.url);
    const rawStatus = (url.searchParams.get('status') || 'all').trim();
    const status = rawStatus === 'all' || ALLOWED_MESSAGE_STATUSES.includes(rawStatus)
      ? rawStatus
      : 'all';
    const page = parsePositiveInt(url.searchParams.get('page'), 1, 1, 10000);
    const limit = parsePositiveInt(url.searchParams.get('limit'), 20, 1, 100);
    const q = (url.searchParams.get('q') || '').slice(0, 50);

    const data = await listAdminMessages(db, { status, page, limit, q });
    return jsonResponse({ ok: true, status_filter: status, ...data });
  } catch (err) {
    console.error('GET /api/admin/messages failed:', err);
    return errorResponse('读取留言列表失败', 500);
  }
}
