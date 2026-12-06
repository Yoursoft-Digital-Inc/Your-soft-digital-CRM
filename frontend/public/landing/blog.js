
/* ============================================================
   BLOG PAGE INTERACTIONS
   ============================================================ */
(function() {
  'use strict';

  // Category Pill Active State
  const catPills = document.querySelectorAll('.blog-cat-pill');
  catPills.forEach(pill => {
    pill.addEventListener('click', () => {
      catPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
    });
  });

  // Pagination Active State
  const pageBtns = document.querySelectorAll('.blog-page-btn:not(.blog-page-dots)');
  pageBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      if(btn.querySelector('i')) return; // Ignore prev/next arrows for active state
      pageBtns.forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
    });
  });

})();
