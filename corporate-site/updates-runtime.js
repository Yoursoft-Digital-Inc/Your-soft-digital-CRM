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
    const match = location.hash.match(/^#(confirm|unsubscribe)-updates=([a-f0-9]{64})$/);
    if (match) { history.replaceState(null, '', location.pathname + location.search); open(match[1], match[2]); }
  };
  window.addEventListener('hashchange', handleLink);
  handleLink();
})();

// Paginate the published cards rather than leaving a dead "Load More" control.
(() => {
  const container = document.querySelector('.wn-timeline-container');
  if (!container) return;
  const cards = [...container.querySelectorAll('.wn-update-card-wrapper')].map(element => ({
    element,
    text: element.textContent.toLowerCase(),
    product: element.querySelector('.wn-tag')?.textContent.trim() || '',
    type: element.querySelector('.badge-new') ? 'New Features' : element.querySelector('.badge-bug') ? 'Bug Fixes' : 'Improvements',
    date: Date.parse(element.querySelector('.wn-date')?.textContent || '') || 0,
  }));
  const groups = [...container.querySelectorAll('.wn-month-group')];
  const loadMore = container.querySelector('.wn-load-more button');
  const search = document.querySelector('.wn-search-bar input');
  const sort = document.querySelector('.wn-sort-dropdown select');
  const status = document.createElement('p');
  status.className = 'wn-results-status';
  status.setAttribute('role', 'status');
  container.append(status);
  search?.setAttribute('aria-label', 'Search updates');
  sort?.setAttribute('aria-label', 'Sort updates');
  const pageSize = 4;
  let limit = pageSize;
  const selected = { product: 'All Products', type: 'All Updates' };
  const filters = [...document.querySelectorAll('.wn-filter-list a')].map(link => {
    const label = [...link.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim();
    return { link, label, kind: ['All Updates', 'New Features', 'Improvements', 'Bug Fixes'].includes(label) ? 'type' : 'product' };
  });
  const render = () => {
    const query = search?.value.trim().toLowerCase() || '';
    const visible = cards.filter(card => (!query || card.text.includes(query)) &&
      (selected.product === 'All Products' || card.product === selected.product) &&
      (selected.type === 'All Updates' || card.type === selected.type));
    const ascending = sort?.selectedIndex === 1;
    visible.sort((a, b) => ascending ? a.date - b.date : b.date - a.date);
    const shown = new Set(visible.slice(0, limit).map(card => card.element));
    cards.forEach(card => { card.element.hidden = !shown.has(card.element); });
    groups.sort((a, b) => {
      const date = group => Math.max(...cards.filter(card => group.contains(card.element)).map(card => card.date));
      return ascending ? date(a) - date(b) : date(b) - date(a);
    }).forEach(group => {
      group.hidden = !cards.some(card => group.contains(card.element) && shown.has(card.element));
      const timeline = group.querySelector('.wn-timeline');
      cards.filter(card => group.contains(card.element)).sort((a, b) => ascending ? a.date - b.date : b.date - a.date).forEach(card => timeline?.append(card.element));
      container.insertBefore(group, container.querySelector('.wn-load-more'));
    });
    filters.forEach(({ link, label, kind }) => {
      link.closest('li')?.classList.toggle('active', selected[kind] === label);
      link.setAttribute('aria-pressed', String(selected[kind] === label));
      const count = link.querySelector('.wn-count');
      if (count) count.textContent = String(cards.filter(card => label.startsWith('All ') || card[kind] === label).length);
    });
    if (loadMore) loadMore.hidden = visible.length <= limit;
    status.textContent = visible.length ? `Showing ${Math.min(limit, visible.length)} of ${visible.length} updates${visible.length <= limit ? ' — all updates shown.' : '.'}` : 'No updates match your search and filters.';
  };
  filters.forEach(({ link, label, kind }) => {
    const activate = event => {
      event.preventDefault(); selected[kind] = label; limit = pageSize; render();
    };
    link.addEventListener('click', activate);
    link.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') activate(event); });
  });
  loadMore?.addEventListener('click', () => { limit += pageSize; render(); });
  search?.addEventListener('input', () => { limit = pageSize; render(); });
  sort?.addEventListener('change', () => { limit = pageSize; render(); });
  render();
})();
