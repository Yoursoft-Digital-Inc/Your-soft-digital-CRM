(() => {
  // Only the live site talks to the live API; local and staging copies use their own backend,
  // so testing the widget never creates real leads.
  const host = location.hostname;
  const apiOrigin = host === 'zodo.ca' || host.endsWith('.zodo.ca') ? 'https://api.zodo.ca'
    : host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ? 'http://localhost:3000'
      : location.origin;
  const API = `${apiOrigin}/api/v1/public/website-chat`;
  const key = 'zodo-website-conversation-v1';
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { /* Storage may be unavailable. */ }
  if (!saved || !/^[a-f0-9]{64}$/.test(saved.token) || typeof saved.id !== 'string') saved = null;
  let dialog, timer, busy = false, polling = false, pending = null, messageVersion = '';
  const request = async (path, body, auth = false) => {
    const response = await fetch(API + path, { method: body ? 'POST' : 'GET', cache: 'no-store',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth && saved ? { Authorization: `Bearer ${saved.token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) { const error = new Error(response.status === 429 ? 'Too many messages. Please wait a minute and try again.' : result.message || 'Chat is unavailable. Please try again or email support@zodo.ca.'); error.status = response.status; throw error; }
    return result.data;
  };
  const remember = value => { saved = value; try { value ? sessionStorage.setItem(key, JSON.stringify(value)) : sessionStorage.removeItem(key); } catch { /* Keep the in-memory session. */ } };
  const render = conversation => {
    dialog.querySelector('[data-chat-intro]').hidden = true;
    const log = dialog.querySelector('[role="log"]'); log.hidden = false;
    const version = conversation.messages.map(item => item.id).join(',');
    if (version !== messageVersion) {
      const nearEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      log.replaceChildren();
      for (const item of conversation.messages) {
        const row = document.createElement('div'); row.className = `zodo-chat-message${item.isStaff ? ' staff' : ''}`;
        const name = document.createElement('strong'); name.textContent = item.isStaff ? `${item.senderName} - ZODO` : 'You';
        const text = document.createElement('p'); text.textContent = item.message;
        const time = document.createElement('time'); time.dateTime = item.createdAt; time.textContent = new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        row.append(name, text, time); log.append(row);
      }
      messageVersion = version;
      if (nearEnd) log.scrollTop = log.scrollHeight;
    }
    const closed = conversation.status === 'CLOSED';
    dialog.querySelector('[data-chat-compose]').hidden = closed;
    dialog.querySelector('[data-chat-new]').hidden = !closed;
    if (closed) dialog.querySelector('[data-chat-status]').textContent = 'This conversation is closed. You can start a new chat.';
  };
  const poll = async () => {
    if (dialog && !dialog.isConnected) { clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); return; }
    if (!dialog?.open || document.hidden || polling || busy) return;
    polling = true;
    try {
      const availability = await request('/availability');
      dialog.querySelector('[data-chat-availability]').textContent = availability.online ? 'Support inbox is online. Replies appear here.' : 'Our team is currently away. Leave a message and return to this chat for a reply.';
      if (saved) render(await request(`/${saved.id}`, null, true));
    } catch (error) {
      dialog.querySelector('[data-chat-status]').textContent = error.message;
      if (error.status === 404) { remember(null); dialog.querySelector('[data-chat-compose]').hidden = true; dialog.querySelector('[data-chat-new]').hidden = false; }
    } finally { polling = false; }
  };
  const reset = () => {
    remember(null); pending = null; messageVersion = '';
    dialog.querySelector('[data-chat-intro]').hidden = false;
    dialog.querySelector('[data-chat-compose]').hidden = true;
    dialog.querySelector('[data-chat-new]').hidden = true;
    dialog.querySelector('[role="log"]').hidden = true;
    dialog.querySelector('[data-chat-status]').textContent = '';
    dialog.querySelector('[name="name"]').focus();
  };
  document.querySelectorAll('[data-contact-dialog]').forEach(trigger => {
    trigger.addEventListener('click', () => {
      if (!dialog) {
        dialog = document.createElement('dialog'); dialog.id = 'zodo-contact-dialog'; dialog.className = 'zodo-contact-dialog'; dialog.setAttribute('aria-labelledby', 'zodo-contact-title');
        dialog.innerHTML = `<button type="button" class="zodo-contact-close" aria-label="Close chat">&times;</button>
          <h2 id="zodo-contact-title">Chat with ZODO</h2><p data-chat-availability>Checking support availability...</p>
          <form data-chat-intro><label>Your name<input name="name" autocomplete="name" maxlength="80" required></label>
          <label>Email (optional)<input name="email" type="email" autocomplete="email" maxlength="254"></label>
          <label>How can we help?<textarea name="message" rows="3" maxlength="2000" required></textarea></label>
          <label class="zodo-contact-consent"><input name="consent" type="checkbox" required><span>I consent to ZODO using these details to respond. <a href="https://www.zodo.ca/privacy-policy" target="_blank" rel="noopener">Privacy Policy</a></span></label>
          <div hidden aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div><button type="submit" class="zodo-contact-submit">Start chat</button></form>
          <div class="zodo-chat-log" role="log" aria-label="Conversation" aria-live="polite" hidden></div>
          <form data-chat-compose hidden><label>Message<textarea name="message" rows="2" maxlength="2000" required></textarea></label><button class="zodo-contact-submit" type="submit">Send message</button></form>
          <button class="zodo-contact-submit" data-chat-new type="button" hidden>Start a new chat</button><p role="status" data-chat-status></p>`;
        (trigger.closest('main') || document.body).append(dialog);
        dialog.querySelector('.zodo-contact-close').addEventListener('click', () => dialog.close());
        dialog.querySelector('[data-chat-new]').addEventListener('click', reset);
        dialog.addEventListener('close', () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); trigger.focus(); });
        dialog.querySelectorAll('form').forEach(form => form.addEventListener('submit', async event => {
          event.preventDefault(); if (busy || !form.reportValidity()) return;
          const fields = Object.fromEntries(new FormData(form));
          if (!fields.message.trim()) { form.elements.message.setCustomValidity('Enter a message.'); form.reportValidity(); return; }
          busy = true; const button = form.querySelector('[type="submit"]'); button.disabled = true;
          const status = dialog.querySelector('[data-chat-status]'); status.textContent = 'Sending...';
          const creating = form.hasAttribute('data-chat-intro');
          const signature = JSON.stringify(fields);
          if (!pending || pending.signature !== signature) pending = { signature, clientMessageId: crypto.randomUUID() };
          try {
            const body = creating ? { name: fields.name.trim(), ...(fields.email ? { email: fields.email } : {}), message: fields.message.trim(), consent: fields.consent === 'on', website: fields.website, site: location.hostname.startsWith('roofing.') ? 'roofing' : location.hostname.startsWith('sales.') ? 'sales' : 'zodo', pagePath: location.pathname } : { message: fields.message.trim() };
            const conversation = await request(creating ? '/' : `/${saved.id}/messages`, { ...body, clientMessageId: pending.clientMessageId }, !creating);
            if (creating) remember({ id: conversation.id, token: conversation.token });
            pending = null; form.reset(); render(conversation);
            status.textContent = 'Message received. Replies will appear in this chat.';
            dialog.querySelector('[data-chat-compose] textarea').focus();
          } catch (error) { status.textContent = error.message; } finally { busy = false; button.disabled = false; }
        }));
        dialog.querySelectorAll('textarea').forEach(input => input.addEventListener('input', () => input.setCustomValidity('')));
      }
      dialog.showModal();
      document.addEventListener('visibilitychange', onVisibility);
      if (saved) { dialog.querySelector('[data-chat-intro]').hidden = true; dialog.querySelector('[data-chat-compose]').hidden = false; }
      poll(); clearInterval(timer); timer = setInterval(poll, 3000);
    });
  });
  function onVisibility() { if (!document.hidden) poll(); }
})();
