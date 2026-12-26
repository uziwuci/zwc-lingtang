/**
 * 基于 Web Crypto HMAC-SHA256 的无状态管理后台会话鉴权
 * - 密钥来源于 Cloudflare Pages 环境变量 ADMIN_PASSWORD
 * - 密码比对使用 SHA-256 摘要 + 定长字节异或比较，避免时序侧信道
 * - Token 通过 HttpOnly; SameSite=Strict Cookie 传递，也兼容 Authorization: Bearer <token>
 */

import { errorResponse } from './http.js';

export const SESSION_COOKIE_NAME = 'cm_admin_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 小时

const encoder = new TextEncoder();

function base64UrlEncode(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256Bytes(value) {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(String(value)));
  return new Uint8Array(buf);
}

async function getHmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(`cyber-memorial-session-v1:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function verifyAdminPassword(candidate, env) {
  const configured = typeof env?.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';
  if (!configured) {
    return { configured: false, valid: false };
  }
  if (typeof candidate !== 'string' || !candidate) {
    return { configured: true, valid: false };
  }
  const [a, b] = await Promise.all([sha256Bytes(candidate), sha256Bytes(configured)]);
  return { configured: true, valid: timingSafeEqualBytes(a, b) };
}

export async function createSessionToken(secret) {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    role: 'admin',
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
    nonce: base64UrlEncode(crypto.getRandomValues(new Uint8Array(12))),
  };
  const payloadB64 = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const key = await getHmacKey(secret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const sigB64 = base64UrlEncode(new Uint8Array(sigBuf));
  return { token: `${payloadB64}.${sigB64}`, expiresAt: payload.exp };
}

export async function verifySessionToken(token, secret) {
  if (!token || !secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await getHmacKey(secret);
    const sigBytes = base64UrlDecode(sigB64);
    const validSig = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(payloadB64));
    if (!validSig) return null;

    const payloadBytes = base64UrlDecode(payloadB64);
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || payload.role !== 'admin' || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractTokenFromRequest(request) {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieHeader = request.headers.get('Cookie') || '';
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(';');
  for (const part of cookies) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookie(request, token, maxAge = SESSION_TTL_SECONDS) {
  const isHttps = new URL(request.url).protocol === 'https:';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.max(0, Math.floor(maxAge))}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookie(request) {
  return buildSessionCookie(request, '', 0);
}

export async function requireAdmin(request, env) {
  const secret = typeof env?.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';
  if (!secret) {
    return {
      session: null,
      response: errorResponse('管理员密码未配置，请在 Cloudflare Pages 环境变量中设置 ADMIN_PASSWORD', 503),
    };
  }
  const token = extractTokenFromRequest(request);
  const session = await verifySessionToken(token, secret);
  if (!session) {
    return {
      session: null,
      response: errorResponse('未登录或登录已过期，请重新验证', 401),
    };
  }
  return { session, response: null };
}
