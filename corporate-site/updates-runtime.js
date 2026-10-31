(() => {
  const api = 'https://api.zodo.ca/api/v1/public/update-subscriptions';
  let dialog;
  function open(action, token) {
    dialog?.remove();
    dialog = document.createElement('dialog'); dialog.className = 'zodo-contact-dialog'; dialog.setAttribute('aria-labelledby', 'updates-title');
    const verifying = action === 'confirm' || action === 'unsubscribe';
    dialog.innerHTML = `<button type="button" class="zodo-contact-close" aria-label="Close subscription dialog">&times;</button><h2 id="updates-title"></h2><form>
      ${verifying ? '<p data-updates-copy></p>' : '<label>Email<input type="email" name="email" maxlength="254" autocomplete="email" required></label><label class="zodo-contact-consent"><input type="checkbox" name="consent" required><span>I agree to receive ZODO product updates by email. I can unsubscribe at any time. <a href="/privacy-policy">Privacy Policy</a></span></label><div hidden><input name="website" tabindex="-1" autocomplete="off"></div>'}
      <button class="zodo-contact-submit" type="submit"></button><p role="status" aria-live="polite"></p></form>`;
    dialog.querySelector('h2').textContent = action === 'confirm' ? 'Confirm your subscription' : action === 'unsubscribe' ? 'Unsubscribe from updates' : 'ZODO product updates';
    if (verifying) dialog.querySelector('[data-updates-copy]').textContent = action === 'confirm' ? 'Confirm that you would like to receive ZODO product updates.' : 'Stop receiving ZODO product update emails.';
    const button = dialog.querySelector('[type="submit"]'); button.textContent = action === 'confirm' ? 'Confirm subscription' : action === 'unsubscribe' ? 'Unsubscribe' : 'Subscribe';
    document.body.append(dialog); dialog.querySelector('.zodo-contact-close').onclick = () => dialog.close();
    const form = dialog.querySelector('form');
    form.addEventListener('submit', async event => {
      event.preventDefault(); if (button.disabled || !form.reportValidity()) return;
      button.disabled = true; const status = dialog.querySelector('[role="status"]'); status.textContent = 'Please wait...';
      try {
        const response = await fetch(api + (verifying ? `/${action}` : '/'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(verifying ? { token } : { email: form.elements.email.value, consent: form.elements.consent.checked, website: form.elements.website.value }), signal: AbortSignal.timeout(15000) });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success) throw new Error(result.message || 'Subscription unavailable. Please try again later.');
        status.textContent = result.message; form.querySelectorAll('input').forEach(input => { input.disabled = true; }); button.hidden = true;
      } catch (error) { status.textContent = error.message; button.disabled = false; }
    });
    dialog.showModal();
  }
  document.querySelectorAll('[data-update-subscribe]').forEach(button => button.addEventListener('click', () => open()));
  const handleLink = () => {
    if (location.hash === '#subscribe-updates') {
      history.replaceState(null, '', location.pathname + location.search);
      open();
      return;
    }
    const match = location.hash.match(/^#(confirm|unsubscribe)-updates=([a-f0-9]{64})$/);
    if (match) { history.replaceState(null, '', location.pathname + location.search); open(match[1], match[2]); }
  };
  window.addEventListener('hashchange', handleLink);
  handleLink();
})();
