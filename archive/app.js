(function () {
  const D = window.ArchiveData;
  const V = window.ArchiveVisuals;
  const S = window.ArchiveStore;

  const ui = {
    workspace: 'catalog', // 'catalog' | 'rules' | 'my' | 'moderator' | 'admin'
    myFilter: 'all',      // 'all' | 'draft' | 'review' | 'revision' | 'published'
    modTab: 'notifs',     // 'notifs' | 'queue' | 'users'
    notifFilter: 'all',   // 'all' | 'unread' | 'submission' | 'account'
    adminTab: 'groups',   // 'groups' | 'items' | 'users' | 'settings'
    group: 'all',
    subgroup: 'all',
    text: '',
    nomination: 'all',
    year: 'all',
    stages: [],           // empty = all statuses
    sort: 'newest',
    page: 1,
    expanded: { engineering: true, it: true }
  };

  const SORTS = [
    { id: 'newest', label: 'Сначала новые' },
    { id: 'oldest', label: 'Сначала старые' },
    { id: 'title', label: 'По алфавиту' },
    { id: 'code', label: 'По индексу' }
  ];

  function closeMobileRail() {
    document.getElementById('rail').classList.remove('open');
    const bd = document.getElementById('rail-backdrop');
    if (bd) bd.classList.remove('open');
  }

  function downloadCsv(list, filename) {
    const blob = D.exportCsvBlob(list);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Выгружен файл ' + filename);
  }

  /* Resolves stored files into <img data-idb-img> / <video data-idb-video> */
  function hydrateMedia(scope) {
    (scope || document).querySelectorAll('img[data-idb-img]').forEach(function (img) {
      const id = img.getAttribute('data-idb-img');
      if (!id) return;
      S.getBlobUrl(id).then(function (url) {
        if (url && img.getAttribute('data-idb-img') === id) {
          img.src = url;
        }
      }).catch(function () {});
    });
    (scope || document).querySelectorAll('video[data-idb-video]').forEach(function (vid) {
      const id = vid.getAttribute('data-idb-video');
      if (!id || vid.getAttribute('data-loaded') === id) return;
      S.getBlobUrl(id).then(function (url) {
        if (!url || vid.getAttribute('data-idb-video') !== id) return;
        vid.setAttribute('data-loaded', id);
        // Without controls a video only shows its first frame
        vid.src = vid.hasAttribute('controls') ? url : url + '#t=0.001';
      }).catch(function () {});
    });
  }

  function coverHtml(it) {
    if (it && it.coverImageId) {
      return '<img class="cover-photo-img" data-idb-img="' + D.escapeHtml(it.coverImageId) + '" alt="' + D.escapeHtml(it.title) + '">';
    }
    return V.plate(it.group, it.code);
  }

  /* Attached photos / videos in order: [{ id, kind: 'image' | 'video', name }]; older items only have photoIds */
  function attachedMedia(it) {
    if (it.media) return it.media;
    return (it.photoIds || []).map(function (id) { return { id: id, kind: 'image' }; });
  }

  function isVideoFile(file) {
    return /^video\//.test(file.type || '') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name || '');
  }

  /* Cover + attached media as one slide list (cover goes first) */
  function mediaList(it) {
    const list = [];
    const seen = {};
    if (it.coverImageId) { list.push({ id: it.coverImageId, kind: 'image' }); seen[it.coverImageId] = true; }
    attachedMedia(it).forEach(function (m) {
      if (!seen[m.id]) { seen[m.id] = true; list.push(m); }
    });
    return list;
  }

  /* kind: 'card' (dots) | 'dossier' (thumbnail strip) */
  function carouselHtml(it, kind) {
    const list = mediaList(it);
    if (!list.length) return coverHtml(it);
    const multi = list.length > 1;
    const slides = list.map(function (m, i) {
      const label = D.escapeHtml(it.title) + ' — ' + (m.kind === 'video' ? 'видео ' : 'фото ') + (i + 1);
      const media = m.kind === 'video'
        ? '<video data-idb-video="' + D.escapeHtml(m.id) + '" preload="metadata" playsinline' + (kind === 'dossier' ? ' controls' : ' muted') + ' aria-label="' + label + '"></video>' +
          (kind === 'dossier' ? '' : '<span class="carousel-play">' + V.icon('play', 16) + '</span>')
        : '<img data-idb-img="' + D.escapeHtml(m.id) + '" alt="' + label + '">';
      return '<div class="carousel-slide' + (i === 0 ? ' active' : '') + (m.kind === 'video' ? ' is-video' : '') + '" data-slide="' + i + '">' + media + '</div>';
    }).join('');
    const nav = multi
      ? '<button type="button" class="carousel-btn carousel-prev" data-slide-go="-1" aria-label="Предыдущее">' + V.icon('chevronRight', 16) + '</button>' +
        '<button type="button" class="carousel-btn carousel-next" data-slide-go="1" aria-label="Следующее">' + V.icon('chevronRight', 16) + '</button>' +
        '<span class="carousel-count mono"><span class="carousel-cur">1</span> / ' + list.length + '</span>'
      : '';
    const dots = (multi && kind !== 'dossier' && list.length <= 8)
      ? '<div class="carousel-dots">' + list.map(function (_, i) {
          return '<button type="button" class="carousel-dot' + (i === 0 ? ' active' : '') + '" data-slide-to="' + i + '" aria-label="Слайд ' + (i + 1) + '"></button>';
        }).join('') + '</div>'
      : '';
    const thumbs = (multi && kind === 'dossier')
      ? '<div class="carousel-thumbs">' + list.map(function (m, i) {
          const inner = m.kind === 'video'
            ? '<video data-idb-video="' + D.escapeHtml(m.id) + '" preload="metadata" playsinline muted></video><span class="carousel-thumb-play">' + V.icon('play', 10) + '</span>'
            : '<img data-idb-img="' + D.escapeHtml(m.id) + '" alt="">';
          return '<button type="button" class="carousel-thumb' + (m.kind === 'video' ? ' is-video' : '') + (i === 0 ? ' active' : '') + '" data-slide-to="' + i + '" aria-label="' + (m.kind === 'video' ? 'Видео ' : 'Фото ') + (i + 1) + '">' + inner + '</button>';
        }).join('') + '</div>'
      : '';
    return '<div class="carousel carousel-' + kind + (multi ? ' is-multi' : '') + '" data-carousel>' +
      '<div class="carousel-viewport">' + slides + nav + dots + '</div>' + thumbs +
    '</div>';
  }

  /* Arrows, dots, thumbnails and touch swipe; onSlideClick(items, index) opens the full-screen viewer */
  function initCarousels(scope, onSlideClick) {
    (scope || document).querySelectorAll('[data-carousel]').forEach(function (car) {
      const slides = Array.prototype.slice.call(car.querySelectorAll('[data-slide]'));
      const jumpers = Array.prototype.slice.call(car.querySelectorAll('[data-slide-to]'));
      const cur = car.querySelector('.carousel-cur');
      const items = slides.map(function (s) {
        const el = s.querySelector('[data-idb-img],[data-idb-video]');
        return { id: el.getAttribute('data-idb-img') || el.getAttribute('data-idb-video'), kind: el.tagName === 'VIDEO' ? 'video' : 'image' };
      });
      let idx = 0;
      let startX = null;
      let swiped = false;

      function go(n) {
        const prev = slides[idx];
        idx = (n + slides.length) % slides.length;
        if (prev && prev !== slides[idx]) prev.querySelectorAll('video').forEach(function (v) { v.pause(); });
        slides.forEach(function (s, i) { s.classList.toggle('active', i === idx); });
        jumpers.forEach(function (b, i) { b.classList.toggle('active', i === idx); });
        if (cur) cur.textContent = String(idx + 1);
      }

      car.querySelectorAll('[data-slide-go]').forEach(function (b) {
        b.onclick = function (e) { e.stopPropagation(); go(idx + Number(b.getAttribute('data-slide-go'))); };
      });
      jumpers.forEach(function (b) {
        b.onclick = function (e) { e.stopPropagation(); go(Number(b.getAttribute('data-slide-to'))); };
      });
      // Keep Enter on the carousel buttons from triggering the card's own Enter handler
      car.onkeydown = function (e) { e.stopPropagation(); };
      car.addEventListener('touchstart', function (e) { swiped = false; startX = e.touches[0].clientX; }, { passive: true });
      car.addEventListener('touchend', function (e) {
        if (startX == null) return;
        const dx = e.changedTouches[0].clientX - startX;
        startX = null;
        if (Math.abs(dx) > 40) {
          swiped = true;
          setTimeout(function () { swiped = false; }, 350);
          go(idx + (dx < 0 ? 1 : -1));
        }
      });
      car.onclick = function (e) {
        if (swiped) { swiped = false; e.stopPropagation(); return; }
        // A video with controls is played in place, not opened in the viewer
        if (onSlideClick && !e.target.closest('button') && !e.target.closest('video')) onSlideClick(items, idx);
      };
    });
  }

  /* Full-screen viewer: arrows, ← / → keys, Esc, swipe; videos play with native controls */
  function openLightbox(list, start, title) {
    const items = list.slice();
    let idx = Math.max(0, Math.min(items.length - 1, start || 0));
    const multi = items.length > 1;
    const prevOverflow = document.body.style.overflow;
    const lb = document.createElement('div');
    lb.className = 'lightbox' + (multi ? ' is-multi' : '');
    lb.innerHTML =
      '<button type="button" class="btn-icon lightbox-close" aria-label="Закрыть">' + V.icon('x', 18) + '</button>' +
      (multi
        ? '<button type="button" class="btn-icon lightbox-nav lightbox-prev" aria-label="Предыдущее">' + V.icon('chevronRight', 22) + '</button>' +
          '<button type="button" class="btn-icon lightbox-nav lightbox-next" aria-label="Следующее">' + V.icon('chevronRight', 22) + '</button>' +
          '<span class="lightbox-count mono"><span class="lightbox-cur">' + (idx + 1) + '</span> / ' + items.length + '</span>'
        : '') +
      '<img class="lightbox-img" alt="' + D.escapeHtml(title || 'Фото проекта') + '">' +
      '<video class="lightbox-video" controls playsinline preload="metadata"></video>';
    document.body.appendChild(lb);
    document.body.style.overflow = 'hidden';
    const img = lb.querySelector('.lightbox-img');
    const vid = lb.querySelector('.lightbox-video');

    function show(n) {
      // stop the sound of the slide we are leaving
      vid.pause();
      idx = (n + items.length) % items.length;
      const m = items[idx];
      lb.classList.toggle('is-video', m.kind === 'video');
      const cur = lb.querySelector('.lightbox-cur');
      if (cur) cur.textContent = String(idx + 1);
      S.getBlobUrl(m.id).then(function (url) {
        if (!document.body.contains(lb) || !url || items[idx] !== m) return;
        if (m.kind === 'video') {
          vid.src = url;
          vid.play().catch(function () {});
        } else {
          img.src = url;
        }
      }).catch(function () {});
    }
    function close() {
      vid.pause();
      document.body.removeChild(lb);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
    }
    // Capture phase, so the dossier underneath does not also react to Esc / arrow keys
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (multi && e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); show(idx - 1); }
      else if (multi && e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); show(idx + 1); }
    }
    lb.onclick = function (e) {
      if (e.target.closest('.lightbox-prev')) show(idx - 1);
      else if (e.target.closest('.lightbox-next')) show(idx + 1);
      else if (e.target === lb || e.target.closest('.lightbox-close')) close();
    };
    let startX = null;
    lb.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (startX == null) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (multi && Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1));
    });
    window.addEventListener('keydown', onKey, true);
    show(idx);
  }

  function stampNow() {
    const d = new Date();
    return d.toISOString().slice(0, 10) + ' ' + d.toTimeString().slice(0, 5);
  }

  /* Participant's consent to personal data processing; the admin can replace the text in site settings */
  function pdConsentText() {
    const s = D.getSettings();
    if (s.pdConsentText && s.pdConsentText.trim()) return s.pdConsentText.trim();
    return [
      'Я, действуя свободно, своей волей и в своём интересе, даю согласие «' + (s.siteTitle || 'Архив') + '» (далее — Оператор) на обработку моих персональных данных на следующих условиях.',
      '',
      '1. Какие данные обрабатываются: имя, указанное при подаче работы, подразделение, сведения о руководителе, email и логин, указанные при регистрации, а также загруженные материалы работы, включая фотографии и видео.',
      '2. Зачем обрабатываются: регистрация и ведение аккаунта участника, приём, проверка, оценка и публикация работ в архиве, уведомления о статусе работы, формирование каталога и статистики.',
      '3. Что с ними делается: сбор, запись, систематизация, накопление, хранение, уточнение, извлечение, использование, передача (предоставление, доступ), блокирование, удаление и уничтожение — как с использованием средств автоматизации, так и без них.',
      '4. Срок обработки: с момента дачи согласия до его отзыва либо до достижения целей обработки.',
      '5. Согласие оформляется отметкой в чекбоксе на сайте и считается простой электронной подписью, равнозначной собственноручной подписи.',
      '6. Согласие можно отозвать в любой момент, написав на ' + (s.contactEmail || 'hello@reestroteka.local') + '. После отзыва работа и связанные с ней данные удаляются из открытого доступа.'
    ].join('\n');
  }

  function openConsentSheet() {
    openSheet('Согласие на обработку персональных данных', '<div class="pd-text">' + D.escapeHtml(pdConsentText()) + '</div>');
  }

  function isItemOwner(it) {
    const u = D.getCurrentUser();
    return it.ownerId === (u ? u.id : 'guest');
  }

  /* Small modal stacked above the current one, so an open form stays intact */
  function openSheet(title, bodyHtml) {
    const prevOverflow = document.body.style.overflow;
    const opener = document.activeElement;
    const el = document.createElement('div');
    el.className = 'overlay open stacked';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML =
      '<div class="dialog narrow">' +
        '<div class="dialog-head">' +
          '<div><h2>' + D.escapeHtml(title) + '</h2></div>' +
          '<button type="button" class="btn-icon" data-sheet-close aria-label="Закрыть">' + V.icon('x', 16) + '</button>' +
        '</div>' +
        '<div class="dialog-body">' + bodyHtml + '</div>' +
        '<div class="dialog-foot"><span></span><button type="button" class="btn btn-solid" data-sheet-close>Понятно</button></div>' +
      '</div>';
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    function close() {
      document.body.removeChild(el);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
      if (opener && opener.focus) opener.focus();
    }
    // Capture phase, so the form underneath does not also react to Esc
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
    }
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-sheet-close]')) close();
    });
    window.addEventListener('keydown', onKey, true);
    el.querySelector('[data-sheet-close]').focus();
  }

  let overlay = null;
  let toastEl = null;
  let toastTimer = null;
  let onModalCancel = null;

  function applyRootAttrs() {
    const p = D.getPrefs();
    document.documentElement.setAttribute('data-theme', p.theme === 'dark' ? 'dark' : 'light');
    document.documentElement.setAttribute('data-density', p.density === 'compact' ? 'compact' : 'standard');
    document.documentElement.setAttribute('data-sidebar', p.sidebarCollapsed ? 'collapsed' : 'open');
    document.documentElement.setAttribute('data-motion', p.reducedMotion ? 'reduced' : 'full');
  }

  function ensureOverlays() {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.addEventListener('click', function (e) { if (e.target === overlay) closeModal(); });
      document.body.appendChild(overlay);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && overlay.classList.contains('open')) closeModal();
      });
    }
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
  }

  function toast(msg) {
    ensureOverlays();
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  function openModal(html, sizeClass) {
    ensureOverlays();
    onModalCancel = null;
    overlay.innerHTML = '<div class="dialog' + (sizeClass ? ' ' + sizeClass : '') + '">' + html + '</div>';
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    updateTabIndicators(overlay);
  }

  function closeModal(skipCancelHook) {
    if (!overlay) return;
    if (!skipCancelHook && typeof onModalCancel === 'function') {
      const fn = onModalCancel;
      onModalCancel = null;
      fn();
    } else {
      onModalCancel = null;
    }
    overlay.classList.remove('open');
    overlay.innerHTML = '';
    document.body.style.overflow = '';
    if (location.hash.indexOf('#item=') === 0 && window.history && history.replaceState) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  function openConfirmModal(opts) {
    openModal(
      '<div class="dialog-head">' +
        '<div><h2>' + D.escapeHtml(opts.title || 'Подтвердите действие') + '</h2></div>' +
        '<button type="button" class="btn-icon" id="cfm-close" aria-label="Закрыть">' + V.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="dialog-body"><p class="confirm-msg">' + D.escapeHtml(opts.text || '') + '</p></div>' +
      '<div class="dialog-foot">' +
        '<button type="button" class="btn" id="cfm-cancel">' + D.escapeHtml(opts.cancelLabel || 'Отмена') + '</button>' +
        '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-solid') + '" id="cfm-ok">' + D.escapeHtml(opts.confirmLabel || 'Подтвердить') + '</button>' +
      '</div>',
      'narrow'
    );
    overlay.querySelector('#cfm-close').onclick = function () { closeModal(true); };
    overlay.querySelector('#cfm-cancel').onclick = function () { closeModal(true); };
    overlay.querySelector('#cfm-ok').onclick = function () {
      const fn = opts.onConfirm;
      closeModal(true);
      if (typeof fn === 'function') fn();
    };
  }

  function openPromptModal(opts) {
    openModal(
      '<form id="prm-form">' +
        '<div class="dialog-head">' +
          '<div><h2>' + D.escapeHtml(opts.title || 'Изменение') + '</h2></div>' +
          '<button type="button" class="btn-icon" id="prm-close" aria-label="Закрыть">' + V.icon('x', 16) + '</button>' +
        '</div>' +
        '<div class="dialog-body">' +
          '<div class="form-field"><label>' + D.escapeHtml(opts.label || 'Значение') + '</label>' +
          '<input id="prm-input" class="field" required value="' + D.escapeHtml(opts.value || '') + '" placeholder="' + D.escapeHtml(opts.placeholder || '') + '"></div>' +
        '</div>' +
        '<div class="dialog-foot">' +
          '<button type="button" class="btn" id="prm-cancel">Отмена</button>' +
          '<button type="submit" class="btn btn-solid">' + D.escapeHtml(opts.confirmLabel || 'Сохранить') + '</button>' +
        '</div>' +
      '</form>',
      'narrow'
    );
    const inp = overlay.querySelector('#prm-input');
    setTimeout(function () { inp.focus(); inp.select(); }, 20);
    overlay.querySelector('#prm-close').onclick = function () { closeModal(true); };
    overlay.querySelector('#prm-cancel').onclick = function () { closeModal(true); };
    overlay.querySelector('#prm-form').onsubmit = function (e) {
      e.preventDefault();
      const val = inp.value.trim();
      if (!val) return;
      const fn = opts.onSubmit;
      closeModal(true);
      if (typeof fn === 'function') fn(val);
    };
  }

  function statusHtml(stageId) {
    const s = D.getStage(stageId);
    return '<span class="status tone-' + s.tone + '"><span class="status-dot"></span>' + D.escapeHtml(s.label) + '</span>';
  }

  function mediaHintsHtml(it) {
    const bits = [];
    const atts = it.attachments || [];
    if (atts.some(function (a) { return a.ext === 'pdf'; })) bits.push('PDF');
    if (atts.some(function (a) { return a.ext === 'docx'; })) bits.push('DOCX');
    if (atts.some(function (a) { return a.ext === 'pptx'; })) bits.push('PPTX');
    if (it.videoUrl) bits.push('Видео');
    if (!bits.length) return '';
    return '<span class="media-hints">' + bits.join(' · ') + '</span>';
  }

  function goCatalog(groupId, subId, scrollToCat) {
    ui.workspace = 'catalog';
    ui.group = groupId || 'all';
    ui.subgroup = subId || 'all';
    ui.page = 1;
    if (ui.group !== 'all') ui.expanded[ui.group] = true;
    closeMobileRail();
    render();
    if (scrollToCat) {
      const el = document.getElementById('catalog');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function goWorkspace(ws, tab) {
    if (ws === 'moderator' && !D.isModerator()) { openAuth('login'); return; }
    if (ws === 'admin' && !D.isAdmin()) { openAuth('login'); return; }
    if (ws === 'my' && !D.getCurrentUser()) { openAuth('login'); return; }
    ui.workspace = ws;
    if (ws === 'moderator' && tab) ui.modTab = tab;
    if (ws === 'admin' && tab) ui.adminTab = tab;
    closeMobileRail();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderChrome() {
    const settings = D.getSettings();
    const user = D.getCurrentUser();
    const prefs = D.getPrefs();
    const brandText = D.escapeHtml(settings.siteTitle || 'Архив') + '<span>.</span>';
    const logoHtml = settings.logoImageId
      ? '<img class="brand-logo-img" data-idb-img="' + D.escapeHtml(settings.logoImageId) + '" alt="' + D.escapeHtml(settings.siteTitle || 'Архив') + '">'
      : brandText;

    document.title = settings.siteTitle || 'Архив';
    document.getElementById('rail-brand').innerHTML = logoHtml;
    document.getElementById('mobile-brand').innerHTML = logoHtml;
    hydrateMedia(document.getElementById('rail-brand'));
    hydrateMedia(document.getElementById('mobile-brand'));
    document.getElementById('footer-left').textContent = (settings.siteTitle || 'Архив') + ' · Просмотр PDF, DOCX и видео прямо на странице';

    // Sidebar primary nav
    document.getElementById('nav-root').classList.toggle('active', ui.workspace === 'catalog' && ui.group === 'all');
    document.getElementById('cnt-root').textContent = D.countGroup('all');
    const navRules = document.getElementById('nav-rules');
    if (navRules) navRules.classList.toggle('active', ui.workspace === 'rules');

    const navMy = document.getElementById('nav-my');
    navMy.style.display = user ? 'flex' : 'none';
    navMy.classList.toggle('active', ui.workspace === 'my');
    if (user) {
      document.getElementById('cnt-my').textContent = D.getItems().filter(function (x) { return x.ownerId === user.id; }).length;
    }

    const navMod = document.getElementById('nav-mod');
    navMod.style.display = D.isModerator() ? 'flex' : 'none';
    navMod.classList.toggle('active', ui.workspace === 'moderator');
    const modAlert = D.unreadCount() + D.pendingItemsCount();
    document.getElementById('cnt-mod').textContent = D.unreadCount() > 0 ? D.unreadCount() : (D.pendingItemsCount() || '');

    const navAdmin = document.getElementById('nav-admin');
    navAdmin.style.display = D.isAdmin() ? 'flex' : 'none';
    navAdmin.classList.toggle('active', ui.workspace === 'admin');

    // Tree
    const treeEl = document.getElementById('nav-tree');
    treeEl.innerHTML = D.getGroups().map(function (g) {
      const exp = Boolean(ui.expanded[g.id]);
      const gActive = ui.workspace === 'catalog' && ui.group === g.id && ui.subgroup === 'all';
      return (
        '<div class="tree-group' + (exp ? ' expanded' : '') + '">' +
          '<div class="tree-group-row">' +
            '<button type="button" class="tree-caret" data-toggle="' + g.id + '" aria-label="Раскрыть">' +
              V.icon(exp ? 'chevronDown' : 'chevronRight', 13) +
            '</button>' +
            '<button type="button" class="tree-group-btn' + (gActive ? ' active' : '') + '" data-group="' + g.id + '">' +
              '<span class="tree-group-label">' + V.icon(g.icon || 'folder', 14) + '<span>' + D.escapeHtml(g.short) + '</span></span>' +
              '<span class="rail-count">' + D.countGroup(g.id) + '</span>' +
            '</button>' +
          '</div>' +
          '<div class="tree-subs">' +
            (g.subgroups || []).map(function (sg) {
              const sActive = ui.workspace === 'catalog' && ui.group === g.id && ui.subgroup === sg.id;
              return (
                '<button type="button" class="tree-sub-btn' + (sActive ? ' active' : '') + '" data-group="' + g.id + '" data-sub="' + sg.id + '">' +
                  '<span>' + D.escapeHtml(sg.name) + '</span>' +
                  '<span class="rail-count">' + D.countSubgroup(g.id, sg.id) + '</span>' +
                '</button>'
              );
            }).join('') +
          '</div>' +
        '</div>'
      );
    }).join('');

    treeEl.querySelectorAll('[data-toggle]').forEach(function (btn) {
      btn.onclick = function () {
        const id = btn.getAttribute('data-toggle');
        ui.expanded[id] = !ui.expanded[id];
        renderChrome();
      };
    });
    treeEl.querySelectorAll('[data-group]').forEach(function (btn) {
      btn.onclick = function () {
        goCatalog(btn.getAttribute('data-group'), btn.getAttribute('data-sub') || 'all', true);
      };
    });

    // Rail account slot
    const slot = document.getElementById('rail-account-slot');
    if (user) {
      slot.innerHTML =
        '<div class="rail-user-card">' +
          '<div style="min-width:0;">' +
            '<div class="rail-user-name">' + D.escapeHtml(user.name) + '</div>' +
            '<div class="rail-user-role">' + D.escapeHtml(D.ROLE_LABELS[user.role] || user.role) + '</div>' +
          '</div>' +
          '<button type="button" class="btn-icon plain" id="btn-logout-rail" title="Выйти" aria-label="Выйти">' + V.icon('logOut', 14) + '</button>' +
        '</div>';
      slot.querySelector('#btn-logout-rail').addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        ui.workspace = 'catalog';
        ui.stages = ui.stages.filter(function (s) { return ['published', 'featured', 'laureate'].indexOf(s) !== -1; });
        if (isApiActive()) {
          window.ArchiveApi.logout().catch(function () {}).finally(function () {
            D.hydrateFromApi({ user: null });
            toast('Вы вышли из аккаунта');
          });
          return;
        }
        D.logout();
        toast('Вы вышли из аккаунта');
      });
    } else {
      slot.innerHTML = '';
    }

    // Quick theme icon
    const tb = document.getElementById('btn-theme-quick');
    tb.innerHTML = V.icon(prefs.theme === 'dark' ? 'sun' : 'moon', 15);
    tb.setAttribute('title', prefs.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема');

    // Breadcrumbs
    const bc = document.getElementById('breadcrumbs');
    if (ui.workspace === 'catalog') {
      let h = '<button type="button" data-bc="all">' + D.escapeHtml(settings.siteTitle || 'Архив') + '</button>';
      if (ui.group !== 'all') {
        const g = D.getGroup(ui.group);
        h += '<span>/</span>';
        if (ui.subgroup !== 'all') {
          h += '<button type="button" data-bc="' + g.id + '">' + D.escapeHtml(g.name) + '</button>';
          h += '<span>/</span><strong>' + D.escapeHtml(D.getSubgroup(ui.group, ui.subgroup).name) + '</strong>';
        } else {
          h += '<strong>' + D.escapeHtml(g.name) + '</strong>';
        }
      } else {
        h += '<span>/</span><strong>Все разделы</strong>';
      }
      bc.innerHTML = h;
      bc.querySelectorAll('[data-bc]').forEach(function (b) {
        b.onclick = function () { goCatalog(b.getAttribute('data-bc'), 'all', false); };
      });
    } else if (ui.workspace === 'rules') {
      bc.innerHTML = '<button type="button" id="bc-home">' + D.escapeHtml(settings.siteTitle || 'Архив') + '</button><span>/</span><strong>Правила подачи</strong>';
      bc.querySelector('#bc-home').onclick = function () { goCatalog('all', 'all', false); };
    } else if (ui.workspace === 'my') {
      bc.innerHTML = '<button type="button" id="bc-home">' + D.escapeHtml(settings.siteTitle || 'Архив') + '</button><span>/</span><strong>Мои работы</strong>';
      bc.querySelector('#bc-home').onclick = function () { goCatalog('all', 'all', false); };
    } else if (ui.workspace === 'moderator') {
      bc.innerHTML = '<button type="button" id="bc-home">' + D.escapeHtml(settings.siteTitle || 'Архив') + '</button><span>/</span><strong>Кабинет модератора</strong>';
      bc.querySelector('#bc-home').onclick = function () { goCatalog('all', 'all', false); };
    } else {
      bc.innerHTML = '<button type="button" id="bc-home">' + D.escapeHtml(settings.siteTitle || 'Архив') + '</button><span>/</span><strong>Панель администратора</strong>';
      bc.querySelector('#bc-home').onclick = function () { goCatalog('all', 'all', false); };
    }

    // Minimal uncluttered topbar actions
    const topAct = document.getElementById('topbar-actions');
    const unread = D.unreadCount();
    let actions = '<button type="button" class="cmd-trigger" id="top-cmd" aria-label="Быстрый поиск">' + V.icon('search', 13) + '<span>Поиск</span><kbd>Ctrl+K</kbd></button>';
    if (D.isModerator()) {
      actions += '<button type="button" class="btn-icon dot-badge" id="top-bell" title="Уведомления" aria-label="Уведомления">' +
        V.icon('bell', 15) + (unread > 0 ? '<span class="dot-badge-num">' + unread + '</span>' : '') +
      '</button>';
    }
    if (!user) {
      actions += '<button type="button" class="btn btn-ghost" id="top-login">' + V.icon('logIn', 14) + '<span>Вход</span></button>';
    }
    if (settings.allowSubmissions || D.isAdmin()) {
      actions += '<button type="button" class="btn btn-solid" id="top-add">' + V.icon('plus', 14) + '<span>Подать работу</span></button>';
    }
    topAct.innerHTML = actions;

    const topCmd = topAct.querySelector('#top-cmd');
    if (topCmd) topCmd.onclick = function () { openCommandPalette(); };
    const topBell = topAct.querySelector('#top-bell');
    if (topBell) topBell.onclick = function () { goWorkspace('moderator', 'notifs'); };
    const topLogin = topAct.querySelector('#top-login');
    if (topLogin) topLogin.onclick = function () { openAuth('login'); };
    const topAdd = topAct.querySelector('#top-add');
    if (topAdd) topAdd.onclick = function () {
      if (!D.getCurrentUser()) { openAuth('login'); toast('Войдите или зарегистрируйтесь, чтобы подать работу'); }
      else openForm();
    };

    // Footer auth link
    const fBtn = document.getElementById('footer-auth-btn');
    fBtn.textContent = user ? ('Аккаунт: ' + user.name + ' (Выйти)') : 'Вход для участников, модераторов и админов';
    fBtn.onclick = function () {
      if (user) {
        ui.workspace = 'catalog';
        ui.stages = ui.stages.filter(function (s) { return ['published', 'featured', 'laureate'].indexOf(s) !== -1; });
        if (isApiActive()) {
          window.ArchiveApi.logout().catch(function () {}).finally(function () {
            D.hydrateFromApi({ user: null });
            toast('Вы вышли из аккаунта');
          });
          return;
        }
        D.logout();
        toast('Вы вышли из аккаунта');
      } else openAuth('login');
    };
  }

  /* ================= CATALOG WORKSPACE ================= */
  /* One labelled set of filter buttons; in a multi group several chips may be on at once */
  function chipGroup(name, label, chips, selected, multi) {
    return '<div class="chip-group" data-chip-group="' + name + '">' +
      '<span class="chip-label">' + label + ':</span>' +
      chips.map(function (c) {
        const on = selected.indexOf(c.id) !== -1;
        return '<button type="button" class="chip' + (on ? ' active' : '') + '" data-chip="' + D.escapeHtml(c.id) + '" aria-pressed="' + on + '">' +
          D.escapeHtml(c.label) + (c.n != null ? '<span class="chip-n">' + c.n + '</span>' : '') + '</button>';
      }).join('') +
      (multi && selected.length ? '<button type="button" class="chip chip-clear" data-chip-clear>показать все</button>' : '') +
    '</div>';
  }

  function renderCatalogWorkspace(root) {
    const settings = D.getSettings();
    const prefs = D.getPrefs();
    const groups = D.getGroups();
    const showHero = ui.group === 'all' && ui.subgroup === 'all' && !ui.text && ui.page === 1;
    const featured = D.visibleItems().find(function (x) { return x.featured; }) || D.visibleItems()[0];
    const fullList = D.filterItems(ui);
    // chip counters: everything visible, regardless of the chosen filters
    const countBy = function (key) {
      const m = {};
      D.visibleItems().forEach(function (it) { m[it[key]] = (m[it[key]] || 0) + 1; });
      return m;
    };
    const stageCounts = countBy('stage');
    const yearCounts = countBy('year');
    const nomCounts = countBy('nomination');
    const pageSize = Number(prefs.pageSize) || 10;
    const totalPages = Math.max(1, Math.ceil(fullList.length / pageSize));
    if (ui.page > totalPages) ui.page = totalPages;
    const startIdx = (ui.page - 1) * pageSize;
    const list = fullList.slice(startIdx, startIdx + pageSize);

    const heroImgTag = settings.heroImageId
      ? '<img data-idb-img="' + D.escapeHtml(settings.heroImageId) + '" alt="Обложка архива">'
      : '<img src="assets/hero-campus.jpg" alt="Спокойный архитектурный пейзаж у воды">';

    const heroHtml = showHero
      ? '<section class="hero">' +
          '<div>' +
            '<div class="hero-eyebrow">' + D.escapeHtml(settings.eyebrow) + '</div>' +
            '<h1>' + D.escapeHtml(settings.heroTitle) + '</h1>' +
            '<p class="hero-lead">' + D.escapeHtml(settings.heroLead) + '</p>' +
            '<div class="hero-btns">' +
              '<button type="button" class="btn btn-solid" id="hero-scroll">Перейти к каталогу</button>' +
              (settings.allowSubmissions ? '<button type="button" class="btn" id="hero-submit">Подать работу</button>' : '') +
            '</div>' +
          '</div>' +
          '<div class="hero-media-wrap">' +
            '<div class="hero-plate">' + heroImgTag + '</div>' +
            '<div class="hero-plate-cap"><span>' + D.escapeHtml((settings.siteTitle || 'АРХИВ').toUpperCase()) + ' · ФОНД МАТЕРИАЛОВ</span><span>2024—2027</span></div>' +
          '</div>' +
        '</section>'
      : '';

    const rubricatorHtml =
      '<section>' +
        '<div class="rubricator-head">' +
          '<span class="section-kicker">Рубрикатор по группам и подгруппам</span>' +
          '<span class="mono" style="font-size:11px;color:var(--ink-3);">01—' + String(groups.length).padStart(2, '0') + '</span>' +
        '</div>' +
        '<div class="rubricator" style="--rub-cols:' + Math.min(groups.length, 5) + ';">' +
          groups.map(function (g) {
            return (
              '<div class="rub-col">' +
                '<button type="button" class="rub-col-head" data-rub-g="' + g.id + '">' +
                  '<span class="rub-num">' + g.num + ' · ' + D.countGroup(g.id) + '</span>' +
                  '<span class="rub-col-title">' + D.escapeHtml(g.name) + '</span>' +
                '</button>' +
                '<div class="rub-sub-list">' +
                  (g.subgroups || []).map(function (sg) {
                    const active = ui.group === g.id && ui.subgroup === sg.id;
                    return (
                      '<button type="button" class="rub-sub-link' + (active ? ' active' : '') + '" data-rub-g="' + g.id + '" data-rub-s="' + sg.id + '">' +
                        '<span>' + D.escapeHtml(sg.name) + '</span>' +
                        '<span class="rub-sub-cnt">' + D.countSubgroup(g.id, sg.id) + '</span>' +
                      '</button>'
                    );
                  }).join('') +
                '</div>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
      '</section>';

    const bestItem = D.getBestItem();
    const topItems = D.getTopItems();
    const hasPublishedResults = Boolean(settings.resultsPublished && (bestItem || topItems.length));
    const stats = D.getContestStats();
    const deadlineLabel = settings.deadlineDate ? settings.deadlineDate.split('-').reverse().join('.') : '—';

    const spotlightHtml = showHero
      ? (hasPublishedResults
          ? '<section>' +
              '<div class="rubricator-head"><span class="section-kicker">Итоги · Выбор комиссии</span><span class="mono" style="font-size:11px;color:var(--accent);">Опубликовано</span></div>' +
              (bestItem
                ? '<article class="spotlight" id="spotlight-card" tabindex="0">' +
                    '<div class="spotlight-media">' + coverHtml(bestItem) + '</div>' +
                    '<div class="spotlight-body">' +
                      '<div class="spotlight-meta">Лучшая работа · ' + D.escapeHtml(D.getGroup(bestItem.group).short) + ' / ' + D.escapeHtml(D.getSubgroup(bestItem.group, bestItem.subgroup).name) + '</div>' +
                      '<h2>' + D.escapeHtml(bestItem.title) + '</h2>' +
                      '<p>' + D.escapeHtml(bestItem.summary) + '</p>' +
                      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:4px;">' +
                        statusHtml(bestItem.stage) +
                        '<span style="font-size:13px;color:var(--ink-2);">' + D.escapeHtml(bestItem.author) + '</span>' +
                        mediaHintsHtml(bestItem) +
                      '</div>' +
                    '</div>' +
                  '</article>'
                : '') +
              (topItems.length
                ? '<div class="top-list">' + topItems.map(function (ti, idx) {
                    return (
                      '<article class="top-card" data-open="' + D.escapeHtml(ti.id) + '" tabindex="0">' +
                        '<span class="top-rank">ТОП ' + String(idx + 1).padStart(2, '0') + ' · ' + D.escapeHtml(D.getGroup(ti.group).short) + '</span>' +
                        '<h3>' + D.escapeHtml(ti.title) + '</h3>' +
                        '<div class="top-card-meta"><span>' + D.escapeHtml(ti.author) + '</span><span class="mono">' + (ti.score != null ? ti.score + ' б.' : D.escapeHtml(ti.year)) + '</span></div>' +
                      '</article>'
                    );
                  }).join('') + '</div>'
                : '') +
            '</section>'
          : '<section>' +
              '<div class="rubricator-head"><span class="section-kicker">Этапы и сводка</span><span class="mono" style="font-size:11px;color:var(--ink-3);">Итоги появятся после решения комиссии</span></div>' +
              '<div class="stages-band">' +
                '<div class="stage-col"><span class="stage-num">01 · ПРИЁМ</span><span class="stage-title">Подача заявок</span><span class="stage-desc">Загрузка работы, документов PDF/DOCX, фото, видео и согласия на обработку данных.</span></div>' +
                '<div class="stage-col"><span class="stage-num">02 · ПРОВЕРКА</span><span class="stage-title">Модерация</span><span class="stage-desc">Проверка комплектности материалов и допуск работы в открытый реестр.</span></div>' +
                '<div class="stage-col"><span class="stage-num">03 · ОТБОР</span><span class="stage-title">Выбор комиссии</span><span class="stage-desc">Организаторы и модераторы формируют «Лучшую работу» и «Топ сезона».</span></div>' +
                '<div class="stage-col"><span class="stage-num">04 · ИТОГИ</span><span class="stage-title">Публикация</span><span class="stage-desc">Утверждённые победители и топ автоматически появляются здесь на главной странице.</span></div>' +
              '</div>' +
              '<div class="stats-strip">' +
                '<div class="stat-mini"><span class="stat-mini-lbl">В архиве</span><span class="stat-mini-val">' + stats.publishedCount + '</span></div>' +
                '<div class="stat-mini"><span class="stat-mini-lbl">Разделов</span><span class="stat-mini-val">' + stats.groupsCount + '</span></div>' +
                '<div class="stat-mini"><span class="stat-mini-lbl">Участников</span><span class="stat-mini-val">' + stats.participantsCount + '</span></div>' +
                '<div class="stat-mini"><span class="stat-mini-lbl">Приём до</span><span class="stat-mini-val" style="font-size:15px;">' + D.escapeHtml(deadlineLabel) + '</span></div>' +
              '</div>' +
            '</section>')
      : '';

    let heading = 'Все записи';
    if (ui.subgroup !== 'all') heading = D.getSubgroup(ui.group, ui.subgroup).name;
    else if (ui.group !== 'all') heading = D.getGroup(ui.group).name;

    const bodyHtml = D.isLoading()
      ? (prefs.view === 'table'
          ? '<div class="registry">' + [0, 1, 2, 3, 4].map(function () {
              return '<div class="skel-row"><div class="skel skel-line short"></div><div class="skel skel-line mid"></div><div class="skel skel-line short"></div><div class="skel skel-line short"></div></div>';
            }).join('') + '</div>'
          : '<div class="cards-grid">' + [0, 1, 2].map(function () {
              return '<div class="skel-card"><div class="skel skel-media"></div><div class="skel-body"><div class="skel skel-line short"></div><div class="skel skel-line"></div><div class="skel skel-line mid"></div></div></div>';
            }).join('') + '</div>')
      : (!list.length
      ? '<div class="empty-box"><strong style="color:var(--ink);">По заданным условиям записей нет</strong><div style="margin-top:6px;">Сбросьте фильтры или выберите другой раздел.</div></div>'
      : (prefs.view === 'table'
          ? '<div class="registry">' +
              '<div class="reg-row head"><div>Индекс</div><div>Название и формат</div><div class="hide-sm">Автор</div><div class="hide-sm">Раздел и подгруппа</div><div>Статус</div></div>' +
              list.map(function (it) {
                const g = D.getGroup(it.group);
                const sg = D.getSubgroup(it.group, it.subgroup);
                return (
                  '<div class="reg-row" data-open="' + D.escapeHtml(it.id) + '" tabindex="0">' +
                    '<div class="reg-code">' + D.escapeHtml(it.code) + '</div>' +
                    '<div><div class="reg-title">' + D.escapeHtml(it.title) + mediaHintsHtml(it) + '</div><div class="reg-sub">' + D.escapeHtml(it.nomination) + '</div></div>' +
                    '<div class="hide-sm" style="font-size:13px;">' + D.escapeHtml(it.author) + '<div class="reg-sub">' + D.escapeHtml(it.unit || '') + '</div></div>' +
                    '<div class="hide-sm reg-path"><strong>' + D.escapeHtml(g.short) + '</strong>' + D.escapeHtml(sg.name) + '</div>' +
                    '<div>' + statusHtml(it.stage) + '</div>' +
                  '</div>'
                );
              }).join('') +
            '</div>'
          : '<div class="cards-grid">' + list.map(function (it) {
              const g = D.getGroup(it.group);
              const sg = D.getSubgroup(it.group, it.subgroup);
              return (
                '<article class="m-card" data-open="' + D.escapeHtml(it.id) + '" tabindex="0">' +
                  '<div class="m-card-plate">' + carouselHtml(it, 'card') + '</div>' +
                  '<div class="m-card-body">' +
                    '<div class="m-card-top"><span class="m-card-cat">' + D.escapeHtml(g.num + ' · ' + sg.name) + '</span>' + statusHtml(it.stage) + '</div>' +
                    '<h3 class="m-card-title">' + D.escapeHtml(it.title) + '</h3>' +
                    '<p class="m-card-desc">' + D.escapeHtml(it.summary) + '</p>' +
                    '<div class="m-card-foot"><span>' + D.escapeHtml(it.author) + '</span><span class="mono">' + D.escapeHtml(it.year) + '</span></div>' +
                  '</div>' +
                '</article>'
              );
            }).join('') + '</div>'));

    root.innerHTML =
      heroHtml + rubricatorHtml + spotlightHtml +
      '<section id="catalog">' +
        '<div class="catalog-head">' +
          '<div><h2>' + D.escapeHtml(heading) + '</h2><div class="catalog-sub">' + D.plural(fullList.length, 'запись', 'записи', 'записей') + (totalPages > 1 ? ' · стр. ' + ui.page + ' из ' + totalPages : '') + '</div></div>' +
          '<div class="view-switch">' +
            '<button type="button" class="view-opt' + (prefs.view === 'table' ? ' active' : '') + '" id="view-table">' + V.icon('list', 13) + '<span>Реестр</span></button>' +
            '<button type="button" class="view-opt' + (prefs.view === 'grid' ? ' active' : '') + '" id="view-grid">' + V.icon('grid', 13) + '<span>Карточки</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="filters-bar">' +
          '<div class="search-field">' + V.icon('search', 14) + '<input id="f-search" class="field" type="search" placeholder="Поиск по каталогу..." value="' + D.escapeHtml(ui.text) + '"></div>' +
          '<button type="button" class="btn" id="f-reset">Сбросить</button>' +
        '</div>' +
        '<div class="chip-row">' +
          chipGroup('status', 'Статус', D.STAGES.filter(function (s) {
            return D.getCurrentUser() || ['published', 'featured', 'laureate'].indexOf(s.id) !== -1;
          }).map(function (s) { return { id: s.id, label: s.label, n: stageCounts[s.id] || 0 }; }), ui.stages, true) +
        '</div>' +
        '<div class="chip-row">' +
          chipGroup('year', 'Год', [{ id: 'all', label: 'Все годы' }].concat(D.getYears().filter(function (y) { return yearCounts[y]; }).map(function (y) { return { id: y, label: y, n: yearCounts[y] }; })), [ui.year], false) +
          chipGroup('sort', 'Сортировка', SORTS, [ui.sort], false) +
        '</div>' +
        '<div class="chip-row">' +
          chipGroup('nom', 'Формат', [{ id: 'all', label: 'Все форматы' }].concat(D.NOMINATIONS.map(function (n) { return { id: n, label: n, n: nomCounts[n] || 0 }; })), [ui.nomination], false) +
        '</div>' +
        '<div style="margin-top:6px;">' + bodyHtml + '</div>' +
        (totalPages > 1
          ? '<div class="pagination">' +
              '<span>Показано ' + (startIdx + 1) + '–' + Math.min(startIdx + pageSize, fullList.length) + ' из ' + fullList.length + '</span>' +
              '<div class="page-btns">' +
                '<button type="button" class="page-btn" data-pg="' + (ui.page - 1) + '"' + (ui.page <= 1 ? ' disabled' : '') + '>←</button>' +
                Array.from({ length: totalPages }, function (_, idx) {
                  const n = idx + 1;
                  return '<button type="button" class="page-btn' + (n === ui.page ? ' active' : '') + '" data-pg="' + n + '">' + n + '</button>';
                }).join('') +
                '<button type="button" class="page-btn" data-pg="' + (ui.page + 1) + '"' + (ui.page >= totalPages ? ' disabled' : '') + '>→</button>' +
              '</div>' +
            '</div>'
          : '') +
      '</section>';

    hydrateMedia(root);

    const hs = root.querySelector('#hero-scroll');
    if (hs) hs.onclick = function () { root.querySelector('#catalog').scrollIntoView({ behavior: 'smooth' }); };
    const hb = root.querySelector('#hero-submit');
    if (hb) hb.onclick = function () {
      if (!D.getCurrentUser()) { openAuth('login'); toast('Войдите или зарегистрируйтесь для подачи работы'); }
      else openForm();
    };
    const spot = root.querySelector('#spotlight-card');
    if (spot && bestItem) spot.onclick = function () { openDossier(bestItem.id); };

    root.querySelectorAll('[data-rub-g]').forEach(function (b) {
      b.onclick = function () { goCatalog(b.getAttribute('data-rub-g'), b.getAttribute('data-rub-s') || 'all', true); };
    });
    root.querySelectorAll('[data-pg]').forEach(function (b) {
      b.onclick = function () {
        const next = Number(b.getAttribute('data-pg'));
        if (next >= 1 && next <= totalPages) {
          ui.page = next;
          render();
          document.getElementById('catalog').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
    });
    root.querySelector('#view-table').onclick = function () { D.setPref('view', 'table'); };
    root.querySelector('#view-grid').onclick = function () { D.setPref('view', 'grid'); };
    root.querySelector('#f-search').oninput = function (e) { ui.text = e.target.value; ui.page = 1; renderCatalogListOnly(); };
    const chipActions = {
      status: function (id) { const i = ui.stages.indexOf(id); if (i === -1) ui.stages.push(id); else ui.stages.splice(i, 1); },
      year: function (id) { ui.year = id; },
      nom: function (id) { ui.nomination = id; },
      sort: function (id) { ui.sort = id; }
    };
    root.querySelectorAll('[data-chip-group]').forEach(function (grp) {
      const act = chipActions[grp.getAttribute('data-chip-group')];
      grp.querySelectorAll('[data-chip]').forEach(function (b) {
        b.onclick = function () { act(b.getAttribute('data-chip')); ui.page = 1; render(); };
      });
      const clear = grp.querySelector('[data-chip-clear]');
      if (clear) clear.onclick = function () { ui.stages = []; ui.page = 1; render(); };
    });
    root.querySelector('#f-reset').onclick = function () {
      ui.text = ''; ui.group = 'all'; ui.subgroup = 'all'; ui.nomination = 'all'; ui.year = 'all'; ui.stages = []; ui.sort = 'newest'; ui.page = 1;
      render();
    };
    root.querySelectorAll('[data-open]').forEach(function (el) {
      el.onclick = function () { openDossier(el.getAttribute('data-open')); };
      el.onkeydown = function (e) { if (e.key === 'Enter') openDossier(el.getAttribute('data-open')); };
    });
    initCarousels(root);
  }

  function renderCatalogListOnly() {
    const val = ui.text;
    render();
    const inp = document.getElementById('f-search');
    if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
  }

  /* ================= PARTICIPANT CABINET ================= */
  function renderMyWorkspace(root) {
    const user = D.getCurrentUser();
    if (!user) { goCatalog('all', 'all', false); return; }
    const allMine = D.getItems().filter(function (x) { return x.ownerId === user.id; });
    const draftsCnt = allMine.filter(function (x) { return x.stage === 'draft'; }).length;
    const reviewCnt = allMine.filter(function (x) { return x.stage === 'review'; }).length;
    const revCnt = allMine.filter(function (x) { return x.stage === 'revision'; }).length;
    const pubCnt = allMine.filter(function (x) { return ['published', 'featured', 'laureate'].indexOf(x.stage) !== -1; }).length;
    const mine = allMine.filter(function (x) {
      if (ui.myFilter === 'all') return true;
      if (ui.myFilter === 'published') return ['published', 'featured', 'laureate'].indexOf(x.stage) !== -1;
      return x.stage === ui.myFilter;
    });
    const notice = !user.approved
      ? '<div class="note-box">Ваш аккаунт ожидает подтверждения модератором. Вы уже можете готовить черновики и загружать файлы — после утверждения работы появятся в общем каталоге.</div>'
      : '';

    root.innerHTML =
      '<div class="catalog-head">' +
        '<div><h2>Мои работы</h2><div class="catalog-sub">' + D.escapeHtml(user.name) + (user.unit ? ' · ' + D.escapeHtml(user.unit) : '') + '</div></div>' +
        '<button type="button" class="btn btn-solid" id="my-add">' + V.icon('plus', 14) + '<span>Подать новую работу</span></button>' +
      '</div>' +
      notice +
      '<div class="ws-stats">' +
        '<div class="ws-stat"><div class="ws-stat-num">' + allMine.length + '</div><div class="ws-stat-label">Всего работ</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + draftsCnt + '</div><div class="ws-stat-label">Черновики</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + reviewCnt + (revCnt ? ' / ' + revCnt + ' дораб.' : '') + '</div><div class="ws-stat-label">На проверке</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + pubCnt + '</div><div class="ws-stat-label">Опубликовано</div></div>' +
      '</div>' +
      (allMine.length
        ? '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            [['all', 'Все'], ['draft', 'Черновики'], ['review', 'На проверке'], ['revision', 'На доработке'], ['published', 'Опубликовано']].map(function (f) {
              return '<button type="button" class="chip' + (ui.myFilter === f[0] ? ' active' : '') + '" data-myf="' + f[0] + '">' + f[1] + '</button>';
            }).join('') +
          '</div>'
        : '') +
      (mine.length
        ? '<div class="registry">' +
            '<div class="reg-row head"><div>Индекс</div><div>Название</div><div class="hide-sm">Обновлено</div><div class="hide-sm">Раздел</div><div>Статус</div></div>' +
            mine.map(function (it) {
              const revBlock = it.stage === 'revision'
                ? '<div class="my-rev-note"><span><strong>Замечание модератора:</strong> ' + D.escapeHtml(it.reviewNote || 'Уточните материалы и отправьте работу повторно.') + '</span><button type="button" class="btn sm btn-solid" data-my-fix="' + D.escapeHtml(it.id) + '">Исправить</button></div>'
                : '';
              return (
                '<div class="reg-row" data-open="' + D.escapeHtml(it.id) + '" tabindex="0">' +
                  '<div class="reg-code">' + D.escapeHtml(it.code) + '</div>' +
                  '<div><div class="reg-title">' + D.escapeHtml(it.title) + mediaHintsHtml(it) + '</div><div class="reg-sub">' + D.escapeHtml(it.nomination) + '</div>' + revBlock + '</div>' +
                  '<div class="hide-sm mono" style="font-size:12px;color:var(--ink-3);">' + D.escapeHtml(it.updatedAt) + '</div>' +
                  '<div class="hide-sm reg-path"><strong>' + D.escapeHtml(D.getGroup(it.group).short) + '</strong>' + D.escapeHtml(D.getSubgroup(it.group, it.subgroup).name) + '</div>' +
                  '<div>' + statusHtml(it.stage) + '</div>' +
                '</div>'
              );
            }).join('') +
          '</div>'
        : '<div class="empty-box">' + (allMine.length ? 'В выбранном статусе работ нет.' : 'У вас пока нет загруженных работ. Нажмите «Подать новую работу», чтобы прикрепить PDF, DOCX или видео.') + '</div>');

    root.querySelector('#my-add').onclick = function () { openForm(); };
    root.querySelectorAll('[data-myf]').forEach(function (b) {
      b.onclick = function () { ui.myFilter = b.getAttribute('data-myf'); render(); };
    });
    root.querySelectorAll('[data-my-fix]').forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); openForm(b.getAttribute('data-my-fix')); };
    });
    root.querySelectorAll('[data-open]').forEach(function (el) {
      el.onclick = function () { openDossier(el.getAttribute('data-open')); };
      el.onkeydown = function (e) { if (e.key === 'Enter') openDossier(el.getAttribute('data-open')); };
    });
  }

  /* ================= MODERATOR WORKSPACE ================= */
  function renderModeratorWorkspace(root) {
    const unread = D.unreadCount();
    const queue = D.getItems().filter(function (x) { return x.stage === 'review' || x.stage === 'revision'; });
    const pendingUsers = D.getUsers().filter(function (u) { return !u.approved; });
    const pubCount = D.getItems().filter(function (x) { return ['published', 'featured', 'laureate'].indexOf(x.stage) !== -1; }).length;

    let tabBody = '';
    if (ui.modTab === 'notifs') {
      const notifs = D.getNotifications().filter(function (n) {
        if (ui.notifFilter === 'unread') return !n.read;
        if (ui.notifFilter === 'submission') return n.type === 'submission' || n.type === 'revision';
        if (ui.notifFilter === 'account') return n.type === 'account';
        return true;
      });
      tabBody =
        '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            [['all', 'Все'], ['unread', 'Непрочитанные'], ['submission', 'Заявки'], ['account', 'Аккаунты']].map(function (t) {
              return '<button type="button" class="btn sm' + (ui.notifFilter === t[0] ? ' btn-solid' : '') + '" data-nf="' + t[0] + '">' + t[1] + '</button>';
            }).join('') +
          '</div>' +
          '<button type="button" class="btn sm" id="nf-read-all">Отметить всё прочитанным</button>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:10px;">' +
          (notifs.length
            ? notifs.map(function (n) {
                return (
                  '<div class="notif-item' + (n.read ? '' : ' unread') + '">' +
                    '<div style="min-width:0;">' +
                      '<div style="font-weight:600;font-size:14px;">' + D.escapeHtml(n.title) + '</div>' +
                      '<div style="font-size:13px;color:var(--ink-2);margin-top:3px;">' + D.escapeHtml(n.body) + '</div>' +
                      '<div class="mono" style="font-size:11px;color:var(--ink-3);margin-top:6px;">' + D.escapeHtml(n.createdAt) + '</div>' +
                    '</div>' +
                    '<div style="display:flex;gap:6px;flex-shrink:0;">' +
                      (n.itemId ? '<button type="button" class="btn sm btn-solid" data-n-item="' + n.itemId + '" data-nid="' + n.id + '">Открыть</button>' : '') +
                      (n.userId ? '<button type="button" class="btn sm btn-solid" data-n-user="' + n.userId + '" data-nid="' + n.id + '">К участникам</button>' : '') +
                      (!n.read ? '<button type="button" class="btn sm" data-n-read="' + n.id + '">Прочитано</button>' : '') +
                    '</div>' +
                  '</div>'
                );
              }).join('')
            : '<div class="empty-box">Уведомлений в этом разделе нет.</div>') +
        '</div>';
    } else if (ui.modTab === 'queue') {
      tabBody = queue.length
        ? '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Индекс</th><th>Работа</th><th>Автор</th><th>Статус</th><th>Действия</th></tr></thead><tbody>' +
            queue.map(function (it) {
              return (
                '<tr>' +
                  '<td class="mono">' + D.escapeHtml(it.code) + '</td>' +
                  '<td><strong>' + D.escapeHtml(it.title) + '</strong><div style="font-size:12px;color:var(--ink-3);">' + D.escapeHtml(D.getGroup(it.group).short) + ' / ' + D.escapeHtml(D.getSubgroup(it.group, it.subgroup).name) + '</div></td>' +
                  '<td>' + D.escapeHtml(it.author) + '</td>' +
                  '<td>' + statusHtml(it.stage) + '</td>' +
                  '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                    '<button type="button" class="btn sm" data-open="' + it.id + '">Просмотр</button>' +
                    '<button type="button" class="btn sm btn-solid" data-approve="' + it.id + '">Утвердить</button>' +
                    '<button type="button" class="btn sm" data-revise="' + it.id + '">На доработку</button>' +
                  '</div></td>' +
                '</tr>'
              );
            }).join('') +
          '</tbody></table></div>'
        : '<div class="empty-box">Очередь проверки пуста — все работы рассмотрены.</div>';
    } else if (ui.modTab === 'results') {
      const s = D.getSettings();
      const bestId = s.bestItemId;
      const topIds = Array.isArray(s.topItemIds) ? s.topItemIds : [];
      const candidates = D.getItems().filter(function (x) { return ['published', 'featured', 'laureate'].indexOf(x.stage) !== -1; });
      tabBody =
        '<div class="results-banner">' +
          '<div>' +
            '<strong style="font-size:15px;">Статус итогов на главной: ' + (s.resultsPublished ? 'Опубликованы' : 'Скрыты (идёт приём/отбор)') + '</strong>' +
            '<div style="font-size:12.5px;color:var(--ink-3);margin-top:3px;">Выберите одну «Лучшую работу» и до 6 работ в «Топ сезона», затем нажмите «Опубликовать итоги».</div>' +
          '</div>' +
          '<button type="button" class="btn ' + (s.resultsPublished ? '' : 'btn-solid') + '" id="res-toggle-pub">' +
            (s.resultsPublished ? 'Скрыть итоги с главной' : 'Опубликовать итоги на главной') +
          '</button>' +
        '</div>' +
        (topIds.length
          ? '<div><div class="block-label">Порядок работ в «Топ сезона» (можно перетаскивать мышью или кнопками)</div><div id="top-dnd-list" style="display:flex;flex-direction:column;gap:8px;">' +
              topIds.map(function (tid, idx) {
                const ti = D.getItem(tid);
                if (!ti) return '';
                return '<div class="top-pick-row" draggable="true" data-top-drag="' + D.escapeHtml(tid) + '">' +
                  '<span style="display:inline-flex;align-items:center;gap:8px;min-width:0;">' +
                    '<span class="drag-handle" title="Перетащить для изменения порядка">' + V.icon('grip', 14) + '</span>' +
                    '<span class="mono" style="color:var(--accent);">0' + (idx + 1) + '</span>' +
                    '<strong>' + D.escapeHtml(ti.title) + '</strong> <span style="font-size:12px;color:var(--ink-3);">— ' + D.escapeHtml(ti.author) + '</span>' +
                  '</span>' +
                  '<div style="display:flex;gap:6px;">' +
                    '<button type="button" class="btn-icon" data-top-mv="' + tid + '|-1"' + (idx === 0 ? ' disabled' : '') + '>' + V.icon('arrowUp', 13) + '</button>' +
                    '<button type="button" class="btn-icon" data-top-mv="' + tid + '|1"' + (idx === topIds.length - 1 ? ' disabled' : '') + '>' + V.icon('arrowDown', 13) + '</button>' +
                    '<button type="button" class="btn sm btn-danger" data-top-tog="' + tid + '">Убрать</button>' +
                  '</div>' +
                '</div>';
              }).join('') +
            '</div></div>'
          : '') +
        '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Индекс</th><th>Работа</th><th>Автор</th><th>Оценка</th><th>Выбор</th></tr></thead><tbody>' +
          candidates.map(function (it) {
            const isBest = bestId === it.id;
            const inTop = topIds.indexOf(it.id) !== -1;
            return '<tr>' +
              '<td class="mono">' + D.escapeHtml(it.code) + '</td>' +
              '<td><strong>' + D.escapeHtml(it.title) + '</strong></td>' +
              '<td>' + D.escapeHtml(it.author) + '</td>' +
              '<td class="mono">' + (it.score != null ? it.score : '—') + '</td>' +
              '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                '<button type="button" class="btn sm' + (isBest ? ' btn-solid' : '') + '" data-set-best="' + it.id + '">' + (isBest ? 'Лучшая (выбрана)' : 'Лучшая работа') + '</button>' +
                '<button type="button" class="btn sm' + (inTop ? ' btn-solid' : '') + '" data-top-tog="' + it.id + '">' + (inTop ? 'В топе' : '+ В топ') + '</button>' +
              '</div></td>' +
            '</tr>';
          }).join('') +
        '</tbody></table></div>';
    } else {
      tabBody = pendingUsers.length
        ? '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>ФИО</th><th>Логин</th><th>Подразделение</th><th>Дата</th><th>Действие</th></tr></thead><tbody>' +
            pendingUsers.map(function (u) {
              return (
                '<tr>' +
                  '<td><strong>' + D.escapeHtml(u.name) + '</strong><div style="font-size:12px;color:var(--ink-3);">' + D.escapeHtml(u.email || '') + '</div></td>' +
                  '<td class="mono">' + D.escapeHtml(u.login) + '</td>' +
                  '<td>' + D.escapeHtml(u.unit || '—') + '</td>' +
                  '<td class="mono">' + D.escapeHtml(u.createdAt) + '</td>' +
                  '<td><button type="button" class="btn sm btn-solid" data-u-approve="' + u.id + '">Утвердить участника</button></td>' +
                '</tr>'
              );
            }).join('') +
          '</tbody></table></div>'
        : '<div class="empty-box">Все зарегистрированные участники уже подтверждены.</div>';
    }

    root.innerHTML =
      '<div class="catalog-head"><div><h2>Кабинет модератора</h2><div class="catalog-sub">Уведомления о новых работах, проверка материалов и подтверждение участников</div></div>' +
      '<button type="button" class="btn" id="mod-export-csv">' + V.icon('download', 14) + '<span>Экспорт реестра (CSV)</span></button></div>' +
      '<div class="ws-stats">' +
        '<div class="ws-stat"><div class="ws-stat-num">' + unread + '</div><div class="ws-stat-label">Непрочитанных уведомлений</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + queue.length + '</div><div class="ws-stat-label">Работ на проверке</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + pendingUsers.length + '</div><div class="ws-stat-label">Ожидают подтверждения</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + pubCount + '</div><div class="ws-stat-label">Опубликовано в архиве</div></div>' +
      '</div>' +
      '<div class="tabs-line">' +
        '<button type="button" class="tab-btn' + (ui.modTab === 'notifs' ? ' active' : '') + '" data-mt="notifs">Уведомления (' + unread + ')</button>' +
        '<button type="button" class="tab-btn' + (ui.modTab === 'queue' ? ' active' : '') + '" data-mt="queue">Очередь проверки (' + queue.length + ')</button>' +
        '<button type="button" class="tab-btn' + (ui.modTab === 'users' ? ' active' : '') + '" data-mt="users">Участники на подтверждении (' + pendingUsers.length + ')</button>' +
        '<button type="button" class="tab-btn' + (ui.modTab === 'results' ? ' active' : '') + '" data-mt="results">Итоги и топ</button>' +
      '</div>' +
      tabBody;

    root.querySelectorAll('[data-mt]').forEach(function (b) { b.onclick = function () { ui.modTab = b.getAttribute('data-mt'); render(); }; });
    root.querySelectorAll('[data-nf]').forEach(function (b) { b.onclick = function () { ui.notifFilter = b.getAttribute('data-nf'); render(); }; });
    const ra = root.querySelector('#nf-read-all');
    if (ra) ra.onclick = function () {
      D.markAllNotifsRead();
      if (isApiActive()) window.ArchiveApi.readAllNotifs().catch(function () {});
      toast('Все уведомления отмечены прочитанными');
    };
    root.querySelectorAll('[data-n-read]').forEach(function (b) { b.onclick = function () { D.markNotifRead(b.getAttribute('data-n-read')); }; });
    root.querySelectorAll('[data-n-item]').forEach(function (b) {
      b.onclick = function () { D.markNotifRead(b.getAttribute('data-nid')); openDossier(b.getAttribute('data-n-item')); };
    });
    root.querySelectorAll('[data-n-user]').forEach(function (b) {
      b.onclick = function () { D.markNotifRead(b.getAttribute('data-nid')); ui.modTab = 'users'; render(); };
    });
    root.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openDossier(b.getAttribute('data-open')); }; });
    root.querySelectorAll('[data-approve]').forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute('data-approve');
        D.moderateItem(id, 'published', 90, 'Одобрено к публикации модератором.');
        if (isApiActive()) window.ArchiveApi.moderateItem(id, { stage: 'published', score: 90, reviewNote: 'Одобрено к публикации модератором.' }).catch(function (err) { toast(err.message); });
        toast('Работа утверждена и опубликована');
      };
    });
    root.querySelectorAll('[data-revise]').forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute('data-revise');
        D.moderateItem(id, 'revision', '', 'Пожалуйста, уточните материалы и отправьте повторно.');
        if (isApiActive()) window.ArchiveApi.moderateItem(id, { stage: 'revision', score: null, reviewNote: 'Пожалуйста, уточните материалы и отправьте повторно.' }).catch(function (err) { toast(err.message); });
        toast('Возвращено на доработку');
      };
    });
    root.querySelectorAll('[data-u-approve]').forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute('data-u-approve');
        D.updateUser(id, { approved: true });
        if (isApiActive()) window.ArchiveApi.updateUser(id, { approved: true }).catch(function (err) { toast(err.message); });
        toast('Участник утверждён');
      };
    });
    const mCsv = root.querySelector('#mod-export-csv');
    if (mCsv) mCsv.onclick = function () {
      if (isApiActive()) { window.open('/api/moderator/export.csv', '_blank'); return; }
      downloadCsv(D.getItems(), 'archive-registry.csv');
    };
    const rPub = root.querySelector('#res-toggle-pub');
    if (rPub) rPub.onclick = function () {
      const cur = D.getSettings().resultsPublished;
      if (!cur && !D.getBestItem() && !D.getTopItems().length) {
        toast('Сначала отметьте хотя бы одну «Лучшую работу» или работу в топе');
        return;
      }
      D.setResultsPublished(!cur);
      persistResultsApi();
      toast(!cur ? 'Итоги опубликованы на главной странице' : 'Итоги скрыты с главной');
    };
    root.querySelectorAll('[data-set-best]').forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute('data-set-best');
        D.setBestItem(D.getSettings().bestItemId === id ? null : id);
        persistResultsApi();
        toast('Выбор лучшей работы обновлён');
      };
    });
    root.querySelectorAll('[data-top-tog]').forEach(function (b) {
      b.onclick = function () {
        const ok = D.toggleTopItem(b.getAttribute('data-top-tog'));
        if (!ok) toast('В топе может быть не более 6 работ');
        else persistResultsApi();
      };
    });
    root.querySelectorAll('[data-top-mv]').forEach(function (b) {
      b.onclick = function () {
        const parts = b.getAttribute('data-top-mv').split('|');
        D.moveTopItem(parts[0], Number(parts[1]));
        persistResultsApi();
      };
    });
    const topDndList = root.querySelector('#top-dnd-list');
    if (topDndList) {
      bindDragReorder(topDndList, '[data-top-drag]', 'data-top-drag', function (ids) {
        D.setTopOrder(ids);
        persistResultsApi();
        toast('Порядок в «Топ сезона» обновлён');
      });
    }
  }

  /* ================= RULES WORKSPACE ================= */
  function renderRulesWorkspace(root) {
    const s = D.getSettings();
    root.innerHTML =
      '<div class="catalog-head"><div><h2>Правила подачи и контакты</h2><div class="catalog-sub">Краткая инструкция по форматам, просмотру и проверке материалов</div></div>' +
        '<button type="button" class="btn btn-solid" id="rules-add">' + V.icon('plus', 14) + '<span>Подать работу</span></button>' +
      '</div>' +
      '<div class="rules-grid">' +
        '<div class="rule-col"><span class="rub-num">01</span><h3>Документы и презентации</h3><p>' + D.escapeHtml(s.rulesFormats) + '</p></div>' +
        '<div class="rule-col"><span class="rub-num">02</span><h3>Видеоматериалы</h3><p>' + D.escapeHtml(s.rulesVideo) + '</p></div>' +
        '<div class="rule-col"><span class="rub-num">03</span><h3>Порядок проверки</h3><p>' + D.escapeHtml(s.rulesReview) + '</p></div>' +
      '</div>' +
      '<div class="note-box"><strong>Персональные данные:</strong> работа принимается только при согласии участника на обработку персональных данных. <button type="button" class="link-btn" data-consent-open>Читать текст согласия</button></div>' +
      '<div>' +
        '<div class="block-label">Этапы публикации</div>' +
        '<div class="rules-steps">' +
          '<div class="rule-step"><div class="rule-step-num">ШАГ 01</div><strong>Регистрация</strong><span>Участник создаёт аккаунт и ждёт подтверждения модератором (черновики доступны сразу).</span></div>' +
          '<div class="rule-step"><div class="rule-step-num">ШАГ 02</div><strong>Загрузка</strong><span>Выбор раздела и подгруппы, обложки, PDF/DOCX/PPTX и ссылки на видео.</span></div>' +
          '<div class="rule-step"><div class="rule-step-num">ШАГ 03</div><strong>Проверка</strong><span>Модератор получает уведомление, просматривает материалы и оставляет оценку.</span></div>' +
          '<div class="rule-step"><div class="rule-step-num">ШАГ 04</div><strong>Публикация</strong><span>Работа появляется в общем реестре с прямой ссылкой для пересылки.</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="note-box"><strong>Контакты редакции:</strong> ' + D.escapeHtml(s.contactEmail || 'archive@example.ru') + '<br>' + D.escapeHtml(s.contactNote || '') + '</div>';

    root.querySelector('#rules-add').onclick = function () {
      if (!D.getCurrentUser()) { openAuth('login'); toast('Войдите или зарегистрируйтесь для подачи работы'); }
      else openForm();
    };
  }

  /* ================= ADMIN WORKSPACE ================= */
  function renderAdminWorkspace(root) {
    const groups = D.getGroups();
    const items = D.getItems();
    const users = D.getUsers();
    const settings = D.getSettings();
    let body = '';

    if (ui.adminTab === 'groups') {
      body =
        '<form id="adm-add-group" style="display:flex;gap:8px;flex-wrap:wrap;padding:16px;border:1px solid var(--border);background:var(--surface);">' +
          '<input id="ag-name" class="field" style="flex:1 1 220px;" required placeholder="Название новой группы (например, Робототехника)">' +
          '<input id="ag-short" class="field" style="width:180px;" placeholder="Короткое имя">' +
          '<button type="submit" class="btn btn-solid">' + V.icon('plus', 14) + '<span>Добавить группу</span></button>' +
        '</form>' +
        '<div id="adm-groups-dnd" style="display:flex;flex-direction:column;gap:14px;">' +
          groups.map(function (g, idx) {
            return (
              '<div class="admin-group-card" draggable="true" data-group-drag="' + D.escapeHtml(g.id) + '">' +
                '<div class="admin-group-head">' +
                  '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
                    '<span class="drag-handle" title="Перетащить для изменения порядка">' + V.icon('grip', 14) + '</span>' +
                    '<span class="mono" style="font-size:12px;color:var(--accent);">' + g.num + '</span>' +
                    '<strong style="font-family:\'Lora\',serif;font-size:18px;">' + D.escapeHtml(g.name) + '</strong>' +
                    '<span style="font-size:12px;color:var(--ink-3);">(' + D.plural(D.countGroup(g.id), 'запись', 'записи', 'записей') + ')</span>' +
                  '</div>' +
                  '<div style="display:flex;gap:6px;">' +
                    '<button type="button" class="btn-icon" data-g-up="' + g.id + '"' + (idx === 0 ? ' disabled' : '') + ' title="Выше">' + V.icon('arrowUp', 14) + '</button>' +
                    '<button type="button" class="btn-icon" data-g-dn="' + g.id + '"' + (idx === groups.length - 1 ? ' disabled' : '') + ' title="Ниже">' + V.icon('arrowDown', 14) + '</button>' +
                    '<button type="button" class="btn sm" data-g-ren="' + g.id + '">Переименовать</button>' +
                    '<button type="button" class="btn sm btn-danger" data-g-del="' + g.id + '">Удалить</button>' +
                  '</div>' +
                '</div>' +
                '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
                  (g.subgroups || []).map(function (sg) {
                    return (
                      '<span class="admin-sub-chip">' +
                        '<span>' + D.escapeHtml(sg.name) + '</span>' +
                        '<button type="button" class="btn-icon plain" style="width:20px;height:20px;" data-sg-del="' + g.id + '|' + sg.id + '" title="Удалить подгруппу">' + V.icon('x', 12) + '</button>' +
                      '</span>'
                    );
                  }).join('') +
                '</div>' +
                '<form class="adm-add-sub" data-sg-form="' + g.id + '" style="display:flex;gap:8px;max-width:460px;">' +
                  '<input class="field" placeholder="Новая подгруппа..." required>' +
                  '<button type="submit" class="btn sm">Добавить подгруппу</button>' +
                '</form>' +
              '</div>'
            );
          }).join('') +
        '</div>';
    } else if (ui.adminTab === 'items') {
      body =
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
          '<div style="font-size:13px;color:var(--ink-3);">Полный список всех записей, включая черновики и заявки</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn" id="adm-export-csv">' + V.icon('download', 14) + '<span>Экспорт в Excel (CSV)</span></button>' +
            '<button type="button" class="btn btn-solid" id="adm-new-item">' + V.icon('plus', 14) + '<span>Добавить запись вручную</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Индекс</th><th>Название</th><th>Автор</th><th>Раздел</th><th>Статус</th><th>Действия</th></tr></thead><tbody>' +
          items.map(function (it) {
            return (
              '<tr>' +
                '<td class="mono">' + D.escapeHtml(it.code) + '</td>' +
                '<td><strong>' + D.escapeHtml(it.title) + '</strong></td>' +
                '<td>' + D.escapeHtml(it.author) + '</td>' +
                '<td>' + D.escapeHtml(D.getGroup(it.group).short) + ' / ' + D.escapeHtml(D.getSubgroup(it.group, it.subgroup).name) + '</td>' +
                '<td>' + statusHtml(it.stage) + '</td>' +
                '<td><div style="display:flex;gap:6px;">' +
                  '<button type="button" class="btn sm" data-open="' + it.id + '">Открыть</button>' +
                  '<button type="button" class="btn sm" data-edit="' + it.id + '">Править</button>' +
                  '<button type="button" class="btn sm btn-danger" data-del-item="' + it.id + '">Удалить</button>' +
                '</div></td>' +
              '</tr>'
            );
          }).join('') +
        '</tbody></table></div>';
    } else if (ui.adminTab === 'users') {
      body =
        '<form id="adm-add-user" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;padding:16px;border:1px solid var(--border);background:var(--surface);">' +
          '<input id="au-name" class="field" required placeholder="ФИО">' +
          '<input id="au-login" class="field" required placeholder="Логин">' +
          '<input id="au-pass" class="field" required placeholder="Пароль">' +
          '<input id="au-unit" class="field" placeholder="Подразделение">' +
          '<select id="au-role" class="select"><option value="participant">Участник</option><option value="moderator">Модератор</option><option value="admin">Администратор</option></select>' +
          '<button type="submit" class="btn btn-solid">' + V.icon('plus', 14) + '<span>Создать</span></button>' +
        '</form>' +
        '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Имя</th><th>Логин</th><th>Роль</th><th>Статус</th><th>Действия</th></tr></thead><tbody>' +
          users.map(function (u) {
            return (
              '<tr>' +
                '<td><strong>' + D.escapeHtml(u.name) + '</strong><div style="font-size:12px;color:var(--ink-3);">' + D.escapeHtml(u.unit || u.email || '') + '</div></td>' +
                '<td class="mono">' + D.escapeHtml(u.login) + '</td>' +
                '<td><select class="select" style="height:30px;width:auto;" data-u-role="' + u.id + '"' + (u.id === 'u-admin' ? ' disabled' : '') + '>' +
                  ['participant', 'moderator', 'admin'].map(function (r) {
                    return '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + D.ROLE_LABELS[r] + '</option>';
                  }).join('') +
                '</select></td>' +
                '<td>' + (u.approved ? '<span class="status tone-forest"><span class="status-dot"></span>Подтверждён</span>' : '<span class="status tone-warn"><span class="status-dot"></span>Ожидает</span>') + '</td>' +
                '<td><div style="display:flex;gap:6px;">' +
                  '<button type="button" class="btn sm" data-u-toggle="' + u.id + '">' + (u.approved ? 'Снять' : 'Утвердить') + '</button>' +
                  (u.id !== 'u-admin' ? '<button type="button" class="btn sm btn-danger" data-u-del="' + u.id + '">Удалить</button>' : '') +
                '</div></td>' +
              '</tr>'
            );
          }).join('') +
        '</tbody></table></div>';
    } else {
      body =
        '<form id="adm-settings-form" style="display:flex;flex-direction:column;gap:14px;padding:20px;border:1px solid var(--border);background:var(--surface);">' +
          '<div class="form-grid">' +
            '<div class="form-field"><label>Название сайта</label><input id="as-title" class="field" value="' + D.escapeHtml(settings.siteTitle) + '"></div>' +
            '<div class="form-field"><label>Подзаголовок (eyebrow)</label><input id="as-eyebrow" class="field" value="' + D.escapeHtml(settings.eyebrow) + '"></div>' +
            '<div class="form-field full"><label>Заголовок на главной</label><input id="as-hero-title" class="field" value="' + D.escapeHtml(settings.heroTitle) + '"></div>' +
            '<div class="form-field full"><label>Описание на главной</label><textarea id="as-hero-lead" class="textarea">' + D.escapeHtml(settings.heroLead) + '</textarea></div>' +
            '<div class="form-field"><label>Email редакции</label><input id="as-email" class="field" value="' + D.escapeHtml(settings.contactEmail || '') + '"></div>' +
            '<div class="form-field"><label>Дедлайн приёма работ</label><input id="as-deadline" type="date" class="field" value="' + D.escapeHtml(settings.deadlineDate || '') + '"></div>' +
            '<div class="form-field full"><label>Примечание в контактах</label><input id="as-cnote" class="field" value="' + D.escapeHtml(settings.contactNote || '') + '"></div>' +
            '<div class="form-field"><label>Главное фото на обложке (PNG / JPG / WebP)</label><div style="display:flex;gap:6px;flex-wrap:wrap;"><input type="file" id="as-hero-file" accept="image/*" style="display:none;"><button type="button" class="btn sm" id="as-hero-pick">Загрузить фото</button>' + (settings.heroImageId ? '<button type="button" class="btn sm" id="as-hero-clear">Сбросить</button>' : '') + '</div></div>' +
            '<div class="form-field"><label>Логотип в боковой панели (PNG / SVG / WebP)</label><div style="display:flex;gap:6px;flex-wrap:wrap;"><input type="file" id="as-logo-file" accept="image/*" style="display:none;"><button type="button" class="btn sm" id="as-logo-pick">Загрузить логотип</button>' + (settings.logoImageId ? '<button type="button" class="btn sm" id="as-logo-clear">Сбросить</button>' : '') + '</div></div>' +
            '<div class="form-field"><label style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input type="checkbox" id="as-sub"' + (settings.allowSubmissions ? ' checked' : '') + '> Разрешить подачу работ участникам</label></div>' +
            '<div class="form-field"><label style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input type="checkbox" id="as-reg"' + (settings.allowRegistration ? ' checked' : '') + '> Разрешить регистрацию новых участников</label></div>' +
            '<div class="form-field full"><label>Текст согласия на обработку персональных данных</label><textarea id="as-pd-text" class="textarea" placeholder="Оставьте пустым — используется стандартный текст (в него подставляются название сайта и email редакции)">' + D.escapeHtml(settings.pdConsentText || '') + '</textarea></div>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;">' +
            '<button type="submit" class="btn btn-solid">Сохранить настройки</button>' +
            '<button type="button" class="btn btn-danger" id="adm-reset-demo">' + V.icon('rotateCcw', 14) + '<span>Сбросить демо-базу</span></button>' +
          '</div>' +
        '</form>' +
        '<div>' +
          '<div class="block-label">Журнал действий</div>' +
          '<div style="border-top:1px solid var(--border);">' +
            D.getAudit().slice(0, 20).map(function (l) {
              return '<div class="audit-row"><span class="mono" style="color:var(--ink-3);font-size:12px;">' + D.escapeHtml(l.time) + '</span><strong>' + D.escapeHtml(l.actor) + '</strong><span>' + D.escapeHtml(l.text) + '</span></div>';
            }).join('') +
          '</div>' +
        '</div>';
    }

    root.innerHTML =
      '<div class="catalog-head"><div><h2>Панель администратора</h2><div class="catalog-sub">Управление разделами, записями, аккаунтами модераторов/участников и оформлением</div></div></div>' +
      '<div class="ws-stats">' +
        '<div class="ws-stat"><div class="ws-stat-num">' + groups.length + '</div><div class="ws-stat-label">Групп</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + items.length + '</div><div class="ws-stat-label">Всего записей</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + users.length + '</div><div class="ws-stat-label">Аккаунтов</div></div>' +
        '<div class="ws-stat"><div class="ws-stat-num">' + D.pendingUsersCount() + '</div><div class="ws-stat-label">Участников ожидают</div></div>' +
      '</div>' +
      '<div class="tabs-line">' +
        '<button type="button" class="tab-btn' + (ui.adminTab === 'groups' ? ' active' : '') + '" data-at="groups">Группы и подгруппы</button>' +
        '<button type="button" class="tab-btn' + (ui.adminTab === 'items' ? ' active' : '') + '" data-at="items">Участники и записи</button>' +
        '<button type="button" class="tab-btn' + (ui.adminTab === 'users' ? ' active' : '') + '" data-at="users">Аккаунты и роли</button>' +
        '<button type="button" class="tab-btn' + (ui.adminTab === 'settings' ? ' active' : '') + '" data-at="settings">Настройки и журнал</button>' +
      '</div>' +
      body;

    root.querySelectorAll('[data-at]').forEach(function (b) { b.onclick = function () { ui.adminTab = b.getAttribute('data-at'); render(); }; });

    const agForm = root.querySelector('#adm-add-group');
    if (agForm) agForm.onsubmit = function (e) {
      e.preventDefault();
      const name = root.querySelector('#ag-name').value.trim();
      const shortName = root.querySelector('#ag-short').value.trim();
      if (isApiActive()) {
        window.ArchiveApi.addGroup(name, shortName).then(function () {
          toast('Группа добавлена');
          syncApiAdmin();
        }).catch(function (err) { toast(err.message); });
        return;
      }
      D.addGroup(name, shortName);
      toast('Группа добавлена');
    };
    const gDnd = root.querySelector('#adm-groups-dnd');
    if (gDnd) {
      bindDragReorder(gDnd, '[data-group-drag]', 'data-group-drag', function (ids) {
        D.reorderGroups(ids);
        if (isApiActive()) {
          window.ArchiveApi.reorderGroups(ids).catch(function (err) { toast(err.message); });
        }
        toast('Порядок групп обновлён');
      });
    }
    root.querySelectorAll('[data-g-up]').forEach(function (b) {
      b.onclick = function () {
        D.moveGroup(b.getAttribute('data-g-up'), -1);
        if (isApiActive()) window.ArchiveApi.reorderGroups(D.getGroups().map(function (x) { return x.id; })).catch(function () {});
      };
    });
    root.querySelectorAll('[data-g-dn]').forEach(function (b) {
      b.onclick = function () {
        D.moveGroup(b.getAttribute('data-g-dn'), 1);
        if (isApiActive()) window.ArchiveApi.reorderGroups(D.getGroups().map(function (x) { return x.id; })).catch(function () {});
      };
    });
    root.querySelectorAll('[data-g-ren]').forEach(function (b) {
      b.onclick = function () {
        const g = D.getGroup(b.getAttribute('data-g-ren'));
        openPromptModal({
          title: 'Переименовать группу',
          label: 'Новое название группы',
          value: g.name,
          placeholder: 'Например, Робототехника',
          confirmLabel: 'Сохранить',
          onSubmit: function (next) {
            const shortName = next.slice(0, 18);
            if (isApiActive()) {
              window.ArchiveApi.renameGroup(g.id, next, shortName).then(function () { toast('Группа переименована'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
              return;
            }
            D.renameGroup(g.id, next, shortName);
            toast('Группа переименована');
          }
        });
      };
    });
    root.querySelectorAll('[data-g-del]').forEach(function (b) {
      b.onclick = function () {
        const gid = b.getAttribute('data-g-del');
        const g = D.getGroup(gid);
        openConfirmModal({
          title: 'Удалить группу?',
          text: 'Группа «' + g.name + '» будет удалена, а её работы перенесутся в первый доступный раздел.',
          confirmLabel: 'Удалить группу',
          danger: true,
          onConfirm: function () {
            if (isApiActive()) {
              window.ArchiveApi.deleteGroup(gid).then(function () { toast('Группа удалена'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
              return;
            }
            if (!D.deleteGroup(gid)) toast('Нельзя удалить последнюю группу');
            else toast('Группа удалена');
          }
        });
      };
    });
    root.querySelectorAll('[data-sg-del]').forEach(function (b) {
      b.onclick = function () {
        const pair = b.getAttribute('data-sg-del').split('|');
        const sg = D.getSubgroup(pair[0], pair[1]);
        openConfirmModal({
          title: 'Удалить подгруппу?',
          text: 'Подгруппа «' + sg.name + '» будет удалена. Записи перейдут в соседнюю подгруппу.',
          confirmLabel: 'Удалить',
          danger: true,
          onConfirm: function () {
            if (isApiActive()) {
              window.ArchiveApi.deleteSubgroup(pair[1]).then(function () { toast('Подгруппа удалена'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
              return;
            }
            if (!D.deleteSubgroup(pair[0], pair[1])) toast('В группе должна оставаться минимум одна подгруппа');
            else toast('Подгруппа удалена');
          }
        });
      };
    });
    root.querySelectorAll('[data-sg-form]').forEach(function (f) {
      f.onsubmit = function (e) {
        e.preventDefault();
        const inp = f.querySelector('input');
        if (!inp.value.trim()) return;
        const gid = f.getAttribute('data-sg-form');
        if (isApiActive()) {
          window.ArchiveApi.addSubgroup(gid, inp.value.trim()).then(function () { toast('Подгруппа добавлена'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
          return;
        }
        D.addSubgroup(gid, inp.value);
        toast('Подгруппа добавлена');
      };
    });

    const newItemBtn = root.querySelector('#adm-new-item');
    if (newItemBtn) newItemBtn.onclick = function () { openForm(); };
    const admCsv = root.querySelector('#adm-export-csv');
    if (admCsv) admCsv.onclick = function () { downloadCsv(items, 'archive-full-registry.csv'); };
    root.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openDossier(b.getAttribute('data-open')); }; });
    root.querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { openForm(b.getAttribute('data-edit')); }; });
    root.querySelectorAll('[data-del-item]').forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute('data-del-item');
        const it = D.getItem(id);
        openConfirmModal({
          title: 'Удалить запись?',
          text: 'Работа ' + (it ? ('№ ' + it.code + ' «' + it.title + '»') : '') + ' и все прикреплённые файлы будут удалены безвозвратно.',
          confirmLabel: 'Удалить запись',
          danger: true,
          onConfirm: function () {
            if (isApiActive()) {
              window.ArchiveApi.deleteItem(id).then(function () { toast('Запись и её файлы удалены'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
              return;
            }
            const orphans = D.deleteItem(id);
            S.removeFiles(orphans);
            toast('Запись и её файлы удалены');
          }
        });
      };
    });

    const auForm = root.querySelector('#adm-add-user');
    if (auForm) auForm.onsubmit = function (e) {
      e.preventDefault();
      const userData = {
        name: root.querySelector('#au-name').value.trim(),
        login: root.querySelector('#au-login').value.trim(),
        password: root.querySelector('#au-pass').value,
        pass: root.querySelector('#au-pass').value,
        unit: root.querySelector('#au-unit').value.trim(),
        role: root.querySelector('#au-role').value
      };
      if (isApiActive()) {
        window.ArchiveApi.createUser(userData).then(function () { toast('Аккаунт создан'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
        return;
      }
      const res = D.createUserByAdmin(userData);
      if (!res.ok) toast(res.error);
      else toast('Аккаунт создан');
    };
    root.querySelectorAll('[data-u-role]').forEach(function (sel) {
      sel.onchange = function () {
        const id = sel.getAttribute('data-u-role');
        if (isApiActive()) {
          window.ArchiveApi.updateUser(id, { role: sel.value }).then(function () { toast('Роль обновлена'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
          return;
        }
        D.updateUser(id, { role: sel.value });
        toast('Роль обновлена');
      };
    });
    root.querySelectorAll('[data-u-toggle]').forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute('data-u-toggle');
        const u = D.getUsers().find(function (x) { return x.id === id; });
        if (!u) return;
        if (isApiActive()) {
          window.ArchiveApi.updateUser(id, { approved: !u.approved }).then(function () { toast(u.approved ? 'Подтверждение снято' : 'Участник утверждён'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
          return;
        }
        D.updateUser(u.id, { approved: !u.approved });
        toast(u.approved ? 'Подтверждение снято' : 'Участник утверждён');
      };
    });
    root.querySelectorAll('[data-u-del]').forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute('data-u-del');
        const u = D.getUsers().find(function (x) { return x.id === id; });
        openConfirmModal({
          title: 'Удалить аккаунт?',
          text: 'Учётная запись «' + (u ? u.name : id) + '» будет удалена из системы.',
          confirmLabel: 'Удалить аккаунт',
          danger: true,
          onConfirm: function () {
            if (isApiActive()) {
              window.ArchiveApi.deleteUser(id).then(function () { toast('Аккаунт удалён'); syncApiAdmin(); }).catch(function (err) { toast(err.message); });
              return;
            }
            D.deleteUser(id);
            toast('Аккаунт удалён');
          }
        });
      };
    });

    const sf = root.querySelector('#adm-settings-form');
    if (sf) sf.onsubmit = function (e) {
      e.preventDefault();
      const patch = {
        siteTitle: root.querySelector('#as-title').value.trim() || 'Архив',
        eyebrow: root.querySelector('#as-eyebrow').value.trim(),
        heroTitle: root.querySelector('#as-hero-title').value.trim(),
        heroLead: root.querySelector('#as-hero-lead').value.trim(),
        contactEmail: root.querySelector('#as-email').value.trim(),
        deadlineDate: root.querySelector('#as-deadline').value,
        contactNote: root.querySelector('#as-cnote').value.trim(),
        allowSubmissions: root.querySelector('#as-sub').checked,
        allowRegistration: root.querySelector('#as-reg').checked,
        pdConsentText: root.querySelector('#as-pd-text').value.trim()
      };
      if (isApiActive()) {
        window.ArchiveApi.saveSettings(patch).then(function () { toast('Настройки сайта сохранены'); syncApiBootstrap(); }).catch(function (err) { toast(err.message); });
        return;
      }
      D.updateSettings(patch);
      toast('Настройки сайта сохранены');
    };
    const hp = root.querySelector('#as-hero-pick');
    const hf = root.querySelector('#as-hero-file');
    if (hp && hf) {
      hp.onclick = function () { hf.click(); };
      hf.onchange = async function () {
        if (!hf.files[0]) return;
        const prev = D.getSettings().heroImageId;
        const rec = await S.putFile(hf.files[0]);
        D.updateSettings({ heroImageId: rec.id });
        if (prev) S.removeFile(prev);
        toast('Главное фото обновлено');
      };
    }
    const hc = root.querySelector('#as-hero-clear');
    if (hc) hc.onclick = function () {
      const prev = D.getSettings().heroImageId;
      D.updateSettings({ heroImageId: '' });
      if (prev) S.removeFile(prev);
      toast('Возвращено стандартное фото');
    };
    const lp = root.querySelector('#as-logo-pick');
    const lf = root.querySelector('#as-logo-file');
    if (lp && lf) {
      lp.onclick = function () { lf.click(); };
      lf.onchange = async function () {
        if (!lf.files[0]) return;
        const prev = D.getSettings().logoImageId;
        const rec = await S.putFile(lf.files[0]);
        D.updateSettings({ logoImageId: rec.id });
        if (prev) S.removeFile(prev);
        toast('Логотип обновлён');
      };
    }
    const lc = root.querySelector('#as-logo-clear');
    if (lc) lc.onclick = function () {
      const prev = D.getSettings().logoImageId;
      D.updateSettings({ logoImageId: '' });
      if (prev) S.removeFile(prev);
      toast('Логотип сброшен на текстовый');
    };
    const rd = root.querySelector('#adm-reset-demo');
    if (rd) rd.onclick = function () {
      openConfirmModal({
        title: 'Сбросить демо-базу?',
        text: 'Все локальные изменения, добавленные записи и загруженные в браузер файлы будут очищены до исходного состояния.',
        confirmLabel: 'Сбросить всё',
        danger: true,
        onConfirm: function () {
          S.clearAll();
          ui.workspace = 'catalog';
          D.resetDemo();
          toast('Демо-база и загруженные файлы очищены');
        }
      });
    };
  }

  /* ================= DOSSIER MODAL WITH INLINE PDF / DOCX / PPTX / VIDEO ================= */
  function openDossier(id, skipHash) {
    const it = D.getItem(id);
    if (!it) return;
    if (!skipHash && window.history && history.replaceState) {
      history.replaceState(null, '', '#item=' + encodeURIComponent(it.code));
    }
    const g = D.getGroup(it.group);
    const sg = D.getSubgroup(it.group, it.subgroup);
    const atts = it.attachments || [];
    const media = mediaList(it);
    const hasVideo = media.some(function (m) { return m.kind === 'video'; });
    const pdfAtt = atts.find(function (a) { return a.ext === 'pdf'; });
    const pptxAtt = atts.find(function (a) { return a.ext === 'pptx'; });
    const docxAtt = atts.find(function (a) { return a.ext === 'docx'; });
    const videoInfo = S.parseVideoEmbed(it.videoUrl);
    const canMod = D.isModerator();
    const canEd = D.canEditItem(it);

    let activeTab = 'overview';

    function renderDialog() {
      const curItem = D.getItem(id);
      if (!curItem) { closeModal(true); return; }
      const gCur = D.getGroup(curItem.group);
      const sgCur = D.getSubgroup(curItem.group, curItem.subgroup);
      const curMedia = mediaList(curItem);
      const curHasVideo = curMedia.some(function (m) { return m.kind === 'video'; });
      const tabs = [{ id: 'overview', label: 'Обзор' }];
      if (pdfAtt || pptxAtt) tabs.push({ id: 'pres', label: pdfAtt ? 'PDF / Презентация' : 'Слайды PPTX' });
      if (docxAtt) tabs.push({ id: 'docx', label: 'Документ DOCX' });
      if (videoInfo) tabs.push({ id: 'video', label: 'Видео' });

      let body = '';
      if (activeTab === 'overview') {
        const filesHtml = atts.length
          ? '<div style="display:flex;flex-direction:column;gap:8px;">' + atts.map(function (f) {
              const inlineTab = (f.ext === 'pdf' || f.ext === 'pptx') ? 'pres' : (f.ext === 'docx' ? 'docx' : '');
              return (
                '<div class="file-row">' +
                  '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' + V.icon('file', 15) +
                    '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + D.escapeHtml(f.name) + '</span>' +
                  '</div>' +
                  '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
                    '<span class="mono" style="font-size:11px;color:var(--ink-3);">' + D.escapeHtml(f.size) + '</span>' +
                    (inlineTab ? '<button type="button" class="btn sm btn-solid" data-jump-tab="' + inlineTab + '">Смотреть</button>' : '') +
                    '<button type="button" class="btn sm" data-dl-id="' + D.escapeHtml(f.id) + '">' + V.icon('download', 13) + '<span>Скачать</span></button>' +
                  '</div>' +
                '</div>'
              );
            }).join('') + '</div>'
          : '<div style="font-size:13px;color:var(--ink-3);">Файлы не приложены.</div>';

        const modBlock = canMod
          ? '<div style="border-top:1px solid var(--border);padding-top:16px;display:flex;flex-direction:column;gap:12px;">' +
              '<div class="consent-line">Согласие на обработку персональных данных: <strong>' +
                (it.pdConsentAt ? 'получено ' + D.escapeHtml(it.pdConsentAt) : 'не получено') +
              '</strong> · <button type="button" class="link-btn" data-consent-open>текст</button></div>' +
              '<div class="block-label" style="margin:0;">Решение модератора / редактора</div>' +
              '<div class="form-grid">' +
                '<div class="form-field"><label>Статус</label><select id="m-stage" class="select">' +
                  D.STAGES.map(function (s) { return '<option value="' + s.id + '"' + (it.stage === s.id ? ' selected' : '') + '>' + D.escapeHtml(s.label) + '</option>'; }).join('') +
                '</select></div>' +
                '<div class="form-field"><label>Оценка (0–100)</label><input id="m-score" type="number" min="0" max="100" class="field" value="' + (it.score == null ? '' : it.score) + '" placeholder="—"></div>' +
                '<div class="form-field full"><label>Комментарий</label><textarea id="m-note" class="textarea" style="min-height:64px;">' + D.escapeHtml(it.reviewNote || '') + '</textarea></div>' +
                '<div class="form-field full"><label style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input type="checkbox" id="m-feat"' + (D.getSettings().bestItemId === it.id ? ' checked' : '') + '> Отметить как «Лучшую работу» (появится после публикации итогов)</label></div>' +
              '</div>' +
              '<div><button type="button" class="btn btn-solid" id="m-save">' + V.icon('check', 14) + '<span>Сохранить решение</span></button></div>' +
            '</div>'
          : ((it.score != null || it.reviewNote)
              ? '<div class="note-box"><strong>Заключение' + (it.score != null ? ' · ' + it.score + ' / 100' : '') + '</strong><br>' + D.escapeHtml(it.reviewNote || '') + '</div>'
              : '');

        body =
          (curMedia.length
            ? (attachedMedia(curItem).length ? '<div class="block-label">' + (curHasVideo ? 'Фото и видео проекта' : 'Фотографии проекта') + ' (' + curMedia.length + ')</div>' : '') +
              carouselHtml(curItem, 'dossier') +
              (canEd ? '<div class="carousel-dossier-actions"><button type="button" class="btn sm btn-danger" id="d-rm-cur-media">' + V.icon('trash', 13) + '<span>Удалить текущее фото/видео</span></button></div>' : '')
            : '<div class="dossier-plate">' + coverHtml(curItem) + '</div>') +
          '<div class="meta-table">' +
            '<div class="meta-cell"><div class="meta-label">Автор(ы)</div><div class="meta-val">' + D.escapeHtml(it.author) + '</div></div>' +
            '<div class="meta-cell"><div class="meta-label">Подразделение</div><div class="meta-val">' + D.escapeHtml(it.unit || '—') + '</div></div>' +
            '<div class="meta-cell"><div class="meta-label">Руководитель</div><div class="meta-val">' + D.escapeHtml(it.mentor || '—') + '</div></div>' +
            '<div class="meta-cell"><div class="meta-label">Обновлено</div><div class="meta-val mono">' + D.escapeHtml(it.updatedAt) + '</div></div>' +
          '</div>' +
          '<div><div class="block-label">Описание</div><p style="margin:0;font-size:14.5px;line-height:1.68;color:var(--ink-2);">' + D.escapeHtml(it.description || it.summary) + '</p></div>' +
          ((it.tags && it.tags.length) ? '<div class="tag-line">' + it.tags.map(function (t) { return '<span class="tag-item">' + D.escapeHtml(t) + '</span>'; }).join('') + '</div>' : '') +
          '<div><div class="block-label">Файлы и материалы (просмотр прямо на сайте)</div>' + filesHtml + '</div>' +
          modBlock;
      } else if (activeTab === 'pres') {
        body = '<div id="inline-pres-slot" style="font-size:13px;color:var(--ink-3);">Загрузка предпросмотра...</div>';
      } else if (activeTab === 'docx') {
        body = '<div id="inline-docx-slot" style="font-size:13px;color:var(--ink-3);">Загрузка документа...</div>';
      } else if (activeTab === 'video' && videoInfo) {
        body =
          (videoInfo.embedUrl
            ? '<div class="video-embed-wrap"><iframe src="' + D.escapeHtml(videoInfo.embedUrl) + '" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen title="Видео проекта"></iframe></div>'
            : '<div class="note-box">Внешняя видеоссылка не поддерживает автоматическое встраивание.</div>') +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;font-size:13px;color:var(--ink-2);">' +
            '<span>' + D.escapeHtml(it.videoLabel || videoInfo.provider) + '</span>' +
            '<a class="btn sm" href="' + D.escapeHtml(videoInfo.originalUrl) + '" target="_blank" rel="noopener noreferrer">Открыть на ' + D.escapeHtml(videoInfo.provider) + '</a>' +
          '</div>';
      }

      openModal(
        '<div class="dialog-head">' +
          '<div>' +
            '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px;">' +
              '<span class="mono" style="font-size:11px;color:var(--ink-3);">№ ' + D.escapeHtml(it.code) + '</span>' +
              statusHtml(it.stage) +
              '<span style="font-size:12px;color:var(--accent);">' + D.escapeHtml(g.short) + ' / ' + D.escapeHtml(sg.name) + '</span>' +
            '</div>' +
            '<h2>' + D.escapeHtml(it.title) + '</h2>' +
            '<p class="dialog-sub">' + D.escapeHtml(it.nomination) + '</p>' +
          '</div>' +
          '<button type="button" class="btn-icon" id="d-close" aria-label="Закрыть">' + V.icon('x', 16) + '</button>' +
        '</div>' +
        '<div class="dialog-body">' +
          '<div class="tabs-line">' +
            tabs.map(function (t) {
              return '<button type="button" class="tab-btn' + (activeTab === t.id ? ' active' : '') + '" data-dtab="' + t.id + '">' + t.label + '</button>';
            }).join('') +
          '</div>' +
          body +
        '</div>' +
        '<div class="dialog-foot">' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn" id="d-share">' + V.icon('share', 14) + '<span>Ссылка</span></button>' +
            '<button type="button" class="btn" id="d-print">' + V.icon('printer', 14) + '<span>Печать / PDF</span></button>' +
            (canEd ? '<button type="button" class="btn" id="d-edit">' + V.icon('edit', 14) + '<span>Редактировать</span></button>' : '') +
            (canEd && it.stage === 'draft' ? '<button type="button" class="btn btn-solid" id="d-send">' + V.icon('send', 14) + '<span>На проверку</span></button>' : '') +
            (D.isAdmin() ? '<button type="button" class="btn btn-danger" id="d-del">' + V.icon('trash', 14) + '<span>Удалить</span></button>' : '') +
          '</div>' +
          '<button type="button" class="btn" id="d-close-2">Закрыть</button>' +
        '</div>',
        ''
      );

      overlay.querySelector('#d-close').onclick = closeModal;
      overlay.querySelector('#d-close-2').onclick = closeModal;
      hydrateMedia(overlay);
      overlay.querySelectorAll('[data-dtab]').forEach(function (b) {
        b.onclick = function () { activeTab = b.getAttribute('data-dtab'); renderDialog(); };
      });
      overlay.querySelectorAll('[data-jump-tab]').forEach(function (b) {
        b.onclick = function () { activeTab = b.getAttribute('data-jump-tab'); renderDialog(); };
      });
      initCarousels(overlay, function (ids, i) { openLightbox(ids, i, it.title); });
      const rmCurMediaBtn = overlay.querySelector('#d-rm-cur-media');
      if (rmCurMediaBtn) {
        rmCurMediaBtn.onclick = function () {
          const activeSlide = overlay.querySelector('.carousel-dossier .carousel-slide.active');
          const el = activeSlide && activeSlide.querySelector('[data-idb-img],[data-idb-video]');
          const targetId = el ? (el.getAttribute('data-idb-img') || el.getAttribute('data-idb-video')) : '';
          if (!targetId) return;
          const fresh = D.getItem(id);
          if (!fresh) return;
          const nextMedia = attachedMedia(fresh).filter(function (m) { return m.id !== targetId; });
          const nextCover = fresh.coverImageId === targetId ? '' : (fresh.coverImageId || '');
          D.saveItem({
            id: fresh.id,
            coverImageId: nextCover,
            media: nextMedia,
            photoIds: nextMedia.filter(function (m) { return m.kind !== 'video'; }).map(function (m) { return m.id; })
          });
          S.removeFile(targetId);
          toast('Медиафайл удалён из базы');
          renderDialog();
        };
      }

      // Async mount clean custom PDF / Slide / PPTX viewer (zero browser toolbar!)
      if (activeTab === 'pres') {
        const slot = overlay.querySelector('#inline-pres-slot');
        if (pdfAtt) {
          if (pdfAtt.stored === 'idb') {
            S.getBlobUrl(pdfAtt.id).then(function (url) {
              if (!slot) return;
              if (!url) {
                slot.innerHTML = '<div class="empty-box">Не удалось найти файл в локальном хранилище браузера.</div>';
                return;
              }
              window.ArchiveViewer.mount(slot, {
                fileName: pdfAtt.name,
                pdfUrl: url,
                originalUrl: url
              });
            });
          } else {
            const slideUrls = S.createDemoSlideUrls(it, g.name, sg.name);
            const demoPdfUrl = S.createDemoPdfUrl(it, g.name, sg.name);
            window.ArchiveViewer.mount(slot, {
              fileName: pdfAtt.name,
              pages: slideUrls,
              originalUrl: demoPdfUrl
            });
          }
        } else if (pptxAtt && pptxAtt.stored === 'idb') {
          S.extractPptxSlides(pptxAtt.id).then(function (slides) {
            if (!slot) return;
            if (!slides || !slides.length) {
              slot.innerHTML = '<div class="empty-box">Не удалось извлечь текст слайдов PPTX. Вы можете скачать файл на вкладке «Обзор».</div>';
              return;
            }
            slot.innerHTML = slides.map(function (sl) {
              return '<div class="slide-card"><div class="slide-num">СЛАЙД ' + sl.num + '</div>' +
                sl.lines.map(function (ln) { return '<p style="margin:0 0 6px;font-size:14px;">' + D.escapeHtml(ln) + '</p>'; }).join('') +
              '</div>';
            }).join('');
          }).catch(function () {
            if (slot) slot.innerHTML = '<div class="empty-box">Ошибка чтения PPTX. Используйте скачивание.</div>';
          });
        }
      }

      // Async mount DOCX
      if (activeTab === 'docx' && docxAtt) {
        const slot = overlay.querySelector('#inline-docx-slot');
        if (docxAtt.stored === 'idb') {
          S.extractDocxParagraphs(docxAtt.id).then(function (paras) {
            if (!slot) return;
            if (!paras || !paras.length) {
              slot.innerHTML = '<div class="empty-box">Не удалось прочитать содержимое DOCX. Скачайте оригинал во вкладке «Обзор».</div>';
              return;
            }
            slot.innerHTML = '<div class="docx-sheet">' + paras.map(function (p) {
              return p.type === 'heading' ? '<h3>' + D.escapeHtml(p.text) + '</h3>' : '<p>' + D.escapeHtml(p.text) + '</p>';
            }).join('') + '</div>';
          }).catch(function () {
            if (slot) slot.innerHTML = '<div class="empty-box">Формат DOCX не распознан. Скачайте оригинал.</div>';
          });
        } else {
          const paras = docxAtt.demoParagraphs || [];
          slot.innerHTML =
            '<div style="margin-bottom:8px;font-size:12px;color:var(--ink-3);">' + D.escapeHtml(docxAtt.name) + ' · встроенное чтение DOCX без скачивания</div>' +
            '<div class="docx-sheet">' + paras.map(function (p) {
              return p.type === 'heading' ? '<h3>' + D.escapeHtml(p.text) + '</h3>' : '<p>' + D.escapeHtml(p.text) + '</p>';
            }).join('') + '</div>';
        }
      }

      // Download handlers
      overlay.querySelectorAll('[data-dl-id]').forEach(function (b) {
        b.onclick = function () {
          const f = atts.find(function (x) { return x.id === b.getAttribute('data-dl-id'); });
          if (!f) return;
          if (f.stored === 's3' || (isApiActive() && f.stored !== 'demo-pdf' && f.stored !== 'demo-docx')) {
            window.ArchiveApi.getFileUrl(f.id, true).then(function (res) {
              const a = document.createElement('a');
              a.href = res.url; a.download = res.fileName || f.name; a.target = '_blank'; a.click();
            }).catch(function (err) { toast(err.message || 'Не удалось получить ссылку на файл'); });
          } else if (f.stored === 'idb') {
            S.getBlobUrl(f.id).then(function (url) {
              if (!url) { toast('Файл не найден'); return; }
              const a = document.createElement('a');
              a.href = url; a.download = f.name; a.click();
            });
          } else if (f.stored === 'demo-pdf') {
            const url = S.createDemoPdfUrl(it, g.name, sg.name);
            const a = document.createElement('a');
            a.href = url; a.download = f.name; a.click();
          } else {
            toast('Демо-документ: ' + f.name + ' (загрузите свой DOCX для реального скачивания)');
          }
        };
      });

      overlay.querySelector('#d-share').onclick = function () {
        const url = location.href.split('#')[0] + '#item=' + encodeURIComponent(it.code);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () { toast('Ссылка скопирована'); }).catch(function () { toast('Индекс: ' + it.code); });
        } else toast('Индекс: ' + it.code);
      };
      const prBtn = overlay.querySelector('#d-print');
      if (prBtn) prBtn.onclick = function () { printDossier(curItem); };

      const ed = overlay.querySelector('#d-edit');
      if (ed) ed.onclick = function () { openForm(it.id); };
      const sn = overlay.querySelector('#d-send');
      if (sn) sn.onclick = function () {
        // works saved before consent was introduced have to confirm it first
        if (!it.pdConsentAt && isItemOwner(it)) {
          toast('Нужно согласие на обработку персональных данных — подтвердите его в форме');
          openForm(it.id);
          return;
        }
        if (isApiActive()) {
          window.ArchiveApi.updateItem(it.id, { stage: 'review' }).then(function () {
            toast('Отправлено на проверку'); closeModal(); syncApiBootstrap();
          }).catch(function (err) { toast(err.message); });
          return;
        }
        D.saveItem({ id: it.id, stage: 'review' }); toast('Отправлено на проверку'); closeModal();
      };
      const dl = overlay.querySelector('#d-del');
      if (dl) dl.onclick = function () {
        openConfirmModal({
          title: 'Удалить запись?',
          text: 'Работа № ' + it.code + ' «' + it.title + '» и все прикреплённые файлы будут удалены безвозвратно.',
          confirmLabel: 'Удалить',
          danger: true,
          onConfirm: function () {
            if (isApiActive()) {
              window.ArchiveApi.deleteItem(it.id).then(function () {
                toast('Запись и её файлы удалены'); syncApiBootstrap();
              }).catch(function (err) { toast(err.message); });
              return;
            }
            const orphans = D.deleteItem(it.id);
            S.removeFiles(orphans);
            toast('Запись и её файлы удалены');
          }
        });
      };
      const ms = overlay.querySelector('#m-save');
      if (ms) ms.onclick = function () {
        const nextSt = overlay.querySelector('#m-stage').value;
        const nextSc = overlay.querySelector('#m-score').value;
        const nextNt = overlay.querySelector('#m-note').value.trim();
        const isFt = overlay.querySelector('#m-feat').checked;
        if (isApiActive()) {
          window.ArchiveApi.moderateItem(it.id, {
            stage: nextSt,
            score: nextSc === '' ? null : Number(nextSc),
            reviewNote: nextNt
          }).then(function () {
            D.moderateItem(it.id, nextSt, nextSc, nextNt, isFt);
            persistResultsApi();
            toast('Решение сохранено');
            closeModal();
          }).catch(function (err) { toast(err.message); });
          return;
        }
        D.moderateItem(it.id, nextSt, nextSc, nextNt, isFt);
        toast('Решение сохранено');
        closeModal();
      };
    }

    renderDialog();
  }

  /* ================= SUBMISSION / EDIT FORM WITH REAL INDEXEDDB UPLOAD ================= */
  function openForm(itemId) {
    const existing = itemId ? D.getItem(itemId) : null;
    const user = D.getCurrentUser();
    const groups = D.getGroups();
    const base = existing || {
      title: '',
      group: ui.group !== 'all' ? ui.group : groups[0].id,
      subgroup: ui.subgroup !== 'all' ? ui.subgroup : '',
      nomination: D.NOMINATIONS[0],
      year: '2027',
      author: user ? user.name : '',
      unit: user ? (user.unit || '') : '',
      mentor: '',
      summary: '',
      description: '',
      tags: [],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      stage: 'draft'
    };
    // The author ticks the consent; a moderator editing someone else's work only sees its status
    const isOwner = !existing || isItemOwner(existing);
    const consentHtml = isOwner
      ? '<div class="form-field full">' +
          '<label class="consent-row"><input type="checkbox" id="f-consent" required' + (existing && existing.pdConsentAt ? ' checked' : '') + '>' +
            '<span>Я даю <button type="button" class="link-btn" data-consent-open>согласие на обработку моих персональных данных</button> и подтверждаю, что ознакомлен(а) с его текстом</span>' +
          '</label>' +
        '</div>'
      : '<div class="form-field full">' +
          '<div class="consent-status">Согласие автора на обработку персональных данных: <strong>' +
            (existing.pdConsentAt ? 'получено ' + D.escapeHtml(existing.pdConsentAt) : 'не получено') +
          '</strong> · <button type="button" class="link-btn" data-consent-open>текст согласия</button></div>' +
        '</div>';
    const files = (base.attachments || []).slice();
    let coverImageId = base.coverImageId || '';
    let media = attachedMedia(base).map(function (m) { return Object.assign({}, m); });
    const sessionNewIds = [];
    const deferredRemoveIds = [];
    const pendingRawFiles = []; // [{ file, purpose }] for S3 upload when API mode is active

    function scheduleRemove(fileId) {
      if (!fileId) return '';
      const newIdx = sessionNewIds.indexOf(fileId);
      if (newIdx !== -1) {
        sessionNewIds.splice(newIdx, 1);
        S.removeFile(fileId);
        return 'removed';
      } else if (deferredRemoveIds.indexOf(fileId) === -1) {
        deferredRemoveIds.push(fileId);
      }
      return 'deferred';
    }

    function subOpts(gid, sid) {
      const g = D.getGroup(gid);
      return (g.subgroups || []).map(function (s) {
        return '<option value="' + s.id + '"' + (s.id === sid ? ' selected' : '') + '>' + D.escapeHtml(s.name) + '</option>';
      }).join('');
    }

    function renderFiles() {
      const box = overlay.querySelector('#f-files');
      if (!box) return;
      box.innerHTML = files.length
        ? files.map(function (f, i) {
            return '<div class="file-row" style="padding:7px 10px;"><span>' + D.escapeHtml(f.name) + ' · ' + D.escapeHtml(f.size) + (f.stored === 'idb' ? ' · сохранён' : '') + '</span>' +
              '<button type="button" class="btn-icon plain" style="width:24px;height:24px;" data-rm="' + i + '">' + V.icon('x', 13) + '</button></div>';
          }).join('')
        : '<div style="font-size:12px;color:var(--ink-3);">Перетащите PDF, DOCX или PPTX выше — файлы откроются прямо на сайте.</div>';
      box.querySelectorAll('[data-rm]').forEach(function (b) {
        b.onclick = function () {
          const idx = Number(b.getAttribute('data-rm'));
          const rem = files.splice(idx, 1)[0];
          if (rem && rem.stored === 'idb') scheduleRemove(rem.id);
          renderFiles();
        };
      });
    }

    openModal(
      '<div class="dialog-head">' +
        '<div><h2>' + (existing ? 'Редактирование записи' : 'Подача работы в архив') + '</h2><p class="dialog-sub">Поддерживаются реальные файлы PDF, DOCX и PPTX (сохраняются в IndexedDB браузера)</p></div>' +
        '<button type="button" class="btn-icon" id="d-close">' + V.icon('x', 16) + '</button>' +
      '</div>' +
      '<form id="item-form">' +
      '<div class="dialog-body">' +
        '<div class="form-grid">' +
          '<div class="form-field full"><label>Название работы *</label><input id="f-title" class="field" required value="' + D.escapeHtml(base.title) + '" placeholder="Название проекта или исследования"></div>' +
          '<div class="form-field"><label>Раздел (группа) *</label><select id="f-group" class="select">' +
            groups.map(function (g) { return '<option value="' + g.id + '"' + (g.id === base.group ? ' selected' : '') + '>' + D.escapeHtml(g.num + ' · ' + g.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-field"><label>Подгруппа *</label><select id="f-sub" class="select">' + subOpts(base.group, base.subgroup || (D.getGroup(base.group).subgroups[0] || {}).id) + '</select></div>' +
          '<div class="form-field"><label>Формат</label><select id="f-nom" class="select">' + D.NOMINATIONS.map(function (n) { return '<option value="' + D.escapeHtml(n) + '"' + (n === base.nomination ? ' selected' : '') + '>' + D.escapeHtml(n) + '</option>'; }).join('') + '</select></div>' +
          '<div class="form-field"><label>Год</label><select id="f-year" class="select">' + ['2027', '2026', '2025', '2024'].map(function (y) { return '<option value="' + y + '"' + (y === base.year ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select></div>' +
          '<div class="form-field"><label>Автор(ы) *</label><input id="f-author" class="field" required value="' + D.escapeHtml(base.author) + '"></div>' +
          '<div class="form-field"><label>Подразделение</label><input id="f-unit" class="field" value="' + D.escapeHtml(base.unit) + '"></div>' +
          '<div class="form-field"><label>Руководитель</label><input id="f-mentor" class="field" value="' + D.escapeHtml(base.mentor) + '"></div>' +
          '<div class="form-field"><label>Теги через запятую</label><input id="f-tags" class="field" value="' + D.escapeHtml((base.tags || []).join(', ')) + '"></div>' +
          '<div class="form-field full"><label>Краткая аннотация *</label><input id="f-summary" class="field" required value="' + D.escapeHtml(base.summary) + '"></div>' +
          '<div class="form-field full"><label>Описание</label><textarea id="f-desc" class="textarea">' + D.escapeHtml(base.description) + '</textarea></div>' +
          '<div class="form-field full"><label>Ссылка на видео (VK Видео / RuTube / YouTube)</label><input id="f-video" class="field" value="' + D.escapeHtml(base.videoUrl || '') + '" placeholder="https://vk.com/video-..."></div>' +
          '<div class="form-field full"><label>Обложка работы (PNG / JPG / WebP, необязательно)</label><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><input type="file" id="f-cover-input" accept="image/*" style="display:none;"><button type="button" class="btn sm" id="f-cover-pick">Загрузить обложку</button><span id="f-cover-status" style="font-size:12px;color:var(--ink-3);">' + (coverImageId ? 'Обложка загружена' : 'По умолчанию используется векторная схема') + '</span><button type="button" class="btn sm" id="f-cover-clear" style="display:' + (coverImageId ? 'inline-flex' : 'none') + ';">Убрать</button></div></div>' +
          '<div class="form-field full"><label>Фото и видео проекта (можно несколько; MP4, WebM, MOV)</label>' +
            '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><input type="file" id="f-media-input" accept="image/*,video/*" multiple style="display:none;"><button type="button" class="btn sm" id="f-media-pick">' + V.icon('film', 14) + '<span>Добавить фото или видео</span></button><span id="f-media-status" style="font-size:12px;color:var(--ink-3);"></span></div>' +
            '<div id="f-media-list" class="photo-picker-list"></div>' +
          '</div>' +
          '<div class="form-field full">' +
            '<label>Файлы: PDF (презентация), DOCX, PPTX, XLSX, ZIP</label>' +
            '<div class="dropzone" id="f-drop">' +
              V.icon('upload', 20) +
              '<span><strong>Нажмите для выбора</strong> или перетащите файлы сюда</span>' +
              '<span style="font-size:11.5px;color:var(--ink-3);">PDF и DOCX можно сразу открыть и прочитать прямо на сайте</span>' +
              '<input type="file" id="f-file-input" multiple accept=".pdf,.docx,.pptx,.xlsx,.zip,.png,.jpg,.jpeg" style="display:none;">' +
            '</div>' +
            '<div id="f-files" style="display:flex;flex-direction:column;gap:6px;margin-top:8px;"></div>' +
          '</div>' +
          consentHtml +
        '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<button type="button" class="btn" id="f-cancel">Отмена</button>' +
        '<div style="display:flex;gap:8px;">' +
          '<button type="submit" data-mode="draft" class="btn">Сохранить черновик</button>' +
          '<button type="submit" data-mode="submit" class="btn btn-solid">' + V.icon('send', 14) + '<span>' + (D.isModerator() ? 'Опубликовать' : 'Отправить на проверку') + '</span></button>' +
        '</div>' +
      '</div>' +
      '</form>',
      'medium'
    );

    renderFiles();
    onModalCancel = function () {
      if (sessionNewIds.length) S.removeFiles(sessionNewIds);
    };
    overlay.querySelector('#d-close').onclick = function () { closeModal(); };
    overlay.querySelector('#f-cancel').onclick = function () { closeModal(); };
    const consentBox = overlay.querySelector('#f-consent');
    if (consentBox) {
      // our own hint instead of the browser's one, whose language follows the browser UI
      consentBox.addEventListener('invalid', function () { consentBox.setCustomValidity('Подтвердите согласие на обработку персональных данных'); });
      consentBox.addEventListener('change', function () { consentBox.setCustomValidity(''); });
    }

    const grp = overlay.querySelector('#f-group');
    const sub = overlay.querySelector('#f-sub');
    grp.onchange = function () {
      const firstSub = (D.getGroup(grp.value).subgroups || [])[0];
      sub.innerHTML = subOpts(grp.value, firstSub ? firstSub.id : '');
    };

    const drop = overlay.querySelector('#f-drop');
    const fileInp = overlay.querySelector('#f-file-input');
    drop.onclick = function () { fileInp.click(); };

    const covPick = overlay.querySelector('#f-cover-pick');
    const covInp = overlay.querySelector('#f-cover-input');
    const covStat = overlay.querySelector('#f-cover-status');
    const covClr = overlay.querySelector('#f-cover-clear');
    covPick.onclick = function () { covInp.click(); };
    covInp.onchange = async function () {
      if (!covInp.files[0]) return;
      if (isApiActive()) pendingRawFiles.push({ file: covInp.files[0], purpose: 'cover' });
      const rec = await S.putFile(covInp.files[0]);
      if (coverImageId) scheduleRemove(coverImageId);
      sessionNewIds.push(rec.id);
      coverImageId = rec.id;
      covStat.textContent = 'Загружено: ' + rec.name;
      covClr.style.display = 'inline-flex';
      toast('Обложка прикреплена');
    };
    covClr.onclick = function () {
      if (coverImageId) scheduleRemove(coverImageId);
      coverImageId = '';
      covStat.textContent = 'По умолчанию используется векторная схема';
      covClr.style.display = 'none';
    };

    function renderMedia() {
      const list = overlay.querySelector('#f-media-list');
      const stat = overlay.querySelector('#f-media-status');
      if (!list) return;
      const clips = media.filter(function (m) { return m.kind === 'video'; }).length;
      const pics = media.length - clips;
      stat.textContent = media.length
        ? [pics ? pics + ' фото' : '', clips ? clips + ' видео' : ''].filter(Boolean).join(' · ') + ' прикреплено'
        : '';
      list.innerHTML = media.map(function (m, i) {
        const inner = m.kind === 'video'
          ? '<video data-idb-video="' + D.escapeHtml(m.id) + '" preload="metadata" playsinline muted></video><span class="photo-picker-play">' + V.icon('play', 12) + '</span>'
          : '<img data-idb-img="' + D.escapeHtml(m.id) + '" alt="Фото ' + (i + 1) + '">';
        return '<div class="photo-picker-thumb' + (m.kind === 'video' ? ' is-video' : '') + '">' + inner +
          '<button type="button" class="btn-icon plain photo-picker-rm" data-rm-media="' + i + '" title="Удалить">' + V.icon('x', 12) + '</button></div>';
      }).join('');
      hydrateMedia(list);
      list.querySelectorAll('[data-rm-media]').forEach(function (b) {
        b.onclick = function () {
          const rem = media.splice(Number(b.getAttribute('data-rm-media')), 1)[0];
          const res = rem ? scheduleRemove(rem.id) : '';
          renderMedia();
          toast(res === 'removed' ? 'Медиафайл удалён из базы' : 'Удалится из базы при сохранении');
        };
      });
    }

    const mdPick = overlay.querySelector('#f-media-pick');
    const mdInp = overlay.querySelector('#f-media-input');
    mdPick.onclick = function () { mdInp.click(); };
    mdInp.onchange = async function () {
      let added = 0;
      for (let i = 0; i < mdInp.files.length; i++) {
        const file = mdInp.files[i];
        if (!/^image\//.test(file.type || '') && !isVideoFile(file)) {
          toast('Подходят только фото и видео: ' + file.name);
          continue;
        }
        try {
          if (isApiActive()) pendingRawFiles.push({ file: file, purpose: 'media' });
          const rec = await S.putFile(file);
          sessionNewIds.push(rec.id);
          media.push({ id: rec.id, kind: isVideoFile(file) ? 'video' : 'image', name: rec.name });
          added++;
        } catch (err) {
          toast('Не удалось сохранить файл: ' + file.name);
        }
      }
      mdInp.value = '';
      renderMedia();
      if (added) toast('Фото и видео прикреплены');
    };
    renderMedia();

    async function handleFiles(fileList) {
      for (let i = 0; i < fileList.length; i++) {
        try {
          if (isApiActive()) pendingRawFiles.push({ file: fileList[i], purpose: 'attachment' });
          const saved = await S.putFile(fileList[i]);
          sessionNewIds.push(saved.id);
          files.push(saved);
        } catch (err) {
          toast('Не удалось сохранить файл: ' + fileList[i].name);
        }
      }
      renderFiles();
      toast('Файлы прикреплены');
    }

    fileInp.onchange = function () { if (fileInp.files.length) handleFiles(fileInp.files); };
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('dragover'); };
    drop.ondragleave = function () { drop.classList.remove('dragover'); };
    drop.ondrop = function (e) {
      e.preventDefault();
      drop.classList.remove('dragover');
      if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
    };

    let mode = 'submit';
    overlay.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { mode = b.getAttribute('data-mode'); }; });
    overlay.querySelector('#item-form').onsubmit = function (e) {
      e.preventDefault();
      const vUrl = overlay.querySelector('#f-video').value.trim();
      const nextStage = mode === 'submit'
        ? (D.isModerator() ? 'published' : 'review')
        : (existing && ['published', 'featured', 'laureate'].indexOf(existing.stage) !== -1 ? existing.stage : 'draft');

      const consentBox = overlay.querySelector('#f-consent');
      const payload = {
        id: existing ? existing.id : undefined,
        title: overlay.querySelector('#f-title').value.trim(),
        group: grp.value,
        subgroup: sub.value,
        nomination: overlay.querySelector('#f-nom').value,
        year: overlay.querySelector('#f-year').value,
        author: overlay.querySelector('#f-author').value.trim(),
        unit: overlay.querySelector('#f-unit').value.trim(),
        mentor: overlay.querySelector('#f-mentor').value.trim(),
        summary: overlay.querySelector('#f-summary').value.trim(),
        description: overlay.querySelector('#f-desc').value.trim() || overlay.querySelector('#f-summary').value.trim(),
        tags: overlay.querySelector('#f-tags').value.split(',').map(function (t) { return t.trim(); }).filter(Boolean),
        videoUrl: vUrl,
        videoLabel: vUrl ? (S.parseVideoEmbed(vUrl).provider + ' · видеоматериал') : '',
        coverImageId: coverImageId,
        media: media,
        photoIds: media.filter(function (m) { return m.kind !== 'video'; }).map(function (m) { return m.id; }),
        attachments: files,
        stage: nextStage
      };
      // the first consent is kept, later saves do not overwrite its date
      if (consentBox && consentBox.checked) payload.pdConsentAt = (existing && existing.pdConsentAt) || stampNow();
      if (isApiActive()) {
        const apiPayload = Object.assign({}, payload, { pdConsentAccepted: Boolean(consentBox && consentBox.checked) });
        const req = existing ? window.ArchiveApi.updateItem(existing.id, apiPayload) : window.ArchiveApi.createItem(apiPayload);
        req.then(async function (res) {
          const targetId = (res && res.id) || (existing && existing.id);
          if (targetId && pendingRawFiles.length) {
            toast('Загрузка файлов в хранилище...');
            for (let i = 0; i < pendingRawFiles.length; i++) {
              try {
                await window.ArchiveApi.uploadFileDirect(pendingRawFiles[i].file, pendingRawFiles[i].purpose, targetId);
              } catch (uErr) {
                toast('Ошибка загрузки: ' + pendingRawFiles[i].file.name);
              }
            }
          }
          if (deferredRemoveIds.length) {
            for (let j = 0; j < deferredRemoveIds.length; j++) {
              window.ArchiveApi.deleteFile(deferredRemoveIds[j]).catch(function () {});
            }
          }
          toast(nextStage === 'published' ? 'Опубликовано в архиве' : (nextStage === 'review' ? 'Отправлено — модератор получил уведомление' : 'Черновик сохранён'));
          closeModal(true);
          syncApiBootstrap();
        }).catch(function (err) { toast(err.message); });
        return;
      }
      D.saveItem(payload);
      if (deferredRemoveIds.length) S.removeFiles(deferredRemoveIds);
      toast(nextStage === 'published' ? 'Опубликовано в архиве' : (nextStage === 'review' ? 'Отправлено — модератор получил уведомление' : 'Черновик сохранён'));
      closeModal(true);
    };
  }

  /* ================= AUTH MODAL ================= */
  function openAuth(initialTab) {
    let tab = initialTab || 'login';
    const allowReg = D.getSettings().allowRegistration;

    function draw() {
      const body = tab === 'login'
        ? '<form id="login-form" style="display:flex;flex-direction:column;gap:14px;">' +
            '<div class="form-field"><label>Логин или Email</label><input id="l-user" class="field" required placeholder="Введите логин"></div>' +
            '<div class="form-field"><label>Пароль</label><input id="l-pass" type="password" class="field" required placeholder="Введите пароль"></div>' +
            '<div id="l-err" style="font-size:12.5px;color:var(--tone-danger);display:none;"></div>' +
            '<button type="submit" class="btn btn-solid" style="width:100%;">Войти</button>' +
          '</form>' +
          '<details class="demo-creds">' +
            '<summary>Демо-доступы для проверки прототипа</summary>' +
            '<div style="margin-top:6px;color:var(--ink-3);font-size:11.5px;">Локальная симуляция ролей (на боевом сайте проверка выполняется на сервере).</div>' +
            '<div class="demo-cred-row"><span><strong>Администратор</strong> · <span class="mono">admin / admin123</span></span><button type="button" class="btn sm" data-fill="admin|admin123">Заполнить</button></div>' +
            '<div class="demo-cred-row"><span><strong>Модератор</strong> · <span class="mono">moderator / mod123</span></span><button type="button" class="btn sm" data-fill="moderator|mod123">Заполнить</button></div>' +
            '<div class="demo-cred-row"><span><strong>Участник</strong> · <span class="mono">ivan / user123</span></span><button type="button" class="btn sm" data-fill="ivan|user123">Заполнить</button></div>' +
          '</details>'
        : '<form id="reg-form" style="display:flex;flex-direction:column;gap:12px;">' +
            '<div class="form-grid">' +
              '<div class="form-field full"><label>ФИО *</label><input id="r-name" class="field" required placeholder="Имя и фамилия"></div>' +
              '<div class="form-field"><label>Логин *</label><input id="r-login" class="field" required></div>' +
              '<div class="form-field"><label>Пароль *</label><input id="r-pass" type="password" class="field" required></div>' +
              '<div class="form-field"><label>Email</label><input id="r-email" type="email" class="field"></div>' +
              '<div class="form-field"><label>Подразделение</label><input id="r-unit" class="field"></div>' +
            '</div>' +
            '<div id="r-err" style="font-size:12.5px;color:var(--tone-danger);display:none;"></div>' +
            '<button type="submit" class="btn btn-solid" style="width:100%;">Зарегистрироваться как участник</button>' +
          '</form>';

      openModal(
        '<div class="dialog-head">' +
          '<div><h2>Вход в систему</h2><p class="dialog-sub">Раздельный доступ для участников, модераторов и администраторов</p></div>' +
          '<button type="button" class="btn-icon" id="d-close">' + V.icon('x', 16) + '</button>' +
        '</div>' +
        '<div class="dialog-body">' +
          '<div class="tabs-line">' +
            '<button type="button" class="tab-btn' + (tab === 'login' ? ' active' : '') + '" data-atab="login">Вход</button>' +
            (allowReg ? '<button type="button" class="tab-btn' + (tab === 'reg' ? ' active' : '') + '" data-atab="reg">Регистрация участника</button>' : '') +
          '</div>' +
          body +
        '</div>',
        'narrow'
      );

      overlay.querySelector('#d-close').onclick = closeModal;
      overlay.querySelectorAll('[data-atab]').forEach(function (b) { b.onclick = function () { tab = b.getAttribute('data-atab'); draw(); }; });
      overlay.querySelectorAll('[data-fill]').forEach(function (b) {
        b.onclick = function () {
          const p = b.getAttribute('data-fill').split('|');
          overlay.querySelector('#l-user').value = p[0];
          overlay.querySelector('#l-pass').value = p[1];
        };
      });

      const lf = overlay.querySelector('#login-form');
      if (lf) lf.onsubmit = function (e) {
        e.preventDefault();
        const uVal = overlay.querySelector('#l-user').value;
        const pVal = overlay.querySelector('#l-pass').value;
        if (isApiActive()) {
          window.ArchiveApi.login(uVal, pVal).then(function (res) {
            D.hydrateFromApi({ user: res.user });
            closeModal();
            toast('Вы вошли как ' + D.ROLE_LABELS[res.user.role]);
            if (res.user.role === 'admin') { syncApiAdmin(); goWorkspace('admin', 'groups'); }
            else if (res.user.role === 'moderator') { syncApiModerator(); goWorkspace('moderator', 'notifs'); }
            else { syncApiBootstrap(); goWorkspace('my'); }
          }).catch(function (err) {
            const er = overlay.querySelector('#l-err');
            er.textContent = err.message; er.style.display = 'block';
          });
          return;
        }
        const res = D.login(uVal, pVal);
        if (!res.ok) {
          const er = overlay.querySelector('#l-err');
          er.textContent = res.error; er.style.display = 'block';
          return;
        }
        closeModal();
        toast('Вы вошли как ' + D.ROLE_LABELS[res.user.role]);
        if (res.user.role === 'admin') goWorkspace('admin', 'groups');
        else if (res.user.role === 'moderator') goWorkspace('moderator', 'notifs');
        else goWorkspace('my');
      };

      const rf = overlay.querySelector('#reg-form');
      if (rf) rf.onsubmit = function (e) {
        e.preventDefault();
        const rPayload = {
          name: overlay.querySelector('#r-name').value.trim(),
          login: overlay.querySelector('#r-login').value.trim(),
          password: overlay.querySelector('#r-pass').value,
          pass: overlay.querySelector('#r-pass').value,
          email: overlay.querySelector('#r-email').value.trim(),
          unit: overlay.querySelector('#r-unit').value.trim()
        };
        if (isApiActive()) {
          window.ArchiveApi.register(rPayload).then(function (res) {
            D.hydrateFromApi({ user: res.user });
            closeModal();
            toast('Заявка на регистрацию отправлена модератору');
            goWorkspace('my');
          }).catch(function (err) {
            const er = overlay.querySelector('#r-err');
            er.textContent = err.message; er.style.display = 'block';
          });
          return;
        }
        const res = D.registerParticipant(rPayload);
        if (!res.ok) {
          const er = overlay.querySelector('#r-err');
          er.textContent = res.error; er.style.display = 'block';
          return;
        }
        closeModal();
        toast('Заявка на регистрацию отправлена модератору');
        goWorkspace('my');
      };
    }

    draw();
  }

  /* ================= SETTINGS MODAL ================= */
  function openSettings() {
    const p = D.getPrefs();
    openModal(
      '<div class="dialog-head">' +
        '<div><h2>Настройки интерфейса</h2><p class="dialog-sub">Тема оформления, плотность списка и поведение боковой панели</p></div>' +
        '<button type="button" class="btn-icon" id="d-close">' + V.icon('x', 16) + '</button>' +
      '</div>' +
      '<div class="dialog-body">' +
        '<div><div class="block-label">Тема</div>' +
          '<div class="theme-choice-grid">' +
            '<button type="button" class="theme-choice' + (p.theme === 'light' ? ' active' : '') + '" data-th="light">' +
              '<div class="theme-swatch-bar"><span style="background:#f7f7f5;"></span><span style="background:#ffffff;"></span></div>' +
              '<strong>Светлая</strong>' +
            '</button>' +
            '<button type="button" class="theme-choice' + (p.theme === 'dark' ? ' active' : '') + '" data-th="dark">' +
              '<div class="theme-swatch-bar"><span style="background:#131311;"></span><span style="background:#0e0e0d;"></span></div>' +
              '<strong>Тёмная</strong>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>Вид каталога</label><select id="sp-view" class="select"><option value="table"' + (p.view === 'table' ? ' selected' : '') + '>Реестр</option><option value="grid"' + (p.view === 'grid' ? ' selected' : '') + '>Карточки</option></select></div>' +
          '<div class="form-field"><label>Плотность</label><select id="sp-den" class="select"><option value="standard"' + (p.density === 'standard' ? ' selected' : '') + '>Стандартная</option><option value="compact"' + (p.density === 'compact' ? ' selected' : '') + '>Компактная</option></select></div>' +
          '<div class="form-field full"><label>Записей на странице</label><select id="sp-size" class="select"><option value="6"' + (Number(p.pageSize) === 6 ? ' selected' : '') + '>6</option><option value="10"' + ((Number(p.pageSize) || 10) === 10 ? ' selected' : '') + '>10</option><option value="20"' + (Number(p.pageSize) === 20 ? ' selected' : '') + '>20</option><option value="50"' + (Number(p.pageSize) === 50 ? ' selected' : '') + '>50</option></select></div>' +
        '</div>' +
        '<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;"><input type="checkbox" id="sp-col"' + (p.sidebarCollapsed ? ' checked' : '') + '> Свернуть левую панель навигации</label>' +
        '<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;"><input type="checkbox" id="sp-mot"' + (p.reducedMotion ? ' checked' : '') + '> Упрощённый режим (отключить анимации для старых ПК)</label>' +
        '<div style="font-size:12px;color:var(--ink-3);padding-top:4px;border-top:1px solid var(--border);">Режим данных: ' + (window.ArchiveApi && window.ArchiveApi.isApi() ? 'Сервер API (PostgreSQL + S3)' : 'Автономное демо (локально в браузере)') + '</div>' +
      '</div>' +
      '<div class="dialog-foot">' +
        '<span style="font-size:12px;color:var(--ink-3);">Сохраняется автоматически</span>' +
        '<button type="button" class="btn btn-solid" id="d-close-2">Готово</button>' +
      '</div>',
      'narrow'
    );
    overlay.querySelector('#d-close').onclick = closeModal;
    overlay.querySelector('#d-close-2').onclick = closeModal;
    overlay.querySelectorAll('[data-th]').forEach(function (b) {
      b.onclick = function () { D.setPref('theme', b.getAttribute('data-th')); openSettings(); };
    });
    overlay.querySelector('#sp-view').onchange = function (e) { D.setPref('view', e.target.value); };
    overlay.querySelector('#sp-den').onchange = function (e) { D.setPref('density', e.target.value); };
    overlay.querySelector('#sp-size').onchange = function (e) { D.setPref('pageSize', Number(e.target.value)); ui.page = 1; };
    overlay.querySelector('#sp-col').onchange = function (e) { D.setPref('sidebarCollapsed', e.target.checked); };
    overlay.querySelector('#sp-mot').onchange = function (e) { D.setPref('reducedMotion', e.target.checked); };
  }

  function isApiActive() {
    return Boolean(window.ArchiveApi && window.ArchiveApi.isApi());
  }

  function persistResultsApi() {
    if (!isApiActive()) return;
    const s = D.getSettings();
    window.ArchiveApi.saveResults({
      resultsPublished: Boolean(s.resultsPublished),
      bestItemId: s.bestItemId || null,
      topItemIds: Array.isArray(s.topItemIds) ? s.topItemIds : []
    }).catch(function (err) { toast(err.message); });
  }

  async function syncApiBootstrap() {
    if (!isApiActive()) return;
    D.setLoading(true);
    try {
      const [boot, meRes] = await Promise.all([
        window.ArchiveApi.bootstrap(),
        window.ArchiveApi.me().catch(function () { return { user: null }; })
      ]);
      D.hydrateFromApi({
        settings: boot.settings,
        groups: boot.groups,
        items: boot.items,
        user: meRes ? meRes.user : null
      });
      if (meRes && meRes.user) {
        if (meRes.user.role === 'admin') await syncApiAdmin();
        else if (meRes.user.role === 'moderator') await syncApiModerator();
      }
    } catch (err) {
      toast('Не удалось загрузить данные с сервера');
    } finally {
      D.setLoading(false);
    }
  }

  async function syncApiModerator() {
    if (!isApiActive() || !D.isModerator()) return;
    try {
      const ov = await window.ArchiveApi.moderatorOverview();
      D.hydrateFromApi({ notifications: ov.notifications });
    } catch (err) {}
  }

  async function syncApiAdmin() {
    if (!isApiActive() || !D.isAdmin()) return;
    try {
      const ov = await window.ArchiveApi.adminOverview();
      D.hydrateFromApi({
        settings: ov.settings,
        groups: ov.groups,
        items: ov.items,
        users: ov.users,
        audit: ov.audit
      });
    } catch (err) {}
  }

  function updateTabIndicators(scope) {
    (scope || document).querySelectorAll('.tabs-line').forEach(function (bar) {
      const active = bar.querySelector('.tab-btn.active');
      if (!active) return;
      bar.classList.add('has-indicator');
      let ind = bar.querySelector('.tab-indicator');
      if (!ind) {
        ind = document.createElement('span');
        ind.className = 'tab-indicator';
        ind.setAttribute('aria-hidden', 'true');
        bar.appendChild(ind);
      }
      ind.style.width = active.offsetWidth + 'px';
      ind.style.transform = 'translateX(' + active.offsetLeft + 'px)';
    });
  }

  function bindDragReorder(container, rowSelector, idAttr, onReorder) {
    let draggedEl = null;
    function rows() { return Array.prototype.slice.call(container.querySelectorAll(rowSelector)); }
    rows().forEach(function (row) {
      row.addEventListener('dragstart', function (e) {
        draggedEl = row;
        row.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', row.getAttribute(idAttr) || '');
        }
      });
      row.addEventListener('dragend', function () {
        rows().forEach(function (r) { r.classList.remove('is-dragging', 'is-drop-target'); });
        draggedEl = null;
      });
      row.addEventListener('dragover', function (e) {
        if (!draggedEl || draggedEl === row) return;
        e.preventDefault();
        rows().forEach(function (r) { r.classList.remove('is-drop-target'); });
        row.classList.add('is-drop-target');
      });
      row.addEventListener('dragleave', function () {
        row.classList.remove('is-drop-target');
      });
      row.addEventListener('drop', function (e) {
        e.preventDefault();
        if (!draggedEl || draggedEl === row) return;
        const all = rows();
        const fromIdx = all.indexOf(draggedEl);
        const toIdx = all.indexOf(row);
        if (fromIdx === -1 || toIdx === -1) return;
        if (fromIdx < toIdx) container.insertBefore(draggedEl, row.nextSibling);
        else container.insertBefore(draggedEl, row);
        const nextIds = rows().map(function (r) { return r.getAttribute(idAttr); }).filter(Boolean);
        onReorder(nextIds);
      });
    });
  }

  function printDossier(it) {
    if (!it) return;
    const s = D.getSettings();
    const g = D.getGroup(it.group);
    const sg = D.getSubgroup(it.group, it.subgroup);
    const st = D.getStage(it.stage);
    const canonical = location.href.split('#')[0] + '#item=' + encodeURIComponent(it.code);
    let sheet = document.getElementById('print-sheet');
    if (!sheet) {
      sheet = document.createElement('section');
      sheet.id = 'print-sheet';
      document.body.appendChild(sheet);
    }
    sheet.innerHTML =
      '<div class="ps-head">' +
        '<span class="ps-brand">' + D.escapeHtml(s.siteTitle || 'Реестротека') + '.</span>' +
        '<span class="ps-kicker">Выписка из реестра · № ' + D.escapeHtml(it.code) + '</span>' +
      '</div>' +
      '<div class="ps-kicker">' + D.escapeHtml(g.name + ' / ' + sg.name) + ' · ' + D.escapeHtml(st.label) + '</div>' +
      '<h1 class="ps-title">' + D.escapeHtml(it.title) + '</h1>' +
      '<div class="ps-sub">' + D.escapeHtml(it.nomination || '') + ' · ' + D.escapeHtml(it.year || '') + '</div>' +
      '<div class="ps-grid">' +
        '<div class="ps-cell"><div class="ps-lbl">Автор(ы)</div><div class="ps-val">' + D.escapeHtml(it.author || '—') + '</div></div>' +
        '<div class="ps-cell"><div class="ps-lbl">Подразделение</div><div class="ps-val">' + D.escapeHtml(it.unit || '—') + '</div></div>' +
        '<div class="ps-cell"><div class="ps-lbl">Руководитель</div><div class="ps-val">' + D.escapeHtml(it.mentor || '—') + '</div></div>' +
        '<div class="ps-cell"><div class="ps-lbl">Дата обновления</div><div class="ps-val">' + D.escapeHtml(it.updatedAt || '—') + '</div></div>' +
      '</div>' +
      '<div class="ps-section"><h4>Краткое описание</h4><p>' + D.escapeHtml(it.summary || '') + '</p></div>' +
      ((it.description && it.description !== it.summary)
        ? '<div class="ps-section"><h4>Подробное описание</h4><p>' + D.escapeHtml(it.description) + '</p></div>'
        : '') +
      ((it.score != null || it.reviewNote)
        ? '<div class="ps-section"><h4>Заключение комиссии' + (it.score != null ? ' (' + it.score + ' / 100)' : '') + '</h4><p>' + D.escapeHtml(it.reviewNote || '') + '</p></div>'
        : '') +
      '<div class="ps-foot">' +
        '<span>Ссылка: ' + D.escapeHtml(canonical) + '</span>' +
        '<span>Сформировано: ' + new Date().toISOString().slice(0, 10) + '</span>' +
      '</div>';

    document.body.classList.add('is-printing-dossier');
    const cleanup = function () {
      document.body.classList.remove('is-printing-dossier');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(function () { window.print(); }, 40);
  }

  let cmdOverlay = null;
  function closeCommandPalette() {
    if (!cmdOverlay) return;
    cmdOverlay.classList.remove('open');
  }

  function openCommandPalette() {
    if (!cmdOverlay) {
      cmdOverlay = document.createElement('div');
      cmdOverlay.className = 'cmd-overlay';
      cmdOverlay.setAttribute('role', 'dialog');
      cmdOverlay.setAttribute('aria-modal', 'true');
      cmdOverlay.setAttribute('aria-label', 'Быстрый поиск и команды');
      cmdOverlay.innerHTML =
        '<div class="cmd-panel">' +
          '<div class="cmd-head">' +
            V.icon('search', 16) +
            '<input type="text" class="cmd-input" id="cmd-input" placeholder="Поиск по работам, разделам и командам..." autocomplete="off">' +
            '<button type="button" class="btn sm" id="cmd-esc">Esc</button>' +
          '</div>' +
          '<div class="cmd-list" id="cmd-list"></div>' +
          '<div class="cmd-foot">' +
            '<span>Стрелки — выбор · Enter — открыть</span>' +
            '<span>Ctrl+K / Esc</span>' +
          '</div>' +
        '</div>';
      cmdOverlay.addEventListener('click', function (e) { if (e.target === cmdOverlay) closeCommandPalette(); });
      cmdOverlay.querySelector('#cmd-esc').onclick = closeCommandPalette;
      document.body.appendChild(cmdOverlay);
    }

    const input = cmdOverlay.querySelector('#cmd-input');
    const listEl = cmdOverlay.querySelector('#cmd-list');
    let entries = [];
    let activeIdx = 0;

    function buildEntries(query) {
      const q = (query || '').trim().toLowerCase();
      const out = [];

      const items = D.visibleItems().filter(function (it) {
        if (!q) return true;
        return (it.code + ' ' + it.title + ' ' + it.author).toLowerCase().indexOf(q) !== -1;
      }).slice(0, q ? 8 : 5);
      items.forEach(function (it) {
        out.push({
          group: 'Работы в реестре',
          icon: 'file',
          title: it.title,
          meta: '№ ' + it.code,
          run: function () { openDossier(it.id); }
        });
      });

      const groups = D.getGroups();
      groups.forEach(function (g) {
        if (!q || g.name.toLowerCase().indexOf(q) !== -1 || g.short.toLowerCase().indexOf(q) !== -1) {
          out.push({
            group: 'Разделы',
            icon: g.icon || 'folder',
            title: g.name,
            meta: D.countGroup(g.id) + ' шт.',
            run: function () { goCatalog(g.id, 'all', true); }
          });
        }
      });

      const user = D.getCurrentUser();
      const prefs = D.getPrefs();
      const actions = [
        { title: 'Все записи (главная)', icon: 'folder', meta: 'Каталог', run: function () { goCatalog('all', 'all', false); } },
        { title: 'Правила подачи', icon: 'book', meta: 'Раздел', run: function () { goWorkspace('rules'); } },
        { title: 'Подать работу', icon: 'plus', meta: 'Форма', run: function () { if (!D.getCurrentUser()) openAuth('login'); else openForm(); } },
        { title: 'Настройки интерфейса', icon: 'settings', meta: 'Диалог', run: function () { openSettings(); } },
        { title: prefs.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему', icon: prefs.theme === 'dark' ? 'sun' : 'moon', meta: 'Тема', run: function () { D.setPref('theme', prefs.theme === 'dark' ? 'light' : 'dark'); } },
        { title: prefs.reducedMotion ? 'Включить анимации' : 'Упрощённый режим (без анимаций)', icon: 'layers', meta: 'Режим', run: function () { D.setPref('reducedMotion', !prefs.reducedMotion); toast(D.getPrefs().reducedMotion ? 'Упрощённый режим включён' : 'Анимации включены'); } }
      ];
      if (D.isModerator()) actions.push({ title: 'Кабинет модератора', icon: 'bell', meta: 'Кабинет', run: function () { goWorkspace('moderator', 'notifs'); } });
      if (D.isAdmin()) actions.push({ title: 'Панель администратора', icon: 'shield', meta: 'Кабинет', run: function () { goWorkspace('admin', 'groups'); } });
      if (user) {
        actions.push({ title: 'Мои работы', icon: 'user', meta: 'Кабинет', run: function () { goWorkspace('my'); } });
        actions.push({ title: 'Выйти из аккаунта', icon: 'logOut', meta: user.name, run: function () { ui.workspace = 'catalog'; D.logout(); toast('Вы вышли из аккаунта'); } });
      } else {
        actions.push({ title: 'Войти в аккаунт', icon: 'logIn', meta: 'Авторизация', run: function () { openAuth('login'); } });
      }

      actions.forEach(function (a) {
        if (!q || a.title.toLowerCase().indexOf(q) !== -1 || a.meta.toLowerCase().indexOf(q) !== -1) {
          out.push(Object.assign({ group: 'Действия' }, a));
        }
      });
      return out;
    }

    function paint() {
      entries = buildEntries(input.value);
      if (activeIdx >= entries.length) activeIdx = Math.max(0, entries.length - 1);
      if (!entries.length) {
        listEl.innerHTML = '<div class="cmd-empty">Ничего не найдено по запросу «' + D.escapeHtml(input.value) + '»</div>';
        return;
      }
      let lastGroup = '';
      listEl.innerHTML = entries.map(function (item, idx) {
        const hdr = item.group !== lastGroup
          ? '<div class="cmd-group-lbl">' + D.escapeHtml(item.group) + '</div>'
          : '';
        lastGroup = item.group;
        return hdr +
          '<button type="button" class="cmd-item' + (idx === activeIdx ? ' active' : '') + '" data-cmd-idx="' + idx + '">' +
            '<span class="cmd-item-left">' + V.icon(item.icon, 14) + '<span class="cmd-item-title">' + D.escapeHtml(item.title) + '</span></span>' +
            '<span class="cmd-item-meta">' + D.escapeHtml(item.meta) + '</span>' +
          '</button>';
      }).join('');
      listEl.querySelectorAll('[data-cmd-idx]').forEach(function (b) {
        b.onclick = function () {
          const i = Number(b.getAttribute('data-cmd-idx'));
          const target = entries[i];
          closeCommandPalette();
          if (target) target.run();
        };
      });
      const activeEl = listEl.querySelector('.cmd-item.active');
      if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: 'nearest' });
    }

    input.value = '';
    activeIdx = 0;
    input.oninput = function () { activeIdx = 0; paint(); };
    input.onkeydown = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeCommandPalette(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (entries.length) { activeIdx = (activeIdx + 1) % entries.length; paint(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (entries.length) { activeIdx = (activeIdx - 1 + entries.length) % entries.length; paint(); } }
      else if (e.key === 'Enter' && entries[activeIdx]) {
        e.preventDefault();
        const target = entries[activeIdx];
        closeCommandPalette();
        target.run();
      }
    };
    cmdOverlay.classList.add('open');
    paint();
    setTimeout(function () { input.focus(); }, 20);
  }

  function render() {
    applyRootAttrs();
    if (ui.workspace === 'admin' && !D.isAdmin()) ui.workspace = 'catalog';
    if (ui.workspace === 'moderator' && !D.isModerator()) ui.workspace = 'catalog';
    if (ui.workspace === 'my' && !D.getCurrentUser()) ui.workspace = 'catalog';
    renderChrome();
    const main = document.getElementById('main-content');
    if (ui.workspace === 'rules') renderRulesWorkspace(main);
    else if (ui.workspace === 'my') renderMyWorkspace(main);
    else if (ui.workspace === 'moderator') renderModeratorWorkspace(main);
    else if (ui.workspace === 'admin') renderAdminWorkspace(main);
    else renderCatalogWorkspace(main);
    updateTabIndicators(main);
  }

  function handleHashRoute() {
    const h = location.hash || '';
    if (h === '#admin') {
      if (!D.isAdmin()) {
        toast('Для доступа к админке требуется авторизация администратора');
        if (window.history && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
        openAuth('login');
      } else {
        goWorkspace('admin', 'groups');
      }
      return;
    }
    if (h === '#moderator') {
      if (!D.isModerator()) {
        toast('Для доступа к модерации требуется вход');
        if (window.history && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
        openAuth('login');
      } else {
        goWorkspace('moderator', 'notifs');
      }
      return;
    }
    if (h === '#my') {
      if (!D.getCurrentUser()) {
        if (window.history && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
        openAuth('login');
      } else {
        goWorkspace('my');
      }
      return;
    }
    if (h.indexOf('#item=') === 0) {
      const code = decodeURIComponent(h.slice(6));
      const found = D.getItems().find(function (x) { return x.code === code || x.id === code; });
      if (found) openDossier(found.id, true);
    }
  }

  function init() {
    document.getElementById('ic-all').innerHTML = V.icon('folder', 14);
    const icRules = document.getElementById('ic-rules');
    if (icRules) icRules.innerHTML = V.icon('book', 14);
    document.getElementById('ic-my').innerHTML = V.icon('user', 14);
    document.getElementById('ic-mod').innerHTML = V.icon('bell', 14);
    document.getElementById('ic-admin').innerHTML = V.icon('shield', 14);
    document.getElementById('ic-settings').innerHTML = V.icon('settings', 14);
    document.getElementById('btn-collapse-rail').innerHTML = V.icon('panelLeftClose', 16);
    document.getElementById('btn-expand-rail').innerHTML = V.icon('panelLeftOpen', 16);
    document.getElementById('btn-menu').innerHTML = V.icon('menu', 18);
    const btnCmdMob = document.getElementById('btn-cmd-mobile');
    if (btnCmdMob) {
      btnCmdMob.innerHTML = V.icon('search', 16);
      btnCmdMob.onclick = function () { openCommandPalette(); };
    }
    document.getElementById('btn-settings-mobile').innerHTML = V.icon('settings', 16);

    let scrollTopBtn = document.getElementById('btn-scroll-top');
    if (!scrollTopBtn) {
      scrollTopBtn = document.createElement('button');
      scrollTopBtn.type = 'button';
      scrollTopBtn.id = 'btn-scroll-top';
      scrollTopBtn.className = 'scroll-top-btn';
      scrollTopBtn.setAttribute('aria-label', 'Наверх');
      scrollTopBtn.innerHTML = V.icon('arrowUp', 16);
      scrollTopBtn.onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
      document.body.appendChild(scrollTopBtn);
    }

    document.getElementById('brand-home').onclick = function (e) { e.preventDefault(); goCatalog('all', 'all', false); };
    document.getElementById('nav-root').onclick = function () { goCatalog('all', 'all', false); };
    const navRules = document.getElementById('nav-rules');
    if (navRules) navRules.onclick = function () { goWorkspace('rules'); };
    const footRules = document.getElementById('footer-rules-btn');
    if (footRules) footRules.onclick = function () { goWorkspace('rules'); };
    document.getElementById('nav-my').onclick = function () { goWorkspace('my'); };
    document.getElementById('nav-mod').onclick = function () { goWorkspace('moderator', 'notifs'); };
    document.getElementById('nav-admin').onclick = function () { goWorkspace('admin', 'groups'); };
    document.getElementById('btn-settings-rail').onclick = function () { openSettings(); };
    document.getElementById('btn-settings-mobile').onclick = function () { openSettings(); };
    document.getElementById('btn-theme-quick').onclick = function () {
      D.setPref('theme', D.getPrefs().theme === 'dark' ? 'light' : 'dark');
    };
    document.getElementById('btn-collapse-rail').onclick = function () { D.setPref('sidebarCollapsed', true); };
    document.getElementById('btn-expand-rail').onclick = function () { D.setPref('sidebarCollapsed', false); };
    document.getElementById('btn-menu').onclick = function () {
      const open = document.getElementById('rail').classList.toggle('open');
      const bd = document.getElementById('rail-backdrop');
      if (bd) bd.classList.toggle('open', open);
    };
    const bd = document.getElementById('rail-backdrop');
    if (bd) bd.onclick = closeMobileRail;

    window.addEventListener('hashchange', handleHashRoute);
    window.addEventListener('resize', function () {
      if (window.innerWidth > 980) closeMobileRail();
      updateTabIndicators(document);
    });
    window.addEventListener('scroll', function () {
      const tb = document.querySelector('.topbar');
      if (tb) tb.classList.toggle('is-scrolled', window.scrollY > 120);
      const st = document.getElementById('btn-scroll-top');
      if (st) st.classList.toggle('show', window.scrollY > 480);
    }, { passive: true });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (cmdOverlay && cmdOverlay.classList.contains('open')) closeCommandPalette();
        else openCommandPalette();
        return;
      }
      if (e.key === 'Escape' && cmdOverlay && cmdOverlay.classList.contains('open')) {
        e.preventDefault();
        closeCommandPalette();
        return;
      }
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
      if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
        if (!overlay || !overlay.classList.contains('open')) {
          e.preventDefault();
          openCommandPalette();
        }
      }
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-consent-open]')) openConsentSheet();
    });
    D.onChange(render);
    render();
    if (window.ArchiveApi) {
      window.ArchiveApi.detect().then(function (m) {
        if (m === 'api') syncApiBootstrap().then(handleHashRoute);
      });
    }
    handleHashRoute();
  }

  init();
})();
