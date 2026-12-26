/**
 * 赛博灵堂 / 电子纪念馆 主页面逻辑
 */

const CONFIG = window.MEMORIAL_CONFIG || {};

const ENTITY_DECODE_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

/**
 * 仅还原后端 escapeHtml 转义的 5 个基础实体，供 textContent 安全纯文本渲染，
 * 既避免界面出现 &quot; / &amp; 等乱码，又彻底杜绝任何 HTML/XSS 注入。
 */
function decodeSafeEntities(text) {
  return String(text ?? '').replace(/&(?:amp|lt|gt|quot|#39);/g, (m) => ENTITY_DECODE_MAP[m] || m);
}

function formatNumber(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('zh-CN');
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

function pickRandom(list, fallback) {
  if (!Array.isArray(list) || list.length === 0) return fallback;
  return list[Math.floor(Math.random() * list.length)];
}

/* 1. 注入页面可配置文案、花圈落款与遗像聚焦参数 */
function applyConfig() {
  if (CONFIG.siteTitle) {
    document.title = CONFIG.siteTitle;
    const titleEl = document.getElementById('site-title');
    if (titleEl) titleEl.textContent = CONFIG.siteTitle;
  }
  const plaqueName = document.getElementById('plaque-name');
  if (plaqueName && CONFIG.plaqueName) {
    plaqueName.textContent = CONFIG.plaqueName;
  }
  const plaqueTag = document.getElementById('plaque-tag');
  if (plaqueTag && CONFIG.plaqueTag) {
    plaqueTag.textContent = CONFIG.plaqueTag;
  }
  const plaqueDates = document.getElementById('plaque-dates');
  if (plaqueDates && CONFIG.plaqueDates) {
    plaqueDates.textContent = CONFIG.plaqueDates;
  }
  const coupletTop = document.getElementById('couplet-top');
  if (coupletTop && CONFIG.coupletTop) coupletTop.textContent = CONFIG.coupletTop;

  const coupletLeft = document.getElementById('couplet-left');
  if (coupletLeft && CONFIG.coupletLeft) coupletLeft.textContent = CONFIG.coupletLeft;

  const coupletRight = document.getElementById('couplet-right');
  if (coupletRight && CONFIG.coupletRight) coupletRight.textContent = CONFIG.coupletRight;

  if (CONFIG.wreaths) {
    const wlTop = document.getElementById('wreath-left-top');
    const wlBot = document.getElementById('wreath-left-bottom');
    const wrTop = document.getElementById('wreath-right-top');
    const wrBot = document.getElementById('wreath-right-bottom');
    if (wlTop && CONFIG.wreaths.left?.top) wlTop.textContent = CONFIG.wreaths.left.top;
    if (wlBot && CONFIG.wreaths.left?.bottom) wlBot.textContent = CONFIG.wreaths.left.bottom;
    if (wrTop && CONFIG.wreaths.right?.top) wrTop.textContent = CONFIG.wreaths.right.top;
    if (wrBot && CONFIG.wreaths.right?.bottom) wrBot.textContent = CONFIG.wreaths.right.bottom;
  }

  const portraitImg = document.getElementById('portrait-img');
  if (portraitImg) {
    if (CONFIG.portraitUrl) portraitImg.src = CONFIG.portraitUrl;
    if (CONFIG.portraitAlt) portraitImg.alt = CONFIG.portraitAlt;
  }
  if (CONFIG.portraitFocus) {
    const root = document.documentElement.style;
    if (CONFIG.portraitFocus.scale) root.setProperty('--portrait-scale', String(CONFIG.portraitFocus.scale));
    if (CONFIG.portraitFocus.offsetX) root.setProperty('--portrait-offset-x', String(CONFIG.portraitFocus.offsetX));
    if (CONFIG.portraitFocus.offsetY) root.setProperty('--portrait-offset-y', String(CONFIG.portraitFocus.offsetY));
  }

  const nickInput = document.getElementById('input-nickname');
  if (nickInput) {
    nickInput.placeholder = CONFIG.defaultNickname || '匿名好兄弟';
    if (CONFIG.maxNicknameLength) nickInput.maxLength = CONFIG.maxNicknameLength;
  }
  const contentInput = document.getElementById('input-content');
  if (contentInput && CONFIG.maxMessageLength) {
    contentInput.maxLength = CONFIG.maxMessageLength;
  }
}

/* 2. 背景飘落纸钱与淡青烟动效 Canvas */
function initAmbientCanvas() {
  const canvas = document.getElementById('ambient-canvas');
  if (!canvas) return;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = null;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });

  const paperCount = Math.min(22, Math.max(10, Math.floor(width / 75)));
  const papers = Array.from({ length: paperCount }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    size: 8 + Math.random() * 8,
    speedY: 0.22 + Math.random() * 0.34,
    driftX: (Math.random() - 0.5) * 0.24,
    phase: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.012,
    angle: Math.random() * Math.PI * 2,
    opacity: 0.06 + Math.random() * 0.09,
    gold: Math.random() < 0.42,
  }));

  const wisps = Array.from({ length: 8 }, () => ({
    x: width * (0.18 + Math.random() * 0.64),
    y: height * Math.random(),
    radius: 75 + Math.random() * 110,
    speedY: 0.14 + Math.random() * 0.18,
    phase: Math.random() * Math.PI * 2,
    opacity: 0.02 + Math.random() * 0.022,
  }));

  function drawPaper(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    const scaleX = Math.max(0.28, Math.abs(Math.cos(p.phase)));
    ctx.scale(scaleX, 1);

    ctx.fillStyle = p.gold
      ? `rgba(209, 174, 110, ${p.opacity})`
      : `rgba(228, 220, 206, ${p.opacity * 0.85})`;
    ctx.beginPath();
    ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(15, 11, 9, 0.72)';
    const hole = p.size * 0.22;
    ctx.fillRect(-hole / 2, -hole / 2, hole, hole);
    ctx.restore();
  }

  function frame() {
    ctx.clearRect(0, 0, width, height);

    for (const w of wisps) {
      w.y -= w.speedY;
      w.phase += 0.004;
      const wx = w.x + Math.sin(w.phase) * 26;
      if (w.y < -w.radius) {
        w.y = height + w.radius;
        w.x = width * (0.15 + Math.random() * 0.7);
      }
      const grad = ctx.createRadialGradient(wx, w.y, 0, wx, w.y, w.radius);
      grad.addColorStop(0, `rgba(228, 220, 208, ${w.opacity})`);
      grad.addColorStop(1, 'rgba(228, 220, 208, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(wx, w.y, w.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of papers) {
      p.phase += 0.015;
      p.angle += p.spin;
      p.y += p.speedY;
      p.x += p.driftX + Math.sin(p.phase) * 0.26;
      if (p.y > height + 24) {
        p.y = -20;
        p.x = Math.random() * width;
      }
      if (p.x < -24) p.x = width + 20;
      if (p.x > width + 24) p.x = -20;
      drawPaper(p);
    }

    rafId = window.requestAnimationFrame(frame);
  }

  const syncVisibility = () => {
    if (document.hidden) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (rafId === null) {
      rafId = window.requestAnimationFrame(frame);
    }
  };

  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();
}

