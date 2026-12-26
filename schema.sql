-- 赛博灵堂 / 电子纪念馆 - Cloudflare D1 数据库初始化脚本
-- 可重复执行（幂等）

CREATE TABLE IF NOT EXISTS stats (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT NOT NULL DEFAULT '匿名好兄弟',
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'hidden')),
  matched_word TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_status_created
  ON messages (status, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_messages_created
  ON messages (created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 默认统计项
INSERT OR IGNORE INTO stats (key, count) VALUES ('incense', 0);
INSERT OR IGNORE INTO stats (key, count) VALUES ('flower', 0);
INSERT OR IGNORE INTO stats (key, count) VALUES ('kowtow', 0);

-- 默认后台设置
-- moderation_mode: 'direct' (直接发布) | 'review' (先审后发)
-- blocked_word_action: 'reject' (自动拦截) | 'review' (转入待审核)
INSERT OR IGNORE INTO settings (key, value) VALUES ('moderation_mode', 'direct');
INSERT OR IGNORE INTO settings (key, value) VALUES ('blocked_word_action', 'reject');
INSERT OR IGNORE INTO settings (key, value) VALUES ('blocked_words', '["广告","加微信","代孕","赌博","刷单"]');
