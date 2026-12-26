import { jsonResponse, errorResponse, parseJsonBody, requireDb, parsePositiveInt } from '../../lib/http.js';
import {
  escapeHtml,
  normalizeSingleLine,
  normalizeMultiline,
  codePointLength,
  findBlockedWord,
} from '../../lib/sanitize.js';
import { getSettings, createMessage, listPublicMessages } from '../../lib/db.js';

const DEFAULT_NICKNAME = '匿名好兄弟';
const MAX_NICKNAME_LEN = 24;
const MAX_CONTENT_LEN = 200;

export async function onRequestGet({ request, env }) {
  const { db, response } = requireDb(env);
  if (response) return response;

  try {
    const url = new URL(request.url);
    const page = parsePositiveInt(url.searchParams.get('page'), 1, 1, 10000);
    const limit = parsePositiveInt(url.searchParams.get('limit'), 10, 1, 50);

    const data = await listPublicMessages(db, page, limit);
    return jsonResponse({ ok: true, ...data });
  } catch (err) {
    console.error('GET /api/messages failed:', err);
    return errorResponse('读取吊唁留言失败', 500);
  }
}

export async function onRequestPost({ request, env }) {
  const { db, response } = requireDb(env);
  if (response) return response;

  const body = await parseJsonBody(request);
  if (body === null) {
    return errorResponse('请求格式错误', 400);
  }

  const rawNickname = typeof body.nickname === 'string' ? normalizeSingleLine(body.nickname) : '';
  const rawContent = typeof body.content === 'string' ? normalizeMultiline(body.content) : '';

  if (!rawContent) {
    return errorResponse('请写点追思的话再提交', 400);
  }
  if (codePointLength(rawContent) > MAX_CONTENT_LEN) {
    return errorResponse(`留言内容不能超过 ${MAX_CONTENT_LEN} 字`, 400);
  }

  const nickname = rawNickname || DEFAULT_NICKNAME;
  if (codePointLength(nickname) > MAX_NICKNAME_LEN) {
    return errorResponse(`昵称不能超过 ${MAX_NICKNAME_LEN} 字`, 400);
  }

  try {
    const settings = await getSettings(db);
    const matchedWord = findBlockedWord(`${nickname}\n${rawContent}`, settings.blocked_words);

    if (matchedWord && settings.blocked_word_action === 'reject') {
      return errorResponse('留言包含敏感或受限词汇，未能发布', 400, { blocked: true });
    }

    let status = settings.moderation_mode === 'review' ? 'pending' : 'approved';
    if (matchedWord && settings.blocked_word_action === 'review') {
      status = 'pending';
    }

    const safeNickname = escapeHtml(nickname);
    const safeContent = escapeHtml(rawContent);

    const created = await createMessage(db, {
      nickname: safeNickname,
      content: safeContent,
      status,
      matchedWord: matchedWord || null,
    });

    const pending = status === 'pending';
    const messageText = pending
      ? (matchedWord ? '留言已收到，触发内容审核后展示' : '留言已提交，等待管理员审核后展示')
      : '吊唁留言已记入赛博吊唁簿';

    return jsonResponse(
      {
        ok: true,
        pending,
        notice: messageText,
        message: pending
          ? null
          : {
              id: created.id,
              nickname: created.nickname,
              content: created.content,
              created_at: created.created_at,
            },
      },
      pending ? 202 : 201
    );
  } catch (err) {
    console.error('POST /api/messages failed:', err);
    return errorResponse('提交留言失败，请稍后重试', 500);
  }
}
