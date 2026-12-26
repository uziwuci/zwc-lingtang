/**
 * 赛博灵堂管理后台交互逻辑（/admin）
 */

const ENTITY_DECODE_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

function decodeSafeEntities(text) {
  return String(text ?? '').replace(/&(?:amp|lt|gt|quot|#39);/g, (m) => ENTITY_DECODE_MAP[m] || m);
}

function formatNumber(n) {
  const num = Number(n);
  return Number.isFinite(num) ? num.toLocaleString('zh-CN') : '0';
}

function formatLocalTime(isoStr) {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return String(isoStr);
  try {
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return isoStr;
  }
}

const STATUS_LABELS = {
  approved: '已展示',
  pending: '待审核',
  hidden: '已隐藏',
};

const state = {
  statusFilter: 'all',
  page: 1,
  limit: 15,
  q: '',
  total: 0,
  hasMore: false,
  settings: {
    moderation_mode: 'direct',
    blocked_word_action: 'reject',
    blocked_words: [],
  },
};

const el = {
  loginView: document.getElementById('login-view'),
  dashboardView: document.getElementById('dashboard-view'),
  loginForm: document.getElementById('login-form'),
  loginPassword: document.getElementById('login-password'),
  loginError: document.getElementById('login-error'),
  btnLogin: document.getElementById('btn-login'),
  btnLogout: document.getElementById('btn-logout'),
  btnRefreshAll: document.getElementById('btn-refresh-all'),
  sessionMeta: document.getElementById('session-meta'),
  toastBar: document.getElementById('toast-bar'),

  kpiIncense: document.getElementById('kpi-incense'),
  kpiFlower: document.getElementById('kpi-flower'),
  kpiKowtow: document.getElementById('kpi-kowtow'),
  kpiPending: document.getElementById('kpi-pending'),

  statsForm: document.getElementById('stats-form'),
  statInputIncense: document.getElementById('stat-input-incense'),
  statInputFlower: document.getElementById('stat-input-flower'),
  statInputKowtow: document.getElementById('stat-input-kowtow'),
  btnResetStats: document.getElementById('btn-reset-stats'),
  btnResetIncense: document.getElementById('btn-reset-incense'),

  modeDesc: document.getElementById('mode-desc'),
  modeDirect: document.getElementById('mode-direct'),
  modeReview: document.getElementById('mode-review'),
  blockedActionDesc: document.getElementById('blocked-action-desc'),
  actionReject: document.getElementById('action-reject'),
  actionReview: document.getElementById('action-review'),

  blockedCount: document.getElementById('blocked-count'),
  blockedWordForm: document.getElementById('blocked-word-form'),
  inputBlockedWord: document.getElementById('input-blocked-word'),
  blockedWordsList: document.getElementById('blocked-words-list'),
  blockedEmpty: document.getElementById('blocked-empty'),

  searchInput: document.getElementById('search-messages'),
  btnSearch: document.getElementById('btn-search-messages'),
  tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
  countAll: document.getElementById('count-all'),
  countApproved: document.getElementById('count-approved'),
  countPending: document.getElementById('count-pending'),
  countHidden: document.getElementById('count-hidden'),
  messagesList: document.getElementById('admin-messages-list'),
  messagesEmpty: document.getElementById('admin-messages-empty'),
  paginationInfo: document.getElementById('pagination-info'),
  btnPrevPage: document.getElementById('btn-prev-page'),
  btnNextPage: document.getElementById('btn-next-page'),
};

let toastTimer = null;

function showToast(text, isError = false) {
  if (!el.toastBar) return;
  el.toastBar.textContent = text;
  el.toastBar.classList.toggle('is-error', isError);
  el.toastBar.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toastBar.hidden = true;
  }, 3600);
}

function showLoginView(errorMsg = '') {
  el.loginView.hidden = false;
  el.dashboardView.hidden = true;
  if (errorMsg) {
    el.loginError.textContent = errorMsg;
    el.loginError.hidden = false;
  } else {
    el.loginError.hidden = true;
  }
}

function showDashboardView(expiresAt = '') {
  el.loginView.hidden = true;
  el.dashboardView.hidden = false;
  if (expiresAt) {
    el.sessionMeta.textContent = `会话有效期至 ${formatLocalTime(expiresAt)}`;
  }
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/admin/login') {
    showLoginView('登录状态已失效，请重新输入管理密码');
    throw new Error('UNAUTHORIZED');
  }
  return { res, data };
}

