'use strict';
/* File Nanban by CodeQor — shared browser helpers.
   All file processing happens on the device. Nothing here uploads files. */
window.FN = (() => {
  const state = {
    lang: localStorage.getItem('fn-lang') || 'en',
    theme: localStorage.getItem('fn-theme') || 'light',
    user: null,
  };
  const t = (en, ta) => (state.lang === 'ta' && ta ? ta : en);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { el.hidden = true; }, 3400);
  }
  function fmtSize(bytes) {
    if (bytes == null || isNaN(bytes)) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }
  function baseName(name) { return String(name || 'file').replace(/\.[^.]+$/, '') || 'file'; }
  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function downloadText(text, filename, type = 'text/plain;charset=utf-8') {
    download(new Blob([text], { type }), filename);
  }

  /* ---------- lazy library loading (served locally, no CDN) ---------- */
  const libPromises = {};
  const LIBS = {
    pdflib: ['vendor/pdf-lib.min.js'],
    pdfjs: ['vendor/pdf.min.js'],
    pptx: ['vendor/pptxgen.bundle.js'],
    jszip: ['vendor/jszip.min.js'],
    mammoth: ['vendor/mammoth.browser.min.js'],
    xlsx: ['vendor/xlsx.full.min.js'],
    tesseract: ['vendor/tesseract.min.js'],
  };
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.onload = resolve;
      s.onerror = () => reject(new Error(`Could not load ${src}`));
      document.head.appendChild(s);
    });
  }
  async function loadLib(name) {
    if (!libPromises[name]) {
      libPromises[name] = (async () => {
        for (const src of LIBS[name]) await loadScript(src);
        if (name === 'pdfjs' && window.pdfjsLib && /^https?:$/.test(location.protocol)) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
        }
      })();
    }
    await libPromises[name];
  }

  /* ---------- API ---------- */
  async function api(path, options = {}) {
    // Free server sleeps when idle: if a request takes long, say the
    // server is waking up (first time can take 30-60 seconds).
    const wakeTimers = [setTimeout(() => toast(t(
      'Server wake aagudhu — konjam wait pannunga. First time 30-60 seconds aagalam.',
      'சேவையகம் விழித்தெழுகிறது — சிறிது காத்திருக்கவும். முதல் முறை 30-60 வினாடிகள் ஆகலாம்.')), 4000),
      setTimeout(() => toast(t(
        'Innum server wake aagudhu… page-a close pannadhinga, wait pannunga.',
        'இன்னும் சேவையகம் விழித்தெழுகிறது… பக்கத்தை மூடாதீர்கள், காத்திருக்கவும்.')), 20000)];
    let res;
    try {
      res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      ...options,
        body: options.body != null ? JSON.stringify(options.body) : undefined,
      });
    } finally {
      wakeTimers.forEach(clearTimeout);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.');
    return data;
  }
  function logHistory(tool, action, detail = '') {
    if (!state.user) return;
    api('/api/history', { method: 'POST', body: { tool, action, detail } }).catch(() => {});
  }
  async function saveProject(kind, title, data) {
    if (!state.user) {
      toast(t('Log in to save projects to your account. The tool still works without login.',
        'திட்டங்களைச் சேமிக்க உள்நுழையவும். உள்நுழையாமலும் கருவி வேலை செய்யும்.'));
      location.hash = '#/login';
      return null;
    }
    const res = await api('/api/projects', { method: 'POST', body: { kind, title, data } });
    toast(t('Project saved to your account.', 'திட்டம் உங்கள் கணக்கில் சேமிக்கப்பட்டது.'));
    return res.project;
  }

  /* ---------- images / canvas ---------- */
  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not read that image.'));
      img.src = src;
    });
  }
  async function fileToImage(file) { return loadImage(await fileToDataURL(file)); }
  function canvasBlob(canvas, type = 'image/png', quality = 0.92) {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  }
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  // BMP encoder (canvas has no BMP export) — 24-bit uncompressed.
  function canvasToBmpBlob(canvas) {
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, w, h).data;
    const rowSize = Math.floor((24 * w + 31) / 32) * 4;
    const pixelSize = rowSize * h;
    const buf = new ArrayBuffer(54 + pixelSize);
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    u8[0] = 0x42; u8[1] = 0x4d;
    dv.setUint32(2, 54 + pixelSize, true);
    dv.setUint32(10, 54, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, w, true);
    dv.setInt32(22, h, true);
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 24, true);
    dv.setUint32(34, pixelSize, true);
    for (let y = 0; y < h; y++) {
      const srcY = h - 1 - y;
      let p = 54 + y * rowSize;
      for (let x = 0; x < w; x++) {
        const i = (srcY * w + x) * 4;
        u8[p++] = data[i + 2]; u8[p++] = data[i + 1]; u8[p++] = data[i];
      }
    }
    return new Blob([buf], { type: 'image/bmp' });
  }
  async function convertImageBlob(canvas, format, quality = 0.92) {
    if (format === 'bmp') return canvasToBmpBlob(canvas);
    const type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }[format] || 'image/png';
    // JPEG has no transparency: paint white behind.
    if (type === 'image/jpeg') {
      const c2 = makeCanvas(canvas.width, canvas.height);
      const ctx = c2.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c2.width, c2.height);
      ctx.drawImage(canvas, 0, 0);
      return canvasBlob(c2, type, quality);
    }
    return canvasBlob(canvas, type, quality);
  }

  /* ---------- text helpers ---------- */
  function htmlToText(html) {
    const div = document.createElement('div');
    div.innerHTML = String(html || '')
      .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n');
    return (div.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }
  function textToHtml(text, title = 'Document') {
    const paras = String(text || '').split(/\n{2,}/).map((p) =>
      `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');
    return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">` +
      `<title>${esc(title)}</title><style>body{font-family:Georgia,serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.7}</style></head>` +
      `<body><h1>${esc(title)}</h1>\n${paras}\n</body></html>`;
  }
  function wrapLines(text, maxChars) {
    const out = [];
    for (const rawLine of String(text || '').split('\n')) {
      let line = rawLine;
      if (!line) { out.push(''); continue; }
      while (line.length > maxChars) {
        let cut = line.lastIndexOf(' ', maxChars);
        if (cut < maxChars * 0.5) cut = maxChars;
        out.push(line.slice(0, cut));
        line = line.slice(cut).trimStart();
      }
      out.push(line);
    }
    return out;
  }

  /* ---------- DOCX generation (OOXML via JSZip, no extra dependency) ---------- */
  const xmlEsc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // blocks: [{type:'h1'|'h2'|'p'|'li', text, bold, italic}] or plain text string.
  async function makeDocxBlob(blocksOrText, title = 'Document') {
    await loadLib('jszip');
    let blocks;
    if (typeof blocksOrText === 'string') {
      blocks = blocksOrText.split(/\n/).map((line) => ({ type: 'p', text: line }));
    } else blocks = blocksOrText;
    const para = (b) => {
      const style = b.type === 'h1' ? '<w:pStyle w:val="Heading1"/>'
        : b.type === 'h2' ? '<w:pStyle w:val="Heading2"/>'
        : b.type === 'li' ? '<w:pStyle w:val="ListBullet"/>' : '';
      const rPr = `${b.bold ? '<w:b/>' : ''}${b.italic ? '<w:i/>' : ''}` +
        (b.size ? `<w:sz w:val="${Math.round(b.size * 2)}"/>` : '') +
        (b.color ? `<w:color w:val="${String(b.color).replace('#', '')}"/>` : '');
      return `<w:p><w:pPr>${style}</w:pPr><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}` +
        `<w:t xml:space="preserve">${xmlEsc(b.text || '')}</w:t></w:r></w:p>`;
    };
    const body = blocks.map(para).join('');
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:bottom="1134" w:left="1134" w:right="1134"/></w:sectPr></w:body></w:document>`;
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="360" w:after="160"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:color w:val="1849A9"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="280" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:style>
</w:styles>`;
    const zip = new JSZip();
    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    zip.file('word/document.xml', documentXml);
    zip.file('word/styles.xml', stylesXml);
    zip.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlEsc(title)}</dc:title><dc:creator>File Nanban by CodeQor</dc:creator></cp:coreProperties>`);
    return zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      compression: 'DEFLATE',
    });
  }
  // DOCX with embedded images (for Image -> DOCX).
  async function makeDocxWithImagesBlob(images, title = 'Images') {
    await loadLib('jszip');
    const zip = new JSZip();
    let rels = '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
    let contentTypes = '';
    const paras = [`<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${xmlEsc(title)}</w:t></w:r></w:p>`];
    images.forEach((img, i) => {
      const ext = img.type === 'image/png' ? 'png' : 'jpg';
      const rid = `rId${i + 2}`;
      zip.file(`word/media/image${i + 1}.${ext}`, img.bytes);
      rels += `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${i + 1}.${ext}"/>`;
      contentTypes += `<Default Extension="${ext}" ContentType="${img.type}"/>`;
      const maxW = 5486400; // EMU ~6 inch
      const ratio = img.height / img.width;
      const cx = maxW, cy = Math.round(maxW * ratio);
      paras.push(`<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${i + 1}" name="Image ${i + 1}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="image${i + 1}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
    });
    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${contentTypes}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`);
    zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:bottom="720" w:left="720" w:right="720"/></w:sectPr></w:body></w:document>`);
    zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style></w:styles>`);
    return zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      compression: 'DEFLATE',
    });
  }

  /* ---------- PDF generation from text (pdf-lib) ---------- */
  // Note: pdf-lib standard fonts cover Latin text. Tamil/Unicode text is
  // kept in DOCX/TXT/HTML exports; PDF export replaces unsupported glyphs.
  function pdfSafe(text) {
    return String(text || '').replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF]/g, '?');
  }
  async function makeTextPdfBlob(text, title = 'Document') {
    await loadLib('pdflib');
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const pdf = await PDFDocument.create();
    pdf.setTitle(title); pdf.setCreator('File Nanban by CodeQor');
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const W = 595.28, H = 841.89, M = 56;
    let page = pdf.addPage([W, H]);
    let y = H - M;
    const newPage = () => { page = pdf.addPage([W, H]); y = H - M; };
    page.drawText(pdfSafe(title).slice(0, 80), { x: M, y, size: 18, font: bold, color: rgb(0.09, 0.29, 0.66) });
    y -= 34;
    for (const line of wrapLines(pdfSafe(text), 92)) {
      if (y < M + 14) newPage();
      if (line) page.drawText(line, { x: M, y, size: 11.5, font, color: rgb(0.06, 0.09, 0.16) });
      y -= 17;
    }
    const bytes = await pdf.save();
    return new Blob([bytes], { type: 'application/pdf' });
  }
  async function makeImagesPdfBlob(imageItems, { pageSize = 'a4', orientation = 'portrait' } = {}) {
    await loadLib('pdflib');
    const { PDFDocument } = window.PDFLib;
    const pdf = await PDFDocument.create();
    pdf.setCreator('File Nanban by CodeQor');
    const sizes = { a4: [595.28, 841.89], letter: [612, 792], a5: [419.53, 595.28] };
    let [pw, ph] = sizes[pageSize] || sizes.a4;
    if (orientation === 'landscape') [pw, ph] = [ph, pw];
    for (const item of imageItems) {
      const bytes = item.bytes || new Uint8Array(await item.blob.arrayBuffer());
      const embedded = item.type === 'image/png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      const page = pdf.addPage([pw, ph]);
      const margin = 36;
      const scale = Math.min((pw - margin * 2) / embedded.width, (ph - margin * 2) / embedded.height);
      const w = embedded.width * scale, h = embedded.height * scale;
      page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
    return new Blob([await pdf.save()], { type: 'application/pdf' });
  }

  /* ---------- PPTX generation (PptxGenJS) ---------- */
  const SLIDE_THEMES = [
    { id: 'blue', name: 'Blue', bg: '1849A9', title: 'FFFFFF', body: 'D1E9FF', accent: 'FDB022' },
    { id: 'violet', name: 'Violet', bg: '4C1D95', title: 'FFFFFF', body: 'EDE9FE', accent: 'F59E0B' },
    { id: 'teal', name: 'Teal', bg: '0F766E', title: 'FFFFFF', body: 'CCFBF1', accent: 'FDE68A' },
    { id: 'light', name: 'Light', bg: 'F8FAFC', title: '1E293B', body: '334155', accent: '6D28D9' },
    { id: 'dark', name: 'Dark', bg: '111827', title: 'F9FAFB', body: 'D1D5DB', accent: '38BDF8' },
    { id: 'rose', name: 'Rose', bg: '9F1239', title: 'FFFFFF', body: 'FFE4E6', accent: 'FDE68A' },
    { id: 'green', name: 'Green', bg: '166534', title: 'FFFFFF', body: 'DCFCE7', accent: 'FDE68A' },
  ];
  async function makePptxBlob(slides, themeId = 'blue', deckTitle = 'Presentation') {
    await loadLib('pptx');
    const theme = SLIDE_THEMES.find((x) => x.id === themeId) || SLIDE_THEMES[0];
    const pptx = new window.PptxGenJS();
    pptx.defineLayout({ name: 'WIDE', width: 13.33, height: 7.5 });
    pptx.layout = 'WIDE';
    pptx.title = deckTitle;
    pptx.author = 'File Nanban by CodeQor';
    for (const s of slides) {
      const slide = pptx.addSlide();
      slide.background = { color: s.bg || theme.bg };
      slide.addShape('rect', { x: 0, y: 7.14, w: 13.33, h: 0.36, fill: { color: theme.accent }, line: { type: 'none' } });
      if (s.imageData) {
        slide.addImage({ data: s.imageData, x: 0.4, y: 0.4, w: 12.53, h: 6.5, sizing: { type: 'contain', w: 12.53, h: 6.5 } });
      }
      if (s.title) {
        slide.addText(s.title, {
          x: 0.6, y: 0.45, w: 12.1, h: 1.1, fontSize: 36, bold: true,
          color: theme.title, fontFace: 'Calibri',
        });
      }
      const bullets = (s.bullets || []).filter((b) => String(b).trim());
      if (bullets.length) {
        slide.addText(bullets.map((b) => ({ text: String(b), options: { bullet: true, breakLine: true } })), {
          x: 0.8, y: 1.8, w: 11.7, h: 5.0, fontSize: 22, color: theme.body,
          fontFace: 'Calibri', lineSpacingMultiple: 1.25, valign: 'top',
        });
      }
      if (s.notes) slide.addNotes(s.notes);
    }
    const blob = await pptx.write({ outputType: 'blob' });
    return blob;
  }
  // Extract slide text from a .pptx (OOXML zip). Complex design/images simplify to text.
  async function extractPptxSlides(fileOrBuffer) {
    await loadLib('jszip');
    const zipData = fileOrBuffer && typeof fileOrBuffer.arrayBuffer === 'function'
      ? await fileOrBuffer.arrayBuffer() : fileOrBuffer;
    const zip = await JSZip.loadAsync(zipData);
    const slideNames = Object.keys(zip.files)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    if (!slideNames.length) throw new Error('No slides found in that PPTX file.');
    const slides = [];
    for (const name of slideNames) {
      const xml = await zip.file(name).async('string');
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      const paras = [...doc.getElementsByTagName('a:p')].map((p) =>
        [...p.getElementsByTagName('a:t')].map((n) => n.textContent).join('').trim()
      ).filter(Boolean);
      slides.push({
        title: paras[0] || '',
        bullets: paras.slice(1),
        notes: '',
      });
    }
    return slides;
  }

  /* ---------- DOCX reading (Mammoth) ---------- */
  async function readDocx(file) {
    await loadLib('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const htmlRes = await window.mammoth.convertToHtml({ arrayBuffer });
    const textRes = await window.mammoth.extractRawText({ arrayBuffer });
    return { html: htmlRes.value, text: textRes.value.trim() };
  }

  /* ---------- PDF reading (pdf.js) ---------- */
  async function openPdf(fileOrBuffer) {
    await loadLib('pdfjs');
    const data = fileOrBuffer instanceof ArrayBuffer ? fileOrBuffer
      : await fileOrBuffer.arrayBuffer();
    const params = { data: new Uint8Array(data) };
    if (/^https?:$/.test(location.protocol)) {
      params.standardFontDataUrl = 'vendor/standard_fonts/';
      params.cMapUrl = 'vendor/cmaps/';
      params.cMapPacked = true;
    }
    return window.pdfjsLib.getDocument(params).promise;
  }
  async function pdfPageText(page) {
    const content = await page.getTextContent();
    let text = '';
    let lastY = null;
    for (const item of content.items) {
      const y = item.transform ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) text += '\n';
      text += item.str;
      if (item.hasEOL) text += '\n';
      else text += ' ';
      lastY = y;
    }
    return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  async function renderPdfPage(page, scale = 1.6) {
    const viewport = page.getViewport({ scale });
    const canvas = makeCanvas(viewport.width, viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return canvas;
  }

  /* ---------- OCR (Tesseract.js, lazy, local worker/core/language data) ---------- */
  let ocrWorker = null;
  let ocrLangs = '';
  async function ocrImage(imageSource, langs = 'eng', onProgress) {
    await loadLib('tesseract');
    if (!ocrWorker || ocrLangs !== langs) {
      if (ocrWorker) { try { await ocrWorker.terminate(); } catch { /* ignore */ } }
      ocrWorker = await window.Tesseract.createWorker(langs, 1, {
        workerPath: 'vendor/tesseract-worker.min.js',
        corePath: 'vendor/tesseract-core',
        langPath: 'lang',
        gzip: true,
        logger: (m) => {
          if (onProgress && m.status === 'recognizing text') onProgress(Math.round(m.progress * 100));
          else if (onProgress && m.status) onProgress(null, m.status);
        },
      });
      ocrLangs = langs;
    }
    const { data } = await ocrWorker.recognize(imageSource);
    return data.text.trim();
  }

  /* ---------- ZIP of blobs ---------- */
  async function zipBlobs(items) {
    await loadLib('jszip');
    const zip = new JSZip();
    for (const item of items) zip.file(item.name, item.blob);
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }

  /* ---------- shared UI bits ---------- */
  const icons = {
    ppt: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3M8 21h8"/><path d="M7 8h6M7 11h9"/>',
    pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 17c1.5-3 3-5 6-5M9 12h4"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>',
    img2doc: '<rect x="3" y="5" width="13" height="14" rx="2"/><circle cx="8" cy="10" r="1.6"/><path d="m3 17 5-4 4 3 3-2"/><path d="M19 9l2 2-2 2M21 11h-5"/>',
    doc2img: '<path d="M6 3h8l4 4v6"/><path d="M14 3v4h4"/><rect x="3" y="13" width="13" height="8" rx="2"/><circle cx="7.5" cy="16" r="1.2"/><path d="m3 20 4-3 3 2 3-2 3 2"/>',
    pdf2img: '<path d="M6 3h7l4 4v5"/><path d="M13 3v4h4"/><rect x="3" y="13" width="13" height="8" rx="2"/><path d="M18 16l2 2-2 2"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m3 18 6-5 4 3 3-2 5 4"/>',
    compress: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/><path d="m4 4 5 5M20 4l-5 5M4 20l5-5M20 20l-5-5"/>',
    scanner: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M3 12h18"/><path d="M8 8h8M8 16h5"/>',
    convert: '<path d="M7 4 3 8l4 4"/><path d="M3 8h13"/><path d="m17 12 4 4-4 4"/><path d="M21 16H8"/>',
    imgText: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M12 9v7M9.5 16h5"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5"/><path d="M4 20h16"/>',
    upload: '<path d="M12 15V4M7 8l5-5 5 5"/><path d="M4 20h16"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="14" r="3.5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
    check: '<path d="m4 12.5 5 5L20 6.5"/>',
    shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  };
  const icon = (name, size = 24) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ''}</svg>`;

  function toolHeader(titleEn, titleTa, noteEn, noteTa) {
    return `<a class="back-link" href="#/home">&larr; ${t('All tools', 'அனைத்துக் கருவிகள்')}</a>
      <h1 class="tool-title">${t(titleEn, titleTa)}</h1>
      ${noteEn ? `<p class="tool-note">${t(noteEn, noteTa)}</p>` : ''}
      <p class="privacy-note">${icon('shield', 15)} ${t(
        'Files stay on this device — nothing is uploaded.',
        'கோப்புகள் இந்தச் சாதனத்திலேயே இருக்கும் — எதுவும் பதிவேற்றப்படாது.')}</p>`;
  }
  function busy(btn, label) {
    if (!btn) return () => {};
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner small" aria-hidden="true"></span> ${esc(label || t('Working…', 'செயலாக்கம்…'))}`;
    return () => { btn.disabled = false; btn.innerHTML = old; };
  }

  return {
    state, t, esc, $, $$, toast, fmtSize, baseName, download, downloadText,
    loadLib, api, logHistory, saveProject,
    fileToDataURL, loadImage, fileToImage, canvasBlob, makeCanvas,
    canvasToBmpBlob, convertImageBlob,
    htmlToText, textToHtml, wrapLines,
    makeDocxBlob, makeDocxWithImagesBlob, makeTextPdfBlob, makeImagesPdfBlob,
    pdfSafe, SLIDE_THEMES, makePptxBlob, extractPptxSlides, readDocx,
    openPdf, pdfPageText, renderPdfPage, ocrImage, zipBlobs,
    icons, icon, toolHeader, busy,
  };
})();
