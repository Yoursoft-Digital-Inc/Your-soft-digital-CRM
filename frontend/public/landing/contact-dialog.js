(() => {
  document.querySelectorAll('[data-contact-dialog]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      let dialog = document.getElementById('zodo-contact-dialog');
      if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.id = 'zodo-contact-dialog';
        dialog.className = 'zodo-contact-dialog';
        dialog.setAttribute('aria-labelledby', 'zodo-contact-title');
        dialog.innerHTML = `<button type="button" class="zodo-contact-close" aria-label="Close support message">&times;</button>
          <h2 id="zodo-contact-title">Message ZODO support</h2>
          <p>Send your question here. Our team will reply by email; this is not a live-agent chat.</p>
          <form><div class="zodo-contact-names"><label>First name<input name="firstName" autocomplete="given-name" maxlength="80" required></label><label>Last name<input name="lastName" autocomplete="family-name" maxlength="80" required></label></div>
          <label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
          <label>Message<textarea name="message" rows="4" minlength="5" maxlength="500" required></textarea></label>
          <label class="zodo-contact-consent"><input name="consent" type="checkbox" required><span>I consent to ZODO using these details to reply. <a href="https://www.zodo.ca/privacy-policy">Privacy Policy</a></span></label>
          <div hidden aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
          <button type="submit" class="zodo-contact-submit">Send message</button><p role="status" aria-live="polite"></p></form>`;
        (trigger.closest('main') || document.body).append(dialog);
        dialog.querySelector('.zodo-contact-close').addEventListener('click', () => dialog.close());
        const form = dialog.querySelector('form');
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          if (!form.reportValidity()) return;
          const submit = form.querySelector('[type="submit"]');
          if (submit.disabled) return;
          const status = form.querySelector('[role="status"]');
          const fields = Object.fromEntries(new FormData(form));
          submit.disabled = true;
          status.textContent = 'Sending your message...';
          try {
            const response = await fetch('https://api.zodo.ca/api/v1/public/contact', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...fields, topic: 'support' }),
            });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error('Delivery failed');
            form.reset();
            status.textContent = 'Your message was sent. Our team will reply to your email.';
          } catch {
            status.textContent = 'Your message could not be sent. Please try again or email support@zodo.ca.';
          } finally { submit.disabled = false; }
        });
      }
      dialog.showModal();
    });
  });
})();