/* 3. 背景音乐静默圆形开关（不预加载，避免文件缺失时产生 404 控制台报错） */
function initBgmControl() {
  const btn = document.getElementById('bgm-toggle');
  const hint = document.getElementById('bgm-hint');
  if (!btn) return;

  const bgmUrl = CONFIG.bgmUrl || '/bgm.mp3';
  let audio = null;
  let checkedMissing = false;
  let hintTimer = null;

  const showHint = (text) => {
    if (!hint) return;
    hint.textContent = text;
    hint.hidden = false;
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      hint.hidden = true;
    }, 3400);
  };

  const setPlayingUI = (playing) => {
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    btn.setAttribute('aria-label', playing ? '暂停背景音乐' : '播放背景音乐');
    btn.title = playing ? '背景音乐播放中（点击静音）' : '背景音乐（默认静音）';
  };

  btn.addEventListener('click', async () => {
    if (audio) {
      if (audio.paused) {
        try {
          await audio.play();
          setPlayingUI(true);
        } catch {
          setPlayingUI(false);
        }
      } else {
        audio.pause();
        setPlayingUI(false);
      }
      return;
    }

    if (checkedMissing) {
      showHint('尚未放入背景音乐文件（public/bgm.mp3）');
      return;
    }

    try {
      const probe = await fetch(bgmUrl, { method: 'HEAD' });
      const contentType = (probe.headers.get('content-type') || '').toLowerCase();
      const looksLikeAudio = contentType.includes('audio/') || contentType.includes('octet-stream');
      if (!probe.ok || !looksLikeAudio) {
        checkedMissing = true;
        btn.title = '未检测到音频文件（public/bgm.mp3）';
        showHint('放入 public/bgm.mp3 后即可播放');
        return;
      }

      audio = new Audio(bgmUrl);
      audio.loop = true;
      audio.preload = 'none';
      audio.volume = 0.5;
      audio.addEventListener('error', () => {
        checkedMissing = true;
        audio = null;
        setPlayingUI(false);
      });
      await audio.play();
      setPlayingUI(true);
    } catch {
      checkedMissing = true;
      setPlayingUI(false);
      showHint('背景音乐暂不可用');
    }
  });
}

