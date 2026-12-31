'use strict';
const form = document.getElementById('connect');
const origin = document.getElementById('origin');
const submit = document.getElementById('submit');
const message = document.getElementById('message');
const setMessage = value => { message.textContent = value || ''; };
window.desktopSetup.settings().then(settings => {
  origin.value = settings.origin;
  setMessage(settings.message);
}).catch(() => setMessage('Could not read desktop settings.'));
form.addEventListener('submit', async event => {
  event.preventDefault();
  submit.disabled = true;
  setMessage('Connecting…');
  try {
    const result = await window.desktopSetup.connect(origin.value);
    if (!result.ok) setMessage(result.message);
  } catch { setMessage('Connection failed. Please try again.'); }
  finally { submit.disabled = false; }
});
