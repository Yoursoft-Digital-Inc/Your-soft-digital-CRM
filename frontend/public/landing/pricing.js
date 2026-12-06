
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


// Megamenu Logic
    (function () {
      const navbarContainer = document.querySelector('.navbar-container');
      const navItem = document.querySelector('.nav-item--industries');
      const industryItems = document.querySelectorAll('.industry-list-item');
      const previewPanels = document.querySelectorAll('.industry-preview-panel');
      const industriesLink = document.querySelector('.nav-link--dropdown');
      const megaMenu = document.getElementById('industriesMegaMenu');
      const isDesktop = () => window.matchMedia('(min-width: 769px)').matches;

      let overTrigger = false;
      let overMenu = false;
      let closeTimer;

      function setActiveIndustry(industryId) {
        industryItems.forEach((item) => {
          item.classList.toggle('active', item.dataset.industry === industryId);
        });
        previewPanels.forEach((panel) => {
          panel.classList.toggle('active', panel.dataset.panel === industryId);
        });
      }

      function setMenuOpen(isOpen) {
        if (!navbarContainer || !megaMenu || !industriesLink) return;
        navbarContainer.classList.toggle('industries-open', isOpen);
        megaMenu.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
        industriesLink.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      }

      function syncMenuState() {
        if (!isDesktop()) {
          setMenuOpen(false);
          return;
        }
        setMenuOpen(overTrigger || overMenu);
      }

      function openMenu() {
        if (!isDesktop()) return;
        clearTimeout(closeTimer);
        syncMenuState();
      }

      function scheduleClose() {
        if (!isDesktop()) return;
        clearTimeout(closeTimer);
        closeTimer = setTimeout(syncMenuState, 220);
      }

      industryItems.forEach((item) => {
        item.addEventListener('mouseenter', () => {
          if (isDesktop()) {
            overMenu = true;
            clearTimeout(closeTimer);
            setActiveIndustry(item.dataset.industry);
            syncMenuState();
          }
        });
      });

      if (industriesLink) {
        industriesLink.addEventListener('click', (e) => e.preventDefault());
      }

      if (navItem && megaMenu && navbarContainer) {
        navItem.addEventListener('mouseenter', () => {
          overTrigger = true;
          openMenu();
        });

        megaMenu.addEventListener('mouseenter', () => {
          overMenu = true;
          openMenu();
        });

        navItem.addEventListener('mouseleave', () => {
          overTrigger = false;
          scheduleClose();
        });

        megaMenu.addEventListener('mouseleave', () => {
          overMenu = false;
          scheduleClose();
        });

        navbarContainer.addEventListener('mouseleave', () => {
          overTrigger = false;
          overMenu = false;
          clearTimeout(closeTimer);
          setMenuOpen(false);
        });
      }
    })();


// Mobile Nav Logic
    (function () {
      const mobileNavOverlay = document.getElementById('mobileNavOverlay');
      const hamburger = document.querySelector('.hamburger');
      const closeBtn = document.querySelector('.mobile-nav-close-btn');
      const tabItems = document.querySelectorAll('.mobile-nav-tab-item');
      const cardItems = document.querySelectorAll('.mobile-nav-card-item');
      const searchInput = document.getElementById('mobileNavSearch');
      const navTitle = document.getElementById('mobileNavTitle');

      function openMobileNav() {
        if (!mobileNavOverlay) return;
        mobileNavOverlay.classList.add('active');
        mobileNavOverlay.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden'; // prevent background body scroll
      }

      function closeMobileNav() {
        if (!mobileNavOverlay) return;
        mobileNavOverlay.classList.remove('active');
        mobileNavOverlay.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = ''; // restore scroll
      }

      // Close if click outside overlay content (on the blur area)
      if (mobileNavOverlay) {
        mobileNavOverlay.addEventListener('click', (e) => {
          if (e.target === mobileNavOverlay) {
            closeMobileNav();
          }
        });
      }

      if (hamburger) {
        hamburger.addEventListener('click', openMobileNav);
      }

      if (closeBtn) {
        closeBtn.addEventListener('click', closeMobileNav);
      }

      // Tab filtering logic
      function applyFilter(selectedTab, searchQuery = '') {
        const query = searchQuery.toLowerCase().trim();

        // 1. Filter Cards
        cardItems.forEach(card => {
          const cardType = card.dataset.card;
          const cardTitle = card.querySelector('h3').textContent.toLowerCase();
          const cardDesc = card.querySelector('p').textContent.toLowerCase();
          
          const matchesTab = (selectedTab === 'all' || cardType === selectedTab);
          const matchesSearch = (query === '' || cardTitle.includes(query) || cardDesc.includes(query));

          if (matchesTab && matchesSearch) {
            card.classList.remove('hidden');
          } else {
            card.classList.add('hidden');
          }
        });

        // 2. Filter / Update Sidebar Tabs (Only hide tabs if searching)
        tabItems.forEach(tab => {
          const tabType = tab.dataset.tab;
          const tabLabel = tab.querySelector('span').textContent.toLowerCase();

          // Highlight the selected tab if it matches selectedTab
          tab.classList.toggle('active', tabType === selectedTab);

          if (query !== '' && tabType !== 'all') {
            // Hide tabs that don't match search query
            const matchesSearch = tabLabel.includes(query);
            if (matchesSearch) {
              tab.style.display = 'flex';
            } else {
              tab.style.display = 'none';
            }
          } else {
            // Reset to display all tabs
            tab.style.display = 'flex';
          }
        });

        // 3. Update Title Header
        if (selectedTab === 'all') {
          navTitle.textContent = 'All Industries';
        } else {
          // Find matching tab label
          const activeTab = Array.from(tabItems).find(tab => tab.dataset.tab === selectedTab);
          if (activeTab) {
            navTitle.textContent = activeTab.querySelector('span').textContent;
          }
        }
      }

      // Sidebar Tab Clicks
      tabItems.forEach(tab => {
        tab.addEventListener('click', () => {
          const selectedTab = tab.dataset.tab;
          const searchQuery = searchInput ? searchInput.value : '';
          applyFilter(selectedTab, searchQuery);
        });
      });

      // Search input input events
      if (searchInput) {
        searchInput.addEventListener('input', (e) => {
          // Get the current active tab type
          const activeTab = Array.from(tabItems).find(tab => tab.classList.contains('active'));
          const selectedTab = activeTab ? activeTab.dataset.tab : 'all';
          applyFilter(selectedTab, e.target.value);
        });
      }
    })();
