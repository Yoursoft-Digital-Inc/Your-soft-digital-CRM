
/* ============================================================
   ZODO PRICING PAGE INTERACTIONS
   ============================================================ */
(function() {
  'use strict';

  /* Old billing toggle logic removed – new script will handle toggle */

  // --- FAQ Accordion Logic ---
  const faqItems = document.querySelectorAll('.pricing-faq-item');

  faqItems.forEach(item => {
    const questionBtn = item.querySelector('.pricing-faq-question');
    if (!questionBtn) return;

    questionBtn.addEventListener('click', () => {
      const isActive = item.classList.contains('pricing-faq-active');

      // Close all items
      faqItems.forEach(otherItem => {
        otherItem.classList.remove('pricing-faq-active');
        const icon = otherItem.querySelector('.pricing-faq-icon');
        if (icon) {
          icon.classList.remove('fa-minus');
          icon.classList.add('fa-plus');
        }
      });

      // Toggle current item
      if (!isActive) {
        item.classList.add('pricing-faq-active');
        const icon = item.querySelector('.pricing-faq-icon');
        if (icon) {
          icon.classList.remove('fa-plus');
          icon.classList.add('fa-minus');
        }
      }
    });
  });

  // --- Pricing Toggle Logic ---
  const toggleMonthly = document.getElementById('pricingToggleMonthly');
  const toggleYearly = document.getElementById('pricingToggleYearly');
  const pricingAmounts = document.querySelectorAll('.pricing-amount');
  const pricingPeriods = document.querySelectorAll('.pricing-period');
  const originalRows = document.querySelectorAll('.pricing-original-row:not(#original-row-enterprise)');
  const billingTerms = document.querySelectorAll('.pricing-billing-term');
  const outsideText = document.querySelector('.pricing-toggle-outside-text');
  // Discount label appears only for yearly pricing
  const discountLabels = document.querySelectorAll('.pricing-discount-label');

  const thPriceStarter = document.getElementById('th-price-starter');
  const thPriceGrowth = document.getElementById('th-price-growth');
  const thPricePro = document.getElementById('th-price-pro');

  function updatePrices(isYearly) {
    pricingAmounts.forEach(amount => {
      const val = isYearly ? amount.dataset.yearly : amount.dataset.monthly;
      if (val) amount.textContent = val;
    });
    pricingPeriods.forEach(p => p.textContent = isYearly ? '/year' : '/month');
    originalRows.forEach(row => row.style.display = isYearly ? 'flex' : 'none');
    billingTerms.forEach(t => t.textContent = isYearly ? 'Billed yearly' : 'Billed monthly');
    if (outsideText) outsideText.textContent = isYearly ? '(Billed yearly)' : '(Billed monthly)';
    // Toggle discount label visibility
    discountLabels.forEach(lbl => lbl.style.display = isYearly ? 'flex' : 'none');
    if (thPriceStarter) thPriceStarter.innerHTML = isYearly ? '$1,609<span class="pricing-th-period">/year</span>' : '$149<span class="pricing-th-period">/month</span>';
    if (thPriceGrowth) thPriceGrowth.innerHTML = isYearly ? '$2,689<span class="pricing-th-period">/year</span>' : '$249<span class="pricing-th-period">/month</span>';
    if (thPricePro) thPricePro.innerHTML = isYearly ? '$4,309<span class="pricing-th-period">/year</span>' : '$399<span class="pricing-th-period">/month</span>';
  }

  // Initialise default based on active button (Monthly is active by default)
  if (toggleYearly && toggleYearly.classList.contains('pricing-toggle-active')) {
    updatePrices(true);
  } else {
    updatePrices(false);
  }

  if (toggleMonthly && toggleYearly) {
    toggleMonthly.addEventListener('click', e => {
      e.preventDefault();
      toggleYearly.classList.remove('pricing-toggle-active');
      toggleMonthly.classList.add('pricing-toggle-active');
      updatePrices(false);
    });
    toggleYearly.addEventListener('click', e => {
      e.preventDefault();
      toggleMonthly.classList.remove('pricing-toggle-active');
      toggleYearly.classList.add('pricing-toggle-active');
      updatePrices(true);
    });
  }

  // --- Mobile Hamburger Menu ---
  const pricingHamburger = document.getElementById('pricingHamburger');
  const navLinks = document.querySelector('.nav-links');

  if (pricingHamburger && navLinks) {
    pricingHamburger.addEventListener('click', () => {
      pricingHamburger.classList.toggle('active');
      navLinks.classList.toggle('nav-links--open');
    });
  }

})();
