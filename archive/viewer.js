(function () {
  let pdfJsPromise = null;

  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfJsPromise) return pdfJsPromise;
    pdfJsPromise = new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s.async = true;
      s.onload = function () {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          resolve(window.pdfjsLib);
        } else {
          reject(new Error('pdfjsLib missing'));
        }
      };
      s.onerror = function () { reject(new Error('PDF.js failed to load')); };
      document.head.appendChild(s);
    });
    return pdfJsPromise;
  }

  async function renderPdfToImages(pdfUrl, onProgress) {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument(pdfUrl).promise;
    const urls = [];
    for (let i = 1; i <= doc.numPages; i++) {
      if (onProgress) onProgress(i, doc.numPages);
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: viewport }).promise;
      urls.push(canvas.toDataURL('image/png'));
    }
    return urls;
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function mount(container, opts) {
    const V = window.ArchiveVisuals;
    const D = window.ArchiveData;
    let pages = (opts.pages || []).slice();
    let idx = 0;
    let zoom = 1;
    let mode = 'slide'; // 'slide' | 'feed'
    let wheelLock = false;
    let touchStartX = null;
    const preloaded = {};

    function preloadAdjacent(center) {
      [center - 1, center + 1].forEach(function (n) {
        if (n >= 0 && n < pages.length && pages[n] && !preloaded[n]) {
          const im = new Image();
          im.src = pages[n];
          preloaded[n] = true;
        }
      });
    }

    container.innerHTML =
      '<div class="cv-wrap" id="cv-wrap">' +
        '<div class="cv-top">' +
          '<span class="cv-file">' + D.escapeHtml(opts.fileName || 'Документ') + '</span>' +
          '<div class="cv-top-right">' +
            '<div class="view-switch" role="group" aria-label="Режим просмотра">' +
              '<button type="button" class="view-opt active" data-cmode="slide">Слайды</button>' +
              '<button type="button" class="view-opt" data-cmode="feed">Лента</button>' +
            '</div>' +
            (opts.originalUrl
              ? '<a class="btn sm" href="' + D.escapeHtml(opts.originalUrl) + '" target="_blank" rel="noopener">Оригинал</a>'
              : '') +
          '</div>' +
        '</div>' +
        '<div class="cv-stage-outer">' +
          '<div class="cv-stage" id="cv-stage" tabindex="0">' +
            '<div class="cv-loading">Подготовка страниц...</div>' +
          '</div>' +
          '<div class="cv-progress-rail" aria-hidden="true"><div class="cv-progress-fill" id="cv-progress"></div></div>' +
        '</div>' +
        '<div class="cv-bar">' +
          '<div class="cv-bar-group">' +
            '<button type="button" class="btn-icon sm-icon" id="cv-prev" aria-label="Предыдущий слайд">' + V.icon('chevronRight', 14) + '</button>' +
            '<span class="cv-counter mono" id="cv-counter">— / —</span>' +
            '<button type="button" class="btn-icon sm-icon" id="cv-next" aria-label="Следующий слайд">' + V.icon('chevronRight', 14) + '</button>' +
          '</div>' +
          '<span class="cv-hint hide-sm">Листайте колёсиком мыши или стрелками ← →</span>' +
          '<div class="cv-bar-group">' +
            '<button type="button" class="btn sm" id="cv-zout">−</button>' +
            '<span class="mono cv-zoom" id="cv-zoom">100%</span>' +
            '<button type="button" class="btn sm" id="cv-zin">+</button>' +
            '<button type="button" class="btn sm" id="cv-fs">Во весь экран</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    const wrap = container.querySelector('#cv-wrap');
    const stage = container.querySelector('#cv-stage');
    const counter = container.querySelector('#cv-counter');
    const progressFill = container.querySelector('#cv-progress');
    const prevBtn = container.querySelector('#cv-prev');
    const nextBtn = container.querySelector('#cv-next');
    const zoomLbl = container.querySelector('#cv-zoom');

    // Flip left arrow visually
    prevBtn.querySelector('svg').style.transform = 'rotate(180deg)';

    function updateProgress(ratio) {
      if (!progressFill) return;
      const pct = Math.max(0, Math.min(1, ratio));
      progressFill.style.transform = 'scaleY(' + pct.toFixed(4) + ')';
    }

    function bumpCounter() {
      counter.classList.remove('is-bump');
      // Force reflow so rapid page flips restart the transition cleanly
      void counter.offsetWidth;
      counter.classList.add('is-bump');
    }

    function drawStage(withBump) {
      if (!pages.length) return;
      counter.textContent = pad2(idx + 1) + ' / ' + pad2(pages.length);
      if (withBump) bumpCounter();
      prevBtn.disabled = idx <= 0 || mode === 'feed';
      nextBtn.disabled = idx >= pages.length - 1 || mode === 'feed';
      zoomLbl.textContent = Math.round(zoom * 100) + '%';

      wrap.querySelectorAll('[data-cmode]').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-cmode') === mode);
      });

      if (mode === 'slide') {
        stage.classList.remove('is-feed');
        updateProgress(pages.length > 1 ? (idx + 1) / pages.length : 1);
        const imgCls = zoom > 1.01 ? 'cv-page-img is-zoomed' : 'cv-page-img is-fit';
        stage.innerHTML =
          '<div class="cv-slide-shell">' +
            '<img class="' + imgCls + '" src="' + pages[idx] + '" alt="Страница ' + (idx + 1) + '" style="width:' + Math.round(zoom * 100) + '%;">' +
            (pages.length > 1
              ? '<button type="button" class="cv-zone left" aria-label="Назад"></button>' +
                '<button type="button" class="cv-zone right" aria-label="Вперёд"></button>'
              : '') +
          '</div>' +
          (pages.length > 1
            ? '<div class="cv-dots">' +
                pages.map(function (_, i) {
                  return '<button type="button" class="cv-dot' + (i === idx ? ' active' : '') + '" data-goto="' + i + '" aria-label="Слайд ' + (i + 1) + '"></button>';
                }).join('') +
              '</div>'
            : '');
        const zL = stage.querySelector('.cv-zone.left');
        const zR = stage.querySelector('.cv-zone.right');
        if (zL) zL.onclick = function () { step(-1); };
        if (zR) zR.onclick = function () { step(1); };
        stage.querySelectorAll('[data-goto]').forEach(function (d) {
          d.onclick = function () {
            const next = Number(d.getAttribute('data-goto'));
            if (next !== idx) {
              idx = next;
              drawStage(true);
            }
          };
        });
        preloadAdjacent(idx);
      } else {
        stage.classList.add('is-feed');
        stage.innerHTML =
          '<div class="cv-feed">' +
            pages.map(function (src, i) {
              return (
                '<figure class="cv-feed-item">' +
                  '<img class="cv-page-img" src="' + src + '" alt="Страница ' + (i + 1) + '" style="width:' + Math.round(zoom * 100) + '%;">' +
                  '<figcaption class="mono">' + pad2(i + 1) + ' / ' + pad2(pages.length) + '</figcaption>' +
                '</figure>'
              );
            }).join('') +
          '</div>';
        const maxScroll = stage.scrollHeight - stage.clientHeight;
        updateProgress(maxScroll > 0 ? stage.scrollTop / maxScroll : 1);
      }
    }

    stage.addEventListener('scroll', function () {
      if (mode !== 'feed') return;
      const maxScroll = stage.scrollHeight - stage.clientHeight;
      updateProgress(maxScroll > 0 ? stage.scrollTop / maxScroll : 1);
    }, { passive: true });

    function step(delta) {
      if (mode !== 'slide' || !pages.length) return;
      const next = Math.max(0, Math.min(pages.length - 1, idx + delta));
      if (next !== idx) {
        idx = next;
        drawStage(true);
      }
    }

    prevBtn.onclick = function () { step(-1); };
    nextBtn.onclick = function () { step(1); };
    container.querySelector('#cv-zin').onclick = function () { zoom = Math.min(1.8, +(zoom + 0.15).toFixed(2)); drawStage(false); };
    container.querySelector('#cv-zout').onclick = function () { zoom = Math.max(0.6, +(zoom - 0.15).toFixed(2)); drawStage(false); };
    container.querySelector('#cv-fs').onclick = function () {
      if (document.fullscreenElement === wrap) {
        document.exitFullscreen().catch(function () {});
      } else if (wrap.requestFullscreen) {
        wrap.requestFullscreen().catch(function () { wrap.classList.toggle('is-expanded'); });
      } else {
        wrap.classList.toggle('is-expanded');
      }
    };
    wrap.querySelectorAll('[data-cmode]').forEach(function (b) {
      b.onclick = function () { mode = b.getAttribute('data-cmode'); drawStage(false); };
    });

    // Smooth mouse-wheel page turning in Slide mode
    stage.addEventListener('wheel', function (e) {
      if (mode !== 'slide' || pages.length <= 1 || zoom > 1.05) return;
      if (Math.abs(e.deltaY) < 12 && Math.abs(e.deltaX) < 12) return;
      e.preventDefault();
      if (wheelLock) return;
      wheelLock = true;
      const dir = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) > 0 ? 1 : -1;
      step(dir);
      setTimeout(function () { wheelLock = false; }, 220);
    }, { passive: false });

    // Keyboard navigation when modal is open
    function onKey(e) {
      if (!document.body.contains(wrap)) {
        document.removeEventListener('keydown', onKey);
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault(); step(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault(); step(-1);
      }
    }
    document.addEventListener('keydown', onKey);

    // Touch swipe for mobile
    stage.addEventListener('touchstart', function (e) {
      if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
    }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      if (touchStartX == null || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1);
    }, { passive: true });

    if (pages.length) {
      drawStage(false);
      return;
    }

    if (opts.pdfUrl) {
      renderPdfToImages(opts.pdfUrl, function (cur, total) {
        const ld = stage.querySelector('.cv-loading');
        if (ld) ld.textContent = 'Подготовка страниц: ' + cur + ' / ' + total;
      }).then(function (imgs) {
        pages = imgs;
        drawStage(false);
      }).catch(function () {
        // Offline/blocked CDN fallback: hide browser chrome cleanly via hash params
        const cleanUrl = opts.pdfUrl + '#toolbar=0&navpanes=0&scrollbar=0&view=FitH';
        stage.innerHTML =
          '<iframe class="viewer-frame" src="' + cleanUrl + '" title="PDF предпросмотр" style="border:none;"></iframe>';
        counter.textContent = 'PDF';
        updateProgress(1);
      });
    }
  }

  window.ArchiveViewer = { mount: mount };
})();