/* 4. 电子上香、献菊与磕头互动 */
function initRituals() {
  const incenseCountEl = document.getElementById('incense-count');
  const flowerCountEl = document.getElementById('flower-count');
  const kowtowCountEl = document.getElementById('kowtow-count');
  const btnIncense = document.getElementById('btn-incense');
  const btnFlower = document.getElementById('btn-flower');
  const btnKowtow = document.getElementById('btn-kowtow');
  const feedbackEl = document.getElementById('ritual-feedback');
  const censerStage = document.getElementById('censer-stage');
  const floatingLayer = document.getElementById('floating-layer');
  const petalLayer = document.getElementById('petal-layer');
  const sanctuary = document.querySelector('.sanctuary');
  const sticks = Array.from(document.querySelectorAll('#incense-sticks .stick'));
  const wreaths = [
    document.getElementById('wreath-left'),
    document.getElementById('wreath-right'),
  ].filter(Boolean);

  const cooldownMs = Number(CONFIG.ritualCooldownMs) || 1200;
  let lastActionAt = 0;
  let inFlight = false;
  let litCount = 1;

  const setFeedback = (text, isError = false) => {
    if (!feedbackEl) return;
    feedbackEl.textContent = text;
    feedbackEl.classList.toggle('is-error', isError);
  };

  const renderStats = (data, bumpKey = null) => {
    const inc = Number(data.incense ?? data.total_incense ?? 0);
    const flw = Number(data.flower ?? 0);
    const kow = Number(data.kowtow ?? 0);

    if (incenseCountEl) {
      incenseCountEl.textContent = formatNumber(inc);
      if (bumpKey === 'incense') {
        incenseCountEl.classList.remove('is-bumped');
        void incenseCountEl.offsetWidth;
        incenseCountEl.classList.add('is-bumped');
      }
    }
    if (flowerCountEl) flowerCountEl.textContent = formatNumber(flw);
    if (kowtowCountEl) kowtowCountEl.textContent = formatNumber(kow);
  };

  const spawnFloatingText = (text, isGrand = false) => {
    if (!floatingLayer) return;
    const node = document.createElement('span');
    node.className = isGrand ? 'float-toast float-toast-grand' : 'float-toast';
    node.textContent = text;
    if (!isGrand) {
      const jitterX = Math.round((Math.random() - 0.5) * 30);
      node.style.marginLeft = `${jitterX}px`;
    }
    floatingLayer.appendChild(node);
    setTimeout(() => node.remove(), isGrand ? 2250 : 2000);
  };

  const spawnSparks = () => {
    if (!floatingLayer) return;
    for (let i = 0; i < 10; i += 1) {
      const spark = document.createElement('span');
      spark.className = 'spark-dot';
      const dx = `${Math.round((Math.random() - 0.5) * 104)}px`;
      const dy = `${Math.round(-40 - Math.random() * 78)}px`;
      spark.style.setProperty('--dx', dx);
      spark.style.setProperty('--dy', dy);
      floatingLayer.appendChild(spark);
      setTimeout(() => spark.remove(), 1000);
    }
  };

  const spawnPetals = () => {
    if (!petalLayer) return;
    for (let i = 0; i < 14; i += 1) {
      const petal = document.createElement('span');
      petal.className = i % 3 === 0 ? 'petal-particle is-yellow' : 'petal-particle';
      const dx = `${Math.round((Math.random() - 0.5) * 200)}px`;
      const dy = `${Math.round(-46 - Math.random() * 96)}px`;
      const rot = `${Math.round((Math.random() - 0.5) * 280)}deg`;
      petal.style.setProperty('--dx', dx);
      petal.style.setProperty('--dy', dy);
      petal.style.setProperty('--rot', rot);
      petalLayer.appendChild(petal);
      setTimeout(() => petal.remove(), 1950);
    }
  };

  const glowWreaths = () => {
    wreaths.forEach((w) => {
      w.classList.remove('is-glowing');
      void w.offsetWidth;
      w.classList.add('is-glowing');
      setTimeout(() => w.classList.remove('is-glowing'), 1600);
    });
  };

  const playRitualAnimation = (action) => {
    if (action === 'incense') {
      const messages = CONFIG.ritualMessages?.incense || ['香火 +1'];
      spawnFloatingText(pickRandom(messages, '香火 +1'));
      litCount = Math.min(3, litCount + 1);
      sticks.forEach((stick, idx) => {
        if (idx < litCount) {
          stick.dataset.lit = 'true';
          stick.classList.remove('is-bursting');
          void stick.offsetWidth;
          stick.classList.add('is-bursting');
        }
      });
      if (censerStage) {
        censerStage.classList.remove('is-smoking-burst');
        void censerStage.offsetWidth;
        censerStage.classList.add('is-smoking-burst');
        setTimeout(() => censerStage.classList.remove('is-smoking-burst'), 3100);
      }
      spawnSparks();
    } else if (action === 'flower') {
      const messages = CONFIG.ritualMessages?.flower || ['白菊 +1'];
      spawnFloatingText(pickRandom(messages, '白菊 +1'));
      spawnPetals();
      glowWreaths();
    } else if (action === 'kowtow') {
      spawnFloatingText(CONFIG.kowtowBannerText || '咚！咚！咚！心诚则灵', true);
      if (sanctuary) {
        sanctuary.classList.remove('is-kowtowing');
        void sanctuary.offsetWidth;
        sanctuary.classList.add('is-kowtowing');
      }
    }
  };

  const buttons = [btnIncense, btnFlower, btnKowtow].filter(Boolean);
  const setButtonsDisabled = (disabled) => {
    buttons.forEach((b) => { b.disabled = disabled; });
  };

  const triggerAction = async (action) => {
    const now = Date.now();
    if (inFlight || now - lastActionAt < cooldownMs) {
      setFeedback('心诚则灵，请稍候一秒再拜。');
      return;
    }
    lastActionAt = now;
    inFlight = true;
    setButtonsDisabled(true);
    setFeedback('');
    playRitualAnimation(action);

    try {
      const res = await fetch('/api/incense', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setFeedback(data.error || '香火记录失败，请稍后重试', true);
      } else {
        renderStats(data, action);
      }
    } catch {
      setFeedback('网络开小差了，这一炷香先记在心里', true);
    } finally {
      inFlight = false;
      const waitLeft = Math.max(0, cooldownMs - (Date.now() - lastActionAt));
      setTimeout(() => {
        setButtonsDisabled(false);
      }, waitLeft);
    }
  };

  if (btnIncense) btnIncense.addEventListener('click', () => triggerAction('incense'));
  if (btnFlower) btnFlower.addEventListener('click', () => triggerAction('flower'));
  if (btnKowtow) btnKowtow.addEventListener('click', () => triggerAction('kowtow'));

  const loadInitialStats = async () => {
    try {
      const res = await fetch('/api/stats');
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        renderStats(data);
        if ((Number(data.incense) || 0) >= 3) {
          litCount = 3;
          sticks.forEach((s) => { s.dataset.lit = 'true'; });
        } else if ((Number(data.incense) || 0) >= 2) {
          litCount = 2;
          sticks.slice(0, 2).forEach((s) => { s.dataset.lit = 'true'; });
        }
      }
    } catch {
      setFeedback('暂未连接数据库，计数将在服务就绪后显示', true);
    }
  };

  loadInitialStats();
}

