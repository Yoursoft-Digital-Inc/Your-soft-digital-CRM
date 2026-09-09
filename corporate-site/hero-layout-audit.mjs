// Read-only browser measurement, reusable with tab.playwright.evaluate().
// Do not submit demo forms: the CTA check only navigates to the booking page.
export function auditHeroLayout() {
  const rect = (node) => node.getBoundingClientRect().toJSON();
  const hero = document.querySelector('.section-hero');
  const copy = [...document.querySelectorAll('.hero-center-logo-card, .hero-title, .hero-sub, .hero-center .btn-cta')];
  const artwork = [...document.querySelectorAll('.sticky-group, .reminders-group, .tasks-group-svg, .integrations-svg-group')];
  const issues = [];
  const overlap = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  const h = rect(hero);
  if (document.documentElement.scrollWidth > innerWidth) issues.push('Page overflows horizontally');
  if (Math.abs(h.left + h.width / 2 - innerWidth / 2) > 1) issues.push('Hero is not centered');
  if (innerWidth >= 1200 && h.bottom > innerHeight) issues.push('Desktop hero extends below the first viewport');
  for (const node of copy) {
    const box = rect(node);
    if (box.left < h.left || box.right > h.right || box.top < h.top || box.bottom > h.bottom) issues.push(`${node.className}: copy is clipped`);
    if (Math.abs(box.left + box.width / 2 - innerWidth / 2) > 1) issues.push(`${node.className}: copy is not centered`);
    for (const art of artwork) if (overlap(box, rect(art))) issues.push(`${art.className} overlaps ${node.className}`);
  }
  const images = [...hero.querySelectorAll('img')];
  for (const img of images) if (!img.complete || !img.naturalWidth) issues.push(`Artwork failed to load: ${img.alt}`);
  return {
    viewport: { width: innerWidth, height: innerHeight },
    hero: h,
    copy: copy.map((e) => ({ name: e.className, ...rect(e) })),
    artwork: artwork.map((e) => ({ name: e.className, ...rect(e) })),
    loadedImages: images.filter((e) => e.complete && e.naturalWidth).length,
    issues,
  };
}