/* 渲染统计 */
function renderStats(stats = {}, counts = null) {
  const inc = Number(stats.incense ?? stats.total_incense ?? 0);
  const flw = Number(stats.flower ?? 0);
  const kow = Number(stats.kowtow ?? 0);
  el.kpiIncense.textContent = formatNumber(inc);
  el.kpiFlower.textContent = formatNumber(flw);
  el.kpiKowtow.textContent = formatNumber(kow);
  el.statInputIncense.value = String(inc);
  el.statInputFlower.value = String(flw);
  el.statInputKowtow.value = String(kow);
  if (counts) renderCounts(counts);
}

function renderCounts(counts = {}) {
  el.countAll.textContent = formatNumber(counts.all || 0);
  el.countApproved.textContent = formatNumber(counts.approved || 0);
  el.countPending.textContent = formatNumber(counts.pending || 0);
  el.countHidden.textContent = formatNumber(counts.hidden || 0);
  el.kpiPending.textContent = formatNumber(counts.pending || 0);
}

/* 渲染设置 */
function renderSettings(settings) {
  state.settings = {
    moderation_mode: settings.moderation_mode === 'review' ? 'review' : 'direct',
    blocked_word_action: settings.blocked_word_action === 'review' ? 'review' : 'reject',
    blocked_words: Array.isArray(settings.blocked_words) ? settings.blocked_words : [],
  };

  const isReview = state.settings.moderation_mode === 'review';
  el.modeDirect.classList.toggle('is-active', !isReview);
  el.modeReview.classList.toggle('is-active', isReview);
  el.modeDesc.textContent = isReview
    ? '当前：先审后发（新留言需在后台审核通过后才会前台展示）'
    : '当前：直接发布（访客留言立即在前台展示）';

  const wordReview = state.settings.blocked_word_action === 'review';
  el.actionReject.classList.toggle('is-active', !wordReview);
  el.actionReview.classList.toggle('is-active', wordReview);
  el.blockedActionDesc.textContent = wordReview
    ? '当前：转入待审核（命中屏蔽词后自动进入待审核队列）'
    : '当前：自动拦截（命中屏蔽词后直接拒绝提交，不写入留言）';

  const words = state.settings.blocked_words;
  el.blockedCount.textContent = String(words.length);
  el.blockedWordsList.innerHTML = '';
  el.blockedEmpty.hidden = words.length > 0;

  for (const word of words) {
    const li = document.createElement('li');
    li.className = 'word-chip';

    const span = document.createElement('span');
    span.textContent = word;

    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'word-remove';
    rm.setAttribute('aria-label', `删除屏蔽词 ${word}`);
    rm.textContent = '×';
    rm.addEventListener('click', () => removeBlockedWord(word));

    li.appendChild(span);
    li.appendChild(rm);
    el.blockedWordsList.appendChild(li);
  }
}

