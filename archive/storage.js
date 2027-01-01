(function () {
  const DB_NAME = 'archive_files_db_v1';
  const STORE = 'files';
  let dbPromise = null;
  const blobUrlCache = {};

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return (bytes || 0) + ' Б';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ';
    return (bytes / (1024 * 1024)).toFixed(2) + ' МБ';
  }

  function getExt(name) {
    const idx = String(name || '').lastIndexOf('.');
    return idx === -1 ? '' : name.slice(idx + 1).toLowerCase();
  }

  function putFile(fileObj) {
    const id = 'f-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const record = {
      id: id,
      name: fileObj.name || 'document',
      size: formatBytes(fileObj.size || 0),
      bytes: fileObj.size || 0,
      mime: fileObj.type || 'application/octet-stream',
      ext: getExt(fileObj.name),
      blob: fileObj,
      createdAt: new Date().toISOString().slice(0, 10)
    };
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(record);
        tx.oncomplete = function () {
          resolve({
            id: record.id,
            name: record.name,
            size: record.size,
            mime: record.mime,
            ext: record.ext,
            stored: 'idb'
          });
        };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function getRecord(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function getBlobUrl(id) {
    if (blobUrlCache[id]) return Promise.resolve(blobUrlCache[id]);
    return getRecord(id).then(function (rec) {
      if (!rec || !rec.blob) return null;
      const url = URL.createObjectURL(rec.blob);
      blobUrlCache[id] = url;
      return url;
    });
  }

  function removeFile(id) {
    if (!id) return Promise.resolve();
    if (blobUrlCache[id]) {
      URL.revokeObjectURL(blobUrlCache[id]);
      delete blobUrlCache[id];
    }
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }

  function removeFiles(ids) {
    const unique = Array.from(new Set((ids || []).filter(Boolean)));
    return Promise.all(unique.map(removeFile));
  }

  function clearAll() {
    Object.keys(blobUrlCache).forEach(function (k) {
      if (typeof blobUrlCache[k] === 'string' && blobUrlCache[k].indexOf('blob:') === 0) {
        URL.revokeObjectURL(blobUrlCache[k]);
      }
      delete blobUrlCache[k];
    });
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }

  // Wrap canvas JPEG image inside a valid single-page PDF so demo PDFs render crisp Russian text natively
  function buildPdfFromCanvas(canvas) {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const binStr = atob(dataUrl.split(',')[1]);
    const imgBytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) imgBytes[i] = binStr.charCodeAt(i);

    const enc = new TextEncoder();
    const w = 595; // A4 width pt
    const h = 842; // A4 height pt
    const contentStr = 'q ' + w + ' 0 0 ' + h + ' 0 0 cm /Im0 Do Q\n';
    const contentBytes = enc.encode(contentStr);

    const parts = [];
    const offsets = [0];
    let pos = 0;

    function push(data) {
      const b = typeof data === 'string' ? enc.encode(data) : data;
      parts.push(b);
      pos += b.length;
    }

    push('%PDF-1.4\n');
    offsets.push(pos);
    push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets.push(pos);
    push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    offsets.push(pos);
    push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im0 4 0 R >> >> /MediaBox [0 0 ' + w + ' ' + h + '] /Contents 5 0 R >>\nendobj\n');
    offsets.push(pos);
    push('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + canvas.width + ' /Height ' + canvas.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + imgBytes.length + ' >>\nstream\n');
    push(imgBytes);
    push('\nendstream\nendobj\n');
    offsets.push(pos);
    push('5 0 obj\n<< /Length ' + contentBytes.length + ' >>\nstream\n');
    push(contentBytes);
    push('endstream\nendobj\n');

    const xrefPos = pos;
    let xref = 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n';
    for (let i = 1; i < offsets.length; i++) {
      xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    }
    push(xref);
    push('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF');

    return new Blob(parts, { type: 'application/pdf' });
  }

  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let cur = '';
    words.forEach(function (word) {
      const test = cur ? cur + ' ' + word : word;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = word;
      } else {
        cur = test;
      }
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function createDemoPdfUrl(item, groupName, subName) {
    const key = 'demo-pdf-' + item.id;
    if (blobUrlCache[key]) return blobUrlCache[key];
    const c = document.createElement('canvas');
    c.width = 1190;
    c.height = 1684;
    const ctx = c.getContext('2d');

    // Porcelain page background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle hairline border frame
    ctx.strokeStyle = '#E3E1DA';
    ctx.lineWidth = 2;
    ctx.strokeRect(72, 72, c.width - 144, c.height - 144);

    // Top metadata band
    ctx.fillStyle = '#8A6842';
    ctx.font = '600 20px "IBM Plex Mono", monospace';
    ctx.fillText('АРХИВ · № ' + (item.code || '—'), 120, 148);
    ctx.fillStyle = '#83817A';
    ctx.textAlign = 'right';
    ctx.fillText((item.year || '') + ' · ДЕМО-ПРЕЗЕНТАЦИЯ PDF', c.width - 120, 148);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#141413';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(120, 174);
    ctx.lineTo(c.width - 120, 174);
    ctx.stroke();

    // Title
    ctx.fillStyle = '#141413';
    ctx.font = '600 54px Georgia, serif';
    let y = 264;
    wrapLines(ctx, item.title, c.width - 240).slice(0, 4).forEach(function (ln) {
      ctx.fillText(ln, 120, y);
      y += 68;
    });

    // Taxonomy subtitle
    ctx.fillStyle = '#8A6842';
    ctx.font = '500 24px sans-serif';
    ctx.fillText((groupName || '') + '  /  ' + (subName || ''), 120, y + 18);
    y += 72;

    // Abstract schematic plate inside PDF
    ctx.fillStyle = '#F6F5F2';
    ctx.fillRect(120, y, c.width - 240, 320);
    ctx.strokeStyle = '#E3E1DA';
    ctx.lineWidth = 2;
    ctx.strokeRect(120, y, c.width - 240, 320);
    ctx.strokeStyle = '#2A2A27';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(210, y + 70, 220, 180);
    ctx.beginPath();
    ctx.arc(320, y + 160, 62, 0, Math.PI * 2);
    ctx.moveTo(430, y + 160);
    ctx.lineTo(960, y + 160);
    ctx.moveTo(560, y + 160);
    ctx.lineTo(640, y + 90);
    ctx.lineTo(720, y + 230);
    ctx.lineTo(800, y + 90);
    ctx.lineTo(880, y + 160);
    ctx.stroke();
    ctx.fillStyle = '#8A6842';
    ctx.beginPath();
    ctx.arc(320, y + 160, 10, 0, Math.PI * 2);
    ctx.fill();
    y += 388;

    // Metadata grid
    ctx.strokeStyle = '#E3E1DA';
    ctx.beginPath();
    ctx.moveTo(120, y);
    ctx.lineTo(c.width - 120, y);
    ctx.stroke();
    y += 42;
    ctx.font = '600 18px monospace';
    ctx.fillStyle = '#83817A';
    ctx.fillText('АВТОР(Ы)', 120, y);
    ctx.fillText('РУКОВОДИТЕЛЬ', 620, y);
    y += 34;
    ctx.font = '500 24px sans-serif';
    ctx.fillStyle = '#141413';
    ctx.fillText(item.author || '—', 120, y);
    ctx.fillText(item.mentor || '—', 620, y);
    y += 56;

    // Description
    ctx.font = '600 18px monospace';
    ctx.fillStyle = '#83817A';
    ctx.fillText('ОПИСАНИЕ И ОСНОВНЫЕ ПОЛОЖЕНИЯ', 120, y);
    y += 42;
    ctx.font = '400 26px sans-serif';
    ctx.fillStyle = '#2F2F2B';
    wrapLines(ctx, item.description || item.summary || '', c.width - 240).slice(0, 8).forEach(function (ln) {
      ctx.fillText(ln, 120, y);
      y += 40;
    });

    // Footer
    ctx.strokeStyle = '#E3E1DA';
    ctx.beginPath();
    ctx.moveTo(120, c.height - 156);
    ctx.lineTo(c.width - 120, c.height - 156);
    ctx.stroke();
    ctx.font = '500 18px monospace';
    ctx.fillStyle = '#83817A';
    ctx.fillText('Встроенный предпросмотр PDF · В рабочей версии отображается загруженный оригинал', 120, c.height - 114);

    const blob = buildPdfFromCanvas(c);
    const url = URL.createObjectURL(blob);
    blobUrlCache[key] = url;
    return url;
  }

  // Zero-dependency offline ZIP reader (uses native DecompressionStream for deflated DOCX/PPTX XML)
  async function unzipXmlEntries(arrayBuffer, filterFn) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    const dec = new TextDecoder('utf-8');
    // Find End of Central Directory signature (0x06054b50)
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd === -1) return {};
    const cdOffset = view.getUint32(eocd + 16, true);
    const totalEntries = view.getUint16(eocd + 10, true);
    const out = {};
    let ptr = cdOffset;

    for (let i = 0; i < totalEntries; i++) {
      if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) break;
      const method = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localOffset = view.getUint32(ptr + 42, true);
      const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      if (!filterFn(name)) continue;
      if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) continue;
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + lNameLen + lExtraLen;
      const slice = bytes.subarray(start, start + compSize);

      if (method === 0) {
        out[name] = dec.decode(slice);
      } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(slice);
        writer.close();
        const resp = new Response(ds.readable);
        out[name] = await resp.text();
      }
    }
    return out;
  }

  function decodeXmlEntities(s) {
    return String(s || '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
  }

  async function extractDocxParagraphs(id) {
    const rec = await getRecord(id);
    if (!rec || !rec.blob) return null;
    const buf = await rec.blob.arrayBuffer();
    const entries = await unzipXmlEntries(buf, function (n) { return n === 'word/document.xml'; });
    const xml = entries['word/document.xml'];
    if (!xml) return [];
    const paras = [];
    const pMatches = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [];
    pMatches.forEach(function (pXml) {
      const isHeading = /<w:pStyle[^>]*w:val="Heading|Title/i.test(pXml);
      const texts = pXml.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
      const line = texts.map(function (t) {
        return decodeXmlEntities(t.replace(/<[^>]+>/g, ''));
      }).join('').trim();
      if (line) paras.push({ type: isHeading ? 'heading' : 'p', text: line });
    });
    return paras;
  }

  async function extractPptxSlides(id) {
    const rec = await getRecord(id);
    if (!rec || !rec.blob) return null;
    const buf = await rec.blob.arrayBuffer();
    const entries = await unzipXmlEntries(buf, function (n) {
      return /^ppt\/slides\/slide\d+\.xml$/.test(n);
    });
    const keys = Object.keys(entries).sort(function (a, b) {
      const na = Number((a.match(/\d+/) || [0])[0]);
      const nb = Number((b.match(/\d+/) || [0])[0]);
      return na - nb;
    });
    return keys.map(function (k, idx) {
      const xml = entries[k];
      const matches = xml.match(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g) || [];
      const lines = matches.map(function (t) {
        return decodeXmlEntities(t.replace(/<[^>]+>/g, '')).trim();
      }).filter(Boolean);
      return { num: idx + 1, lines: lines };
    });
  }

  // Safely parse VK Video / RuTube / YouTube URLs into embed URLs
  function parseVideoEmbed(url) {
    const raw = String(url || '').trim();
    if (!raw) return null;
    let m;
    // VK Video: https://vk.com/video-123_456 or https://vkvideo.ru/video-123_456
    m = raw.match(/(?:vk\.com|vkvideo\.ru)\/video(-?\d+)_(\d+)/i);
    if (m) {
      return {
        provider: 'VK Видео',
        embedUrl: 'https://vk.com/video_ext.php?oid=' + m[1] + '&id=' + m[2] + '&hd=2',
        originalUrl: raw
      };
    }
    // Already vk video_ext.php
    m = raw.match(/vk\.com\/video_ext\.php\?oid=(-?\d+)&id=(\d+)/i);
    if (m) {
      return {
        provider: 'VK Видео',
        embedUrl: 'https://vk.com/video_ext.php?oid=' + m[1] + '&id=' + m[2] + '&hd=2',
        originalUrl: raw
      };
    }
    // RuTube: https://rutube.ru/video/HASH/
    m = raw.match(/rutube\.ru\/video\/([a-z0-9]+)/i);
    if (m) {
      return {
        provider: 'RuTube',
        embedUrl: 'https://rutube.ru/play/embed/' + m[1],
        originalUrl: raw
      };
    }
    // YouTube
    m = raw.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (m) {
      return {
        provider: 'YouTube',
        embedUrl: 'https://www.youtube.com/embed/' + m[1],
        originalUrl: raw
      };
    }
    return { provider: 'Видеоссылка', embedUrl: null, originalUrl: raw };
  }

  function drawSlideFrame(ctx, w, h, item, slideNum, totalSlides) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E3E1DA';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, w - 96, h - 96);

    ctx.fillStyle = '#8A6842';
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.fillText('АРХИВ · № ' + (item.code || '—'), 92, 108);
    ctx.fillStyle = '#83817A';
    ctx.textAlign = 'right';
    ctx.fillText(String(slideNum).padStart(2, '0') + ' / ' + String(totalSlides).padStart(2, '0'), w - 92, 108);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#141413';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(92, 128);
    ctx.lineTo(w - 92, 128);
    ctx.stroke();

    ctx.fillStyle = '#83817A';
    ctx.font = '500 16px "IBM Plex Mono", monospace';
    ctx.fillText(item.author || '', 92, h - 78);
    ctx.textAlign = 'right';
    ctx.fillText(item.year || '', w - 92, h - 78);
    ctx.textAlign = 'left';
  }

  function createDemoSlideUrls(item, groupName, subName) {
    const cacheKey = 'demo-slides-' + item.id;
    if (blobUrlCache[cacheKey]) return blobUrlCache[cacheKey];
    const w = 1600;
    const h = 900;
    const total = 4;
    const urls = [];

    function make() {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      return [c, c.getContext('2d')];
    }

    // Slide 1: Cover
    (function () {
      const pair = make(); const c = pair[0]; const ctx = pair[1];
      drawSlideFrame(ctx, w, h, item, 1, total);
      ctx.fillStyle = '#8A6842';
      ctx.font = '600 22px "IBM Plex Mono", monospace';
      ctx.fillText((groupName || '').toUpperCase() + '  /  ' + (subName || '').toUpperCase(), 92, 232);
      ctx.fillStyle = '#141413';
      ctx.font = '600 66px Georgia, serif';
      let y = 328;
      wrapLines(ctx, item.title, w - 260).slice(0, 3).forEach(function (ln) {
        ctx.fillText(ln, 92, y); y += 82;
      });
      ctx.fillStyle = '#4F4F4A';
      ctx.font = '400 28px sans-serif';
      wrapLines(ctx, item.summary || '', w - 340).slice(0, 3).forEach(function (ln) {
        ctx.fillText(ln, 92, y + 26); y += 42;
      });
      ctx.fillStyle = '#141413';
      ctx.fillRect(92, h - 190, 96, 3);
      ctx.font = '500 22px sans-serif';
      ctx.fillText('Руководитель: ' + (item.mentor || '—') + '   ·   Формат: ' + (item.nomination || '—'), 92, h - 146);
      urls.push(c.toDataURL('image/png'));
    })();

    // Slide 2: Overview & Schema
    (function () {
      const pair = make(); const c = pair[0]; const ctx = pair[1];
      drawSlideFrame(ctx, w, h, item, 2, total);
      ctx.fillStyle = '#8A6842';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.fillText('01 · КОНЦЕПЦИЯ И СХЕМА', 92, 198);
      ctx.fillStyle = '#141413';
      ctx.font = '600 40px Georgia, serif';
      ctx.fillText('Описание и архитектура', 92, 256);

      // Clean architectural schematic box on right
      ctx.fillStyle = '#F6F5F2';
      ctx.fillRect(880, 220, 628, 480);
      ctx.strokeStyle = '#E3E1DA';
      ctx.lineWidth = 2;
      ctx.strokeRect(880, 220, 628, 480);
      ctx.strokeStyle = '#2A2A27';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(960, 340, 170, 170);
      ctx.beginPath();
      ctx.arc(1045, 425, 56, 0, Math.PI * 2);
      ctx.moveTo(1130, 425); ctx.lineTo(1430, 425);
      ctx.moveTo(1195, 425); ctx.lineTo(1245, 340); ctx.lineTo(1300, 510); ctx.lineTo(1355, 340); ctx.lineTo(1405, 425);
      ctx.stroke();
      ctx.fillStyle = '#8A6842';
      ctx.beginPath(); ctx.arc(1045, 425, 9, 0, Math.PI * 2); ctx.fill();
      ctx.font = '500 15px monospace';
      ctx.fillStyle = '#83817A';
      ctx.fillText('СТРУКТУРНАЯ СХЕМА · ' + (item.code || ''), 920, 668);

      ctx.fillStyle = '#2F2F2B';
      ctx.font = '400 28px sans-serif';
      let y = 336;
      wrapLines(ctx, item.description || item.summary || '', 720).slice(0, 8).forEach(function (ln) {
        ctx.fillText(ln, 92, y); y += 44;
      });
      urls.push(c.toDataURL('image/png'));
    })();

    // Slide 3: Key Details & Tags
    (function () {
      const pair = make(); const c = pair[0]; const ctx = pair[1];
      drawSlideFrame(ctx, w, h, item, 3, total);
      ctx.fillStyle = '#8A6842';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.fillText('02 · ПАРАМЕТРЫ РАБОТЫ', 92, 198);
      ctx.fillStyle = '#141413';
      ctx.font = '600 44px Georgia, serif';
      ctx.fillText('Ключевые характеристики', 92, 256);

      const cards = [
        ['АВТОР(Ы)', item.author || '—'],
        ['ПОДРАЗДЕЛЕНИЕ', item.unit || 'Не указано'],
        ['РУКОВОДИТЕЛЬ', item.mentor || 'Не указан'],
        ['ОБНОВЛЕНО', item.updatedAt || '—']
      ];
      cards.forEach(function (pairInfo, i) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = 92 + col * 726;
        const y = 326 + row * 176;
        ctx.fillStyle = '#F7F7F5';
        ctx.fillRect(x, y, 688, 144);
        ctx.strokeStyle = '#E3E1DA';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 688, 144);
        ctx.fillStyle = '#83817A';
        ctx.font = '600 16px "IBM Plex Mono", monospace';
        ctx.fillText(pairInfo[0], x + 32, y + 48);
        ctx.fillStyle = '#141413';
        ctx.font = '500 28px sans-serif';
        ctx.fillText(pairInfo[1], x + 32, y + 98);
      });

      if (item.tags && item.tags.length) {
        ctx.fillStyle = '#8A6842';
        ctx.font = '500 20px "IBM Plex Mono", monospace';
        ctx.fillText('КЛЮЧЕВЫЕ ТЕГИ:  ' + item.tags.join('  ·  '), 92, 738);
      }
      urls.push(c.toDataURL('image/png'));
    })();

    // Slide 4: Summary & Evaluation
    (function () {
      const pair = make(); const c = pair[0]; const ctx = pair[1];
      drawSlideFrame(ctx, w, h, item, 4, total);
      ctx.fillStyle = '#8A6842';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.fillText('03 · ИТОГ И ОЦЕНКА', 92, 198);
      ctx.fillStyle = '#141413';
      ctx.font = '600 44px Georgia, serif';
      ctx.fillText('Заключение по материалу', 92, 256);

      if (item.score != null) {
        ctx.fillStyle = '#141413';
        ctx.font = '600 112px "IBM Plex Mono", monospace';
        ctx.fillText(String(item.score), 92, 430);
        ctx.fillStyle = '#8A6842';
        ctx.font = '500 32px "IBM Plex Mono", monospace';
        ctx.fillText('/ 100 баллов', 290, 418);
      }

      ctx.strokeStyle = '#E3E1DA';
      ctx.beginPath(); ctx.moveTo(92, 480); ctx.lineTo(w - 92, 480); ctx.stroke();

      ctx.fillStyle = '#2F2F2B';
      ctx.font = '400 30px sans-serif';
      let y = 548;
      wrapLines(ctx, item.reviewNote || item.summary || 'Материал проверен и включён в каталог архива.', w - 220).slice(0, 4).forEach(function (ln) {
        ctx.fillText(ln, 92, y); y += 46;
      });
      urls.push(c.toDataURL('image/png'));
    })();

    blobUrlCache[cacheKey] = urls;
    return urls;
  }

  window.ArchiveStore = {
    formatBytes: formatBytes,
    getExt: getExt,
    putFile: putFile,
    getRecord: getRecord,
    getBlobUrl: getBlobUrl,
    removeFile: removeFile,
    removeFiles: removeFiles,
    clearAll: clearAll,
    createDemoPdfUrl: createDemoPdfUrl,
    createDemoSlideUrls: createDemoSlideUrls,
    extractDocxParagraphs: extractDocxParagraphs,
    extractPptxSlides: extractPptxSlides,
    parseVideoEmbed: parseVideoEmbed
  };
})();
