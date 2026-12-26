/**
 * Cloudflare D1 数据访问层（stats / settings / messages）
 */

import { toIsoUtc, normalizeBlockedWordsList } from './sanitize.js';

export const ALLOWED_STAT_KEYS = ['incense', 'flower', 'kowtow'];
export const ALLOWED_MESSAGE_STATUSES = ['approved', 'pending', 'hidden'];

export const DEFAULT_SETTINGS = {
  moderation_mode: 'direct',
  blocked_word_action: 'reject',
  blocked_words: ['广告', '加微信', '代孕', '赌博', '刷单'],
};

function formatMessageRow(row, includeAdminFields = false) {
  const base = {
    id: Number(row.id),
    nickname: row.nickname,
    content: row.content,
    created_at: toIsoUtc(row.created_at),
  };
  if (includeAdminFields) {
    base.status = row.status;
    base.matched_word = row.matched_word ?? null;
  }
  return base;
}

export async function getAllStats(db) {
  const res = await db.prepare('SELECT key, count, updated_at FROM stats').all();
  const rows = res?.results || [];
  const counts = { incense: 0, flower: 0, kowtow: 0 };
  let updatedAt = null;
  for (const row of rows) {
    if (ALLOWED_STAT_KEYS.includes(row.key)) {
      counts[row.key] = Number(row.count) || 0;
      const iso = toIsoUtc(row.updated_at);
      if (iso && (!updatedAt || iso > updatedAt)) updatedAt = iso;
    }
  }
  return {
    incense: counts.incense,
    flower: counts.flower,
    kowtow: counts.kowtow,
    total_incense: counts.incense,
    updated_at: updatedAt,
  };
}

export async function incrementStat(db, key) {
  if (!ALLOWED_STAT_KEYS.includes(key)) {
    throw new Error(`Invalid stat key: ${key}`);
  }
  await db
    .prepare(
      `INSERT INTO stats (key, count, updated_at)
       VALUES (?, 1, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET
         count = count + 1,
         updated_at = datetime('now')`
    )
    .bind(key)
    .run();
  return getAllStats(db);
}

export async function setStatCount(db, key, count) {
  if (!ALLOWED_STAT_KEYS.includes(key)) {
    throw new Error(`Invalid stat key: ${key}`);
  }
  const safeCount = Math.max(0, Math.min(999999999, Math.floor(Number(count) || 0)));
  await db
    .prepare(
      `INSERT INTO stats (key, count, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET
         count = excluded.count,
         updated_at = datetime('now')`
    )
    .bind(key, safeCount)
    .run();
}

export async function getSettings(db) {
  const res = await db.prepare('SELECT key, value FROM settings').all();
  const rows = res?.results || [];
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const rawMode = map.get('moderation_mode');
  const moderationMode = rawMode === 'review' ? 'review' : 'direct';

  const rawAction = map.get('blocked_word_action');
  const blockedWordAction = rawAction === 'review' ? 'review' : 'reject';

  let blockedWords = [...DEFAULT_SETTINGS.blocked_words];
  if (map.has('blocked_words')) {
    try {
      const parsed = JSON.parse(map.get('blocked_words'));
      const normalized = normalizeBlockedWordsList(parsed);
      if (normalized !== null) blockedWords = normalized;
    } catch {
      blockedWords = [...DEFAULT_SETTINGS.blocked_words];
    }
  }

  return {
    moderation_mode: moderationMode,
    blocked_word_action: blockedWordAction,
    blocked_words: blockedWords,
  };
}

export async function saveSetting(db, key, value) {
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = datetime('now')`
    )
    .bind(key, String(value))
    .run();
}

export async function createMessage(db, { nickname, content, status, matchedWord = null }) {
  const res = await db
    .prepare(
      `INSERT INTO messages (nickname, content, status, matched_word, created_at)
       VALUES (?, ?, ?, ?, datetime('now'))`
    )
    .bind(nickname, content, status, matchedWord)
    .run();

  const lastId = res?.meta?.last_row_id;
  if (lastId) {
    const row = await db
      .prepare('SELECT id, nickname, content, status, matched_word, created_at FROM messages WHERE id = ?')
      .bind(lastId)
      .first();
    if (row) return formatMessageRow(row, true);
  }
  return {
    id: Number(lastId || 0),
    nickname,
    content,
    status,
    matched_word: matchedWord,
    created_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  };
}

export async function listPublicMessages(db, page = 1, limit = 10) {
  const offset = (page - 1) * limit;
  const countRow = await db
    .prepare(`SELECT COUNT(*) AS total FROM messages WHERE status = 'approved'`)
    .first();
  const total = Number(countRow?.total || 0);

  const res = await db
    .prepare(
      `SELECT id, nickname, content, created_at
       FROM messages
       WHERE status = 'approved'
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`
    )
    .bind(limit, offset)
    .all();

  const messages = (res?.results || []).map((row) => formatMessageRow(row, false));
  return {
    messages,
    total,
    page,
    limit,
    has_more: offset + messages.length < total,
  };
}

export async function getMessageStatusCounts(db) {
  const res = await db
    .prepare('SELECT status, COUNT(*) AS cnt FROM messages GROUP BY status')
    .all();
  const counts = { all: 0, approved: 0, pending: 0, hidden: 0 };
  for (const row of res?.results || []) {
    const cnt = Number(row.cnt || 0);
    if (ALLOWED_MESSAGE_STATUSES.includes(row.status)) {
      counts[row.status] = cnt;
      counts.all += cnt;
    }
  }
  return counts;
}

export async function listAdminMessages(db, { status = 'all', page = 1, limit = 20, q = '' } = {}) {
  const offset = (page - 1) * limit;
  const clauses = [];
  const params = [];

  if (status && status !== 'all' && ALLOWED_MESSAGE_STATUSES.includes(status)) {
    clauses.push('status = ?');
    params.push(status);
  }
  if (q && q.trim()) {
    clauses.push('(nickname LIKE ? OR content LIKE ?)');
    const like = `%${q.trim()}%`;
    params.push(like, like);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const countRow = await db
    .prepare(`SELECT COUNT(*) AS total FROM messages ${where}`)
    .bind(...params)
    .first();
  const total = Number(countRow?.total || 0);

  const res = await db
    .prepare(
      `SELECT id, nickname, content, status, matched_word, created_at
       FROM messages
       ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`
    )
    .bind(...params, limit, offset)
    .all();

  const messages = (res?.results || []).map((row) => formatMessageRow(row, true));
  const counts = await getMessageStatusCounts(db);

  return {
    messages,
    total,
    page,
    limit,
    has_more: offset + messages.length < total,
    counts,
  };
}

export async function updateMessageStatus(db, id, status) {
  if (!ALLOWED_MESSAGE_STATUSES.includes(status)) {
    throw new Error(`Invalid status: ${status}`);
  }
  const res = await db
    .prepare('UPDATE messages SET status = ? WHERE id = ?')
    .bind(status, id)
    .run();
  if ((res?.meta?.changes || 0) === 0) return null;
  const row = await db
    .prepare('SELECT id, nickname, content, status, matched_word, created_at FROM messages WHERE id = ?')
    .bind(id)
    .first();
  return row ? formatMessageRow(row, true) : null;
}

export async function deleteMessageById(db, id) {
  const res = await db
    .prepare('DELETE FROM messages WHERE id = ?')
    .bind(id)
    .run();
  return (res?.meta?.changes || 0) > 0;
}