/* 渲染留言管理列表 */
function renderMessages(payload) {
  const items = Array.isArray(payload.messages) ? payload.messages : [];
  state.total = Number(payload.total || 0);
  state.page = Number(payload.page || 1);
  state.hasMore = Boolean(payload.has_more);

  if (payload.counts) renderCounts(payload.counts);

  el.messagesList.innerHTML = '';
  el.messagesEmpty.hidden = items.length > 0;

  for (const msg of items) {
    const li = document.createElement('li');
    li.className = 'admin-msg-item';

    const top = document.createElement('div');
    top.className = 'admin-msg-top';

    const meta = document.createElement('div');
    meta.className = 'admin-msg-meta';

    const idEl = document.createElement('span');
    idEl.className = 'admin-msg-id';
    idEl.textContent = `#${msg.id}`;

    const author = document.createElement('span');
    author.className = 'admin-msg-author';
    author.textContent = decodeSafeEntities(msg.nickname || '匿名好兄弟');

    const badge = document.createElement('span');
    badge.className = `status-badge status-${msg.status}`;
    badge.textContent = STATUS_LABELS[msg.status] || msg.status;

    meta.appendChild(idEl);
    meta.appendChild(author);
    meta.appendChild(badge);

    if (msg.matched_word) {
      const mw = document.createElement('span');
      mw.className = 'matched-badge';
      mw.textContent = `命中词：${msg.matched_word}`;
      meta.appendChild(mw);
    }

    const timeEl = document.createElement('time');
    timeEl.className = 'admin-msg-time';
    timeEl.textContent = formatLocalTime(msg.created_at);

    top.appendChild(meta);
    top.appendChild(timeEl);

    const content = document.createElement('p');
    content.className = 'admin-msg-content';
    content.textContent = decodeSafeEntities(msg.content || '');

    const actions = document.createElement('div');
    actions.className = 'admin-msg-actions';

    if (msg.status !== 'approved') {
      const approveBtn = document.createElement('button');
      approveBtn.type = 'button';
      approveBtn.className = 'btn btn-primary btn-sm';
      approveBtn.textContent = '审核通过';
      approveBtn.addEventListener('click', () => updateMessageStatus(msg.id, 'approved'));
      actions.appendChild(approveBtn);
    }

    if (msg.status !== 'hidden') {
      const hideBtn = document.createElement('button');
      hideBtn.type = 'button';
      hideBtn.className = 'btn btn-ghost btn-sm';
      hideBtn.textContent = '隐藏 / 驳回';
      hideBtn.addEventListener('click', () => updateMessageStatus(msg.id, 'hidden'));
      actions.appendChild(hideBtn);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger btn-sm';
    delBtn.textContent = '彻底删除';
    delBtn.addEventListener('click', () => deleteMessage(msg.id));
    actions.appendChild(delBtn);

    li.appendChild(top);
    li.appendChild(content);
    li.appendChild(actions);
    el.messagesList.appendChild(li);
  }

  const totalPages = Math.max(1, Math.ceil(state.total / state.limit));
  el.paginationInfo.textContent = `第 ${state.page} / ${totalPages} 页 · 共 ${state.total} 条`;
  el.btnPrevPage.disabled = state.page <= 1;
  el.btnNextPage.disabled = !state.hasMore;
}

/* API 操作 */
async function loadStats() {
  const { res, data } = await apiFetch('/api/admin/stats');
  if (!res.ok || !data.ok) {
    showToast(data.error || '读取统计失败', true);
    return;
  }
  renderStats(data.stats, data.message_counts);
}

async function loadSettings() {
  const { res, data } = await apiFetch('/api/admin/settings');
  if (!res.ok || !data.ok) {
    showToast(data.error || '读取设置失败', true);
    return;
  }
  renderSettings(data.settings);
}

async function loadMessages() {
  const params = new URLSearchParams({
    status: state.statusFilter,
    page: String(state.page),
    limit: String(state.limit),
  });
  if (state.q) params.set('q', state.q);
  const { res, data } = await apiFetch(`/api/admin/messages?${params.toString()}`);
  if (!res.ok || !data.ok) {
    showToast(data.error || '读取留言列表失败', true);
    return;
  }
  renderMessages(data);
}

async function refreshAll() {
  try {
    await Promise.all([loadStats(), loadSettings(), loadMessages()]);
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') {
      showToast('刷新数据失败', true);
    }
  }
}

async function updateSetting(patch, successMsg) {
  try {
    const { res, data } = await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    if (!res.ok || !data.ok) {
      showToast(data.error || '保存设置失败', true);
      return;
    }
    renderSettings(data.settings);
    showToast(successMsg);
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('网络异常，保存设置失败', true);
  }
}

async function removeBlockedWord(word) {
  const next = state.settings.blocked_words.filter((w) => w !== word);
  await updateSetting({ blocked_words: next }, `已移除屏蔽词「${word}」`);
}

async function updateMessageStatus(id, status) {
  try {
    const { res, data } = await apiFetch(`/api/admin/messages/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (!res.ok || !data.ok) {
      showToast(data.error || '更新留言状态失败', true);
      return;
    }
    showToast(`留言 #${id} 已标记为「${STATUS_LABELS[status]}」`);
    await loadMessages();
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('操作失败，请重试', true);
  }
}

async function deleteMessage(id) {
  if (!window.confirm(`确定彻底删除留言 #${id} 吗？删除后无法恢复。`)) return;
  try {
    const { res, data } = await apiFetch(`/api/admin/messages/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok || !data.ok) {
      showToast(data.error || '删除留言失败', true);
      return;
    }
    showToast(`留言 #${id} 已彻底删除`);
    await loadMessages();
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('删除失败，请重试', true);
  }
}

/* 事件绑定 */
el.loginForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const password = el.loginPassword.value;
  if (!password) {
    el.loginError.textContent = '请输入管理密码';
    el.loginError.hidden = false;
    return;
  }
  el.btnLogin.disabled = true;
  el.loginError.hidden = true;

  try {
    const { res, data } = await apiFetch('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    if (!res.ok || !data.ok) {
      el.loginError.textContent = data.error || `登录请求失败（HTTP ${res.status}）`;
      el.loginError.hidden = false;
      return;
    }
    el.loginPassword.value = '';
    showDashboardView(data.expires_at);
    await refreshAll();
  } catch {
    el.loginError.textContent = '请求失败，请检查服务端是否正常运行';
    el.loginError.hidden = false;
  } finally {
    el.btnLogin.disabled = false;
  }
});

