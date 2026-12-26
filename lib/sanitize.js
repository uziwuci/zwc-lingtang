/**
 * 输入清洗、XSS 转义、屏蔽词检测与时间格式化工具
 */

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function stripControlChars(str, allowNewlines = false) {
  const raw = String(str ?? '');
  if (allowNewlines) {
    return raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  }
  return raw.replace(/[\u0000-\u001F\u007F]/g, '');
}

export function normalizeSingleLine(str) {
  return stripControlChars(str, false).replace(/\s+/g, ' ').trim();
}

export function normalizeMultiline(str) {
  return stripControlChars(str, true)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function codePointLength(str) {
  return Array.from(String(str ?? '')).length;
}

/**
 * 将 SQLite datetime('now') 返回的 UTC 时间 ('YYYY-MM-DD HH:MM:SS')
 * 统一转换为标准 ISO-8601 UTC 字符串 ('YYYY-MM-DDTHH:MM:SSZ')
 */
export function toIsoUtc(sqliteTime) {
  if (!sqliteTime) return null;
  const raw = String(sqliteTime).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(raw)) {
    return raw.endsWith('Z') ? raw : `${raw}Z`;
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) {
    return `${raw.replace(' ', 'T')}Z`;
  }
  return raw;
}

/**
 * 检测文本中是否命中屏蔽词（不区分大小写）
 * 返回命中的第一个屏蔽词，未命中返回 null
 */
export function findBlockedWord(text, blockedWords = []) {
  if (!text || !Array.isArray(blockedWords) || blockedWords.length === 0) return null;
  const haystack = String(text).toLowerCase();
  for (const word of blockedWords) {
    const cleaned = String(word ?? '').trim();
    if (!cleaned) continue;
    if (haystack.includes(cleaned.toLowerCase())) {
      return cleaned;
    }
  }
  return null;
}

export function normalizeBlockedWordsList(input) {
  if (!Array.isArray(input)) return null;
  const seen = new Set();
  const result = [];
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const word = normalizeSingleLine(item);
    if (!word) continue;
    if (codePointLength(word) > 40) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(word);
    if (result.length >= 200) break;
  }
  return result;
}
