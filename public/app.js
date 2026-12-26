'use strict';
/* File Nanban by CodeQor — app shell, home, account, projects, history. */
(() => {
  const { state, t, esc, $, $$, toast, api, icon, busy } = FN;
  const app = $('#app');

  // File-type tag shown only where the format is the meaning of the tool
  // (PDF red / Word blue / PPT orange / Excel green — small label, no fill).
  const FTAG = { ppt: ['PPTX', 'ft-ppt'], pdf: ['PDF', 'ft-pdf'],
    doc: ['DOCX', 'ft-word'], doc2img: ['DOCX', 'ft-word'],
    pdf2img: ['PDF', 'ft-pdf'], scanner: ['PDF', 'ft-pdf'] };
  const TOOLS = [
    ['ppt', 'ppt', 'PPT Editor', 'PPT திருத்தி',
      'Create and edit presentation slides. Download .pptx.',
      'விளக்கக்காட்சி ஸ்லைடுகளை உருவாக்கித் திருத்தவும்.', 'edit'],
    ['pdf', 'pdf', 'PDF Editor', 'PDF திருத்தி',
      'Pages, merge, split, watermark — and properly replace text inside.',
      'பக்கங்கள், இணைப்பு, பிரிப்பு, உரை மாற்றம்.', 'edit'],
    ['doc', 'doc', 'Document Editor', 'ஆவணத் திருத்தி',
      'Write documents. Download DOCX, PDF, TXT, HTML.',
      'ஆவணங்களை எழுதவும். DOCX, PDF பதிவிறக்கவும்.', 'edit'],
    ['convert', 'convert', 'All Converters', 'அனைத்து மாற்றிகள்',
      'PDF, Word, PPT, Excel, image, HTML — every conversion in one place.',
      'PDF, Word, PPT, Excel, படம் — அனைத்து மாற்றங்களும்.', 'convert'],
    ['imgtext', 'imgText', 'Image Text Editor', 'பட உரைத் திருத்தி',
      'Read text from an image (OCR) and replace text on the image.',
      'படத்திலிருந்து உரையைப் படித்து மாற்றவும்.', 'edit'],
    ['img2doc', 'img2doc', 'Image to Document', 'படத்திலிருந்து ஆவணம்',
      'Photos into PDF, DOCX or PPTX.',
      'புகைப்படங்களை PDF, DOCX ஆக்கவும்.', 'convert'],
    ['doc2img', 'doc2img', 'Document to Image', 'ஆவணத்திலிருந்து படம்',
      'Document pages as PNG images.',
      'ஆவணப் பக்கங்களை PNG படங்களாக்கவும்.', 'convert'],
    ['pdf2img', 'pdf2img', 'PDF to Image', 'PDF இலிருந்து படம்',
      'Every PDF page as PNG or JPG.',
      'ஒவ்வொரு PDF பக்கமும் PNG அல்லது JPG.', 'convert'],
    ['image', 'image', 'Image Editor', 'படத் திருத்தி',
      'Crop, rotate, colours, text, format convert.',
      'வெட்டு, சுழற்று, நிறங்கள், உரை.', 'image'],
    ['compress', 'compress', 'Compressor', 'சுருக்கி',
      'Make images, PDFs and files smaller.',
      'படங்கள், PDF, கோப்புகளைச் சிறியதாக்கவும்.', 'image'],
    ['scanner', 'scanner', 'Document Scanner', 'ஆவண ஸ்கேனர்',
      'Camera scan to a clean PDF.',
      'கேமரா ஸ்கேனைச் சுத்தமான PDF ஆக்கவும்.', 'scan'],
  ];

  function applyChrome() {
    document.documentElement.lang = state.lang === 'ta' ? 'ta' : 'en';
    document.documentElement.dataset.theme = state.theme;
    $('#langBtn').textContent = state.lang === 'ta' ? 'English' : 'தமிழ்';
    $('#themeBtn').innerHTML = state.theme === 'dark'
      ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
      : '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    $$('[data-en]').forEach((el) => {
      el.textContent = state.lang === 'ta' ? el.dataset.ta : el.dataset.en;
    });
    const authBtn = $('#authBtn');
    if (state.user) {
      authBtn.textContent = state.user.name.split(' ')[0];
      authBtn.href = '#/more';
    } else {
      authBtn.textContent = t('Log in', 'உள்நுழை');
      authBtn.href = '#/login';
    }
    const route = (location.hash.replace('#/', '') || 'home').split('?')[0];
    $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === route));
  }
  $('#langBtn').addEventListener('click', () => {
    state.lang = state.lang === 'ta' ? 'en' : 'ta';
    localStorage.setItem('fn-lang', state.lang);
    applyChrome(); render();
  });
  $('#themeBtn').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('fn-theme', state.theme);
    applyChrome();
  });
  window.addEventListener('online', () => { $('#offlineBar').hidden = true; });
  window.addEventListener('offline', () => { $('#offlineBar').hidden = false; });
  if (!navigator.onLine) $('#offlineBar').hidden = false;

  async function loadUser() {
    try {
      const data = await api('/api/auth/me');
      state.user = data.user;
    } catch { state.user = null; }
    applyChrome();
  }

  /* ---------- home ---------- */
  const GROUPS = [
    ['edit', 'Edit', 'திருத்து'],
    ['convert', 'Convert', 'மாற்று'],
    ['image', 'Image', 'படம்'],
    ['scan', 'Scan', 'ஸ்கேன்'],
  ];
  async function homePage() {
    app.innerHTML = `
      <h1 class="home-title">${t('All tools', 'அனைத்துக் கருவிகள்')}</h1>
      <p class="privacy-note">${icon('shield', 15)} ${t(
        'Files stay on this device — nothing is uploaded. Tools work without login.',
        'கோப்புகள் இந்தச் சாதனத்திலேயே இருக்கும் — எதுவும் பதிவேற்றப்படாது.')}</p>
      <label class="search-box">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>
        <input id="toolSearch" type="search" autocomplete="off"
          placeholder="${t('Search tools — try PDF, convert, scan…', 'கருவிகளைத் தேடவும் — PDF, மாற்று, ஸ்கேன்…')}"
          aria-label="${t('Search tools', 'கருவிகளைத் தேடவும்')}">
      </label>
      <div id="toolSections">
      ${GROUPS.map(([key, en, ta]) => `
        <section class="tool-section" data-group="${key}">
          <h2>${t(en, ta)}</h2>
          <ul class="tool-list">
          ${TOOLS.filter((tool) => tool[6] === key).map(([route, ic, nameEn, nameTa, descEn, descTa]) => `
            <li data-search="${esc((nameEn + ' ' + nameTa + ' ' + descEn + ' ' + route).toLowerCase())}">
              <a class="tool-row" href="#/${route}">
                <span class="t-icon">${icon(ic, 22)}</span>
                <span class="t-main">
                  <span class="t-name">${t(nameEn, nameTa)}${FTAG[route]
                    ? `<span class="ftag ${FTAG[route][1]}">${FTAG[route][0]}</span>` : ''}</span>
                  <span class="t-desc">${t(descEn, descTa)}</span>
                </span>
                <span class="t-chev"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></span>
              </a>
            </li>`).join('')}
          </ul>
        </section>`).join('')}
      <p class="no-results" id="noResults" hidden>${t(
        'No tool matches that search.', 'அந்தத் தேடலுக்குக் கருவி இல்லை.')}</p>
      </div>
      <div id="homeAccount"></div>`;
    $('#toolSearch').addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      let anyVisible = false;
      $$('#toolSections .tool-section').forEach((section) => {
        let sectionVisible = false;
        $$('li[data-search]', section).forEach((li) => {
          const show = !q || li.dataset.search.includes(q);
          li.hidden = !show;
          if (show) sectionVisible = true;
        });
        section.hidden = !sectionVisible;
        if (sectionVisible) anyVisible = true;
      });
      $('#noResults').hidden = anyVisible;
    });
    const box = $('#homeAccount');
    if (!state.user) {
      box.innerHTML = `<div class="account-panel">
        <div class="grow">
          <h3>${t('Save your work', 'உங்கள் வேலையைச் சேமிக்கவும்')}</h3>
          <p>${t('A free account saves presentations, documents and history. Tools work without one.',
            'இலவசக் கணக்கு திட்டங்களையும் வரலாற்றையும் சேமிக்கும்.')}</p>
        </div>
        <a class="btn btn-primary" href="#/register">${t('Create account', 'கணக்கை உருவாக்கு')}</a>
        <a class="btn" href="#/login">${t('Log in', 'உள்நுழை')}</a>
      </div>`;
      return;
    }
    try {
      const [{ projects }, { history }] = await Promise.all([
        api('/api/projects'), api('/api/history'),
      ]);
      box.innerHTML = `
        <h2 class="section-title">${t('Recent projects', 'சமீபத்திய திட்டங்கள்')}</h2>
        ${projects.length ? `<div class="card"><ul class="list">
          ${projects.slice(0, 5).map((p) => `<li><span class="badge">${esc(p.kind)}</span>
            <span class="grow"><strong>${esc(p.title)}</strong><br>
            <span class="muted small">${new Date(p.updated_at).toLocaleString()}</span></span>
            <a class="btn btn-small" href="#/projects">${t('Open', 'திற')}</a></li>`).join('')}
          </ul></div>`
        : `<div class="card"><p class="muted">${t('No saved projects yet. Open a tool and press Save project.',
          'சேமித்த திட்டங்கள் இன்னும் இல்லை.')}</p></div>`}
        <h2 class="section-title">${t('Recent activity', 'சமீபத்திய செயல்பாடு')}</h2>
        ${history.length ? `<div class="card"><ul class="list">
          ${history.slice(0, 5).map((h) => `<li><span class="grow">${esc(h.action)}
            <span class="muted small">${esc(h.detail || '')}</span></span>
            <span class="muted small">${new Date(h.created_at).toLocaleDateString()}</span></li>`).join('')}
          </ul></div>`
        : `<div class="card"><p class="muted">${t('Nothing yet. Convert or edit a file and it will show here.',
          'இன்னும் எதுவும் இல்லை.')}</p></div>`}`;
    } catch {
      box.innerHTML = `<div class="card empty-state"><p>${t(
        'Could not load your projects. Check your connection and try again.',
        'திட்டங்களை ஏற்ற முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.')}</p>
        <button class="btn" id="homeRetry">${t('Try again', 'மீண்டும் முயற்சி')}</button></div>`;
      $('#homeRetry').addEventListener('click', homePage);
    }
  }

  /* ---------- auth ---------- */
  function authPage(mode) {
    const isRegister = mode === 'register';
    app.innerHTML = `<div class="card auth-card">
      <h1 class="tool-title">${isRegister ? t('Create account', 'கணக்கை உருவாக்கு') : t('Log in', 'உள்நுழை')}</h1>
      <p class="muted">${t('Tools work without an account. An account saves your projects and history.',
        'கணக்கு இல்லாமலும் கருவிகள் வேலை செய்யும். கணக்கு திட்டங்களைச் சேமிக்கும்.')}</p>
      <form id="authForm">
        ${isRegister ? `<label class="field"><span>${t('Your name', 'உங்கள் பெயர்')}</span>
          <input class="input" id="authName" autocomplete="name" required></label>` : ''}
        <label class="field"><span>Email</span>
          <input class="input" id="authEmail" type="email" autocomplete="email" required></label>
        <label class="field"><span>${t('Password', 'கடவுச்சொல்')}</span>
          <input class="input" id="authPassword" type="password"
            autocomplete="${isRegister ? 'new-password' : 'current-password'}" required minlength="6"
            aria-describedby="authHint authError">
          <span class="field-hint" id="authHint">${t('At least 6 characters.', 'குறைந்தது 6 எழுத்துகள்.')}</span></label>
        <p class="form-error" id="authError" role="alert" hidden></p>
        <button class="btn btn-primary w-full" type="submit">
          ${isRegister ? t('Create account', 'கணக்கை உருவாக்கு') : t('Log in', 'உள்நுழை')}</button>
      </form>
      <p class="muted text-center">
        ${isRegister
          ? `${t('Already have an account?', 'ஏற்கனவே கணக்கு உள்ளதா?')} <a href="#/login">${t('Log in', 'உள்நுழை')}</a>`
          : `${t('New here?', 'புதியவரா?')} <a href="#/register">${t('Create account', 'கணக்கை உருவாக்கு')}</a>`}
      </p></div>`;
    $('#authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      const done = busy(btn);
      try {
        const body = {
          email: $('#authEmail').value.trim(),
          password: $('#authPassword').value,
        };
        if (isRegister) body.name = $('#authName').value.trim();
        const data = await api(`/api/auth/${isRegister ? 'register' : 'login'}`,
          { method: 'POST', body });
        state.user = data.user;
        applyChrome();
        toast(`${t('Welcome', 'வரவேற்கிறோம்')}, ${data.user.name.split(' ')[0]}.`);
        location.hash = '#/home';
      } catch (err) {
        const box = $('#authError');
        box.textContent = err.message;
        box.hidden = false;
        toast(err.message);
      } finally { done(); }
    });
  }

  /* ---------- projects ---------- */
  async function projectsPage() {
    if (!state.user) {
      app.innerHTML = `<h1 class="tool-title">${t('Projects', 'திட்டங்கள்')}</h1>
        <div class="card"><p>${t('Log in to see and save your projects. All tools still work without login.',
          'திட்டங்களைச் சேமிக்க உள்நுழையவும்.')}</p>
        <div class="btn-row"><a class="btn btn-primary" href="#/login">${t('Log in', 'உள்நுழை')}</a>
        <a class="btn" href="#/register">${t('Create account', 'கணக்கை உருவாக்கு')}</a></div></div>`;
      return;
    }
    app.innerHTML = `<h1 class="tool-title">${t('Projects', 'திட்டங்கள்')}</h1>
      <p class="tool-note">${t('Saved presentations, documents and scan records. File contents themselves stay on your device.',
        'சேமித்த விளக்கக்காட்சிகள் மற்றும் ஆவணங்கள்.')}</p>
      <div class="card" id="projectBox"><p class="muted">${t('Loading…', 'ஏற்றுகிறது…')}</p></div>`;
    try {
      const { projects } = await api('/api/projects');
      const box = $('#projectBox');
      if (!projects.length) {
        box.innerHTML = `<div class="empty-state"><p>${t('No projects yet. Open the PPT Editor or Document Editor and press Save project.',
          'திட்டங்கள் இன்னும் இல்லை.')}</p>
          <div class="btn-row"><a class="btn" href="#/ppt">${t('PPT Editor', 'PPT திருத்தி')}</a>
          <a class="btn" href="#/doc">${t('Document Editor', 'ஆவணத் திருத்தி')}</a></div></div>`;
        return;
      }
      box.innerHTML = `<ul class="list">${projects.map((p) => `
        <li><span class="badge">${esc(p.kind)}</span>
          <span class="grow"><strong>${esc(p.title)}</strong><br>
          <span class="muted small">${new Date(p.updated_at).toLocaleString()}</span></span>
          ${p.kind === 'ppt' || p.kind === 'document'
            ? `<button class="btn btn-small" data-open="${p.id}">${t('Open', 'திற')}</button>` : ''}
          <button class="btn btn-small btn-danger" data-del="${p.id}">${t('Delete', 'நீக்கு')}</button>
        </li>`).join('')}</ul>`;
      $$('#projectBox [data-open]').forEach((b) => b.addEventListener('click', async () => {
        try {
          const { project } = await api(`/api/projects/${b.dataset.open}`);
          sessionStorage.setItem('fn-open-project', JSON.stringify(project));
          location.hash = project.kind === 'ppt' ? '#/ppt' : '#/doc';
        } catch (err) { toast(err.message); }
      }));
      $$('#projectBox [data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm(t('Delete this project?', 'இந்தத் திட்டத்தை நீக்கவா?'))) return;
        try {
          await api(`/api/projects/${b.dataset.del}`, { method: 'DELETE' });
          toast(t('Project deleted.', 'திட்டம் நீக்கப்பட்டது.'));
          projectsPage();
        } catch (err) { toast(err.message); }
      }));
    } catch (err) {
      const box = $('#projectBox');
      if (box) {
        box.innerHTML = `<div class="empty-state"><p>${esc(err.message)}</p>
          <button class="btn" id="projectRetry">${t('Try again', 'மீண்டும் முயற்சி')}</button></div>`;
        $('#projectRetry').addEventListener('click', projectsPage);
      }
      toast(err.message);
    }
  }

  /* ---------- history ---------- */
  async function historyPage() {
    if (!state.user) {
      app.innerHTML = `<h1 class="tool-title">${t('History', 'வரலாறு')}</h1>
        <div class="card"><p>${t('Log in to see your conversion and editing history.',
          'வரலாற்றைப் பார்க்க உள்நுழையவும்.')}</p>
        <div class="btn-row"><a class="btn btn-primary" href="#/login">${t('Log in', 'உள்நுழை')}</a></div></div>`;
      return;
    }
    app.innerHTML = `<h1 class="tool-title">${t('History', 'வரலாறு')}</h1>
      <div class="card" id="historyBox"><p class="muted">${t('Loading…', 'ஏற்றுகிறது…')}</p></div>`;
    try {
      const { history } = await api('/api/history');
      const box = $('#historyBox');
      box.innerHTML = history.length
        ? `<ul class="list">${history.map((h) => `<li>
            <span class="badge">${esc(h.tool)}</span>
            <span class="grow">${esc(h.action)} <span class="muted small">${esc(h.detail || '')}</span></span>
            <span class="muted small">${new Date(h.created_at).toLocaleString()}</span></li>`).join('')}</ul>
           <div class="btn-row"><button class="btn btn-danger" id="clearHistory">${t('Clear history', 'வரலாற்றை அழி')}</button></div>`
        : `<div class="empty-state"><p>${t('No activity yet. Use any tool and it will appear here.', 'செயல்பாடு இன்னும் இல்லை.')}</p>
           <a class="btn" href="#/home">${t('Open tools', 'கருவிகளைத் திற')}</a></div>`;
      const clearBtn = $('#clearHistory');
      if (clearBtn) clearBtn.addEventListener('click', async () => {
        if (!confirm(t('Clear all history?', 'வரலாறு முழுவதையும் அழிக்கவா?'))) return;
        await api('/api/history', { method: 'DELETE' });
        historyPage();
      });
    } catch (err) {
      const box = $('#historyBox');
      if (box) {
        box.innerHTML = `<div class="empty-state"><p>${esc(err.message)}</p>
          <button class="btn" id="historyRetry">${t('Try again', 'மீண்டும் முயற்சி')}</button></div>`;
        $('#historyRetry').addEventListener('click', historyPage);
      }
      toast(err.message);
    }
  }

  /* ---------- more / about / privacy / terms / admin ---------- */
  function morePage() {
    app.innerHTML = `<h1 class="tool-title">${t('More', 'மேலும்')}</h1>
      <div class="card"><ul class="list">
        ${state.user ? `<li><span class="grow"><strong>${esc(state.user.name)}</strong><br>
          <span class="muted small">${esc(state.user.email)}${state.user.role === 'admin' ? ' · Admin' : ''}</span></span>
          <button class="btn btn-small" id="logoutBtn">${t('Log out', 'வெளியேறு')}</button></li>`
        : `<li><span class="grow">${t('You are using File Nanban as a guest.', 'விருந்தினராகப் பயன்படுத்துகிறீர்கள்.')}</span>
          <a class="btn btn-small btn-primary" href="#/login">${t('Log in', 'உள்நுழை')}</a></li>`}
        <li><a class="grow" href="#/projects">${t('Projects', 'திட்டங்கள்')}</a></li>
        <li><a class="grow" href="#/history">${t('History', 'வரலாறு')}</a></li>
        ${state.user && state.user.role === 'admin'
          ? `<li><a class="grow" href="#/admin">${t('Admin statistics', 'நிர்வாகப் புள்ளிவிவரம்')}</a></li>` : ''}
        <li><a class="grow" href="#/about">${t('About & honest limits', 'பற்றி & வரம்புகள்')}</a></li>
        <li><a class="grow" href="#/privacy">${t('Privacy', 'தனியுரிமை')}</a></li>
        <li><a class="grow" href="#/terms">${t('Terms', 'விதிமுறைகள்')}</a></li>
      </ul></div>
      ${state.user ? `<div class="card">
        <h3>${t('Delete account', 'கணக்கை நீக்கவும்')}</h3>
        <p class="muted small">${t(
          'Permanently deletes your account, saved projects and history from the server. This cannot be undone. Files on your phone stay on your phone.',
          'உங்கள் கணக்கு, சேமித்த திட்டங்கள் மற்றும் வரலாறு சேவையகத்திலிருந்து நிரந்தரமாக நீக்கப்படும். இதை மீட்க முடியாது.')}</p>
        <label class="field"><span>${t('Enter your password to confirm', 'உறுதிப்படுத்த கடவுச்சொல்லை உள்ளிடவும்')}</span>
          <input class="input" id="deletePassword" type="password" autocomplete="current-password"></label>
        <button class="btn btn-danger" id="deleteAccountBtn">${t('Delete my account permanently', 'என் கணக்கை நிரந்தரமாக நீக்கவும்')}</button>
      </div>` : ''}`;
    const deleteBtn = $('#deleteAccountBtn');
    if (deleteBtn) deleteBtn.addEventListener('click', async () => {
      const password = $('#deletePassword').value;
      if (!password) {
        toast(t('Enter your password to delete your account.',
          'கணக்கை நீக்க கடவுச்சொல்லை உள்ளிடவும்.'));
        return;
      }
      deleteBtn.disabled = true;
      try {
        await api('/api/profile/delete', { method: 'POST', body: { password } });
        state.user = null;
        applyChrome();
        toast(t('Your account and its server data have been deleted.',
          'உங்கள் கணக்கும் அதன் சேவையகத் தரவும் நீக்கப்பட்டுவிட்டன.'));
        location.hash = '#/home';
      } catch (err) {
        toast(err.message);
        deleteBtn.disabled = false;
      }
    });
    const logout = $('#logoutBtn');
    if (logout) logout.addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {});
      state.user = null;
      applyChrome();
      toast(t('Logged out.', 'வெளியேறினீர்கள்.'));
      location.hash = '#/home';
    });
  }

  function aboutPage() {
    const rows = [
      ['PPT Editor', 'PPT திருத்தி',
        'Create/edit slides, themes, export real .pptx. Imported PPTX keeps slide text; complex designs/pictures simplify to text slides.',
        'ஸ்லைடுகளை உருவாக்கித் திருத்தவும். இறக்குமதி செய்த PPTX இல் உரை மட்டும் எளிமையாகும்.'],
      ['PDF Editor', 'PDF திருத்தி',
        'Rotate/delete/reorder/merge/split pages, watermark, page numbers. Proper text replacement removes old text (server redaction, file deleted immediately) and inserts new text with the closest font — exact custom fonts cannot always be reused.',
        'பக்க வேலைகள், நீர்க்குறி. உரை மாற்றம் பழைய உரையை நீக்கும்; நெருங்கிய எழுத்துரு பயன்படும்.'],
      ['All Converters', 'அனைத்து மாற்றிகள்',
        'PDF/DOCX/PPTX/TXT/HTML/Image/XLSX/CSV/JSON conversions. Text-based conversions keep words and simplify layout; this is labelled in the tool.',
        'அனைத்து வடிவ மாற்றங்களும். உரை அடிப்படை மாற்றங்கள் வடிவமைப்பை எளிமையாக்கும்.'],
      ['Image Text Editor', 'பட உரைத் திருத்தி',
        'OCR (English + Tamil) accuracy depends on image clarity. Replaced text blends by rebuilding the background from surrounding pixels; very busy backgrounds may show slight smoothing.',
        'OCR துல்லியம் படத் தெளிவைப் பொறுத்தது. பின்னணி சுற்றியுள்ள பிக்சல்களிலிருந்து மீண்டும் உருவாகும்.'],
      ['Compressor', 'சுருக்கி',
        'Image target-size mode, PDF optimise or picture method, ZIP. Already-compressed files may not shrink much — sizes are always shown honestly.',
        'அளவுகள் எப்போதும் உண்மையாகக் காட்டப்படும்.'],
      ['Document Scanner', 'ஆவண ஸ்கேனர்',
        'Camera (rear preferred) or photos, colour/grey/black-and-white cleanup, multi-page PDF. Camera needs permission and HTTPS/localhost.',
        'கேமரா அல்லது புகைப்படங்கள், பல பக்க PDF.'],
      ['Tamil in PDF export', 'PDF இல் தமிழ்',
        'Generated PDFs use a standard font (English). Tamil text is fully kept in DOCX, TXT, HTML and image exports.',
        'தமிழ் உரை DOCX, TXT, HTML, படங்களில் முழுமையாக இருக்கும்.'],
    ];
    app.innerHTML = `<a class="back-link" href="#/home">&larr; ${t('Home', 'முகப்பு')}</a>
      <h1 class="tool-title">${t('About File Nanban & honest limits', 'File Nanban பற்றி & வரம்புகள்')}</h1>
      <p class="tool-note">${t('File Nanban by CodeQor puts every common file job in one app. Files are processed on your device — the single exception is proper PDF text removal, which sends the PDF to the server, processes it in memory, and deletes it immediately.',
        'File Nanban அனைத்துக் கோப்பு வேலைகளையும் ஒரே செயலியில் தருகிறது. கோப்புகள் உங்கள் சாதனத்திலேயே செயலாக்கப்படும்.')}</p>
      <div class="card"><ul class="list">
        ${rows.map(([en, ta, den, dta]) => `<li><span class="grow"><strong>${t(en, ta)}</strong><br>
          <span class="muted">${t(den, dta)}</span></span></li>`).join('')}
      </ul></div>`;
  }
  function privacyPage() {
    app.innerHTML = `<a class="back-link" href="#/home">&larr; ${t('Home', 'முகப்பு')}</a>
      <h1 class="tool-title">${t('Privacy', 'தனியுரிமை')}</h1>
      <div class="card">
        <p>${t('Your files stay on your device. PPT, PDF page work, documents, conversions, image editing, compression, scanning and OCR all run in your browser. Uploaded file contents are never sent to or stored on the server.',
          'உங்கள் கோப்புகள் உங்கள் சாதனத்திலேயே இருக்கும். கோப்பு உள்ளடக்கம் சேவையகத்திற்கு அனுப்பப்படாது, சேமிக்கப்படாது.')}</p>
        <p>${t('One exception, with your consent each time: proper PDF text removal sends that PDF to the server, removes/replaces the text in memory, returns the edited PDF, and deletes the data immediately. It is never stored or shared.',
          'ஒரே விதிவிலக்கு: PDF உரை நீக்கம் மட்டும், உங்கள் ஒப்புதலுடன், சேவையகத்தில் நினைவகத்தில் செயலாக்கப்பட்டு உடனே நீக்கப்படும்.')}</p>
        <p>${t('If you create an account, the server stores only your name, email, a hashed password, the projects you choose to save (document text / slide content / scan record — not your files), and a simple history log of tools used. You can delete projects and clear history any time.',
          'கணக்கு உருவாக்கினால் பெயர், மின்னஞ்சல், மறைகுறியாக்கப்பட்ட கடவுச்சொல், நீங்கள் சேமிக்கும் திட்டங்கள் மற்றும் வரலாறு மட்டும் சேமிக்கப்படும்.')}</p>
        <p>${t('Camera access is used only inside the Document Scanner, only while you scan, and stops when you close it or leave the page.',
          'கேமரா ஸ்கேனரில் மட்டும், ஸ்கேன் செய்யும் போது மட்டும் பயன்படும்.')}</p>
      </div>`;
  }
  function termsPage() {
    app.innerHTML = `<a class="back-link" href="#/home">&larr; ${t('Home', 'முகப்பு')}</a>
      <h1 class="tool-title">${t('Terms', 'விதிமுறைகள்')}</h1>
      <div class="card">
        <p>${t('File Nanban by CodeQor is a free tool for your own documents and files. Use it only on files you have the right to edit or convert.',
          'File Nanban உங்கள் சொந்த ஆவணங்களுக்கான இலவசக் கருவி. உரிமை உள்ள கோப்புகளில் மட்டும் பயன்படுத்தவும்.')}</p>
        <p>${t('Conversions simplify layout where stated in each tool. Always check the downloaded file before submitting it anywhere important, and keep your original file as a backup.',
          'மாற்றங்கள் வடிவமைப்பை எளிமையாக்கலாம். முக்கிய இடத்தில் சமர்ப்பிக்கும் முன் கோப்பைச் சரிபார்த்து, அசலை வைத்திருக்கவும்.')}</p>
        <p>${t('The app is provided as-is, without warranty. The owner may update tools and limits over time.',
          'செயலி உள்ளபடியே வழங்கப்படுகிறது.')}</p>
      </div>`;
  }
  async function adminPage() {
    if (!state.user || state.user.role !== 'admin') {
      app.innerHTML = `<div class="card"><p>${t('Admin only.', 'நிர்வாகிக்கு மட்டும்.')}</p></div>`;
      return;
    }
    app.innerHTML = `<h1 class="tool-title">${t('Admin statistics', 'நிர்வாகப் புள்ளிவிவரம்')}</h1>
      <div class="card" id="adminBox"><p class="muted">${t('Loading…', 'ஏற்றுகிறது…')}</p></div>`;
    try {
      const { stats } = await api('/api/admin/stats');
      $('#adminBox').innerHTML = `
        <div class="size-compare">
          <span>${t('Users', 'பயனர்கள்')}: <strong>${stats.users}</strong></span>
          <span>${t('Projects', 'திட்டங்கள்')}: <strong>${stats.projects}</strong></span>
          <span>${t('History entries', 'வரலாறு')}: <strong>${stats.history}</strong></span>
        </div>
        <h3>${t('Tool usage', 'கருவிப் பயன்பாடு')}</h3>
        <ul class="list">${stats.historyByTool.map((r) =>
          `<li><span class="grow">${esc(r.tool)}</span><strong>${r.count}</strong></li>`).join('') || `<li class="muted">${t('No usage yet.', 'பயன்பாடு இல்லை.')}</li>`}</ul>
        <h3>${t('Recent users', 'சமீபத்திய பயனர்கள்')}</h3>
        <div class="table-wrap"><table class="data"><thead><tr>
          <th>${t('Name', 'பெயர்')}</th><th>Email</th><th>${t('Role', 'பங்கு')}</th><th>${t('Joined', 'சேர்ந்தது')}</th>
          </tr></thead><tbody>
          ${stats.recentUsers.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td>
            <td>${esc(u.role)}</td><td>${new Date(u.created_at).toLocaleDateString()}</td></tr>`).join('')}
          </tbody></table></div>`;
    } catch (err) {
      const box = $('#adminBox');
      if (box) {
        box.innerHTML = `<div class="empty-state"><p>${esc(err.message)}</p>
          <button class="btn" id="adminRetry">${t('Try again', 'மீண்டும் முயற்சி')}</button></div>`;
        $('#adminRetry').addEventListener('click', adminPage);
      }
      toast(err.message);
    }
  }

  /* ---------- router ---------- */
  const routes = {
    home: homePage,
    login: () => authPage('login'),
    register: () => authPage('register'),
    projects: projectsPage,
    history: historyPage,
    more: morePage,
    about: aboutPage,
    privacy: privacyPage,
    terms: termsPage,
    admin: adminPage,
    ppt: () => FNTools.ppt(app),
    pdf: () => FNTools.pdf(app),
    doc: () => FNTools.doc(app),
    convert: () => FNTools.convert(app),
    imgtext: () => FNTools.imgtext(app),
    img2doc: () => FNTools.img2doc(app),
    doc2img: () => FNTools.doc2img(app),
    pdf2img: () => FNTools.pdf2img(app),
    image: () => FNTools.image(app),
    compress: () => FNTools.compress(app),
    scanner: () => FNTools.scanner(app),
  };
  function render() {
    const route = (location.hash.replace('#/', '') || 'home').split('?')[0];
    applyChrome();
    window.scrollTo(0, 0);
    (routes[route] || homePage)();
    app.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', render);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  loadUser().then(render);
})();