el.btnLogout.addEventListener('click', async () => {
  try {
    await apiFetch('/api/admin/logout', { method: 'POST' });
  } catch {
    // 忽略退出错误，直接回到登录页
  }
  showLoginView();
});

el.btnRefreshAll.addEventListener('click', async () => {
  await refreshAll();
  showToast('已刷新全部数据');
});

el.statsForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const payload = {
    incense: Number(el.statInputIncense.value),
    flower: Number(el.statInputFlower.value),
    kowtow: Number(el.statInputKowtow.value),
  };
  try {
    const { res, data } = await apiFetch('/api/admin/stats', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!res.ok || !data.ok) {
      showToast(data.error || '保存统计失败', true);
      return;
    }
    renderStats(data.stats, data.message_counts);
    showToast('统计数据已更新');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('更新统计失败', true);
  }
});

el.btnResetIncense.addEventListener('click', async () => {
  if (!window.confirm('确定将「上香总数」清零吗？')) return;
  try {
    const { res, data } = await apiFetch('/api/admin/stats', {
      method: 'PUT',
      body: JSON.stringify({ reset: true, keys: ['incense'] }),
    });
    if (!res.ok || !data.ok) {
      showToast(data.error || '清零失败', true);
      return;
    }
    renderStats(data.stats, data.message_counts);
    showToast('上香总数已清零');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('清零失败', true);
  }
});

el.btnResetStats.addEventListener('click', async () => {
  if (!window.confirm('确定将上香、白菊、磕头全部清零吗？')) return;
  try {
    const { res, data } = await apiFetch('/api/admin/stats', {
      method: 'PUT',
      body: JSON.stringify({ reset: true }),
    });
    if (!res.ok || !data.ok) {
      showToast(data.error || '清零失败', true);
      return;
    }
    renderStats(data.stats, data.message_counts);
    showToast('全部统计已清零');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('清零失败', true);
  }
});

el.modeDirect.addEventListener('click', () => {
  updateSetting({ moderation_mode: 'direct' }, '已切换为「直接发布」模式');
});
el.modeReview.addEventListener('click', () => {
  updateSetting({ moderation_mode: 'review' }, '已切换为「先审后发」模式');
});
el.actionReject.addEventListener('click', () => {
  updateSetting({ blocked_word_action: 'reject' }, '屏蔽词命中策略已设为「自动拦截」');
});
el.actionReview.addEventListener('click', () => {
  updateSetting({ blocked_word_action: 'review' }, '屏蔽词命中策略已设为「转入待审核」');
});

el.blockedWordForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const word = el.inputBlockedWord.value.trim();
  if (!word) return;
  const exists = state.settings.blocked_words.some((w) => w.toLowerCase() === word.toLowerCase());
  if (exists) {
    showToast(`屏蔽词「${word}」已存在`, true);
    return;
  }
  const next = [...state.settings.blocked_words, word];
  el.inputBlockedWord.value = '';
  await updateSetting({ blocked_words: next }, `已添加屏蔽词「${word}」`);
});

el.tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const status = btn.dataset.status || 'all';
    state.statusFilter = status;
    state.page = 1;
    el.tabButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
    loadMessages().catch(() => {});
  });
});

el.btnSearch.addEventListener('click', () => {
  state.q = el.searchInput.value.trim();
  state.page = 1;
  loadMessages().catch(() => {});
});
el.searchInput.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter') {
    ev.preventDefault();
    state.q = el.searchInput.value.trim();
    state.page = 1;
    loadMessages().catch(() => {});
  }
});

el.btnPrevPage.addEventListener('click', () => {
  if (state.page > 1) {
    state.page -= 1;
    loadMessages().catch(() => {});
  }
});
el.btnNextPage.addEventListener('click', () => {
  if (state.hasMore) {
    state.page += 1;
    loadMessages().catch(() => {});
  }
});

/* 初始化检查登录会话 */
async function bootstrap() {
  try {
    const res = await fetch('/api/admin/session', { credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (res.status === 503) {
      showLoginView(data.error || '服务端尚未配置 ADMIN_PASSWORD 环境变量');
      return;
    }
    if (res.ok && data.ok && data.authenticated) {
      showDashboardView(data.expires_at);
      await refreshAll();
    } else {
      showLoginView();
    }
  } catch {
    showLoginView('无法连接管理接口，请确认 Pages Functions 已正常运行');
  }
}

bootstrap();
