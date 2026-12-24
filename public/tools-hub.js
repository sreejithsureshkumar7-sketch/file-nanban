'use strict';
/* File Nanban — All Converters hub + Image Text Editor (OCR + proper blend edit). */
window.FNTools = window.FNTools || {};
(() => {
  const { t, esc, $, $$, toast, fmtSize, baseName, download, downloadText, loadLib,
    logHistory, icon, toolHeader, busy, dropzone, wireDropzone } = FN;

  /* ============ conversion engine ============ */
  // Intermediate forms: text, blocks, slides, rows (spreadsheet), images.
  async function readSource(file, from) {
    const name = baseName(file.name);
    if (from === 'pdf') {
      const doc = await FN.openPdf(file);
      const pageTexts = [];
      for (let i = 1; i <= doc.numPages; i++) {
        pageTexts.push(await FN.pdfPageText(await doc.getPage(i)));
      }
      return { name, doc, pageTexts, text: pageTexts.join('\n\n') };
    }
    if (from === 'docx') {
      const { html, text } = await FN.readDocx(file);
      return { name, html, text };
    }
    if (from === 'pptx') {
      const slides = await FN.extractPptxSlides(file);
      const text = slides.map((s) => [s.title, ...s.bullets].filter(Boolean).join('\n')).join('\n\n');
      return { name, slides, text };
    }
    if (from === 'txt') {
      const text = await file.text();
      return { name, text };
    }
    if (from === 'html') {
      const html = await file.text();
      return { name, html, text: FN.htmlToText(html) };
    }
    if (from === 'image') {
      const img = await FN.fileToImage(file);
      return { name, img, file };
    }
    if (from === 'sheet') {
      await loadLib('xlsx');
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheetName = wb.SheetNames[0];
      const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
      return { name, rows, sheetName };
    }
    if (from === 'json') {
      const data = JSON.parse(await file.text());
      const arr = Array.isArray(data) ? data : [data];
      const keys = [...new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : ['value'])))];
      const rows = [keys, ...arr.map((o) => keys.map((k) =>
        o && typeof o === 'object' ? (o[k] ?? '') : o))];
      return { name, rows, json: data };
    }
    throw new Error('Unsupported source type.');
  }
  function textToSlides(text, title) {
    const chunks = String(text || '').split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
    if (!chunks.length) return [{ title, bullets: [] }];
    return chunks.map((chunk) => {
      const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
      return { title: lines[0].slice(0, 90), bullets: lines.slice(1, 9) };
    });
  }
  function rowsToText(rows) {
    return rows.map((r) => r.join('\t')).join('\n');
  }
  function rowsToHtmlTable(rows, title) {
    const head = rows[0] || [];
    const body = rows.slice(1);
    return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>` +
      `<style>body{font-family:system-ui,sans-serif;margin:32px}table{border-collapse:collapse}th,td{border:1px solid #D0D5DD;padding:8px 12px;text-align:left}th{background:#F2F4F7}</style></head>` +
      `<body><h1>${esc(title)}</h1><table><thead><tr>${head.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>` +
      `<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
  }
  async function writeTarget(src, from, to, options = {}) {
    const name = src.name;
    const text = src.text ?? (src.rows ? rowsToText(src.rows) : '');
    // --- image targets from documents ---
    if (to === 'png' || to === 'jpg') {
      if (from === 'pdf') {
        const items = [];
        for (let i = 1; i <= src.doc.numPages; i++) {
          const canvas = await FN.renderPdfPage(await src.doc.getPage(i), 2);
          items.push({ name: `${name}-page-${i}.${to}`, blob: await FN.convertImageBlob(canvas, to, 0.92) });
        }
        return items.length === 1
          ? { blob: items[0].blob, filename: items[0].name }
          : { blob: await FN.zipBlobs(items), filename: `${name}-images.zip` };
      }
      if (from === 'pptx') {
        const items = [];
        src.slides.forEach((s, i) => {
          const canvas = FN.makeCanvas(1600, 900);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#1849A9'; ctx.fillRect(0, 0, 1600, 900);
          ctx.fillStyle = '#FDB022'; ctx.fillRect(0, 856, 1600, 44);
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold 56px system-ui, "Noto Sans Tamil", sans-serif';
          FN.wrapLines(s.title || '', 34).slice(0, 2).forEach((line, li) => ctx.fillText(line, 90, 130 + li * 68));
          ctx.font = '38px system-ui, "Noto Sans Tamil", sans-serif';
          ctx.fillStyle = '#D1E9FF';
          let y = 300;
          for (const b of s.bullets.slice(0, 7)) {
            for (const line of FN.wrapLines(`• ${b}`, 52).slice(0, 2)) { ctx.fillText(line, 110, y); y += 52; }
            y += 14;
            if (y > 820) break;
          }
          items.push(canvas);
        });
        const blobs = [];
        for (let i = 0; i < items.length; i++) {
          blobs.push({ name: `${name}-slide-${i + 1}.${to}`, blob: await FN.convertImageBlob(items[i], to, 0.92) });
        }
        return blobs.length === 1
          ? { blob: blobs[0].blob, filename: blobs[0].name }
          : { blob: await FN.zipBlobs(blobs), filename: `${name}-slides.zip` };
      }
      if (from === 'image') {
        const canvas = FN.makeCanvas(src.img.naturalWidth, src.img.naturalHeight);
        canvas.getContext('2d').drawImage(src.img, 0, 0);
        return { blob: await FN.convertImageBlob(canvas, to, 0.92), filename: `${name}.${to}` };
      }
      // text-like -> rendered pages
      const pages = FN.renderTextPages(text, name);
      const items = [];
      for (let i = 0; i < pages.length; i++) {
        items.push({ name: `${name}-page-${i + 1}.${to}`, blob: await FN.convertImageBlob(pages[i], to, 0.92) });
      }
      return items.length === 1
        ? { blob: items[0].blob, filename: items[0].name }
        : { blob: await FN.zipBlobs(items), filename: `${name}-images.zip` };
    }
    if (to === 'webp' || to === 'bmp') {
      const canvas = FN.makeCanvas(src.img.naturalWidth, src.img.naturalHeight);
      canvas.getContext('2d').drawImage(src.img, 0, 0);
      return { blob: await FN.convertImageBlob(canvas, to, 0.92), filename: `${name}.${to}` };
    }
    // --- document targets ---
    if (to === 'txt') {
      return { blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), filename: `${name}.txt` };
    }
    if (to === 'html') {
      const html = src.rows ? rowsToHtmlTable(src.rows, name)
        : (from === 'html' ? src.html : FN.textToHtml(text, name));
      return { blob: new Blob([html], { type: 'text/html;charset=utf-8' }), filename: `${name}.html` };
    }
    if (to === 'docx') {
      if (from === 'image') {
        const canvas = FN.makeCanvas(src.img.naturalWidth, src.img.naturalHeight);
        canvas.getContext('2d').drawImage(src.img, 0, 0);
        const blob = await FN.convertImageBlob(canvas, 'jpg', 0.92);
        return {
          blob: await FN.makeDocxWithImagesBlob([{
            blob, type: 'image/jpeg', bytes: new Uint8Array(await blob.arrayBuffer()),
            width: canvas.width, height: canvas.height,
          }], name),
          filename: `${name}.docx`,
        };
      }
      if (src.rows) {
        const blocks = src.rows.map((r, i) => ({
          type: i === 0 ? 'h2' : 'p', text: r.join('   |   '), bold: i === 0,
        }));
        return { blob: await FN.makeDocxBlob(blocks, name), filename: `${name}.docx` };
      }
      return { blob: await FN.makeDocxBlob(text, name), filename: `${name}.docx` };
    }
    if (to === 'pdf') {
      if (from === 'image') {
        const canvas = FN.makeCanvas(src.img.naturalWidth, src.img.naturalHeight);
        canvas.getContext('2d').drawImage(src.img, 0, 0);
        const blob = await FN.convertImageBlob(canvas, 'jpg', 0.92);
        return {
          blob: await FN.makeImagesPdfBlob([{
            blob, type: 'image/jpeg', bytes: new Uint8Array(await blob.arrayBuffer()),
          }], { pageSize: 'a4', orientation: canvas.width > canvas.height ? 'landscape' : 'portrait' }),
          filename: `${name}.pdf`,
        };
      }
      if (from === 'pptx') {
        // Slide pictures into PDF pages (looks like slides).
        const parts = [];
        for (const s of src.slides) {
          const canvas = FN.makeCanvas(1600, 900);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#1849A9'; ctx.fillRect(0, 0, 1600, 900);
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold 56px system-ui, "Noto Sans Tamil", sans-serif';
          FN.wrapLines(s.title || '', 34).slice(0, 2).forEach((line, li) => ctx.fillText(line, 90, 130 + li * 68));
          ctx.font = '38px system-ui, "Noto Sans Tamil", sans-serif'; ctx.fillStyle = '#D1E9FF';
          let y = 300;
          for (const b of s.bullets.slice(0, 7)) {
            for (const line of FN.wrapLines(`• ${b}`, 52).slice(0, 2)) { ctx.fillText(line, 110, y); y += 52; }
            y += 14; if (y > 820) break;
          }
          const blob = await FN.convertImageBlob(canvas, 'jpg', 0.9);
          parts.push({ blob, type: 'image/jpeg', bytes: new Uint8Array(await blob.arrayBuffer()) });
        }
        return { blob: await FN.makeImagesPdfBlob(parts, { pageSize: 'a4', orientation: 'landscape' }), filename: `${name}.pdf` };
      }
      return { blob: await FN.makeTextPdfBlob(text, name), filename: `${name}.pdf` };
    }
    if (to === 'pptx') {
      if (from === 'image') {
        const canvas = FN.makeCanvas(src.img.naturalWidth, src.img.naturalHeight);
        canvas.getContext('2d').drawImage(src.img, 0, 0);
        const blob = await FN.convertImageBlob(canvas, 'jpg', 0.92);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return {
          blob: await FN.makePptxBlob([{ title: '', bullets: [], imageData: `data:image/jpeg;base64,${btoa(binary)}` }], 'light', name),
          filename: `${name}.pptx`,
        };
      }
      if (from === 'pdf' && options.pdfPptxMode === 'images') {
        const slides = [];
        for (let i = 1; i <= src.doc.numPages; i++) {
          const canvas = await FN.renderPdfPage(await src.doc.getPage(i), 1.6);
          const blob = await FN.convertImageBlob(canvas, 'jpg', 0.88);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let binary = '';
          for (let j = 0; j < bytes.length; j += 0x8000) binary += String.fromCharCode(...bytes.subarray(j, j + 0x8000));
          slides.push({ title: '', bullets: [], imageData: `data:image/jpeg;base64,${btoa(binary)}` });
        }
        return { blob: await FN.makePptxBlob(slides, 'light', name), filename: `${name}.pptx` };
      }
      const slides = src.slides || textToSlides(text, name);
      return { blob: await FN.makePptxBlob(slides, 'blue', name), filename: `${name}.pptx` };
    }
    if (to === 'xlsx' || to === 'csv' || to === 'json') {
      await loadLib('xlsx');
      const rows = src.rows || text.split('\n').map((l) => l.split(/\t|,/));
      if (to === 'json') {
        const [head, ...body] = rows;
        const arr = body.filter((r) => r.some((c) => String(c).trim() !== ''))
          .map((r) => Object.fromEntries(head.map((h, i) => [String(h || `column${i + 1}`), r[i] ?? ''])));
        return { blob: new Blob([JSON.stringify(arr, null, 2)], { type: 'application/json' }), filename: `${name}.json` };
      }
      const ws = window.XLSX.utils.aoa_to_sheet(rows);
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
      const out = window.XLSX.write(wb, { bookType: to, type: 'array' });
      return {
        blob: new Blob([out], { type: to === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        filename: `${name}.${to}`,
      };
    }
    if (to === 'ocr-txt') {
      const text2 = await FN.ocrImage(src.img, options.ocrLangs || 'eng+tam', options.onProgress);
      return { blob: new Blob([text2], { type: 'text/plain;charset=utf-8' }), filename: `${name}-text.txt`, text: text2 };
    }
    throw new Error(`Conversion ${from} to ${to} is not supported.`);
  }
  FN.convertFile = async (file, from, to, options) => {
    const src = await readSource(file, from);
    return writeTarget(src, from, to, options);
  };

  const CONVERSIONS = [
    // [from, fromLabel, accept, [ [to, toLabel, note] ]]
    ['pdf', 'PDF', '.pdf', [
      ['docx', 'DOCX (Word)', 'text'], ['pptx', 'PPTX (PowerPoint)', 'choice'],
      ['txt', 'TXT', 'text'], ['html', 'HTML', 'text'],
      ['png', 'PNG images', 'pages'], ['jpg', 'JPG images', 'pages'],
    ]],
    ['docx', 'DOCX (Word)', '.docx', [
      ['pdf', 'PDF', 'text'], ['pptx', 'PPTX', 'text'], ['txt', 'TXT', ''],
      ['html', 'HTML', ''], ['png', 'PNG images', 'pages'],
    ]],
    ['pptx', 'PPTX (PowerPoint)', '.pptx', [
      ['pdf', 'PDF', 'slides'], ['docx', 'DOCX', 'text'], ['txt', 'TXT', 'text'],
      ['png', 'PNG slide images', 'slides'], ['jpg', 'JPG slide images', 'slides'],
    ]],
    ['txt', 'TXT / MD', '.txt,.md', [
      ['pdf', 'PDF', ''], ['docx', 'DOCX', ''], ['pptx', 'PPTX', ''], ['png', 'PNG images', 'pages'],
    ]],
    ['html', 'HTML', '.html,.htm', [
      ['pdf', 'PDF', 'text'], ['docx', 'DOCX', 'text'], ['txt', 'TXT', ''], ['png', 'PNG images', 'pages'],
    ]],
    ['image', 'Image (PNG/JPG/WebP/BMP)', 'image/*', [
      ['pdf', 'PDF', ''], ['docx', 'DOCX', ''], ['pptx', 'PPTX', ''],
      ['ocr-txt', 'TXT (read text with OCR)', 'ocr'],
      ['png', 'PNG', ''], ['jpg', 'JPG', ''], ['webp', 'WebP', ''], ['bmp', 'BMP', ''],
    ]],
    ['sheet', 'Spreadsheet (XLSX/CSV)', '.xlsx,.xls,.csv', [
      ['pdf', 'PDF', 'table'], ['docx', 'DOCX', 'table'], ['txt', 'TXT', ''],
      ['json', 'JSON', ''], ['html', 'HTML table', ''],
      ['csv', 'CSV', ''], ['xlsx', 'XLSX', ''],
    ]],
    ['json', 'JSON', '.json', [
      ['csv', 'CSV', ''], ['xlsx', 'XLSX', ''],
    ]],
  ];

  // File-type colour dot on converter chips — meaning only, muted shades.
  const FT_CLASS = { pdf: 'ft-pdf', docx: 'ft-word', pptx: 'ft-ppt',
    sheet: 'ft-sheet', xlsx: 'ft-sheet', csv: 'ft-sheet' };
  const ftDot = (key) => (FT_CLASS[key]
    ? `<span class="ft-dot ${FT_CLASS[key]}" aria-hidden="true"></span>` : '');

  function convertTool(app) {
    let from = 'pdf';
    let file = null;
    app.innerHTML = `${toolHeader('All Converters', 'அனைத்து மாற்றிகள்',
      'Choose what you have, choose what you want, download the converted file. Conversions marked "text-based" keep the words and simplify the layout — that is stated honestly before you convert.',
      'உங்களிடம் உள்ளதையும், வேண்டியதையும் தேர்ந்து, மாற்றிய கோப்பைப் பதிவிறக்கவும். "உரை அடிப்படை" மாற்றங்கள் சொற்களை வைத்து வடிவமைப்பை எளிமையாக்கும்.')}
      <div class="card">
        <h3>1. ${t('I have a…', 'என்னிடம் உள்ளது…')}</h3>
        <div class="btn-row" id="fromRow"></div>
        <h3>2. ${t('Choose the file', 'கோப்பைத் தேர்ந்தெடுக்கவும்')}</h3>
        <div id="convDrop"></div>
        <p class="muted" id="convFileInfo"></p>
        <h3>3. ${t('I want a…', 'எனக்கு வேண்டியது…')}</h3>
        <div class="btn-row" id="toRow"></div>
        <div id="convOptions"></div>
        <p class="notice" id="convNote" hidden></p>
        <div class="progress" id="convProgress" hidden role="progressbar" aria-label="Progress"><div></div></div>
        <div class="btn-row">
          <button class="btn btn-primary" id="convRun" disabled>${icon('convert', 20)} ${t('Convert & download', 'மாற்றிப் பதிவிறக்கு')}</button>
        </div>
        <p class="muted small" id="convResult"></p>
      </div>`;
    let to = null;
    const noteText = {
      text: t('Text-based conversion: words are kept, layout/design is simplified.',
        'உரை அடிப்படை மாற்றம்: சொற்கள் இருக்கும், வடிவமைப்பு எளிமையாகும்.'),
      pages: t('Each page becomes an image. Many pages download together as one ZIP.',
        'ஒவ்வொரு பக்கமும் படமாகும். பல பக்கங்கள் ஒரு ZIP ஆக வரும்.'),
      slides: t('Slides are drawn from their text in the File Nanban theme.',
        'ஸ்லைடுகள் அவற்றின் உரையிலிருந்து வரையப்படும்.'),
      table: t('The table is written as readable rows; exact spreadsheet styling is simplified.',
        'அட்டவணை படிக்கக்கூடிய வரிசைகளாக எழுதப்படும்.'),
      ocr: t('OCR reads text from the image (English + Tamil). Accuracy depends on image clarity — please check the result.',
        'OCR படத்திலிருந்து உரையைப் படிக்கும் (ஆங்கிலம் + தமிழ்). தெளிவைப் பொறுத்து துல்லியம் மாறும்.'),
      choice: t('Choose below: editable text slides, or page pictures as slides (looks exact, text not editable).',
        'கீழே தேர்ந்தெடுக்கவும்: திருத்தக்கூடிய உரை ஸ்லைடுகள், அல்லது பக்கப் படங்கள்.'),
    };
    function renderFrom() {
      $('#fromRow').innerHTML = CONVERSIONS.map(([key, label]) =>
        `<button class="chip ${key === from ? 'active' : ''}" data-from="${key}"
          aria-pressed="${key === from}">${ftDot(key)}${esc(label)}</button>`).join('');
      $$('#fromRow [data-from]').forEach((b) => b.addEventListener('click', () => {
        from = b.dataset.from; file = null; to = null;
        $('#convFileInfo').textContent = '';
        renderFrom(); renderDrop(); renderTo();
      }));
    }
    function renderDrop() {
      const [, , accept] = CONVERSIONS.find(([k]) => k === from);
      $('#convDrop').innerHTML = dropzone('convFile', accept, false,
        t('Choose the file', 'கோப்பைத் தேர்ந்தெடுக்கவும்'), 'கோப்பைத் தேர்ந்தெடுக்கவும்');
      wireDropzone('convFile', (files) => {
        file = files[0];
        $('#convFileInfo').textContent = `${file.name} · ${fmtSize(file.size)}`;
        updateRun();
      });
    }
    function renderTo() {
      const targets = CONVERSIONS.find(([k]) => k === from)[3];
      $('#toRow').innerHTML = targets.map(([key, label]) =>
        `<button class="chip ${key === to ? 'active' : ''}" data-to="${key}"
          aria-pressed="${key === to}">${ftDot(key)}${esc(label)}</button>`).join('');
      $$('#toRow [data-to]').forEach((b) => b.addEventListener('click', () => {
        to = b.dataset.to; renderTo();
      }));
      const target = targets.find(([k]) => k === to);
      const note = target && noteText[target[2]];
      $('#convNote').hidden = !note;
      $('#convNote').textContent = note || '';
      $('#convOptions').innerHTML = (from === 'pdf' && to === 'pptx') ? `
        <label class="field"><span>${t('PDF to PPTX style', 'PDF முதல் PPTX பாணி')}</span>
          <select class="input" id="pdfPptxMode">
            <option value="text">${t('Editable text slides', 'திருத்தக்கூடிய உரை ஸ்லைடுகள்')}</option>
            <option value="images">${t('Page pictures as slides (exact look)', 'பக்கப் படங்கள் (அதே தோற்றம்)')}</option>
          </select></label>` : '';
      updateRun();
    }
    function updateRun() { $('#convRun').disabled = !(file && to); }
    renderFrom(); renderDrop(); renderTo();
    $('#convRun').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget, t('Converting…', 'மாற்றுகிறது…'));
      const progress = $('#convProgress');
      try {
        const options = {
          pdfPptxMode: ($('#pdfPptxMode') || {}).value || 'text',
          ocrLangs: 'eng+tam',
          onProgress: (pct) => {
            progress.hidden = false;
            progress.firstElementChild.style.width = `${pct || 5}%`;
          },
        };
        const { blob, filename } = await FN.convertFile(file, from, to, options);
        download(blob, filename);
        $('#convResult').textContent = `${t('Done:', 'முடிந்தது:')} ${filename} · ${fmtSize(blob.size)}`;
        logHistory('converters', `${from.toUpperCase()} to ${to.toUpperCase()}`, file.name);
        toast(t('Converted and downloaded.', 'மாற்றிப் பதிவிறக்கப்பட்டது.'));
      } catch (err) {
        toast(`${t('Conversion failed.', 'மாற்றம் தோல்வி.')} ${err.message}`);
      } finally { done(); progress.hidden = true; }
    });
  }

  /* ============ IMAGE TEXT EDITOR ============ */
  // Proper blend: old text area is filled by reconstructing the background
  // from the pixels around it (edge-inward diffusion), not a flat box —
  // unless the background truly is one plain colour, which diffusion
  // naturally reproduces.
  function inpaintRect(canvas, rect) {
    const ctx = canvas.getContext('2d');
    const x0 = Math.max(0, Math.floor(rect.x)), y0 = Math.max(0, Math.floor(rect.y));
    const x1 = Math.min(canvas.width, Math.ceil(rect.x + rect.w));
    const y1 = Math.min(canvas.height, Math.ceil(rect.y + rect.h));
    if (x1 <= x0 || y1 <= y0) return;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    const W = canvas.width;
    const known = new Uint8Array(W * canvas.height).fill(1);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) known[y * W + x] = 0;
    // Diffusion: repeatedly fill unknown pixels from known neighbours,
    // working from the border inward. A few hundred passes max.
    let remaining = (x1 - x0) * (y1 - y0);
    let guard = 0;
    while (remaining > 0 && guard < 400) {
      guard += 1;
      const newly = [];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if (known[y * W + x]) continue;
          let r = 0, g = 0, b = 0, n = 0;
          const neighbours = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
          for (const [nx, ny] of neighbours) {
            if (nx < 0 || ny < 0 || nx >= W || ny >= canvas.height) continue;
            if (!known[ny * W + nx]) continue;
            const i = (ny * W + nx) * 4;
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n += 1;
          }
          if (n) newly.push([x, y, r / n, g / n, b / n]);
        }
      }
      if (!newly.length) break;
      for (const [x, y, r, g, b] of newly) {
        const i = (y * W + x) * 4;
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
        known[y * W + x] = 1;
        remaining -= 1;
      }
    }
    // Gentle smoothing passes over the filled region to hide seams.
    for (let pass = 0; pass < 3; pass++) {
      const copy = new Uint8ClampedArray(d);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          let r = 0, g = 0, b = 0, n = 0;
          for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1], [x, y]]) {
            if (nx < 0 || ny < 0 || nx >= W || ny >= canvas.height) continue;
            const i = (ny * W + nx) * 4;
            r += copy[i]; g += copy[i + 1]; b += copy[i + 2]; n += 1;
          }
          const i = (y * W + x) * 4;
          d[i] = r / n; d[i + 1] = g / n; d[i + 2] = b / n;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  function sampleTextColour(canvas, rect) {
    // Darkest common colour inside the rect is usually the text colour.
    const ctx = canvas.getContext('2d');
    const x0 = Math.max(0, Math.floor(rect.x)), y0 = Math.max(0, Math.floor(rect.y));
    const w = Math.min(canvas.width - x0, Math.ceil(rect.w));
    const h = Math.min(canvas.height - y0, Math.ceil(rect.h));
    if (w <= 0 || h <= 0) return '#000000';
    const d = ctx.getImageData(x0, y0, w, h).data;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < d.length; i += 16) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum < bestScore) { bestScore = lum; best = [d[i], d[i + 1], d[i + 2]]; }
    }
    if (!best) return '#000000';
    return `#${best.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }

  function imgTextTool(app) {
    let img = null, fileName = 'image', edits = [], selection = null;
    app.innerHTML = `${toolHeader('Image Text Editor', 'பட உரைத் திருத்தி',
      'Read the text inside an image (OCR, English + Tamil), edit it as a document, or replace text on the image itself — the old text area is rebuilt from the surrounding background so it blends in, not covered with a white box.',
      'படத்தில் உள்ள உரையைப் படிக்கவும் (OCR), ஆவணமாகத் திருத்தவும், அல்லது படத்திலேயே உரையை மாற்றவும் — பழைய உரைப் பகுதி சுற்றியுள்ள பின்னணியிலிருந்து மீண்டும் உருவாக்கப்படும், வெள்ளைப் பெட்டியால் மறைக்கப்படாது.')}
      ${dropzone('itFile', 'image/*', false, 'Choose an image with text', 'உரை உள்ள படத்தைத் தேர்ந்தெடுக்கவும்')}
      <div id="itMain" hidden>
        <div class="stage" id="itStage"><canvas id="itCanvas" class="preview"></canvas>
          <div class="select-box" id="itBox" hidden></div></div>
        <div class="card">
          <h3>${t('1. Read the text (OCR)', '1. உரையைப் படி (OCR)')}</h3>
          <div class="grid2">
            <label class="field"><span>${t('Language', 'மொழி')}</span>
              <select class="input" id="itLangs">
                <option value="eng+tam">${t('English + Tamil', 'ஆங்கிலம் + தமிழ்')}</option>
                <option value="eng">${t('English only (faster)', 'ஆங்கிலம் மட்டும்')}</option>
                <option value="tam">${t('Tamil only', 'தமிழ் மட்டும்')}</option>
              </select></label>
            <div class="field"><span>&nbsp;</span>
              <button class="btn btn-primary" id="itOcr">${t('Read text from image', 'படத்திலிருந்து உரையைப் படி')}</button></div>
          </div>
          <div class="progress" id="itProgress" hidden role="progressbar" aria-label="Progress"><div></div></div>
          <p class="muted small" id="itOcrStatus"></p>
          <label class="field"><span>${t('Extracted text (editable)', 'எடுத்த உரை (திருத்தலாம்)')}</span>
            <textarea class="input" id="itText" rows="8"></textarea></label>
          <div class="btn-row">
            <button class="btn btn-small" id="itCopy">${t('Copy text', 'உரையை நகலெடு')}</button>
            <button class="btn btn-small" data-it-exp="txt">TXT</button>
            <button class="btn btn-small" data-it-exp="docx">DOCX</button>
            <button class="btn btn-small" data-it-exp="pdf">PDF</button>
            <button class="btn btn-small" id="itToDoc">${t('Open in Document Editor', 'ஆவணத் திருத்தியில் திற')}</button>
          </div>
          <p class="muted small">${t('OCR accuracy depends on image clarity, light and font. Always check the text.',
            'OCR துல்லியம் படத்தின் தெளிவைப் பொறுத்தது. உரையை எப்போதும் சரிபார்க்கவும்.')}</p>
        </div>
        <div class="card">
          <h3>${t('2. Replace text on the image', '2. படத்தில் உரையை மாற்று')}</h3>
          <p class="muted">${t('Drag a box around the old text on the image above. The background inside the box is rebuilt from the pixels around it, then your new text is written there.',
            'மேலே உள்ள படத்தில் பழைய உரையைச் சுற்றி பெட்டி வரையவும். பெட்டியின் பின்னணி சுற்றியுள்ள பிக்சல்களிலிருந்து மீண்டும் உருவாக்கப்பட்டு, புதிய உரை எழுதப்படும்.')}</p>
          <label class="field"><span>${t('New text', 'புதிய உரை')}</span>
            <input class="input" id="itNewText"></label>
          <div class="grid3">
            <label class="field"><span>${t('Text size (pixels)', 'உரை அளவு')}</span>
              <input class="input" id="itSize" type="number" min="10" max="400" value="40"></label>
            <label class="field"><span>${t('Text colour', 'உரை நிறம்')}</span>
              <input class="input" id="itColor" type="color" value="#000000"></label>
            <label class="field"><span>${t('Style', 'பாணி')}</span>
              <span class="check-row">
                <label><input type="checkbox" id="itBold"> <strong>B</strong></label>
                <label><input type="checkbox" id="itItalic"> <em>I</em></label>
              </span></label>
          </div>
          <div class="btn-row">
            <button class="btn" id="itApply">${icon('check', 18)} ${t('Replace text in box', 'பெட்டியில் உரையை மாற்று')}</button>
            <button class="btn" id="itUndo">${t('Undo last edit', 'கடைசித் திருத்தத்தை மீட்டமை')}</button>
            <button class="btn btn-primary" id="itDownload">${icon('download', 20)} ${t('Download edited image', 'திருத்திய படம் பதிவிறக்கம்')}</button>
          </div>
          <p class="muted small" id="itEditCount"></p>
        </div>
      </div>`;

    const canvas = () => $('#itCanvas');
    let history = [];
    wireDropzone('itFile', async (files) => {
      try {
        img = await FN.fileToImage(files[0]);
        fileName = baseName(files[0].name);
        const maxSide = 2400;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const c = canvas();
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        history = [];
        edits = [];
        $('#itMain').hidden = false;
        wireSelection();
        updateEditCount();
      } catch (err) { toast(err.message); }
    });
    function updateEditCount() {
      $('#itEditCount').textContent = edits.length
        ? `${edits.length} ${t('edit(s) applied. Preview above is the final image.', 'திருத்தங்கள் செய்யப்பட்டன.')}`
        : '';
    }
    function wireSelection() {
      const c = canvas();
      const box = $('#itBox');
      let start = null;
      const pos = (e) => {
        const r = c.getBoundingClientRect();
        const cx = e.clientX - r.left, cy = e.clientY - r.top;
        return { cx, cy, px: cx / r.width * c.width, py: cy / r.height * c.height };
      };
      c.onpointerdown = (e) => { start = pos(e); c.setPointerCapture(e.pointerId); };
      c.onpointermove = (e) => {
        if (!start) return;
        const p = pos(e);
        box.hidden = false;
        box.style.left = `${Math.min(start.cx, p.cx)}px`;
        box.style.top = `${Math.min(start.cy, p.cy)}px`;
        box.style.width = `${Math.abs(p.cx - start.cx)}px`;
        box.style.height = `${Math.abs(p.cy - start.cy)}px`;
      };
      c.onpointerup = (e) => {
        if (!start) return;
        const p = pos(e);
        selection = {
          x: Math.min(start.px, p.px), y: Math.min(start.py, p.py),
          w: Math.abs(p.px - start.px), h: Math.abs(p.py - start.py),
        };
        start = null;
        if (selection.w < 8 || selection.h < 8) { selection = null; box.hidden = true; return; }
        // Suggest size from box height and colour from the old text pixels.
        $('#itSize').value = Math.max(12, Math.round(selection.h * 0.72));
        $('#itColor').value = sampleTextColour(c, selection);
        $('#itNewText').focus();
        toast(t('Box selected. Type the new text and press Replace.', 'பெட்டி தேர்ந்தது. புதிய உரையை எழுதி மாற்று அழுத்தவும்.'));
      };
    }
    $('#itApply').addEventListener('click', () => {
      if (!selection) { toast(t('Drag a box around the old text first.', 'முதலில் பழைய உரையைச் சுற்றி பெட்டி வரையவும்.')); return; }
      const c = canvas();
      history.push(c.toDataURL('image/png'));
      const rect = { ...selection };
      inpaintRect(c, rect);
      const newText = $('#itNewText').value;
      if (newText.trim()) {
        const size = Number($('#itSize').value) || 40;
        const ctx = c.getContext('2d');
        ctx.font = `${$('#itItalic').checked ? 'italic ' : ''}${$('#itBold').checked ? 'bold ' : ''}${size}px system-ui, "Noto Sans Tamil", sans-serif`;
        ctx.fillStyle = $('#itColor').value;
        ctx.textBaseline = 'middle';
        ctx.fillText(newText, rect.x + 2, rect.y + rect.h / 2, rect.w * 1.6);
      }
      edits.push({ rect, newText });
      selection = null;
      $('#itBox').hidden = true;
      updateEditCount();
      logHistory('image-text', 'Replaced text on image', fileName);
      toast(t('Text replaced with blended background. Check the preview.',
        'பின்னணியுடன் கலந்து உரை மாற்றப்பட்டது. முன்னோட்டத்தைப் பார்க்கவும்.'));
    });
    $('#itUndo').addEventListener('click', async () => {
      const prev = history.pop();
      if (!prev) { toast(t('Nothing to undo.', 'மீட்டமைக்க எதுவும் இல்லை.')); return; }
      const image = await FN.loadImage(prev);
      const c = canvas();
      c.getContext('2d').drawImage(image, 0, 0);
      edits.pop();
      updateEditCount();
    });
    $('#itDownload').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget);
      try {
        download(await FN.convertImageBlob(canvas(), 'png'), `${fileName}-text-edited.png`);
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#itOcr').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget, t('Reading text… first time loads the reader', 'உரையைப் படிக்கிறது…'));
      const progress = $('#itProgress');
      progress.hidden = false;
      try {
        const text = await FN.ocrImage(canvas(), $('#itLangs').value, (pct, status) => {
          progress.firstElementChild.style.width = `${pct || 4}%`;
          $('#itOcrStatus').textContent = pct != null ? `${pct}%` : (status || '');
        });
        $('#itText').value = text;
        $('#itOcrStatus').textContent = text
          ? t('Text read. Please check and correct it below.', 'உரை படிக்கப்பட்டது. சரிபார்த்துத் திருத்தவும்.')
          : t('No text found. Try a clearer, closer photo.', 'உரை கிடைக்கவில்லை. தெளிவான புகைப்படம் முயலவும்.');
        logHistory('image-text', 'OCR extracted text', fileName);
      } catch (err) { toast(err.message); } finally { done(); progress.hidden = true; }
    });
    $('#itCopy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('#itText').value);
        toast(t('Text copied.', 'உரை நகலெடுக்கப்பட்டது.'));
      } catch { toast(t('Copy failed. Select the text and copy manually.', 'நகல் தோல்வி.')); }
    });
    $$('[data-it-exp]').forEach((b) => b.addEventListener('click', async () => {
      const kind = b.dataset.itExp;
      const text = $('#itText').value;
      if (!text.trim()) { toast(t('Read or type some text first.', 'முதலில் உரையைப் படிக்கவும் அல்லது எழுதவும்.')); return; }
      try {
        if (kind === 'txt') downloadText(text, `${fileName}-text.txt`);
        if (kind === 'docx') download(await FN.makeDocxBlob(text, fileName), `${fileName}-text.docx`);
        if (kind === 'pdf') download(await FN.makeTextPdfBlob(text, fileName), `${fileName}-text.pdf`);
      } catch (err) { toast(err.message); }
    }));
    $('#itToDoc').addEventListener('click', () => {
      sessionStorage.setItem('fn-doc-handoff', JSON.stringify({
        title: fileName, text: $('#itText').value,
      }));
      location.hash = '#/doc';
    });
  }

  FNTools.convert = convertTool;
  FNTools.imgtext = imgTextTool;
  FN.inpaintRect = inpaintRect;
})();
