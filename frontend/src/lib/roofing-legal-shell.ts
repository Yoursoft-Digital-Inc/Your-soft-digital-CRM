// Legal pages share the real Roofing navigation, mobile drawer and light footer.
export function composeRoofingLegalShell(page: Document, title: string) {
  const header = page.querySelector('.navbar-container');
  const menu = page.querySelector('#mobileNavOverlay');
  const footer = page.querySelector('.section-footer');
  if (!header || !menu || !footer) throw new Error('Unable to load Roofing navigation.');
  const scripts = Array.from(page.querySelectorAll('script[data-landing-navigation]'));
  page.body.replaceChildren(header, menu);
  page.querySelectorAll<HTMLAnchorElement>('a[href^="#"]:not([href="#"])').forEach(link => {
    link.setAttribute('href', `/${link.getAttribute('href')}`);
  });
  const slot = page.createElement('div');
  slot.setAttribute('data-legal-content', '');
  page.body.append(slot, footer, ...scripts);
  page.body.classList.add('roofing-legal-shell');
  page.title = `${title} | ZODO Roofing`;
}
