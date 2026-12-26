import { jsonResponse, errorResponse } from '../../../lib/http.js';
import { extractTokenFromRequest, verifySessionToken } from '../../../lib/auth.js';

export async function onRequestGet({ request, env }) {
  const secret = typeof env?.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';
  if (!secret) {
    return errorResponse('管理员密码未配置，请在 Cloudflare Pages 环境变量中设置 ADMIN_PASSWORD', 503);
  }
  const token = extractTokenFromRequest(request);
  const session = await verifySessionToken(token, secret);
  if (!session) {
    return jsonResponse({ ok: true, authenticated: false }, 200);
  }
  return jsonResponse({
    ok: true,
    authenticated: true,
    expires_at: new Date(session.exp * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
  });
}
