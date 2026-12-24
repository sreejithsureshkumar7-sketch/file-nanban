'use strict';
/* File Nanban — Image to Document, Document to Image, PDF to Image,
   Image Editor, Compressor, Document Scanner. */
window.FNTools = window.FNTools || {};
(() => {
  const { t, esc, $, $$, toast, fmtSize, baseName, download, downloadText, loadLib,
    logHistory, saveProject, icon, toolHeader, busy, dropzone, wireDropzone } = FN;

  async function imagesToItems(files) {
    const items = [];
    for (const file of files) {
      if (!/^image\//.test(file.type)) continue;
      const img = await FN.fileToImage(file);
      items.push({ file, img, name: file.name });
    }
    return items;
  }
  async function itemToJpegPng(item, format = 'jpg', quality = 0.92) {
    const canvas = FN.makeCanvas(item.img.naturalWidth, item.img.naturalHeight);
    const ctx = canvas.getContext('2d');
    if (format === 'jpg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(item.img, 0, 0);
    const blob = await FN.convertImageBlob(canvas, format, quality);
    return {
      blob, type: format === 'png' ? 'image/png' : 'image/jpeg',
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width, height: canvas.height,
    };
  }
  function renderImageThumbs(container, items, onChange) {
    container.innerHTML = items.map((item, i) => `
      <div class="thumb">
        <img src="${item.img.src}" alt="${esc(item.name)}">
        <div class="small">${esc(item.name)}<br>${item.img.naturalWidth}×${item.img.naturalHeight}</div>
        <div class="thumb-actions">
          <button data-act="left" data-i="${i}" aria-label="Move left">&larr;</button>
          <button data-act="right" data-i="${i}" aria-label="Move right">&rarr;</button>
          <button data-act="del" data-i="${i}">${t('Delete', 'நீக்கு')}</button>
        </div>
      </div>`).join('');
    container.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.i);
      if (b.dataset.act === 'del') items.splice(i, 1);
      if (b.dataset.act === 'left' && i > 0) [items[i - 1], items[i]] = [items[i], items[i - 1]];
      if (b.dataset.act === 'right' && i < items.length - 1) [items[i + 1], items[i]] = [items[i], items[i + 1]];
      renderImageThumbs(container, items, onChange);
      if (onChange) onChange();
    }));
  }

  /* ================= IMAGE TO DOCUMENT ================= */
  function img2docTool(app) {
    let items = [];
    app.innerHTML = `${toolHeader('Image to Document', 'படத்திலிருந்து ஆவணம்',
      'Turn photos and pictures into a PDF or Word document. One image per page.',
      'புகைப்படங்களை PDF அல்லது Word ஆவணமாக மாற்றவும். ஒரு பக்கத்திற்கு ஒரு படம்.')}
      ${dropzone('i2dFiles', 'image/*', true, 'Choose image(s)', 'படங்களைத் தேர்ந்தெடுக்கவும்')}
      <div class="thumb-grid" id="i2dThumbs"></div>
      <div class="card">
        <div class="grid2">
          <label class="field"><span>${t('Page size', 'பக்க அளவு')}</span>
            <select class="input" id="i2dSize"><option value="a4">A4</option><option value="letter">Letter</option><option value="a5">A5</option></select></label>
          <label class="field"><span>${t('Orientation', 'திசை')}</span>
            <select class="input" id="i2dOrient">
              <option value="portrait">${t('Portrait (tall)', 'செங்குத்து')}</option>
              <option value="landscape">${t('Landscape (wide)', 'கிடைமட்டம்')}</option>
            </select></label>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="i2dPdf">${icon('download', 20)} ${t('Download PDF', 'PDF பதிவிறக்கம்')}</button>
          <button class="btn" id="i2dDocx">${t('Download DOCX', 'DOCX பதிவிறக்கம்')}</button>
          <button class="btn" id="i2dPptx">${t('Download PPTX (one image per slide)', 'PPTX பதிவிறக்கம்')}</button>
        </div>
      </div>`;
    wireDropzone('i2dFiles', async (files) => {
      items.push(...await imagesToItems(files));
      renderImageThumbs($('#i2dThumbs'), items);
      toast(`${items.length} ${t('image(s) ready.', 'படங்கள் தயார்.')}`);
    });
    const need = () => {
      if (!items.length) { toast(t('Choose at least one image first.', 'முதலில் ஒரு படத்தையாவது தேர்ந்தெடுக்கவும்.')); return false; }
      return true;
    };
    $('#i2dPdf').addEventListener('click', async (e) => {
      if (!need()) return;
      const done = busy(e.currentTarget);
      try {
        const parts = [];
        for (const item of items) parts.push(await itemToJpegPng(item, 'jpg'));
        download(await FN.makeImagesPdfBlob(parts, {
          pageSize: $('#i2dSize').value, orientation: $('#i2dOrient').value,
        }), 'images.pdf');
        logHistory('image-to-document', 'Images to PDF', `${items.length} images`);
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#i2dDocx').addEventListener('click', async (e) => {
      if (!need()) return;
      const done = busy(e.currentTarget);
      try {
        const parts = [];
        for (const item of items) parts.push(await itemToJpegPng(item, 'jpg'));
        download(await FN.makeDocxWithImagesBlob(parts, 'Images'), 'images.docx');
        logHistory('image-to-document', 'Images to DOCX', `${items.length} images`);
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#i2dPptx').addEventListener('click', async (e) => {
      if (!need()) return;
      const done = busy(e.currentTarget);
      try {
        const slides = [];
        for (const item of items) {
          const part = await itemToJpegPng(item, 'jpg');
          let binary = '';
          for (let i = 0; i < part.bytes.length; i += 0x8000) {
            binary += String.fromCharCode(...part.bytes.subarray(i, i + 0x8000));
          }
          slides.push({ title: '', bullets: [], imageData: `data:image/jpeg;base64,${btoa(binary)}` });
        }
        download(await FN.makePptxBlob(slides, 'light', 'Images'), 'images.pptx');
        logHistory('image-to-document', 'Images to PPTX', `${items.length} images`);
      } catch (err) { toast(err.message); } finally { done(); }
    });
  }

  /* ================= DOCUMENT TO IMAGE ================= */
  function renderTextPages(text, title) {
    const W = 1240, H = 1754, M = 110; // A4 at ~150dpi
    const lines = FN.wrapLines(text, 78);
    const perPage = 44;
    const pages = [];
    for (let start = 0; start < Math.max(lines.length, 1); start += perPage) {
      const canvas = FN.makeCanvas(W, H);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#1849A9';
      ctx.font = 'bold 44px Georgia, "Noto Sans Tamil", serif';
      if (start === 0 && title) ctx.fillText(title.slice(0, 42), M, M + 10);
      ctx.fillStyle = '#101828';
      ctx.font = '30px Georgia, "Noto Sans Tamil", serif';
      let y = start === 0 && title ? M + 96 : M + 30;
      for (const line of lines.slice(start, start + perPage)) {
        if (line) ctx.fillText(line, M, y);
        y += 46;
      }
      ctx.fillStyle = '#667085'; ctx.font = '24px sans-serif';
      ctx.fillText(`${pages.length + 1}`, W / 2, H - 50);
      pages.push(canvas);
      if (!lines.length) break;
    }
    return pages;
  }
  FN.renderTextPages = renderTextPages;

  function doc2imgTool(app) {
    let pageCanvases = [];
    app.innerHTML = `${toolHeader('Document to Image', 'ஆவணத்திலிருந்து படம்',
      'Turn a document into PNG page images. Type or paste text, or open a .docx / .txt file.',
      'ஆவணத்தை PNG பக்கப் படங்களாக மாற்றவும். உரையைத் தட்டச்சு செய்யவும் அல்லது .docx / .txt திறக்கவும்.')}
      ${dropzone('d2iFile', '.docx,.txt,.md', false, 'Open .docx / .txt (optional)', '.docx / .txt திறக்கவும் (விருப்பம்)')}
      <div class="card">
        <label class="field"><span>${t('Title', 'தலைப்பு')}</span>
          <input class="input" id="d2iTitle" value="${t('My Document', 'என் ஆவணம்')}"></label>
        <label class="field"><span>${t('Document text', 'ஆவண உரை')}</span>
          <textarea class="input" id="d2iText" rows="10" placeholder="${t('Type or paste your document here…', 'உங்கள் ஆவணத்தை இங்கே எழுதவும்…')}"></textarea></label>
        <div class="btn-row">
          <button class="btn btn-primary" id="d2iMake">${t('Make page images', 'பக்கப் படங்களை உருவாக்கு')}</button>
          <button class="btn" id="d2iZip" disabled>${t('Download all as ZIP', 'அனைத்தையும் ZIP ஆகப் பதிவிறக்கு')}</button>
        </div>
        <div class="thumb-grid" id="d2iPages"></div>
      </div>`;
    wireDropzone('d2iFile', async (files) => {
      const file = files[0];
      try {
        if (/\.docx$/i.test(file.name)) {
          const { text } = await FN.readDocx(file);
          $('#d2iText').value = text;
        } else $('#d2iText').value = await file.text();
        $('#d2iTitle').value = baseName(file.name);
        toast(t('Document loaded. Now make the page images.', 'ஆவணம் ஏற்றப்பட்டது. இப்போது பக்கப் படங்களை உருவாக்கவும்.'));
      } catch (err) { toast(err.message); }
    });
    $('#d2iMake').addEventListener('click', () => {
      const text = $('#d2iText').value.trim();
      if (!text) { toast(t('Type some text first.', 'முதலில் உரையை எழுதவும்.')); return; }
      pageCanvases = renderTextPages(text, $('#d2iTitle').value.trim());
      $('#d2iPages').innerHTML = pageCanvases.map((c, i) => `
        <div class="thumb"><img src="${c.toDataURL('image/png')}" alt="${t('Page', 'பக்கம்')} ${i + 1}">
          <div class="thumb-actions"><button data-page="${i}">${icon('download', 16)} PNG ${i + 1}</button></div>
        </div>`).join('');
      $$('#d2iPages [data-page]').forEach((b) => b.addEventListener('click', async () => {
        const i = Number(b.dataset.page);
        download(await FN.canvasBlob(pageCanvases[i], 'image/png'), `page-${i + 1}.png`);
      }));
      $('#d2iZip').disabled = false;
      logHistory('document-to-image', 'Document to PNG pages', `${pageCanvases.length} pages`);
      toast(`${pageCanvases.length} ${t('page image(s) ready.', 'பக்கப் படங்கள் தயார்.')}`);
    });
    $('#d2iZip').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget);
      try {
        const items = [];
        for (let i = 0; i < pageCanvases.length; i++) {
          items.push({ name: `page-${i + 1}.png`, blob: await FN.canvasBlob(pageCanvases[i], 'image/png') });
        }
        download(await FN.zipBlobs(items), 'document-pages.zip');
      } catch (err) { toast(err.message); } finally { done(); }
    });
  }

  /* ================= PDF TO IMAGE ================= */
  function pdf2imgTool(app) {
    let doc = null, fileName = 'document', pageBlobs = [];
    app.innerHTML = `${toolHeader('PDF to Image', 'PDF இலிருந்து படம்',
      'Turn every PDF page into a PNG or JPG image.',
      'ஒவ்வொரு PDF பக்கத்தையும் PNG அல்லது JPG படமாக மாற்றவும்.')}
      ${dropzone('p2iFile', 'application/pdf,.pdf', false, 'Choose a PDF file', 'PDF கோப்பைத் தேர்ந்தெடுக்கவும்')}
      <div class="card">
        <div class="grid2">
          <label class="field"><span>${t('Image format', 'பட வடிவம்')}</span>
            <select class="input" id="p2iFormat"><option value="png">PNG</option><option value="jpg">JPG</option></select></label>
          <label class="field"><span>${t('Quality / size', 'தரம் / அளவு')}</span>
            <select class="input" id="p2iScale">
              <option value="1">${t('Normal (fast)', 'சாதாரணம்')}</option>
              <option value="2" selected>${t('High', 'உயர் தரம்')}</option>
              <option value="3">${t('Very high (slow)', 'மிக உயர் தரம்')}</option>
            </select></label>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="p2iMake" disabled>${t('Make images', 'படங்களை உருவாக்கு')}</button>
          <button class="btn" id="p2iZip" disabled>${t('Download all as ZIP', 'அனைத்தையும் ZIP ஆகப் பதிவிறக்கு')}</button>
        </div>
        <p class="muted" id="p2iInfo"></p>
        <div class="thumb-grid" id="p2iPages"></div>
      </div>`;
    wireDropzone('p2iFile', async (files) => {
      try {
        doc = await FN.openPdf(files[0]);
        fileName = baseName(files[0].name);
        $('#p2iInfo').textContent = `${files[0].name} — ${doc.numPages} ${t('page(s)', 'பக்கங்கள்')}`;
        $('#p2iMake').disabled = false;
      } catch (err) { toast(err.message); }
    });
    $('#p2iMake').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget, t('Making images…', 'படங்கள் உருவாகின்றன…'));
      try {
        const format = $('#p2iFormat').value;
        const scale = Number($('#p2iScale').value);
        pageBlobs = [];
        const thumbs = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const canvas = await FN.renderPdfPage(page, scale);
          const blob = await FN.convertImageBlob(canvas, format, 0.92);
          pageBlobs.push({ name: `${fileName}-page-${i}.${format}`, blob });
          thumbs.push(canvas.toDataURL('image/jpeg', 0.7));
          $('#p2iInfo').textContent = `${i} / ${doc.numPages}`;
        }
        $('#p2iPages').innerHTML = thumbs.map((src, i) => `
          <div class="thumb"><img src="${src}" alt="${t('Page', 'பக்கம்')} ${i + 1}">
            <div class="small">${esc(pageBlobs[i].name)} · ${fmtSize(pageBlobs[i].blob.size)}</div>
            <div class="thumb-actions"><button data-page="${i}">${icon('download', 16)} ${format.toUpperCase()}</button></div>
          </div>`).join('');
        $$('#p2iPages [data-page]').forEach((b) => b.addEventListener('click', () => {
          const item = pageBlobs[Number(b.dataset.page)];
          download(item.blob, item.name);
        }));
        $('#p2iZip').disabled = false;
        logHistory('pdf-to-image', `PDF to ${format.toUpperCase()}`, `${doc.numPages} pages`);
        toast(t('Images ready.', 'படங்கள் தயார்.'));
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#p2iZip').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget);
      try { download(await FN.zipBlobs(pageBlobs), `${fileName}-images.zip`); }
      catch (err) { toast(err.message); } finally { done(); }
    });
  }

  /* ================= IMAGE EDITOR ================= */
  function imageTool(app) {
    let img = null, fileName = 'image';
    const st = { rotate: 0, flipX: 1, crop: { l: 0, t: 0, r: 0, b: 0 },
      brightness: 100, contrast: 100, saturation: 100, grayscale: 0, sepia: 0, blur: 0,
      text: '', textSize: 48, textColor: '#ffffff', textPos: 'bottom' };
    app.innerHTML = `${toolHeader('Image Editor', 'படத் திருத்தி',
      'Crop, rotate, resize, adjust colours, add text, and convert between PNG, JPG and WebP.',
      'வெட்ட, சுழற்ற, அளவு மாற்ற, நிறங்களைச் சரிசெய்ய, உரை சேர்க்க, PNG/JPG/WebP மாற்றவும்.')}
      ${dropzone('imgFile', 'image/*', false, 'Choose an image', 'படத்தைத் தேர்ந்தெடுக்கவும்')}
      <div id="imgMain" hidden>
        <p class="canvas-wrap"><canvas id="imgCanvas" class="preview"></canvas></p>
        <div class="card">
          <h3>${t('Crop (percent from each side)', 'வெட்டு (ஒவ்வொரு பக்கத்திலிருந்தும் சதவீதம்)')}</h3>
          ${['l', 't', 'r', 'b'].map((k) => `
            <div class="range-row"><label>${{ l: t('Left', 'இடது'), t: t('Top', 'மேல்'), r: t('Right', 'வலது'), b: t('Bottom', 'கீழ்') }[k]}</label>
            <input type="range" min="0" max="45" value="0" data-crop="${k}"><output>0%</output></div>`).join('')}
          <div class="btn-row">
            <button class="btn btn-small" id="rotL">&#8634; ${t('Rotate left', 'இடது சுழற்று')}</button>
            <button class="btn btn-small" id="rotR">&#8635; ${t('Rotate right', 'வலது சுழற்று')}</button>
            <button class="btn btn-small" id="flip">${t('Flip sideways', 'பக்கவாட்டில் திருப்பு')}</button>
          </div>
          <h3>${t('Colours', 'நிறங்கள்')}</h3>
          ${[['brightness', t('Brightness', 'வெளிச்சம்'), 0, 200], ['contrast', t('Contrast', 'மாறுபாடு'), 0, 200],
             ['saturation', t('Saturation', 'நிறச் செறிவு'), 0, 200], ['grayscale', t('Black & white', 'கருப்பு வெள்ளை'), 0, 100],
             ['sepia', 'Sepia', 0, 100], ['blur', t('Blur', 'மங்கல்'), 0, 10]].map(([k, label, min, max]) => `
            <div class="range-row"><label>${label}</label>
            <input type="range" min="${min}" max="${max}" value="${st[k]}" data-filter="${k}"><output>${st[k]}</output></div>`).join('')}
          <div class="grid2">
            <label class="field"><span>${t('New width in pixels (empty = original)', 'புதிய அகலம் (காலி = அசல்)')}</span>
              <input class="input" id="imgWidth" type="number" min="16" placeholder="${t('Example: 1080', 'எடுத்துக்காட்டு: 1080')}"></label>
            <label class="field"><span>${t('Download format', 'பதிவிறக்க வடிவம்')}</span>
              <select class="input" id="imgFormat"><option value="png">PNG</option><option value="jpg">JPG</option><option value="webp">WebP</option></select></label>
          </div>
          <h3>${t('Text on image', 'படத்தில் உரை')}</h3>
          <div class="grid3">
            <label class="field"><span>${t('Text', 'உரை')}</span><input class="input" id="imgText"></label>
            <label class="field"><span>${t('Text size', 'உரை அளவு')}</span>
              <input class="input" id="imgTextSize" type="number" min="12" max="300" value="48"></label>
            <label class="field"><span>${t('Text colour / position', 'உரை நிறம் / இடம்')}</span>
              <span class="flex-gap">
                <input class="input color-input" id="imgTextColor" type="color" value="#ffffff" aria-label="Text colour">
                <select class="input" id="imgTextPos">
                  <option value="bottom">${t('Bottom', 'கீழே')}</option>
                  <option value="centre">${t('Centre', 'நடுவில்')}</option>
                  <option value="top">${t('Top', 'மேலே')}</option>
                </select></span></label>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" id="imgDownload">${icon('download', 20)} ${t('Download edited image', 'திருத்திய படம் பதிவிறக்கம்')}</button>
            <button class="btn" id="imgReset">${t('Reset all', 'அனைத்தையும் மீட்டமை')}</button>
          </div>
        </div>
      </div>`;

    function draw() {
      if (!img) return;
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const sx = iw * st.crop.l / 100, sy = ih * st.crop.t / 100;
      const sw = iw * (1 - (st.crop.l + st.crop.r) / 100);
      const sh = ih * (1 - (st.crop.t + st.crop.b) / 100);
      const rotated = st.rotate % 180 !== 0;
      const targetW = Number($('#imgWidth').value) || (rotated ? sh : sw);
      const scale = targetW / (rotated ? sh : sw);
      const canvas = $('#imgCanvas');
      canvas.width = Math.round((rotated ? sh : sw) * scale);
      canvas.height = Math.round((rotated ? sw : sh) * scale);
      const ctx = canvas.getContext('2d');
      ctx.filter = `brightness(${st.brightness}%) contrast(${st.contrast}%) saturate(${st.saturation}%) grayscale(${st.grayscale}%) sepia(${st.sepia}%) blur(${st.blur}px)`;
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(st.rotate * Math.PI / 180);
      ctx.scale(st.flipX, 1);
      ctx.drawImage(img, sx, sy, sw, sh, -sw * scale / 2, -sh * scale / 2, sw * scale, sh * scale);
      ctx.restore();
      ctx.filter = 'none';
      if (st.text.trim()) {
        ctx.font = `bold ${st.textSize}px system-ui, "Noto Sans Tamil", sans-serif`;
        ctx.textAlign = 'center';
        const y = st.textPos === 'top' ? st.textSize + 16
          : st.textPos === 'centre' ? canvas.height / 2 : canvas.height - 24;
        ctx.lineWidth = Math.max(2, st.textSize / 12);
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.strokeText(st.text, canvas.width / 2, y);
        ctx.fillStyle = st.textColor;
        ctx.fillText(st.text, canvas.width / 2, y);
      }
    }
    wireDropzone('imgFile', async (files) => {
      try {
        img = await FN.fileToImage(files[0]);
        fileName = baseName(files[0].name);
        $('#imgMain').hidden = false;
        draw();
      } catch (err) { toast(err.message); }
    });
    $$('[data-crop]').forEach((r) => r.addEventListener('input', () => {
      st.crop[r.dataset.crop] = Number(r.value);
      r.nextElementSibling.textContent = `${r.value}%`;
      draw();
    }));
    $$('[data-filter]').forEach((r) => r.addEventListener('input', () => {
      st[r.dataset.filter] = Number(r.value);
      r.nextElementSibling.textContent = r.value;
      draw();
    }));
    $('#rotL').addEventListener('click', () => { st.rotate = (st.rotate + 270) % 360; draw(); });
    $('#rotR').addEventListener('click', () => { st.rotate = (st.rotate + 90) % 360; draw(); });
    $('#flip').addEventListener('click', () => { st.flipX *= -1; draw(); });
    $('#imgWidth').addEventListener('input', draw);
    $('#imgText').addEventListener('input', (e) => { st.text = e.target.value; draw(); });
    $('#imgTextSize').addEventListener('input', (e) => { st.textSize = Number(e.target.value) || 48; draw(); });
    $('#imgTextColor').addEventListener('input', (e) => { st.textColor = e.target.value; draw(); });
    $('#imgTextPos').addEventListener('change', (e) => { st.textPos = e.target.value; draw(); });
    $('#imgReset').addEventListener('click', () => location.reload());
    $('#imgDownload').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget);
      try {
        const format = $('#imgFormat').value;
        download(await FN.convertImageBlob($('#imgCanvas'), format, 0.92), `${fileName}-edited.${format}`);
        logHistory('image-editor', 'Edited image', format.toUpperCase());
      } catch (err) { toast(err.message); } finally { done(); }
    });
  }

  /* ================= COMPRESSOR ================= */
  function compressTool(app) {
    let tab = 'image';
    app.innerHTML = `${toolHeader('Compressor', 'சுருக்கி',
      'Make images, PDFs and file groups smaller. You always see the size before and after.',
      'படங்கள், PDF மற்றும் கோப்புகளைச் சிறியதாக்கவும். முன்/பின் அளவு எப்போதும் காட்டப்படும்.')}
      <div class="btn-row">
        <button class="chip active" data-ctab="image">${t('Image', 'படம்')}</button>
        <button class="chip" data-ctab="pdf">PDF</button>
        <button class="chip" data-ctab="zip">${t('Files to ZIP', 'கோப்புகளை ZIP ஆக்கு')}</button>
      </div>
      <section id="ctabImage"></section>
      <section id="ctabPdf" hidden></section>
      <section id="ctabZip" hidden></section>`;
    $$('[data-ctab]').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.ctab;
      $$('[data-ctab]').forEach((x) => x.classList.toggle('active', x === b));
      $('#ctabImage').hidden = tab !== 'image';
      $('#ctabPdf').hidden = tab !== 'pdf';
      $('#ctabZip').hidden = tab !== 'zip';
    }));

    /* --- image compressor --- */
    let cImg = null, cFile = null, cResult = null;
    $('#ctabImage').innerHTML = `
      ${dropzone('cImgFile', 'image/*', false, 'Choose an image', 'படத்தைத் தேர்ந்தெடுக்கவும்')}
      <div class="card" id="cImgCard" hidden>
        <div class="range-row"><label>${t('Quality', 'தரம்')}</label>
          <input type="range" id="cQuality" min="10" max="95" value="75"><output id="cQualityOut">75%</output></div>
        <div class="grid2">
          <label class="field"><span>${t('Maximum width (pixels)', 'அதிகபட்ச அகலம்')}</span>
            <input class="input" id="cMaxWidth" type="number" min="100" placeholder="${t('Example: 1280', 'எடுத்துக்காட்டு: 1280')}"></label>
          <label class="field"><span>${t('Target size in KB (optional)', 'இலக்கு அளவு KB (விருப்பம்)')}</span>
            <input class="input" id="cTarget" type="number" min="10" placeholder="${t('Example: 100', 'எடுத்துக்காட்டு: 100')}"></label>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="cRun">${t('Compress image', 'படத்தைச் சுருக்கு')}</button>
          <button class="btn" id="cDownload" disabled>${icon('download', 20)} ${t('Download compressed', 'சுருக்கியதைப் பதிவிறக்கு')}</button>
        </div>
        <div class="size-compare" id="cSizes"></div>
        <p class="canvas-wrap"><canvas id="cCanvas" class="preview"></canvas></p>
      </div>`;
    wireDropzone('cImgFile', async (files) => {
      cFile = files[0];
      cImg = await FN.fileToImage(cFile);
      $('#cImgCard').hidden = false;
      $('#cSizes').innerHTML = `<span>${t('Original', 'அசல்')}: <strong>${fmtSize(cFile.size)}</strong></span>
        <span class="muted">${cImg.naturalWidth}×${cImg.naturalHeight}</span>`;
    });
    $('#cQuality').addEventListener('input', (e) => { $('#cQualityOut').textContent = `${e.target.value}%`; });
    async function compressImageOnce(quality, maxWidth) {
      let w = cImg.naturalWidth, h = cImg.naturalHeight;
      if (maxWidth && w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
      const canvas = FN.makeCanvas(w, h);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(cImg, 0, 0, w, h);
      const blob = await FN.canvasBlob(canvas, 'image/jpeg', quality);
      return { blob, canvas };
    }
    $('#cRun').addEventListener('click', async (e) => {
      if (!cImg) return;
      const done = busy(e.currentTarget);
      try {
        const maxWidth = Number($('#cMaxWidth').value) || 0;
        const targetKB = Number($('#cTarget').value) || 0;
        let quality = Number($('#cQuality').value) / 100;
        let result = await compressImageOnce(quality, maxWidth);
        if (targetKB) {
          // Binary-search quality, then shrink width if still too big.
          let lo = 0.08, hi = 0.95, width = maxWidth;
          for (let i = 0; i < 9; i++) {
            quality = (lo + hi) / 2;
            result = await compressImageOnce(quality, width);
            if (result.blob.size > targetKB * 1024) hi = quality; else lo = quality;
          }
          let guard = 0;
          while (result.blob.size > targetKB * 1024 && guard < 6) {
            width = Math.round((width || cImg.naturalWidth) * 0.8);
            result = await compressImageOnce(0.6, width);
            guard += 1;
          }
        }
        cResult = result.blob;
        const preview = $('#cCanvas');
        preview.width = result.canvas.width; preview.height = result.canvas.height;
        preview.getContext('2d').drawImage(result.canvas, 0, 0);
        const saved = Math.round((1 - cResult.size / cFile.size) * 100);
        $('#cSizes').innerHTML = `
          <span>${t('Original', 'அசல்')}: <strong>${fmtSize(cFile.size)}</strong></span>
          <span>${t('Compressed', 'சுருக்கியது')}: <strong>${fmtSize(cResult.size)}</strong></span>
          <span class="saved">${saved > 0 ? `${saved}% ${t('smaller', 'சிறியது')}` : t('Not smaller — try lower quality', 'சிறியதாகவில்லை — தரத்தைக் குறைக்கவும்')}</span>`;
        $('#cDownload').disabled = false;
        logHistory('compressor', 'Compressed image', `${fmtSize(cFile.size)} to ${fmtSize(cResult.size)}`);
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#cDownload').addEventListener('click', () => {
      if (cResult) download(cResult, `${baseName(cFile.name)}-compressed.jpg`);
    });

    /* --- PDF compressor --- */
    let pdfFile = null, pdfResult = null;
    $('#ctabPdf').innerHTML = `
      ${dropzone('cPdfFile', 'application/pdf,.pdf', false, 'Choose a PDF', 'PDF தேர்ந்தெடுக்கவும்')}
      <div class="card" id="cPdfCard" hidden>
        <label class="field"><span>${t('Method', 'முறை')}</span>
          <select class="input" id="cPdfMethod">
            <option value="optimise">${t('Optimise file (keeps text selectable)', 'கோப்பை மேம்படுத்து (உரை தேர்ந்தெடுக்கலாம்)')}</option>
            <option value="raster">${t('Make pages into smaller pictures (best for scanned/photo PDFs; text becomes picture)', 'பக்கங்களைச் சிறிய படங்களாக்கு (ஸ்கேன் PDF க்கு சிறந்தது)')}</option>
          </select></label>
        <div class="range-row"><label>${t('Picture quality', 'படத் தரம்')}</label>
          <input type="range" id="cPdfQuality" min="30" max="90" value="65"><output id="cPdfQualityOut">65%</output></div>
        <div class="btn-row">
          <button class="btn btn-primary" id="cPdfRun">${t('Compress PDF', 'PDF ஐச் சுருக்கு')}</button>
          <button class="btn" id="cPdfDownload" disabled>${icon('download', 20)} ${t('Download compressed PDF', 'சுருக்கிய PDF பதிவிறக்கம்')}</button>
        </div>
        <div class="size-compare" id="cPdfSizes"></div>
        <p class="muted small">${t('Honest note: a text PDF is already small, so optimising may save little. The picture method usually saves much more on scanned PDFs.',
          'குறிப்பு: உரை PDF ஏற்கனவே சிறியது. ஸ்கேன் PDF களில் பட முறை அதிகம் சேமிக்கும்.')}</p>
      </div>`;
    wireDropzone('cPdfFile', (files) => {
      pdfFile = files[0];
      $('#cPdfCard').hidden = false;
      $('#cPdfSizes').innerHTML = `<span>${esc(pdfFile.name)}: <strong>${fmtSize(pdfFile.size)}</strong></span>`;
    });
    $('#cPdfQuality').addEventListener('input', (e) => { $('#cPdfQualityOut').textContent = `${e.target.value}%`; });
    $('#cPdfRun').addEventListener('click', async (e) => {
      if (!pdfFile) return;
      const done = busy(e.currentTarget, t('Compressing…', 'சுருக்குகிறது…'));
      try {
        if ($('#cPdfMethod').value === 'optimise') {
          await loadLib('pdflib');
          const { PDFDocument } = window.PDFLib;
          const doc = await PDFDocument.load(await pdfFile.arrayBuffer());
          const bytes = await doc.save({ useObjectStreams: true });
          pdfResult = new Blob([bytes], { type: 'application/pdf' });
        } else {
          const quality = Number($('#cPdfQuality').value) / 100;
          const doc = await FN.openPdf(pdfFile);
          const parts = [];
          for (let i = 1; i <= doc.numPages; i++) {
            const page = await doc.getPage(i);
            const canvas = await FN.renderPdfPage(page, 1.5);
            const blob = await FN.convertImageBlob(canvas, 'jpg', quality);
            parts.push({ blob, type: 'image/jpeg', bytes: new Uint8Array(await blob.arrayBuffer()) });
          }
          // Page size follows first page proportions via A4 default.
          pdfResult = await FN.makeImagesPdfBlob(parts, { pageSize: 'a4', orientation: 'portrait' });
        }
        const saved = Math.round((1 - pdfResult.size / pdfFile.size) * 100);
        $('#cPdfSizes').innerHTML = `
          <span>${t('Original', 'அசல்')}: <strong>${fmtSize(pdfFile.size)}</strong></span>
          <span>${t('Compressed', 'சுருக்கியது')}: <strong>${fmtSize(pdfResult.size)}</strong></span>
          <span class="saved">${saved > 0 ? `${saved}% ${t('smaller', 'சிறியது')}` : t('Not smaller with this method', 'இந்த முறையில் சிறியதாகவில்லை')}</span>`;
        $('#cPdfDownload').disabled = false;
        logHistory('compressor', 'Compressed PDF', `${fmtSize(pdfFile.size)} to ${fmtSize(pdfResult.size)}`);
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#cPdfDownload').addEventListener('click', () => {
      if (pdfResult) download(pdfResult, `${baseName(pdfFile.name)}-compressed.pdf`);
    });

    /* --- ZIP compressor --- */
    let zipFiles = [], zipResult = null;
    $('#ctabZip').innerHTML = `
      ${dropzone('cZipFiles', '*/*', true, 'Choose files to put in a ZIP', 'ZIP இல் வைக்க கோப்புகளைத் தேர்ந்தெடுக்கவும்')}
      <div class="card" id="cZipCard" hidden>
        <ul class="list" id="cZipList"></ul>
        <div class="btn-row">
          <button class="btn btn-primary" id="cZipRun">${t('Make ZIP', 'ZIP உருவாக்கு')}</button>
          <button class="btn" id="cZipDownload" disabled>${icon('download', 20)} ${t('Download ZIP', 'ZIP பதிவிறக்கம்')}</button>
        </div>
        <div class="size-compare" id="cZipSizes"></div>
        <p class="muted small">${t('Photos, PDFs and Office files are already compressed, so ZIP may save only a little on them. Text files shrink a lot.',
          'புகைப்படங்கள், PDF ஏற்கனவே சுருக்கப்பட்டவை. உரைக் கோப்புகள் நன்றாகச் சுருங்கும்.')}</p>
      </div>`;
    wireDropzone('cZipFiles', (files) => {
      zipFiles.push(...files);
      $('#cZipCard').hidden = false;
      $('#cZipList').innerHTML = zipFiles.map((f, i) =>
        `<li><span class="grow">${esc(f.name)}</span><span class="muted">${fmtSize(f.size)}</span>
         <button class="btn btn-small btn-danger" data-zdel="${i}">${t('Remove', 'நீக்கு')}</button></li>`).join('');
      $$('#cZipList [data-zdel]').forEach((b) => b.addEventListener('click', () => {
        zipFiles.splice(Number(b.dataset.zdel), 1);
        $('#cZipList').innerHTML = '';
        zipFiles = zipFiles.slice();
        wireDropzoneRefresh();
      }));
      function wireDropzoneRefresh() {
        $('#cZipList').innerHTML = zipFiles.map((f) =>
          `<li><span class="grow">${esc(f.name)}</span><span class="muted">${fmtSize(f.size)}</span></li>`).join('');
      }
    });
    $('#cZipRun').addEventListener('click', async (e) => {
      if (!zipFiles.length) return;
      const done = busy(e.currentTarget);
      try {
        zipResult = await FN.zipBlobs(zipFiles.map((f) => ({ name: f.name, blob: f })));
        const total = zipFiles.reduce((s, f) => s + f.size, 0);
        const saved = Math.round((1 - zipResult.size / total) * 100);
        $('#cZipSizes').innerHTML = `
          <span>${t('Files total', 'கோப்புகள் மொத்தம்')}: <strong>${fmtSize(total)}</strong></span>
          <span>ZIP: <strong>${fmtSize(zipResult.size)}</strong></span>
          <span class="saved">${saved > 0 ? `${saved}% ${t('smaller', 'சிறியது')}` : ''}</span>`;
        $('#cZipDownload').disabled = false;
        logHistory('compressor', 'Made ZIP', `${zipFiles.length} files`);
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#cZipDownload').addEventListener('click', () => {
      if (zipResult) download(zipResult, 'files.zip');
    });
  }

  /* ================= DOCUMENT SCANNER ================= */
  function scannerTool(app) {
    let pages = []; // {canvas, mode}
    let stream = null;
    app.innerHTML = `${toolHeader('Document Scanner', 'ஆவண ஸ்கேனர்',
      'Scan documents with your camera or photos, clean them up, and download one PDF. Text reading (OCR) is available in the Image Text Editor and PDF text tools.',
      'கேமரா அல்லது புகைப்படங்களால் ஆவணங்களை ஸ்கேன் செய்து, சுத்தம் செய்து, ஒரு PDF ஆகப் பதிவிறக்கவும்.')}
      <div class="card">
        <div class="btn-row">
          <button class="btn btn-primary" id="scanCamStart">${icon('camera', 20)} ${t('Open camera', 'கேமராவைத் திற')}</button>
          <button class="btn" id="scanCapture" disabled>${t('Capture page', 'பக்கத்தைப் பிடி')}</button>
          <button class="btn" id="scanCamStop" disabled>${t('Close camera', 'கேமராவை மூடு')}</button>
        </div>
        <video class="camera" id="scanVideo" playsinline hidden></video>
        <p class="muted small" id="scanCamNote">${t('Camera needs your permission and works on HTTPS or localhost. No camera? Add photos below instead.',
          'கேமராவுக்கு உங்கள் அனுமதி தேவை. கேமரா இல்லையெனில் கீழே புகைப்படங்களைச் சேர்க்கவும்.')}</p>
        ${dropzone('scanFiles', 'image/*', true, 'Add document photo(s)', 'ஆவணப் புகைப்படங்களைச் சேர்க்கவும்')}
      </div>
      <div class="card" id="scanCard" hidden>
        <h3>${t('Scanned pages', 'ஸ்கேன் செய்த பக்கங்கள்')} (<span id="scanCount">0</span>)</h3>
        <div class="thumb-grid" id="scanThumbs"></div>
        <div class="btn-row">
          <button class="btn btn-primary" id="scanPdf">${icon('download', 20)} ${t('Download scanned PDF', 'ஸ்கேன் PDF பதிவிறக்கம்')}</button>
          <button class="btn" id="scanImages">${t('Download page images (ZIP)', 'பக்கப் படங்கள் (ZIP)')}</button>
          <button class="btn" id="scanSave">${icon('save', 20)} ${t('Save scan record', 'ஸ்கேன் பதிவைச் சேமி')}</button>
        </div>
      </div>`;

    function enhance(canvas, mode) {
      if (mode === 'colour') return canvas;
      const out = FN.makeCanvas(canvas.width, canvas.height);
      const ctx = out.getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      const imgData = ctx.getImageData(0, 0, out.width, out.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (mode === 'bw') g = g > 165 ? 255 : 0;
        else g = Math.max(0, Math.min(255, (g - 128) * 1.25 + 140)); // grey + contrast/brighten
        d[i] = d[i + 1] = d[i + 2] = g;
      }
      ctx.putImageData(imgData, 0, 0);
      return out;
    }
    function renderPages() {
      $('#scanCard').hidden = pages.length === 0;
      $('#scanCount').textContent = pages.length;
      $('#scanThumbs').innerHTML = pages.map((p, i) => `
        <div class="thumb">
          <img src="${enhance(p.canvas, p.mode).toDataURL('image/jpeg', 0.8)}" alt="${t('Page', 'பக்கம்')} ${i + 1}">
          <div class="small">${t('Page', 'பக்கம்')} ${i + 1}</div>
          <select data-mode="${i}" class="input" aria-label="Scan mode">
            <option value="colour" ${p.mode === 'colour' ? 'selected' : ''}>${t('Colour', 'நிறம்')}</option>
            <option value="grey" ${p.mode === 'grey' ? 'selected' : ''}>${t('Grey document', 'சாம்பல் ஆவணம்')}</option>
            <option value="bw" ${p.mode === 'bw' ? 'selected' : ''}>${t('Black & white', 'கருப்பு வெள்ளை')}</option>
          </select>
          <div class="thumb-actions">
            <button data-act="left" data-i="${i}" aria-label="Move left">&larr;</button>
            <button data-act="right" data-i="${i}" aria-label="Move right">&rarr;</button>
            <button data-act="rotate" data-i="${i}" aria-label="Rotate">&#8635;</button>
            <button data-act="crop" data-i="${i}">${t('Crop edges', 'ஓரம் வெட்டு')}</button>
            <button data-act="del" data-i="${i}">${t('Delete', 'நீக்கு')}</button>
          </div>
        </div>`).join('');
      $$('#scanThumbs [data-mode]').forEach((s) => s.addEventListener('change', () => {
        pages[Number(s.dataset.mode)].mode = s.value; renderPages();
      }));
      $$('#scanThumbs [data-act]').forEach((b) => b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        const act = b.dataset.act;
        if (act === 'del') pages.splice(i, 1);
        if (act === 'left' && i > 0) [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]];
        if (act === 'right' && i < pages.length - 1) [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]];
        if (act === 'rotate') {
          const src = pages[i].canvas;
          const out = FN.makeCanvas(src.height, src.width);
          const ctx = out.getContext('2d');
          ctx.translate(out.width / 2, out.height / 2);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(src, -src.width / 2, -src.height / 2);
          pages[i].canvas = out;
        }
        if (act === 'crop') {
          const src = pages[i].canvas;
          const mx = Math.round(src.width * 0.06), my = Math.round(src.height * 0.06);
          const out = FN.makeCanvas(src.width - mx * 2, src.height - my * 2);
          out.getContext('2d').drawImage(src, mx, my, out.width, out.height, 0, 0, out.width, out.height);
          pages[i].canvas = out;
        }
        renderPages();
      }));
    }
    function addCanvas(canvas) {
      // Cap very large photos for speed/memory.
      const maxSide = 2200;
      if (Math.max(canvas.width, canvas.height) > maxSide) {
        const scale = maxSide / Math.max(canvas.width, canvas.height);
        const out = FN.makeCanvas(canvas.width * scale, canvas.height * scale);
        out.getContext('2d').drawImage(canvas, 0, 0, out.width, out.height);
        canvas = out;
      }
      pages.push({ canvas, mode: 'grey' });
      renderPages();
    }
    wireDropzone('scanFiles', async (files) => {
      for (const file of files) {
        if (!/^image\//.test(file.type)) continue;
        const img = await FN.fileToImage(file);
        const canvas = FN.makeCanvas(img.naturalWidth, img.naturalHeight);
        canvas.getContext('2d').drawImage(img, 0, 0);
        addCanvas(canvas);
      }
      toast(`${pages.length} ${t('page(s) in the scan.', 'பக்கங்கள் ஸ்கேனில் உள்ளன.')}`);
    });
    $('#scanCamStart').addEventListener('click', async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } }, audio: false,
        });
        const video = $('#scanVideo');
        video.srcObject = stream;
        video.hidden = false;
        await video.play();
        $('#scanCapture').disabled = false;
        $('#scanCamStop').disabled = false;
      } catch (err) {
        toast(t('Camera could not open. Please allow camera permission, or add photos below.',
          'கேமரா திறக்க முடியவில்லை. அனுமதி கொடுக்கவும் அல்லது புகைப்படங்களைச் சேர்க்கவும்.'));
      }
    });
    function stopCamera() {
      if (stream) stream.getTracks().forEach((track) => track.stop());
      stream = null;
      $('#scanVideo').hidden = true;
      $('#scanCapture').disabled = true;
      $('#scanCamStop').disabled = true;
    }
    $('#scanCamStop').addEventListener('click', stopCamera);
    window.addEventListener('hashchange', stopCamera, { once: true });
    $('#scanCapture').addEventListener('click', () => {
      const video = $('#scanVideo');
      if (!video.videoWidth) return;
      const canvas = FN.makeCanvas(video.videoWidth, video.videoHeight);
      canvas.getContext('2d').drawImage(video, 0, 0);
      addCanvas(canvas);
      toast(t('Page captured. Capture more or download the PDF.', 'பக்கம் பிடிக்கப்பட்டது.'));
    });
    async function pageParts() {
      const parts = [];
      for (const p of pages) {
        const blob = await FN.convertImageBlob(enhance(p.canvas, p.mode), 'jpg', 0.88);
        parts.push({ blob, type: 'image/jpeg', bytes: new Uint8Array(await blob.arrayBuffer()) });
      }
      return parts;
    }
    $('#scanPdf').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget);
      try {
        download(await FN.makeImagesPdfBlob(await pageParts(), { pageSize: 'a4', orientation: 'portrait' }), 'scan.pdf');
        logHistory('scanner', 'Scanned to PDF', `${pages.length} pages`);
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#scanImages').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget);
      try {
        const parts = await pageParts();
        download(await FN.zipBlobs(parts.map((p, i) => ({ name: `scan-page-${i + 1}.jpg`, blob: p.blob }))), 'scan-pages.zip');
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#scanSave').addEventListener('click', async () => {
      try {
        await saveProject('scan', `${t('Scan', 'ஸ்கேன்')} ${new Date().toLocaleDateString()}`,
          JSON.stringify({ pages: pages.length, modes: pages.map((p) => p.mode), note: 'Page images stay on the device; download the PDF to keep them.' }));
      } catch (err) { toast(err.message); }
    });
  }

  FNTools.img2doc = img2docTool;
  FNTools.doc2img = doc2imgTool;
  FNTools.pdf2img = pdf2imgTool;
  FNTools.image = imageTool;
  FNTools.compress = compressTool;
  FNTools.scanner = scannerTool;
})();
