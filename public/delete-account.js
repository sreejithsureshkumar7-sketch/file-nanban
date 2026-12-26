'use strict';
/* Web account deletion: log in (if needed) + password-confirm delete.
   Uses the same API as the app: POST /api/auth/login then
   POST /api/profile/delete {password}. Nothing is created here. */
(function () {
  var form = document.getElementById('deleteForm');
  var emailBox = document.getElementById('emailBox');
  var emailInput = document.getElementById('email');
  var passwordInput = document.getElementById('password');
  var confirmBox = document.getElementById('confirmCheck');
  var btn = document.getElementById('deleteBtn');
  var msg = document.getElementById('msg');
  var loggedInAs = document.getElementById('loggedInAs');
  var alreadyLoggedIn = false;

  function show(text, ok) {
    msg.textContent = text;
    msg.className = ok ? 'ok' : 'error';
    msg.hidden = false;
  }
  function api(path, body) {
    return fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body || {}),
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.error || ('Request failed (' + res.status + '). Please try again.'));
        return data;
      });
    });
  }

  // If this browser is already logged in, email is not needed again.
  fetch('/api/auth/me', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d && d.user && d.user.email) {
        alreadyLoggedIn = true;
        emailBox.hidden = true;
        loggedInAs.textContent = 'Logged in as ' + d.user.email +
          ' / உள்நுழைந்த கணக்கு: ' + d.user.email;
        loggedInAs.hidden = false;
      }
    })
    .catch(function () { /* stay with email + password form */ });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    msg.hidden = true;
    if (!confirmBox.checked) {
      show('Please tick the confirmation box first. / முதலில் உறுதிப்படுத்தும் பெட்டியைத் தேர்ந்தெடுக்கவும்.', false);
      return;
    }
    var password = passwordInput.value;
    if (!password) {
      show('Enter your password. / உங்கள் கடவுச்சொல்லை உள்ளிடவும்.', false);
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Deleting… / நீக்கப்படுகிறது…';
    var slow = setTimeout(function () {
      show('Server is waking up — please wait, do not close this page. / சேவையகம் விழித்தெழுகிறது — காத்திருக்கவும், இந்தப் பக்கத்தை மூடாதீர்கள்.', true);
    }, 5000);
    var step = alreadyLoggedIn
      ? Promise.resolve()
      : api('/api/auth/login', { email: emailInput.value.trim(), password: password });
    step
      .then(function () { return api('/api/profile/delete', { password: password }); })
      .then(function () {
        clearTimeout(slow);
        form.hidden = true;
        show('Your account and its server data have been deleted. You are logged out. / ' +
          'உங்கள் கணக்கும் அதன் சேவையகத் தரவும் நீக்கப்பட்டுவிட்டன. நீங்கள் வெளியேறிவிட்டீர்கள்.', true);
      })
      .catch(function (err) {
        clearTimeout(slow);
        btn.disabled = false;
        btn.textContent = 'Delete my account permanently / என் கணக்கை நிரந்தரமாக நீக்கவும்';
        show(err.message + ' Your account was NOT deleted. / உங்கள் கணக்கு நீக்கப்படவில்லை.', false);
      });
  });
})();
