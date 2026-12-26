'use strict';
/* File Nanban — PPT Editor, PDF Editor (pages + proper text edit), Document Editor. */
window.FNTools = window.FNTools || {};
(() => {
  const { t, esc, $, $$, toast, fmtSize, baseName, download, downloadText, loadLib,
    logHistory, saveProject, icon, toolHeader, busy } = FN;

  function dropzone(id, accept, multiple, labelEn, labelTa) {
    const types = String(accept || '')
      .split(',').map((x) => x.trim().replace(/^\./, '').replace(/^(application|image)\//, ''))
      .filter(Boolean).join(' · ').toUpperCase();
    return `<label class="dropzone" id="${id}Zone">
      <span class="dz-icon">${icon('upload', 28)}</span>
      <p class="dz-main">${t('Drop file here or browse', 'கோப்பை இங்கே விடவும் அல்லது தேர்ந்தெடுக்கவும்')}</p>
      <p class="dz-sub">${t(labelEn, labelTa)}</p>
      ${types ? `<p class="dz-types">${esc(types)}</p>` : ''}
      <input type="file" id="${id}" accept="${accept}" ${multiple ? 'multiple' : ''}>
    </label>`;
  }
  function wireDropzone(id, onFiles) {
    const input = $(`#${id}`);
    const zone = $(`#${id}Zone`);
    input.addEventListener('change', () => { if (input.files.length) onFiles([...input.files]); input.value = ''; });
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault(); zone.classList.remove('drag');
      const files = [...e.dataTransfer.files];
      if (files.length) onFiles(files);
    });
  }
  FN.dropzone = dropzone;
  FN.wireDropzone = wireDropzone;

  /* ================= PPT EDITOR ================= */
  function pptTool(app) {
    let deckTitle = t('My Presentation', 'என் விளக்கக்காட்சி');
    let themeId = 'blue';
    let slides = [
      { title: t('Welcome', 'வரவேற்பு'), bullets: [t('First point', 'முதல் கருத்து'), t('Second point', 'இரண்டாவது கருத்து')], notes: '' },
      { title: t('Thank you', 'நன்றி'), bullets: [t('Questions are welcome', 'கேள்விகள் வரவேற்கப்படுகின்றன')], notes: '' },
    ];
    let current = 0;
    const handoff = sessionStorage.getItem('fn-open-project');
    if (handoff) {
      try {
        const p = JSON.parse(handoff);
        if (p.kind === 'ppt') {
          const data = JSON.parse(p.data);
          slides = data.slides; themeId = data.themeId || 'blue'; deckTitle = p.title;
          sessionStorage.removeItem('fn-open-project');
        }
      } catch { /* ignore */ }
    }
    const theme = () => FN.SLIDE_THEMES.find((x) => x.id === themeId) || FN.SLIDE_THEMES[0];

    app.innerHTML = `${toolHeader('PPT Editor', 'PPT திருத்தி',
      'Create and edit slides, choose a theme, and download a real .pptx file. You can also open an existing .pptx — its text becomes editable slides (complex designs and pictures are simplified to text).',
      'ஸ்லைடுகளை உருவாக்கித் திருத்தி, தீம் தேர்ந்து, உண்மையான .pptx கோப்பைப் பதிவிறக்கவும். ஏற்கனவே உள்ள .pptx ஐயும் திறக்கலாம் — அதன் உரை திருத்தக்கூடிய ஸ்லைடுகளாக மாறும்.')}
      <div class="card">
        <div class="grid2">
          <label class="field"><span>${t('Presentation title', 'விளக்கக்காட்சித் தலைப்பு')}</span>
            <input class="input" id="deckTitle" value="${esc(deckTitle)}"></label>
          <div class="field"><span>${t('Theme colour', 'தீம் நிறம்')}</span>
            <div class="btn-row no-margin" id="themeRow"></div></div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="exportPptx">${icon('download', 20)} ${t('Download .pptx', '.pptx பதிவிறக்கம்')}</button>
          <label class="btn">${icon('upload', 20)} ${t('Open .pptx', '.pptx திற')}
            <input type="file" id="importPptx" accept=".pptx" hidden></label>
          <button class="btn" id="savePpt">${icon('save', 20)} ${t('Save project', 'திட்டத்தைச் சேமி')}</button>
        </div>
      </div>
      <div class="slide-layout">
        <div>
          <div class="slide-list" id="slideList"></div>
          <button class="btn btn-small" id="addSlide">${icon('plus', 18)} ${t('Add slide', 'ஸ்லைடு சேர்')}</button>
        </div>
        <div>
          <div class="slide-preview" id="slidePreview"></div>
          <div class="card">
            <label class="field"><span>${t('Slide title', 'ஸ்லைடுத் தலைப்பு')}</span>
              <input class="input" id="slideTitle"></label>
            <label class="field"><span>${t('Points (one point per line)', 'கருத்துகள் (ஒரு வரிக்கு ஒன்று)')}</span>
              <textarea class="input" id="slideBullets" rows="6"></textarea></label>
            <label class="field"><span>${t('Speaker notes', 'பேச்சாளர் குறிப்புகள்')}</span>
              <input class="input" id="slideNotes"></label>
            <div class="btn-row">
              <button class="btn btn-small" id="dupSlide">${t('Duplicate', 'நகலெடு')}</button>
              <button class="btn btn-small" id="upSlide">${t('Move up', 'மேலே நகர்த்து')}</button>
              <button class="btn btn-small" id="downSlide">${t('Move down', 'கீழே நகர்த்து')}</button>
              <button class="btn btn-small btn-danger" id="delSlide">${icon('trash', 16)} ${t('Delete slide', 'ஸ்லைடை நீக்கு')}</button>
            </div>
          </div>
        </div>
      </div>`;

    function renderThemes() {
      $('#themeRow').innerHTML = FN.SLIDE_THEMES.map((th) =>
        `<button class="swatch ${th.id === themeId ? 'active' : ''}" data-theme="${th.id}"
          title="${esc(th.name)}" aria-label="${esc(th.name)}" style="background:#${th.bg}"></button>`).join('');
      $$('#themeRow .swatch').forEach((b) => b.addEventListener('click', () => { themeId = b.dataset.theme; renderAll(); }));
    }
    function renderList() {
      const th = theme();
      $('#slideList').innerHTML = slides.map((s, i) =>
        `<button class="slide-mini ${i === current ? 'active' : ''}" data-i="${i}"
           style="background:#${th.bg};color:#${th.body}">
           <h4 style="color:#${th.title}">${esc(s.title || `${t('Slide', 'ஸ்லைடு')} ${i + 1}`)}</h4>
           ${s.bullets.slice(0, 3).map((b) => `<p>• ${esc(b)}</p>`).join('')}
         </button>`).join('');
      $$('#slideList .slide-mini').forEach((b) => b.addEventListener('click', () => { current = Number(b.dataset.i); renderAll(); }));
    }
    function renderEditor() {
      const s = slides[current];
      const th = theme();
      $('#slidePreview').style.background = `#${th.bg}`;
      $('#slidePreview').style.color = `#${th.body}`;
      $('#slidePreview').innerHTML = `<h2 style="color:#${th.title}">${esc(s.title)}</h2>
        <ul>${s.bullets.filter(Boolean).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`;
      $('#slideTitle').value = s.title;
      $('#slideBullets').value = s.bullets.join('\n');
      $('#slideNotes').value = s.notes || '';
    }
    function renderAll() { renderThemes(); renderList(); renderEditor(); }
    renderAll();

    $('#deckTitle').addEventListener('input', (e) => { deckTitle = e.target.value; });
    $('#slideTitle').addEventListener('input', (e) => { slides[current].title = e.target.value; renderList(); renderEditor(); $('#slideTitle').focus(); });
    $('#slideBullets').addEventListener('input', (e) => {
      slides[current].bullets = e.target.value.split('\n');
      const pos = e.target.selectionStart;
      renderList(); renderEditor();
      const ta = $('#slideBullets'); ta.focus(); ta.setSelectionRange(pos, pos);
    });
    $('#slideNotes').addEventListener('input', (e) => { slides[current].notes = e.target.value; });
    $('#addSlide').addEventListener('click', () => {
      slides.splice(current + 1, 0, { title: '', bullets: [''], notes: '' });
      current += 1; renderAll();
    });
    $('#dupSlide').addEventListener('click', () => {
      slides.splice(current + 1, 0, JSON.parse(JSON.stringify(slides[current])));
      current += 1; renderAll();
    });
    $('#delSlide').addEventListener('click', () => {
      if (slides.length === 1) { toast(t('Keep at least one slide.', 'குறைந்தது ஒரு ஸ்லைடு இருக்கட்டும்.')); return; }
      slides.splice(current, 1);
      current = Math.max(0, current - 1); renderAll();
    });
    $('#upSlide').addEventListener('click', () => {
      if (current === 0) return;
      [slides[current - 1], slides[current]] = [slides[current], slides[current - 1]];
      current -= 1; renderAll();
    });
    $('#downSlide').addEventListener('click', () => {
      if (current >= slides.length - 1) return;
      [slides[current + 1], slides[current]] = [slides[current], slides[current + 1]];
      current += 1; renderAll();
    });
    $('#exportPptx').addEventListener('click', async (e) => {
      const done = busy(e.currentTarget);
      try {
        const clean = slides.map((s) => ({ ...s, bullets: s.bullets.filter((b) => b.trim()) }));
        const blob = await FN.makePptxBlob(clean, themeId, deckTitle || 'Presentation');
        download(blob, `${baseName(deckTitle || 'presentation')}.pptx`);
        logHistory('ppt', 'Exported PPTX', `${slides.length} slides`);
        toast(t('PPTX downloaded.', 'PPTX பதிவிறக்கப்பட்டது.'));
      } catch (err) { toast(err.message); } finally { done(); }
    });
    $('#importPptx').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        slides = await FN.extractPptxSlides(file);
        deckTitle = baseName(file.name);
        $('#deckTitle').value = deckTitle;
        current = 0; renderAll();
        logHistory('ppt', 'Opened PPTX', file.name);
        toast(t('Slides loaded. Designs are simplified to editable text.', 'ஸ்லைடுகள் ஏற்றப்பட்டன. வடிவமைப்பு திருத்தக்கூடிய உரையாக எளிமையாக்கப்பட்டது.'));
      } catch (err) { toast(err.message); }
      e.target.value = '';
    });
    $('#savePpt').addEventListener('click', async () => {
      try { await saveProject('ppt', deckTitle || 'Presentation', JSON.stringify({ slides, themeId })); }
      catch (err) { toast(err.message); }
    });
  }

  /* ================= PDF EDITOR ================= */
  function pdfTool(app) {
    let sources = []; // {name, bytes:Uint8Array}
    let pages = [];   // {src, index, rotation, selected}
    let tab = 'pages';
    // text-edit state
    let editDoc = null, editPageNo = 0, editItems = [], pendingEdits = [], selectedItem = null;
    let extractTexts = [];

    app.innerHTML = `${toolHeader('PDF Editor', 'PDF திருத்தி',
      'Rotate, delete, reorder, merge and split pages; add a watermark and page numbers; properly replace text inside the PDF (old text is removed, not covered); or extract text to edit.',
      'பக்கங்களைச் சுழற்ற, நீக்க, வரிசை மாற்ற, இணைக்க, பிரிக்கலாம்; நீர்க்குறி மற்றும் பக்க எண்கள் சேர்க்கலாம்; PDF உள்ளே உள்ள உரையை முறையாக மாற்றலாம் (பழைய உரை நீக்கப்படும், மறைக்கப்படாது); உரையை எடுத்துத் திருத்தலாம்.')}
      ${dropzone('pdfFiles', 'application/pdf,.pdf', true, 'Choose PDF file(s)', 'PDF கோப்புகளைத் தேர்ந்தெடுக்கவும்')}
      <div id="pdfMain" hidden>
        <div class="btn-row" role="tablist">
          <button class="chip active" data-tab="pages">${t('Pages', 'பக்கங்கள்')}</button>
          <button class="chip" data-tab="text">${t('Edit text properly', 'உரையை முறையாகத் திருத்து')}</button>
          <button class="chip" data-tab="extract">${t('Extract text', 'உரையை எடு')}</button>
        </div>
        <section id="tabPages"></section>
        <section id="tabText" hidden></section>
        <section id="tabExtract" hidden></section>
      </div>`;

    wireDropzone('pdfFiles', async (files) => {
      const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
      if (!pdfs.length) { toast(t('Please choose a PDF file.', 'PDF கோப்பைத் தேர்ந்தெடுக்கவும்.')); return; }
      try {
        await loadLib('pdflib'); await loadLib('pdfjs');
        for (const file of pdfs) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const srcIndex = sources.length;
          sources.push({ name: file.name, bytes });
          const doc = await FN.openPdf(bytes.slice().buffer);
          for (let i = 0; i < doc.numPages; i++) {
            pages.push({ src: srcIndex, index: i, rotation: 0, selected: false, thumb: null });
          }
          if (!editDoc) { editDoc = doc; }
        }
        $('#pdfMain').hidden = false;
        renderPages(); renderTextTab(); renderExtractTab();
        toast(t(`${pages.length} page(s) loaded.`, `${pages.length} பக்கங்கள் ஏற்றப்பட்டன.`));
      } catch (err) { toast(`${t('Could not open that PDF.', 'அந்த PDF ஐத் திறக்க முடியவில்லை.')} ${err.message}`); }
    });

    $$('#pdfMain [data-tab]').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab;
      $$('#pdfMain [data-tab]').forEach((x) => x.classList.toggle('active', x === b));
      $('#tabPages').hidden = tab !== 'pages';
      $('#tabText').hidden = tab !== 'text';
      $('#tabExtract').hidden = tab !== 'extract';
    }));

    /* ----- Pages tab ----- */
    async function thumbFor(p) {
      if (p.thumb) return p.thumb;
      const doc = await FN.openPdf(sources[p.src].bytes.slice().buffer);
      const page = await doc.getPage(p.index + 1);
      const canvas = await FN.renderPdfPage(page, 0.45);
      p.thumb = canvas.toDataURL('image/jpeg', 0.75);
      return p.thumb;
    }
    function renderPages() {
      const el = $('#tabPages');
      el.innerHTML = `
        <div class="card">
          <p><strong>${sources.map((s) => esc(s.name)).join(', ')}</strong> — ${pages.length} ${t('page(s)', 'பக்கங்கள்')}</p>
          <div class="grid2">
            <label class="field"><span>${t('Watermark / stamp text (optional)', 'நீர்க்குறி உரை (விருப்பம்)')}</span>
              <input class="input" id="watermark" placeholder="${t('Example: DRAFT', 'எடுத்துக்காட்டு: DRAFT')}"></label>
            <label class="field"><span>${t('Page numbers', 'பக்க எண்கள்')}</span>
              <select class="input" id="pageNumbers">
                <option value="">${t('No page numbers', 'பக்க எண்கள் வேண்டாம்')}</option>
                <option value="bottom">${t('Bottom centre', 'கீழே நடுவில்')}</option>
                <option value="bottom-right">${t('Bottom right', 'கீழே வலதில்')}</option>
              </select></label>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" id="exportPdf">${icon('download', 20)} ${t('Download edited PDF', 'திருத்திய PDF பதிவிறக்கம்')}</button>
            <button class="btn" id="splitPdf">${t('Download selected pages only (split)', 'தேர்ந்த பக்கங்கள் மட்டும் (பிரி)')}</button>
            <button class="btn" id="selectAll">${t('Select all', 'அனைத்தையும் தேர்')}</button>
          </div>
          <p class="muted small">${t('Adding more PDF files above merges them into this list. Tick pages, then use split to take only those pages. Editing existing text in place is in the "Edit text properly" tab.',
            'மேலே மேலும் PDF சேர்த்தால் அவை இணையும். பக்கங்களைத் தேர்ந்து பிரிக்கலாம். உரையை மாற்ற "உரையை முறையாகத் திருத்து" பகுதியைப் பயன்படுத்தவும்.')}</p>
        </div>
        <div class="thumb-grid" id="pageGrid"></div>`;
      const grid = $('#pageGrid');
      grid.innerHTML = pages.map((p, i) => `
        <div class="thumb ${p.selected ? 'selected' : ''}" data-i="${i}">
          <img alt="${t('Page', 'பக்கம்')} ${i + 1}" id="thumb${i}">
          <div><label><input type="checkbox" data-act="select" ${p.selected ? 'checked' : ''}>
            ${t('Page', 'பக்கம்')} ${i + 1}</label>
            <span class="muted small">(${esc(sources[p.src].name)} p.${p.index + 1}${p.rotation ? `, ${p.rotation}°` : ''})</span></div>
          <div class="thumb-actions">
            <button data-act="left" title="${t('Move left', 'இடது நகர்த்து')}" aria-label="${t('Move left', 'இடது நகர்த்து')}">&larr;</button>
            <button data-act="right" title="${t('Move right', 'வலது நகர்த்து')}" aria-label="${t('Move right', 'வலது நகர்த்து')}">&rarr;</button>
            <button data-act="rotate" title="${t('Rotate', 'சுழற்று')}" aria-label="${t('Rotate', 'சுழற்று')}">&#8635;</button>
            <button data-act="delete" title="${t('Delete page', 'பக்கத்தை நீக்கு')}">${t('Delete', 'நீக்கு')}</button>
          </div>
        </div>`).join('');
      pages.forEach(async (p, i) => {
        const img = $(`#thumb${i}`);
        if (img) img.src = await thumbFor(p);
      });
      grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const i = Number(btn.closest('.thumb').dataset.i);
        const act = btn.dataset.act;
        if (act === 'select') { pages[i].selected = btn.checked; renderPages(); }
        if (act === 'rotate') { pages[i].rotation = (pages[i].rotation + 90) % 360; renderPages(); }
        if (act === 'delete') { pages.splice(i, 1); renderPages(); }
        if (act === 'left' && i > 0) { [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]]; renderPages(); }
        if (act === 'right' && i < pages.length - 1) { [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]]; renderPages(); }
      });
      $('#selectAll').addEventListener('click', () => { pages.forEach((p) => { p.selected = true; }); renderPages(); });
      $('#exportPdf').addEventListener('click', (e) => exportPages(pages, e.currentTarget));
      $('#splitPdf').addEventListener('click', (e) => {
        const sel = pages.filter((p) => p.selected);
        if (!sel.length) { toast(t('Tick at least one page first.', 'முதலில் ஒரு பக்கத்தையாவது தேர்ந்தெடுக்கவும்.')); return; }
        exportPages(sel, e.currentTarget, '-split');
      });
    }
    async function exportPages(list, btn, suffix = '-edited') {
      const done = busy(btn);
      try {
        const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
        const out = await PDFDocument.create();
        out.setCreator('File Nanban by CodeQor');
        const srcDocs = [];
        for (const s of sources) srcDocs.push(await PDFDocument.load(s.bytes.slice()));
        const watermark = $('#watermark').value.trim();
        const numbers = $('#pageNumbers').value;
        const font = await out.embedFont(StandardFonts.HelveticaBold);
        let n = 0;
        for (const p of list) {
          const [copied] = await out.copyPages(srcDocs[p.src], [p.index]);
          if (p.rotation) copied.setRotation(degrees((copied.getRotation().angle + p.rotation) % 360));
          out.addPage(copied);
          n += 1;
          const { width, height } = copied.getSize();
          if (watermark) {
            copied.drawText(FN.pdfSafe(watermark), {
              x: width / 2 - watermark.length * 14, y: height / 2, size: 48,
              font, color: rgb(0.28, 0.33, 0.40), opacity: 0.22, rotate: degrees(35),
            });
          }
          if (numbers) {
            const label = `${n}`;
            copied.drawText(label, {
              x: numbers === 'bottom' ? width / 2 - 6 : width - 42, y: 24,
              size: 11, font, color: rgb(0.28, 0.33, 0.40),
            });
          }
        }
        const blob = new Blob([await out.save()], { type: 'application/pdf' });
        download(blob, `${baseName(sources[0].name)}${suffix}.pdf`);
        logHistory('pdf', 'Exported edited PDF', `${list.length} pages`);
        toast(t('PDF downloaded.', 'PDF பதிவிறக்கப்பட்டது.'));
      } catch (err) { toast(err.message); } finally { done(); }
    }

    /* ----- Proper text edit tab ----- */
    function renderTextTab() {
      const el = $('#tabText');
      el.innerHTML = `
        <div class="notice">
          <strong>${t('Proper editing, not covering:', 'மறைப்பது அல்ல, முறையான திருத்தம்:')}</strong>
          ${t('the old text is actually removed from the PDF and your new text is placed at the same position with the closest matching font, size and colour. If the original font is custom/embedded, the closest standard font is used. Graphics very close under the removed text may also be removed in that small area.',
            'பழைய உரை PDF இலிருந்து உண்மையாக நீக்கப்பட்டு, அதே இடத்தில் நெருங்கிய எழுத்துரு, அளவு, நிறத்துடன் புதிய உரை வைக்கப்படும். அசல் எழுத்துரு சிறப்பானதாக இருந்தால் நெருங்கிய எழுத்துரு பயன்படும்.')}
        </div>
        <div class="notice warn" id="consentBox">
          ${t('This one tool sends the PDF to the server for proper text removal. It is processed in memory and deleted immediately — never stored. All other tools stay fully on your device.',
            'இந்த ஒரு கருவி மட்டும் PDF ஐ சேவையகத்திற்கு அனுப்பும். நினைவகத்தில் செயலாக்கப்பட்டு உடனே நீக்கப்படும் — சேமிக்கப்படாது. மற்ற கருவிகள் உங்கள் சாதனத்திலேயே வேலை செய்யும்.')}
          <label class="check-label"><input type="checkbox" id="consentCheck">
            ${t('I understand and agree', 'புரிந்தது, ஒப்புக்கொள்கிறேன்')}</label>
          ${FN.state.user ? '' : `<p>${t('Please log in first — this one tool needs an account so server processing cannot be misused. All other tools work without login.',
            'முதலில் உள்நுழையவும் — இந்த ஒரு கருவிக்கு மட்டும் கணக்கு தேவை. மற்ற கருவிகள் உள்நுழைவு இல்லாமல் வேலை செய்யும்.')}
            <a class="btn btn-small" href="#/login">${t('Log in', 'உள்நுழை')}</a></p>`}
        </div>
        <p id="editStatus" class="muted"></p>
        <div class="btn-row">
          <button class="btn btn-small" id="prevPage">&larr; ${t('Previous page', 'முந்தைய பக்கம்')}</button>
          <span id="pageLabel" class="page-label"></span>
          <button class="btn btn-small" id="nextPage">${t('Next page', 'அடுத்த பக்கம்')} &rarr;</button>
        </div>
        <p class="muted small">${t('Tap any text on the page to select it, or drag a box around text / empty space to replace or add text there.',
          'பக்கத்தில் உள்ள உரையைத் தட்டித் தேர்ந்தெடுக்கவும், அல்லது உரையைச் சுற்றி பெட்டி வரையவும்.')}</p>
        <div class="stage" id="editStage"><canvas id="editCanvas" class="preview"></canvas><div class="select-box" id="selectBox" hidden></div></div>
        <div class="card">
          <p><strong>${t('Selected old text:', 'தேர்ந்த பழைய உரை:')}</strong> <span id="oldTextLabel" class="muted">${t('(none yet)', '(இன்னும் இல்லை)')}</span></p>
          <label class="field"><span>${t('New text (leave empty to delete the old text)', 'புதிய உரை (பழையதை நீக்க காலியாக விடவும்)')}</span>
            <input class="input" id="newText"></label>
          <div class="grid3">
            <label class="field"><span>${t('Font size', 'எழுத்து அளவு')}</span>
              <input class="input" id="editSize" type="number" min="6" max="96" value="14"></label>
            <label class="field"><span>${t('Text colour', 'உரை நிறம்')}</span>
              <input class="input" id="editColor" type="color" value="#000000"></label>
            <label class="field"><span>${t('Style', 'பாணி')}</span>
              <span class="check-row">
                <label><input type="checkbox" id="editBold"> <strong>B</strong></label>
                <label><input type="checkbox" id="editItalic"> <em>I</em></label>
              </span></label>
          </div>
          <div class="btn-row">
            <button class="btn" id="addEdit">${icon('plus', 18)} ${t('Add this edit', 'இந்தத் திருத்தத்தைச் சேர்')}</button>
            <button class="btn btn-primary" id="applyEdits">${icon('check', 18)} ${t('Apply edits & download PDF', 'திருத்தங்களைச் செய்து PDF பதிவிறக்கம்')}</button>
          </div>
          <ul class="list" id="editList"></ul>
        </div>`;
      fetch('/api/tools/pdf-text-edit/status').then((r) => r.json()).then((d) => {
        if (!d.available) {
          $('#editStatus').innerHTML = `<span class="error-text">${t(
            'Proper PDF text editing is not available on this server right now. Your file will not be changed or covered with a box. Please try later or ask the admin to enable it.',
            'இந்தச் சேவையகத்தில் இப்போது முறையான PDF உரைத் திருத்தம் இல்லை. உங்கள் கோப்பு மாற்றப்படாது. பிறகு முயலவும்.')}</span>`;
          $('#applyEdits').disabled = true;
        }
      }).catch(() => {});
      $('#prevPage').addEventListener('click', () => { if (editPageNo > 0) { editPageNo -= 1; drawEditPage(); } });
      $('#nextPage').addEventListener('click', () => { if (editDoc && editPageNo < editDoc.numPages - 1) { editPageNo += 1; drawEditPage(); } });
      $('#addEdit').addEventListener('click', addPendingEdit);
      $('#applyEdits').addEventListener('click', applyPendingEdits);
      drawEditPage();
    }
    async function drawEditPage() {
      if (!editDoc) return;
      const page = await editDoc.getPage(editPageNo + 1);
      const scale = 1.5;
      const canvas = await FN.renderPdfPage(page, scale);
      const target = $('#editCanvas');
      target.width = canvas.width; target.height = canvas.height;
      target.getContext('2d').drawImage(canvas, 0, 0);
      target.dataset.scale = scale;
      const viewport = page.getViewport({ scale: 1 });
      target.dataset.pageW = viewport.width;
      target.dataset.pageH = viewport.height;
      $('#pageLabel').textContent = `${t('Page', 'பக்கம்')} ${editPageNo + 1} / ${editDoc.numPages} — ${sources[0].name}`;
      const content = await page.getTextContent();
      editItems = content.items.filter((it) => it.str && it.str.trim()).map((it) => {
        const fontSize = Math.hypot(it.transform[2], it.transform[3]) || it.height || 12;
        const x = it.transform[4];
        const baseline = it.transform[5];
        return {
          str: it.str, fontName: (content.styles[it.fontName] || {}).fontFamily || it.fontName,
          fontSize,
          rect: [x, viewport.height - baseline - fontSize, x + (it.width || it.str.length * fontSize * 0.5),
            viewport.height - baseline + fontSize * 0.28],
        };
      });
      wireStageSelection();
    }
    function wireStageSelection() {
      const canvas = $('#editCanvas');
      const box = $('#selectBox');
      let start = null;
      const pos = (e) => {
        const r = canvas.getBoundingClientRect();
        const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
        const cy = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
        return { cx, cy, px: cx / r.width * Number(canvas.dataset.pageW), py: cy / r.height * Number(canvas.dataset.pageH), r };
      };
      canvas.onpointerdown = (e) => { start = pos(e); canvas.setPointerCapture(e.pointerId); };
      canvas.onpointermove = (e) => {
        if (!start) return;
        const p = pos(e);
        box.hidden = false;
        box.style.left = `${Math.min(start.cx, p.cx)}px`;
        box.style.top = `${Math.min(start.cy, p.cy)}px`;
        box.style.width = `${Math.abs(p.cx - start.cx)}px`;
        box.style.height = `${Math.abs(p.cy - start.cy)}px`;
      };
      canvas.onpointerup = (e) => {
        if (!start) return;
        const p = pos(e);
        const dragged = Math.abs(p.cx - start.cx) > 8 || Math.abs(p.cy - start.cy) > 8;
        box.hidden = true;
        if (!dragged) {
          // Tap: find text item under point.
          const hit = editItems.find((it) => p.px >= it.rect[0] - 2 && p.px <= it.rect[2] + 2 &&
            p.py >= it.rect[1] - 2 && p.py <= it.rect[3] + 2);
          if (hit) selectItem(hit);
          else toast(t('No text there. Drag a box to add text at that place.', 'அங்கு உரை இல்லை. உரை சேர்க்க பெட்டி வரையவும்.'));
        } else {
          const rect = [Math.min(start.px, p.px), Math.min(start.py, p.py),
            Math.max(start.px, p.px), Math.max(start.py, p.py)];
          const inside = editItems.filter((it) =>
            it.rect[0] >= rect[0] - 4 && it.rect[2] <= rect[2] + 4 &&
            it.rect[1] >= rect[1] - 4 && it.rect[3] <= rect[3] + 4);
          selectItem({
            str: inside.map((it) => it.str).join(' '),
            fontName: inside[0] ? inside[0].fontName : '',
            fontSize: inside[0] ? inside[0].fontSize : Math.max(10, (rect[3] - rect[1]) * 0.75),
            rect,
          });
        }
        start = null;
      };
    }
    function selectItem(item) {
      selectedItem = item;
      $('#oldTextLabel').textContent = item.str || t('(empty area — new text will be added)', '(காலி இடம் — புதிய உரை சேர்க்கப்படும்)');
      $('#newText').value = item.str || '';
      $('#editSize').value = Math.round(item.fontSize) || 14;
      $('#editBold').checked = /bold/i.test(item.fontName || '');
      $('#editItalic').checked = /italic|oblique/i.test(item.fontName || '');
      $('#newText').focus();
      $('#newText').select();
    }
    function addPendingEdit() {
      if (!selectedItem) { toast(t('First tap the text on the page.', 'முதலில் பக்கத்தில் உரையைத் தட்டவும்.')); return; }
      const hex = $('#editColor').value;
      const color = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      pendingEdits.push({
        page: editPageNo, rect: selectedItem.rect,
        oldText: selectedItem.str, newText: $('#newText').value,
        fontSize: Number($('#editSize').value) || 14, color,
        fontName: selectedItem.fontName,
        bold: $('#editBold').checked, italic: $('#editItalic').checked,
      });
      selectedItem = null;
      $('#oldTextLabel').textContent = t('(none yet)', '(இன்னும் இல்லை)');
      $('#newText').value = '';
      renderEditList();
      toast(t('Edit added. Add more, or apply and download.', 'திருத்தம் சேர்க்கப்பட்டது. மேலும் சேர்க்கவும் அல்லது பதிவிறக்கவும்.'));
    }
    function renderEditList() {
      $('#editList').innerHTML = pendingEdits.map((e, i) =>
        `<li><span class="grow"><span class="badge">${t('Page', 'பக்கம்')} ${e.page + 1}</span>
          <s>${esc(e.oldText || '—')}</s> &rarr; <strong>${esc(e.newText || t('(deleted)', '(நீக்கப்பட்டது)'))}</strong></span>
          <button class="btn btn-small btn-danger" data-del="${i}">${t('Remove', 'நீக்கு')}</button></li>`).join('');
      $$('#editList [data-del]').forEach((b) => b.addEventListener('click', () => {
        pendingEdits.splice(Number(b.dataset.del), 1); renderEditList();
      }));
    }
    async function applyPendingEdits(e) {
      if (!pendingEdits.length) { toast(t('Add at least one edit first.', 'முதலில் ஒரு திருத்தத்தையாவது சேர்க்கவும்.')); return; }
      if (!FN.state.user) {
        toast(t('Please log in first to use proper PDF text editing.',
          'முறையான PDF உரைத் திருத்தத்திற்கு முதலில் உள்நுழையவும்.'));
        location.hash = '#/login';
        return;
      }
      if (!$('#consentCheck').checked) {
        toast(t('Please tick the consent box above first.', 'மேலே உள்ள ஒப்புதல் பெட்டியைத் தேர்ந்தெடுக்கவும்.'));
        $('#consentBox').scrollIntoView({ behavior: 'smooth' });
        return;
      }
      const done = busy(e.currentTarget, t('Removing old text properly…', 'பழைய உரையை முறையாக நீக்குகிறது…'));
      // Clear waiting status: server wake + queue can take a while on
      // the free server (only a few PDFs process at the same time).
      const statusEl = $('#editStatus');
      const setStatus = (en, ta) => { if (statusEl) statusEl.textContent = t(en, ta); };
      setStatus('Sending PDF to server…', 'PDF சேவையகத்திற்கு அனுப்பப்படுகிறது…');
      const waitTimers = [
        setTimeout(() => setStatus(
          'Server wake aagudhu / queue-la irukku — konjam wait pannunga. First time 30-60 seconds aagalam.',
          'சேவையகம் விழித்தெழுகிறது / வரிசையில் உள்ளது — சிறிது காத்திருக்கவும். முதல் முறை 30-60 வினாடிகள் ஆகலாம்.'), 6000),
        setTimeout(() => setStatus(
          'Innum process aagudhu… page-a close pannadhinga. Neraya peru use panna queue konjam neram aagum.',
          'இன்னும் செயலாக்கப்படுகிறது… பக்கத்தை மூடாதீர்கள். பலர் பயன்படுத்தினால் வரிசை சிறிது நேரம் ஆகும்.'), 30000),
      ];
      try {
        let binary = '';
        const bytes = sources[0].bytes;
        for (let i = 0; i < bytes.length; i += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        const res = await fetch('/api/tools/pdf-text-edit', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            consent: true,
            pdf: btoa(binary),
            edits: pendingEdits.map(({ oldText, ...rest }) => rest),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // Queue-full / limit: clear bilingual message, file unchanged.
          if (res.status === 429) {
            throw new Error(t(
              'PDF edit queue / limit: ippo neraya peru edit pandranga, illa unga limit mudinjiduchu. 1-2 nimisham wait panni marupadiyum try pannunga. Unga file maarala.',
              'PDF திருத்த வரிசை / வரம்பு: இப்போது பலர் திருத்துகிறார்கள், அல்லது உங்கள் வரம்பு முடிந்துவிட்டது. 1-2 நிமிடம் காத்திருந்து மீண்டும் முயலவும். உங்கள் கோப்பு மாறவில்லை.'));
          }
          throw new Error(data.error || 'Edit failed.');
        }
        const out = Uint8Array.from(atob(data.pdf), (c) => c.charCodeAt(0));
        download(new Blob([out], { type: 'application/pdf' }), `${baseName(sources[0].name)}-text-edited.pdf`);
        logHistory('pdf', 'Proper text edit', `${pendingEdits.length} edits`);
        toast(t('Done. Old text removed, new text placed. PDF downloaded.',
          'முடிந்தது. பழைய உரை நீக்கப்பட்டு புதிய உரை வைக்கப்பட்டது.'));
      } catch (err) {
        setStatus(err.message, err.message);
        toast(err.message);
      } finally {
        waitTimers.forEach(clearTimeout);
        done();
      }
    }

    /* ----- Extract text tab ----- */
    async function renderExtractTab() {
      const el = $('#tabExtract');
      el.innerHTML = `<p class="muted">${t('Reading text from the PDF…', 'PDF இலிருந்து உரையைப் படிக்கிறது…')}</p>`;
      extractTexts = [];
      const doc = await FN.openPdf(sources[0].bytes.slice().buffer);
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        extractTexts.push(await FN.pdfPageText(page));
      }
      el.innerHTML = `
        <p class="tool-note">${t('Edit the text below, then download it as a document. This regenerated file simplifies the original layout. For scanned pages with no text, use the OCR button on that page.',
          'கீழே உள்ள உரையைத் திருத்தி ஆவணமாகப் பதிவிறக்கவும். இந்தப் புதிய கோப்பில் அசல் வடிவமைப்பு எளிமையாகும். உரை இல்லாத ஸ்கேன் பக்கங்களுக்கு OCR பொத்தானைப் பயன்படுத்தவும்.')}</p>
        <div class="btn-row">
          <button class="btn btn-primary" data-exp="docx">${t('Download DOCX', 'DOCX பதிவிறக்கம்')}</button>
          <button class="btn" data-exp="pdf">${t('Download PDF', 'PDF பதிவிறக்கம்')}</button>
          <button class="btn" data-exp="txt">${t('Download TXT', 'TXT பதிவிறக்கம்')}</button>
          <button class="btn" id="sendToDoc">${t('Open in Document Editor', 'ஆவணத் திருத்தியில் திற')}</button>
        </div>
        <div id="extractPages"></div>`;
      const wrap = $('#extractPages');
      wrap.innerHTML = extractTexts.map((text, i) => `
        <div class="card">
          <h3>${t('Page', 'பக்கம்')} ${i + 1} ${text ? '' : `<span class="badge">${t('No text layer (scanned?)', 'உரை அடுக்கு இல்லை')}</span>`}</h3>
          <textarea class="input" data-page="${i}" rows="7">${esc(text)}</textarea>
          <div class="btn-row"><button class="btn btn-small" data-ocr="${i}">${t('Read this page with OCR (English + Tamil)', 'OCR மூலம் இந்தப் பக்கத்தைப் படி')}</button>
          <span class="muted small" id="ocrStatus${i}"></span></div>
        </div>`).join('');
      $$('#extractPages textarea').forEach((ta) => ta.addEventListener('input', () => {
        extractTexts[Number(ta.dataset.page)] = ta.value;
      }));
      $$('#extractPages [data-ocr]').forEach((b) => b.addEventListener('click', async () => {
        const i = Number(b.dataset.ocr);
        const done = busy(b, t('Reading…', 'படிக்கிறது…'));
        try {
          const page = await doc.getPage(i + 1);
          const canvas = await FN.renderPdfPage(page, 2);
          const text = await FN.ocrImage(canvas, 'eng+tam', (pct, status) => {
            $(`#ocrStatus${i}`).textContent = pct != null ? `${pct}%` : (status || '');
          });
          extractTexts[i] = text;
          $(`#extractPages textarea[data-page="${i}"]`).value = text;
          $(`#ocrStatus${i}`).textContent = t('OCR done. Please check the text.', 'OCR முடிந்தது. உரையைச் சரிபார்க்கவும்.');
        } catch (err) { toast(err.message); } finally { done(); }
      }));
      const fullText = () => extractTexts.join('\n\n');
      $$('#tabExtract [data-exp]').forEach((b) => b.addEventListener('click', async () => {
        const kind = b.dataset.exp;
        const name = baseName(sources[0].name);
        try {
          if (kind === 'txt') downloadText(fullText(), `${name}.txt`);
          if (kind === 'docx') download(await FN.makeDocxBlob(fullText(), name), `${name}.docx`);
          if (kind === 'pdf') download(await FN.makeTextPdfBlob(fullText(), name), `${name}-text.pdf`);
          logHistory('pdf', `Extracted text to ${kind.toUpperCase()}`, sources[0].name);
        } catch (err) { toast(err.message); }
      }));
      $('#sendToDoc').addEventListener('click', () => {
        sessionStorage.setItem('fn-doc-handoff', JSON.stringify({
          title: baseName(sources[0].name), text: fullText(),
        }));
        location.hash = '#/doc';
      });
    }
  }

  /* ================= DOCUMENT EDITOR ================= */
  function docTool(app) {
    let title = t('My Document', 'என் ஆவணம்');
    let initialHtml = `<h1>${esc(t('My Document', 'என் ஆவணம்'))}</h1><p>${esc(t('Start writing here…', 'இங்கே எழுதத் தொடங்கவும்…'))}</p>`;
    const handoff = sessionStorage.getItem('fn-doc-handoff');
    if (handoff) {
      try {
        const h = JSON.parse(handoff);
        title = h.title || title;
        initialHtml = h.html || h.text.split(/\n{2,}/).map((p) =>
          `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
        sessionStorage.removeItem('fn-doc-handoff');
      } catch { /* ignore */ }
    } else {
      const saved = localStorage.getItem('fn-doc-autosave');
      if (saved) { try { const s = JSON.parse(saved); title = s.title; initialHtml = s.html; } catch { /* ignore */ } }
    }
    const project = sessionStorage.getItem('fn-open-project');
    if (project) {
      try {
        const p = JSON.parse(project);
        if (p.kind === 'document') {
          const data = JSON.parse(p.data);
          title = p.title; initialHtml = data.html;
          sessionStorage.removeItem('fn-open-project');
        }
      } catch { /* ignore */ }
    }

    app.innerHTML = `${toolHeader('Document Editor', 'ஆவணத் திருத்தி',
      'Write and format a document, open .docx or .txt files, and download as DOCX, PDF, TXT or HTML. Your writing autosaves on this device.',
      'ஆவணத்தை எழுதி வடிவமைக்கவும், .docx அல்லது .txt திறக்கவும், DOCX, PDF, TXT அல்லது HTML ஆகப் பதிவிறக்கவும். உங்கள் எழுத்து இந்தச் சாதனத்தில் தானாகச் சேமிக்கப்படும்.')}
      <div class="card">
        <label class="field"><span>${t('Document title', 'ஆவணத் தலைப்பு')}</span>
          <input class="input" id="docTitle" value="${esc(title)}"></label>
        <div class="btn-row">
          <label class="btn">${icon('upload', 20)} ${t('Open .docx / .txt', '.docx / .txt திற')}
            <input type="file" id="docImport" accept=".docx,.txt,.md" hidden></label>
          <button class="btn" id="docSave">${icon('save', 20)} ${t('Save project', 'திட்டத்தைச் சேமி')}</button>
          <button class="btn" id="docNew">${t('New document', 'புதிய ஆவணம்')}</button>
        </div>
        <div class="toolbar" id="docToolbar">
          <button data-cmd="bold" title="Bold" aria-label="Bold"><strong>B</strong></button>
          <button data-cmd="italic" title="Italic" aria-label="Italic"><em>I</em></button>
          <button data-cmd="underline" title="Underline" aria-label="Underline"><u>U</u></button>
          <button data-block="h1">H1</button>
          <button data-block="h2">H2</button>
          <button data-block="p">${t('Text', 'உரை')}</button>
          <button data-cmd="insertUnorderedList" title="${t('Bullet list', 'புள்ளிப் பட்டியல்')}">&bull; ${t('List', 'பட்டியல்')}</button>
          <button data-cmd="insertOrderedList" title="${t('Number list', 'எண் பட்டியல்')}">1. ${t('List', 'பட்டியல்')}</button>
          <button data-cmd="justifyLeft" title="${t('Align left', 'இடது')}" aria-label="${t('Align left', 'இடது')}">&#8676;</button>
          <button data-cmd="justifyCenter" title="${t('Align centre', 'நடு')}" aria-label="${t('Align centre', 'நடு')}">&#8596;</button>
          <button data-cmd="justifyRight" title="${t('Align right', 'வலது')}" aria-label="${t('Align right', 'வலது')}">&#8677;</button>
          <select id="fontSize" aria-label="${t('Font size', 'எழுத்து அளவு')}">
            <option value="2">${t('Small', 'சிறியது')}</option>
            <option value="3" selected>${t('Normal', 'சாதாரணம்')}</option>
            <option value="5">${t('Large', 'பெரியது')}</option>
            <option value="7">${t('Extra large', 'மிகப் பெரியது')}</option>
          </select>
          <input type="color" id="fontColor" value="#101828" aria-label="${t('Text colour', 'உரை நிறம்')}">
        </div>
        <div class="editor-area" id="docArea" contenteditable="true" role="textbox" aria-multiline="true">${initialHtml}</div>
        <p class="muted small"><span id="wordCount"></span> · <span id="autosaveNote"></span></p>
        <div class="btn-row">
          <button class="btn btn-primary" data-exp="docx">${icon('download', 20)} DOCX</button>
          <button class="btn" data-exp="pdf">PDF</button>
          <button class="btn" data-exp="txt">TXT</button>
          <button class="btn" data-exp="html">HTML</button>
        </div>
        <p class="muted small">${t('Note: PDF export uses a standard font for English text. Tamil text is fully kept in DOCX, TXT and HTML exports.',
          'குறிப்பு: PDF ஏற்றுமதி ஆங்கில உரைக்கு நிலையான எழுத்துருவைப் பயன்படுத்தும். தமிழ் உரை DOCX, TXT, HTML இல் முழுமையாக இருக்கும்.')}</p>
      </div>`;

    const area = $('#docArea');
    function updateCount() {
      const words = FN.htmlToText(area.innerHTML).split(/\s+/).filter(Boolean).length;
      $('#wordCount').textContent = `${words} ${t('words', 'சொற்கள்')}`;
    }
    let saveTimer = null;
    function autosave() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        localStorage.setItem('fn-doc-autosave', JSON.stringify({
          title: $('#docTitle').value, html: area.innerHTML,
        }));
        $('#autosaveNote').textContent = t('Autosaved on this device.', 'இந்தச் சாதனத்தில் சேமிக்கப்பட்டது.');
      }, 600);
    }
    area.addEventListener('input', () => { updateCount(); autosave(); });
    $('#docTitle').addEventListener('input', autosave);
    updateCount();

    $$('#docToolbar [data-cmd]').forEach((b) => b.addEventListener('click', () => {
      document.execCommand(b.dataset.cmd, false, null); area.focus(); autosave();
    }));
    $$('#docToolbar [data-block]').forEach((b) => b.addEventListener('click', () => {
      document.execCommand('formatBlock', false, b.dataset.block); area.focus(); autosave();
    }));
    $('#fontSize').addEventListener('change', (e) => {
      document.execCommand('fontSize', false, e.target.value); area.focus(); autosave();
    });
    $('#fontColor').addEventListener('input', (e) => {
      document.execCommand('foreColor', false, e.target.value); area.focus(); autosave();
    });

    $('#docImport').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        if (/\.docx$/i.test(file.name)) {
          const { html } = await FN.readDocx(file);
          area.innerHTML = html;
        } else {
          const text = await file.text();
          area.innerHTML = text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
        }
        $('#docTitle').value = baseName(file.name);
        updateCount(); autosave();
        logHistory('document', 'Opened document', file.name);
      } catch (err) { toast(err.message); }
      e.target.value = '';
    });
    $('#docNew').addEventListener('click', () => {
      area.innerHTML = '<h1></h1><p></p>';
      $('#docTitle').value = t('My Document', 'என் ஆவணம்');
      updateCount(); autosave(); area.focus();
    });
    $('#docSave').addEventListener('click', async () => {
      try {
        await saveProject('document', $('#docTitle').value || 'Document',
          JSON.stringify({ html: area.innerHTML }));
      } catch (err) { toast(err.message); }
    });

    function htmlToBlocks() {
      const blocks = [];
      const walk = (node) => {
        for (const child of node.children) {
          const tag = child.tagName.toLowerCase();
          if (tag === 'h1') blocks.push({ type: 'h1', text: child.textContent });
          else if (tag === 'h2' || tag === 'h3') blocks.push({ type: 'h2', text: child.textContent });
          else if (tag === 'ul' || tag === 'ol') {
            [...child.children].forEach((li) => blocks.push({ type: 'li', text: li.textContent }));
          } else if (tag === 'p' || tag === 'div') {
            blocks.push({
              type: 'p', text: child.textContent,
              bold: !!child.querySelector('b,strong'), italic: !!child.querySelector('i,em'),
            });
          } else walk(child);
        }
      };
      walk(area);
      return blocks.length ? blocks : [{ type: 'p', text: area.textContent }];
    }
    $$('[data-exp]').forEach((b) => b.addEventListener('click', async () => {
      const kind = b.dataset.exp;
      const name = baseName($('#docTitle').value || 'document');
      const done = busy(b);
      try {
        if (kind === 'docx') download(await FN.makeDocxBlob(htmlToBlocks(), name), `${name}.docx`);
        if (kind === 'pdf') download(await FN.makeTextPdfBlob(FN.htmlToText(area.innerHTML), name), `${name}.pdf`);
        if (kind === 'txt') downloadText(FN.htmlToText(area.innerHTML), `${name}.txt`);
        if (kind === 'html') {
          downloadText(`<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>${esc(name)}</title><style>body{font-family:Georgia,serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.7}</style></head><body>${area.innerHTML}</body></html>`,
            `${name}.html`, 'text/html;charset=utf-8');
        }
        logHistory('document', `Exported ${kind.toUpperCase()}`, name);
        toast(t('Downloaded.', 'பதிவிறக்கப்பட்டது.'));
      } catch (err) { toast(err.message); } finally { done(); }
    }));
  }

  FNTools.ppt = pptTool;
  FNTools.pdf = pdfTool;
  FNTools.doc = docTool;
})();
