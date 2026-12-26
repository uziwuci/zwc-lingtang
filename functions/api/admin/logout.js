import { jsonResponse } from '../../../lib/http.js';
import { buildClearSessionCookie } from '../../../lib/auth.js';

export async function onRequestPost({ request }) {
  return jsonResponse(
    { ok: true, authenticated: false },
    200,
    { 'Set-Cookie': buildClearSessionCookie(request) }
  );
}
