import { jsonResponse, errorResponse, parseJsonBody } from '../../../lib/http.js';
import {
  verifyAdminPassword,
  createSessionToken,
  buildSessionCookie,
} from '../../../lib/auth.js';

export async function onRequestPost({ request, env }) {
  const body = await parseJsonBody(request);
  if (body === null) {
    return errorResponse('请求格式错误', 400);
  }

  const password = typeof body.password === 'string' ? body.password : '';
  const result = await verifyAdminPassword(password, env);

  if (!result.configured) {
    return errorResponse('管理员密码未配置，请在 Cloudflare Pages 环境变量中设置 ADMIN_PASSWORD', 503);
  }
  if (!result.valid) {
    return errorResponse('密码不正确，请重试', 401);
  }

  const { token, expiresAt } = await createSessionToken(env.ADMIN_PASSWORD);
  const cookie = buildSessionCookie(request, token);

  return jsonResponse(
    {
      ok: true,
      authenticated: true,
      token,
      expires_at: new Date(expiresAt * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    },
    200,
    { 'Set-Cookie': cookie }
  );
}