/* 5. 赛博吊唁簿（宣纸暗笺线装册页） */
function initGuestbook() {
  const form = document.getElementById('message-form');
  const nickInput = document.getElementById('input-nickname');
  const contentInput = document.getElementById('input-content');
  const counterEl = document.getElementById('char-counter');
  const noticeEl = document.getElementById('form-notice');
  const submitBtn = document.getElementById('btn-submit-message');
  const listEl = document.getElementById('messages-list');
  const emptyEl = document.getElementById('messages-empty');
  const totalEl = document.getElementById('messages-total');
  const loadMoreWrap = document.getElementById('load-more-wrap');
  const loadMoreBtn = document.getElementById('btn-load-more');

  if (!form || !listEl) return;

  const pageSize = Number(CONFIG.messagesPageSize) || 10;
  const maxLen = Number(CONFIG.maxMessageLength) || 200;
  let currentPage = 1;
  let totalCount = 0;
  let hasMore = false;
  let loading = false;

  const setNotice = (text, kind = '') => {
    if (!noticeEl) return;
    noticeEl.textContent = text;
    noticeEl.className = 'form-notice';
    if (kind) noticeEl.classList.add(`is-${kind}`);
  };

  const updateCharCount = () => {
    if (!contentInput || !counterEl) return;
    const len = Array.from(contentInput.value).length;
    counterEl.textContent = `${len} / ${maxLen}`;
    counterEl.classList.toggle('is-near-limit', len >= maxLen - 20);
  };

  if (contentInput) {
    contentInput.addEventListener('input', updateCharCount);
    updateCharCount();
  }

  const createMessageElement = (msg) => {
    const li = document.createElement('li');
    li.className = 'message-item';

    const meta = document.createElement('div');
    meta.className = 'message-meta';

    const author = document.createElement('span');
    author.className = 'message-author';
    author.textContent = decodeSafeEntities(msg.nickname || CONFIG.defaultNickname || '匿名好兄弟');

    const time = document.createElement('time');
    time.className = 'message-time';
    if (msg.created_at) time.dateTime = msg.created_at;
    time.textContent = formatLocalTime(msg.created_at);

    meta.appendChild(author);
    meta.appendChild(time);

    const body = document.createElement('p');
    body.className = 'message-content';
    body.textContent = decodeSafeEntities(msg.content || '');

    li.appendChild(meta);
    li.appendChild(body);
    return li;
  };

  const syncListState = () => {
    if (totalEl) totalEl.textContent = formatNumber(totalCount);
    const hasItems = listEl.children.length > 0;
    if (emptyEl) emptyEl.hidden = hasItems;
    const showLoadMore = totalCount > 0 && hasItems && hasMore;
    if (loadMoreBtn) {
      loadMoreBtn.hidden = !showLoadMore;
      loadMoreBtn.disabled = loading;
    }
    if (loadMoreWrap) {
      loadMoreWrap.hidden = !showLoadMore;
    }
  };

  const loadMessages = async (page, append = false) => {
    if (loading) return;
    loading = true;
    if (loadMoreBtn) loadMoreBtn.disabled = true;

    try {
      const res = await fetch(`/api/messages?page=${page}&limit=${pageSize}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (!append) setNotice(data.error || '加载吊唁留言失败', 'error');
        syncListState();
        return;
      }

      if (!append) {
        listEl.innerHTML = '';
      }
      const items = Array.isArray(data.messages) ? data.messages : [];
      const frag = document.createDocumentFragment();
      for (const item of items) {
        frag.appendChild(createMessageElement(item));
      }
      listEl.appendChild(frag);

      currentPage = Number(data.page) || page;
      totalCount = Number(data.total) || 0;
      hasMore = Boolean(data.has_more);
      syncListState();
    } catch {
      if (!append) setNotice('暂时无法读取留言列表', 'error');
      syncListState();
    } finally {
      loading = false;
      if (loadMoreBtn) loadMoreBtn.disabled = false;
    }
  };

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', () => {
      if (hasMore && !loading) {
        loadMessages(currentPage + 1, true);
      }
    });
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const nickname = (nickInput?.value || '').trim();
    const content = (contentInput?.value || '').trim();

    if (!content) {
      setNotice('请写点追思的话再提交。', 'error');
      contentInput?.focus();
      return;
    }
    if (Array.from(content).length > maxLen) {
      setNotice(`留言内容不能超过 ${maxLen} 字。`, 'error');
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    setNotice('正在记入吊唁簿……');

    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname, content }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setNotice(data.error || '提交失败，请稍后重试。', 'error');
        return;
      }

      if (contentInput) contentInput.value = '';
      updateCharCount();

      if (data.pending) {
        setNotice(data.notice || '留言已提交，等待管理员审核后展示。', 'pending');
      } else {
        setNotice(data.notice || '吊唁留言已记入赛博吊唁簿。', 'success');
        if (data.message) {
          listEl.prepend(createMessageElement(data.message));
          totalCount += 1;
          syncListState();
        } else {
          loadMessages(1, false);
        }
      }
    } catch {
      setNotice('网络异常，留言未能送达。', 'error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  syncListState();
  loadMessages(1, false);
}

applyConfig();
initAmbientCanvas();
initBgmControl();
initRituals();
initGuestbook();
