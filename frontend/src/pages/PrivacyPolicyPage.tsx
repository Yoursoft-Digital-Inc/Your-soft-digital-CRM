import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type PrivacySection = {
  id: string;
  title: string;
  content: ReactNode;
};

const privacyCss = `
  .zodo-privacy-shell {
    min-height: 100vh;
    background: #F8FAFC;
    color: #111827;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .zodo-privacy-shell *,
  .zodo-privacy-shell *::before,
  .zodo-privacy-shell *::after {
    box-sizing: border-box;
  }

  .zodo-privacy-shell a {
    color: inherit;
    text-decoration: none;
  }

  .zodo-privacy-navbar-container {
    width: 100%;
    padding: 11px 48px;
    background: #ffffff;
    border-bottom: 1px solid rgba(15, 23, 42, 0.06);
    position: sticky;
    top: 0;
    z-index: 50;
  }

  .zodo-privacy-navbar {
    max-width: 1360px;
    margin: 0 auto;
    min-height: 30px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 32px;
  }

  .zodo-privacy-logo img {
    display: block;
    width: 150px;
    height: 30px;
    object-fit: contain;
  }

  .zodo-privacy-nav-links {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 34px;
    color: #111827;
    font-size: 14px;
    font-weight: 600;
  }

  .zodo-privacy-nav-links a {
    transition: color 0.2s ease;
  }

  .zodo-privacy-nav-links a:hover {
    color: #2563EB;
  }

  .zodo-privacy-nav-actions {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .zodo-privacy-signin {
    color: #111827;
    font-size: 14px;
    font-weight: 600;
  }

  .zodo-privacy-demo-btn {
    border: 0;
    border-radius: 999px;
    background: #2563EB;
    color: #ffffff;
    padding: 10px 18px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    box-shadow: 0 12px 28px rgba(37, 99, 235, 0.22);
  }

  .privacy-page {
    font-family: Inter, sans-serif;
    background: #F8FAFC;
    color: #111827;
  }

  .privacy-container {
    max-width: 1280px;
    margin: 0 auto;
    padding-inline: 32px;
  }

  .privacy-hero {
    display: grid;
    grid-template-columns: minmax(0, 1.45fr) minmax(320px, 1fr);
    gap: 48px;
    align-items: center;
    padding: 28px 0 40px;
  }

  .privacy-hero-copy {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .privacy-breadcrumb ol {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    list-style: none;
    color: #667085;
    font-size: 0.95rem;
    padding: 0;
    margin: 0;
  }

  .privacy-breadcrumb ol li {
    display: inline-flex;
    align-items: center;
  }

  .privacy-breadcrumb ol li + li::before {
    content: "›";
    margin: 0 8px;
    color: #9CA3AF;
  }

  .privacy-breadcrumb a {
    color: #667085;
  }

  .privacy-hero-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 16px;
    background: #EFF6FF;
    color: #2563EB;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    border-radius: 999px;
    width: fit-content;
  }

  .privacy-hero h1 {
    font-size: clamp(3rem, 3.4vw, 4.2rem);
    line-height: 1.05;
    font-weight: 800;
    max-width: 680px;
    margin: 0;
    letter-spacing: -0.045em;
  }

  .pp-hero-title-accent {
    color: #2563EB;
  }

  .privacy-hero-description {
    max-width: 640px;
    font-size: 1rem;
    line-height: 1.8;
    color: #667085;
    margin: 0;
  }

  .privacy-hero-meta {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    padding: 14px 18px;
    background: #ffffff;
    border: 1px solid #E5E7EB;
    border-radius: 16px;
    box-shadow: 0 8px 30px rgba(15, 23, 42, 0.05);
    color: #111827;
    font-size: 0.95rem;
    font-weight: 500;
    width: fit-content;
  }

  .privacy-meta-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: 14px;
    background: #EFF6FF;
    color: #2563EB;
  }

  .privacy-hero-visual {
    display: flex;
    justify-content: center;
    position: relative;
  }

  .privacy-illustration {
    position: relative;
    width: min(100%, 355px);
    aspect-ratio: 1.02;
    border-radius: 24px;
    background: linear-gradient(180deg, #F7FBFE 0%, #ffffff 100%);
    overflow: hidden;
    box-shadow: 0 20px 60px rgba(37, 99, 235, 0.08);
  }

  .privacy-bg-circle {
    position: absolute;
    border-radius: 999px;
    background: rgba(37, 99, 235, 0.12);
  }

  .privacy-bg-circle--large {
    width: 210px;
    height: 210px;
    top: -30px;
    right: -40px;
  }

  .privacy-bg-circle--small {
    width: 140px;
    height: 140px;
    bottom: -24px;
    left: -32px;
  }

  .privacy-floating-dot {
    position: absolute;
    width: 16px;
    height: 16px;
    border-radius: 999px;
    background: #2563EB;
    opacity: 0.18;
  }

  .privacy-floating-dot.dot--top {
    top: 24px;
    left: 16%;
  }

  .privacy-floating-dot.dot--right {
    right: 16px;
    top: 44%;
    width: 12px;
    height: 12px;
  }

  .privacy-shield-lock {
    position: absolute;
    top: 157px;
    left: 50%;
    transform: translateX(-50%);
    width: 155px;
    height: 155px;
    display: grid;
    place-items: center;
  }

  .privacy-shield-lock img {
    width: 155px;
    height: 155px;
    object-fit: contain;
  }

  .privacy-shield-badge {
    position: absolute;
    bottom: 52px;
    right: 142px;
    display: grid;
    place-items: center;
  }

  .privacy-shield-badge img {
    width: 74px;
    height: auto;
    display: block;
  }

  .privacy-card {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
  }

  .privacy-card img {
    display: block;
    width: 100%;
    height: auto;
  }

  .privacy-card--profile {
    position: absolute;
    top: 18%;
    left: 14%;
    width: 220px;
  }

  .privacy-card--dash {
    position: absolute;
    bottom: 25%;
    right: 60%;
    width: 158px;
  }

  .privacy-grid {
    display: grid;
    grid-template-columns: 345px minmax(0, 1fr);
    gap: 24px;
    align-items: start;
    padding: 20px;
  }

  .privacy-sidebar {
    position: sticky;
    top: 96px;
    align-self: start;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .privacy-nav-toggle {
    display: none;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 18px;
    border-radius: 14px;
    border: 1px solid #E5E7EB;
    background: #ffffff;
    color: #111827;
    font-weight: 700;
    font-size: 0.95rem;
  }

  .privacy-sidebar-nav {
    background: #ffffff;
    border: 1px solid #E5E7EB;
    border-radius: 20px;
    padding: 20px;
    display: grid;
    gap: 8px;
    box-shadow: 0 8px 30px rgba(15, 23, 42, 0.05);
  }

  .privacy-sidebar-nav--open {
    max-height: 1000px;
  }

  .privacy-sidebar-nav a {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 12px;
    padding: 16px 18px;
    border-radius: 14px;
    background: #ffffff;
    color: #111827;
    font-weight: 600;
    font-size: 0.95rem;
    line-height: 1.4;
    border-left: 4px solid transparent;
    transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
  }

  .privacy-sidebar-nav a:hover {
    background: #F8FAFC;
  }

  .privacy-sidebar-nav a.active {
    background: #EFF6FF;
    color: #2563EB;
    border-left-color: #2563EB;
  }

  .privacy-nav-index {
    display: inline-flex;
    min-width: 28px;
    justify-content: flex-end;
    color: #2563EB;
    font-weight: 700;
  }

  .privacy-support-card {
    padding: 24px;
    background: #ffffff;
    border: 1px solid #E5E7EB;
    border-radius: 20px;
    box-shadow: 0 8px 30px rgba(15, 23, 42, 0.05);
    display: grid;
    gap: 18px;
  }

  .privacy-support-icon {
    width: 25px;
    height: 25px;
    border-radius: 14px;
    background: #EFF6FF;
    display: grid;
    place-items: center;
    color: #2563EB;
  }

  .privacy-support-icon img {
    width: 25px;
    height: 25px;
    display: block;
  }

  .privacy-support-title {
    font-size: 1rem;
    font-weight: 700;
    color: #111827;
    margin: 0;
  }

  .privacy-support-copy {
    color: #667085;
    line-height: 1.7;
    margin: 0;
  }

  .privacy-support-link {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: #2563EB;
    font-weight: 700;
  }

  .privacy-support-link svg {
    transform: translateX(0);
    transition: transform 0.2s ease;
  }

  .privacy-support-link:hover svg {
    transform: translateX(3px);
  }

  .privacy-content {
    background: #ffffff;
    border: 1px solid #E5E7EB;
    border-radius: 20px;
    padding: 32px;
    box-shadow: 0 8px 30px rgba(15, 23, 42, 0.05);
    display: grid;
    gap: 32px;
  }

  .privacy-section {
    display: grid;
    gap: 16px;
  }

  .privacy-section h2 {
    font-size: 1.05rem;
    font-weight: 700;
    margin: 0;
  }

  .privacy-accordion-button {
    display: none;
  }

  .privacy-section p {
    color: #667085;
    line-height: 1.8;
    margin: 0;
  }

  .privacy-check-list {
    display: grid;
    gap: 16px;
  }

  .privacy-check-item {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 14px;
    align-items: start;
    color: #667085;
    line-height: 1.8;
  }

  .privacy-check-icon {
    width: 20px;
    height: 20px;
    min-width: 20px;
    border-radius: 999px;
    background: #22C55E;
    position: relative;
    margin-top: 4px;
  }

  .privacy-check-icon::after {
    content: "";
    position: absolute;
    left: 8px;
    top: 1px;
    width: 7px;
    height: 14px;
    border: solid #ffffff;
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
  }

  .privacy-check-item strong {
    color: #111827;
    font-weight: 700;
  }

  .privacy-more-link {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: #2563EB;
    font-weight: 700;
    text-decoration: none;
    width: fit-content;
  }

  .privacy-more-link svg {
    transition: transform 0.2s ease;
  }

  .privacy-more-link:hover svg {
    transform: translateY(1px);
  }

  .privacy-section + .privacy-section {
    padding-top: 24px;
    border-top: 1px solid #E5E7EB;
  }

  .privacy-banner {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 24px;
    align-items: center;
    padding: 26px 28px;
    background: #ffffff;
    border: 1px solid #E5E7EB;
    border-radius: 20px;
    box-shadow: 0 8px 30px rgba(15, 23, 42, 0.05);
  }

  .privacy-banner-copy {
    display: flex;
    align-items: center;
    gap: 18px;
    min-width: 0;
  }

  .privacy-banner-icon {
    width: 48px;
    height: 48px;
    border-radius: 16px;
    display: grid;
    place-items: center;
    color: #2563EB;
    flex-shrink: 0;
  }

  .privacy-banner-icon img {
    width: 48px;
    height: 48px;
    display: block;
  }

  .privacy-banner-title {
    font-size: 1rem;
    font-weight: 700;
    margin: 0;
  }

  .privacy-banner-text {
    margin: 4px 0 0;
    color: #667085;
    line-height: 1.7;
  }

  .privacy-banner-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 14px 24px;
    border-radius: 14px;
    background: #2563EB;
    color: #ffffff;
    font-weight: 700;
    min-width: 160px;
    text-decoration: none;
    transition: background 0.2s ease, transform 0.2s ease;
  }

  .privacy-banner-button:hover {
    background: #1D4ED8;
    transform: translateY(-1px);
  }

  .zodo-privacy-footer {
    position: relative;
    overflow: hidden;
    background: #050B18;
    color: #ffffff;
    margin-top: 56px;
    padding: 56px 48px 28px;
  }

  .zodo-privacy-footer-inner {
    max-width: 1280px;
    margin: 0 auto;
  }

  .zodo-privacy-footer-top {
    display: flex;
    justify-content: space-between;
    gap: 48px;
    align-items: flex-start;
  }

  .zodo-privacy-footer-logo {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 18px;
  }

  .zodo-privacy-footer-logo img {
    width: 34px;
    height: 34px;
  }

  .zodo-privacy-footer-logo span {
    font-size: 24px;
    font-weight: 800;
  }

  .zodo-privacy-footer-heading {
    max-width: 440px;
    font-size: clamp(2rem, 3vw, 3.25rem);
    line-height: 1.02;
    letter-spacing: -0.05em;
    margin: 0;
  }

  .zodo-privacy-footer-nav {
    display: flex;
    gap: 64px;
  }

  .zodo-privacy-footer-col {
    display: grid;
    gap: 14px;
  }

  .zodo-privacy-footer-col a {
    color: rgba(255,255,255,0.82);
    font-size: 15px;
    font-weight: 500;
  }

  .zodo-privacy-footer-bottom {
    border-top: 1px solid rgba(255,255,255,0.12);
    margin-top: 42px;
    padding-top: 22px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    color: rgba(255,255,255,0.62);
    font-size: 14px;
  }

  .zodo-privacy-footer-legal {
    display: flex;
    gap: 22px;
  }

  @media (max-width: 1024px) {
    .zodo-privacy-navbar-container {
      padding: 11px 24px;
    }

    .zodo-privacy-nav-links {
      gap: 20px;
    }

    .privacy-hero {
      grid-template-columns: 1fr;
      gap: 32px;
    }

    .privacy-grid {
      grid-template-columns: 1fr;
    }

    .privacy-sidebar {
      position: static;
      top: auto;
    }
  }

  @media (max-width: 820px) {
    .zodo-privacy-navbar-container {
      padding: 12px 16px;
    }

    .zodo-privacy-nav-links {
      display: none;
    }

    .privacy-container {
      padding-inline: 16px;
    }

    .privacy-hero {
      padding-top: 28px;
      gap: 24px;
    }

    .privacy-grid {
      padding: 20px 0;
      gap: 16px;
    }

    .privacy-nav-toggle {
      display: flex;
      padding: 14px 16px;
      border-radius: 16px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
    }

    .privacy-sidebar {
      gap: 12px;
    }

    .privacy-sidebar-nav {
      max-height: 0;
      overflow: hidden;
      transition: max-height 0.3s ease, padding 0.3s ease, opacity 0.3s ease;
      padding: 0 10px;
      opacity: 0;
    }

    .privacy-sidebar-nav--open {
      max-height: 1400px;
      padding: 10px;
      opacity: 1;
    }

    .privacy-sidebar-nav a {
      padding: 13px 14px;
      border-radius: 12px;
      font-size: 0.92rem;
    }

    .privacy-shield-badge {
      right: 92px;
    }

    .privacy-support-card {
      padding: 18px;
      border-radius: 16px;
    }

    .privacy-content {
      padding: 16px;
      border-radius: 18px;
      gap: 12px;
    }

    .privacy-section {
      padding: 0;
      border: 1px solid #E5E7EB;
      border-radius: 16px;
      background: #F8FAFC;
      overflow: hidden;
      gap: 0;
    }

    .privacy-section + .privacy-section {
      padding-top: 0;
      border-top: 1px solid #E5E7EB;
      margin-top: 10px;
    }

    .privacy-accordion-button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      border: 0;
      background: transparent;
      padding: 16px 18px;
      color: #111827;
      font-size: 1rem;
      font-weight: 700;
      text-align: left;
      cursor: pointer;
    }

    .privacy-accordion-button::after {
      content: "+";
      color: #2563EB;
      font-size: 1.15rem;
      line-height: 1;
      transition: transform 0.2s ease;
    }

    .privacy-section--open .privacy-accordion-button::after {
      content: "–";
      transform: rotate(180deg);
    }

    .privacy-section-content {
      max-height: 0;
      overflow: hidden;
      transition: max-height 0.3s ease;
    }

    .privacy-section--open .privacy-section-content {
      max-height: 1000px;
    }

    .privacy-section-content > * {
      padding: 0 18px 16px;
    }

    .privacy-section-content .privacy-check-list {
      gap: 12px;
    }

    .privacy-section-content .privacy-check-item {
      gap: 12px;
    }

    .privacy-section-content .privacy-more-link {
      margin: 0 18px 16px;
    }

    .privacy-banner {
      grid-template-columns: 1fr;
      align-items: stretch;
      padding: 20px;
      border-radius: 16px;
      gap: 16px;
    }

    .privacy-banner-copy {
      align-items: flex-start;
    }

    .zodo-privacy-footer {
      padding: 42px 20px 24px;
    }

    .zodo-privacy-footer-top,
    .zodo-privacy-footer-bottom {
      flex-direction: column;
      align-items: flex-start;
    }

    .zodo-privacy-footer-nav {
      gap: 40px;
    }
  }

  @media (max-width: 580px) {
    .zodo-privacy-demo-btn {
      display: none;
    }

    .privacy-hero h1 {
      font-size: clamp(2.4rem, 6vw, 3rem);
    }

    .privacy-hero-description,
    .privacy-hero-meta,
    .privacy-support-title,
    .privacy-support-copy,
    .privacy-banner-title,
    .privacy-banner-text {
      font-size: 0.95rem;
    }

    .privacy-hero-meta {
      padding: 14px 16px;
    }

    .privacy-hero-visual {
      transform: scale(0.9);
      transform-origin: center top;
      margin-bottom: -26px;
    }

    .privacy-banner-button {
      width: 100%;
    }
  }
`;

const sections: PrivacySection[] = [
  {
    id: "introduction",
    title: "1. Introduction",
    content: (
      <p>
        ZODO CRM Inc. (“we”, “our”, or “us”) is committed to protecting your privacy. This Privacy Policy describes how we collect,
        use, disclose, and safeguard your information when you use our website, products, and services (collectively, the “Services”).
      </p>
    ),
  },
  {
    id: "information-we-collect",
    title: "2. Information We Collect",
    content: (
      <div className="privacy-check-list">
        <CheckItem><strong>Personal Information:</strong> Name, email address, phone number, company name, and other details you provide when registering or using our Services.</CheckItem>
        <CheckItem><strong>Usage Information:</strong> Information about how you interact with our Services, such as pages visited, features used, and time spent.</CheckItem>
        <CheckItem><strong>Device Information:</strong> IP address, browser type, operating system, device type, and other technical information.</CheckItem>
        <CheckItem><strong>Payment Information:</strong> Billing details and payment transactions (processed securely through our payment partners).</CheckItem>
      </div>
    ),
  },
  {
    id: "how-we-use-your-information",
    title: "3. How We Use Your Information",
    content: (
      <div className="privacy-check-list">
        <CheckItem>Provide, operate, and maintain our Services</CheckItem>
        <CheckItem>Improve, personalize, and expand our Services</CheckItem>
        <CheckItem>Communicate with you, including support and updates</CheckItem>
        <CheckItem>Process payments and manage your account</CheckItem>
        <CheckItem>Ensure security and prevent fraud</CheckItem>
        <CheckItem>Comply with legal obligations</CheckItem>
      </div>
    ),
  },
  {
    id: "data-sharing-disclosure",
    title: "4. Data Sharing & Disclosure",
    content: (
      <div className="privacy-check-list">
        <CheckItem><strong>With Service Providers:</strong> who assist us in operating our Services</CheckItem>
        <CheckItem><strong>For Legal Reasons:</strong> when required by law or to protect our rights</CheckItem>
        <CheckItem><strong>Business Transfers:</strong> in connection with a merger, acquisition, or asset sale</CheckItem>
      </div>
    ),
  },
  {
    id: "data-security",
    title: "5. Data Security",
    content: <p>We implement industry-standard security measures to protect your data. However, no method of transmission over the internet is 100% secure.</p>,
  },
  {
    id: "data-retention",
    title: "6. Data Retention",
    content: <p>We retain your information for as long as necessary to provide our Services and fulfill the purposes outlined in this policy unless a longer retention period is required or permitted by law.</p>,
  },
  {
    id: "your-rights-choices",
    title: "7. Your Rights & Choices",
    content: (
      <>
        <p>You may access, update, or delete your information at any time by contacting us. You can also opt out of marketing communications.</p>
        <a href="#introduction" className="privacy-more-link">
          Read full policy for more details
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </>
    ),
  },
  {
    id: "cookies-tracking",
    title: "8. Cookies & Tracking",
    content: <p>We use cookies and similar tracking technologies to enhance your experience, measure usage, and support our marketing efforts.</p>,
  },
  {
    id: "third-party-services",
    title: "9. Third-Party Services",
    content: <p>We may share your information with trusted third-party providers who help deliver and improve our Services.</p>,
  },
  {
    id: "childrens-privacy",
    title: "10. Children’s Privacy",
    content: <p>Our Services are not directed to children under 16, and we do not knowingly collect personal information from children without parental consent.</p>,
  },
  {
    id: "changes-to-this-policy",
    title: "11. Changes to This Policy",
    content: <p>We may update this Privacy Policy from time to time. We will notify you of any material changes and provide the updated policy on our website.</p>,
  },
  {
    id: "contact-us",
    title: "12. Contact Us",
    content: <p>If you have any questions about this Privacy Policy, please contact us at: <a href="mailto:legal@zodo.com">legal@zodo.com</a></p>,
  },
];

function CheckItem({ children }: { children: React.ReactNode }) {
  return (
    <div className="privacy-check-item">
      <div className="privacy-check-icon" />
      <div>{children}</div>
    </div>
  );
}

export default function PrivacyPolicyPage() {
  const [activeSection, setActiveSection] = useState(sections[0].id);
  const [navOpen, setNavOpen] = useState(false);
  const [openSection, setOpenSection] = useState(sections[0].id);

  const navItems = useMemo(() => sections.map((section) => ({ id: section.id, title: section.title })), []);

  useEffect(() => {
    document.title = "ZODO Privacy Policy";

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (visible?.target.id) {
          setActiveSection(visible.target.id);
        }
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: [0.1, 0.25, 0.5] },
    );

    sections.forEach((section) => {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    });

    return () => observer.disconnect();
  }, []);

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    setOpenSection(id);
    setNavOpen(false);
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="zodo-privacy-shell">
      <style>{privacyCss}</style>

      <div className="zodo-privacy-navbar-container">
        <nav className="zodo-privacy-navbar" aria-label="Primary navigation">
          <Link className="zodo-privacy-logo" to="/">
            <img src="/landing/zodofavicon512by512.svg" alt="Zodo Logo" width="150" height="30" />
          </Link>
          <div className="zodo-privacy-nav-links">
            <Link to="/product">Product</Link>
            <Link to="/whats-new">What's New</Link>
            <Link to="/contact">Contact Us</Link>
            <Link to="/about">About Us</Link>
            <a href="#industries">Industries</a>
          </div>
          <div className="zodo-privacy-nav-actions">
            <Link to="/sign-in.html" className="zodo-privacy-signin">Sign in</Link>
            <Link to="/contact" className="zodo-privacy-demo-btn">Get demo</Link>
          </div>
        </nav>
      </div>

      <main className="privacy-page">
        <div className="privacy-container">
          <section className="privacy-hero" aria-labelledby="privacy-hero-title">
            <div className="privacy-hero-copy">
              <nav className="privacy-breadcrumb" aria-label="Breadcrumb">
                <ol>
                  <li><Link to="/">Home</Link></li>
                  <li><span>Company</span></li>
                  <li aria-current="page">Privacy Policy</li>
                </ol>
              </nav>

              <span className="privacy-hero-badge">LEGAL</span>
              <h1 id="privacy-hero-title">Privacy <span className="pp-hero-title-accent">Policy</span></h1>
              <p className="privacy-hero-description">
                Your privacy is important to us. This Privacy Policy explains how ZODO collects, uses, stores, and protects your information.
              </p>

              <div className="privacy-hero-meta">
                <span className="privacy-meta-icon" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="3" />
                    <path d="M16 2v4" />
                    <path d="M8 2v4" />
                    <path d="M3 10h18" />
                  </svg>
                </span>
                <span>Last updated: May 20, 2025</span>
              </div>
            </div>

            <div className="privacy-hero-visual" aria-hidden="true">
              <div className="privacy-illustration">
                <div className="privacy-bg-circle privacy-bg-circle--large" />
                <div className="privacy-bg-circle privacy-bg-circle--small" />
                <div className="privacy-floating-dot dot--top" />
                <div className="privacy-floating-dot dot--right" />
                <div className="privacy-shield-lock">
                  <img src="/landing/shieldprivacylock.svg" alt="Privacy Shield Lock" />
                </div>
              </div>
              <div className="privacy-shield-badge">
                <img src="/landing/tickingreen.svg" alt="Privacy Shield Badge" />
              </div>
              <div className="privacy-card privacy-card--profile">
                <img src="/landing/linebig.svg" alt="Profile Privacy" />
              </div>
              <div className="privacy-card privacy-card--dash">
                <img src="/landing/line%20small.svg" alt="Dashboard Privacy" />
              </div>
            </div>
          </section>

          <section className="privacy-grid">
            <aside className="privacy-sidebar">
              <button
                className="privacy-nav-toggle"
                aria-expanded={navOpen}
                aria-controls="privacyNavigation"
                onClick={() => setNavOpen((current) => !current)}
              >
                <span>Privacy navigation</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              <nav id="privacyNavigation" className={`privacy-sidebar-nav ${navOpen ? "privacy-sidebar-nav--open" : ""}`} aria-label="Privacy section navigation">
                {navItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className={`privacy-nav-link ${activeSection === item.id ? "active" : ""}`}
                    onClick={(event) => {
                      event.preventDefault();
                      scrollToSection(item.id);
                    }}
                  >
                    <span className="privacy-nav-index">{item.title.split(".")[0]}.</span>
                    {item.title.replace(/^\\d+\\.\\s*/, "")}
                  </a>
                ))}
              </nav>

              <div className="privacy-support-card">
                <div className="privacy-support-icon" aria-hidden="true">
                  <img src="/landing/headphoneblue.svg" alt="Privacy Support" />
                </div>
                <div>
                  <p className="privacy-support-title">Questions about privacy?</p>
                  <p className="privacy-support-copy">We’re here to help.</p>
                </div>
                <Link className="privacy-support-link" to="/contact">
                  Contact us
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
              </div>
            </aside>

            <article className="privacy-content">
              {sections.map((section) => {
                const isOpen = openSection === section.id;
                return (
                  <section key={section.id} id={section.id} className={`privacy-section ${isOpen ? "privacy-section--open" : ""}`}>
                    <button
                      type="button"
                      className="privacy-accordion-button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenSection((current) => current === section.id ? "" : section.id)}
                    >
                      {section.title}
                    </button>
                    <h2>{section.title}</h2>
                    <div className="privacy-section-content">{section.content}</div>
                  </section>
                );
              })}

              <div className="privacy-banner">
                <div className="privacy-banner-copy">
                  <div className="privacy-banner-icon" aria-hidden="true">
                    <img src="/landing/shieldterms.svg" alt="Privacy Shield Lock" />
                  </div>
                  <div>
                    <p className="privacy-banner-title">Your privacy matters at ZODO</p>
                    <p className="privacy-banner-text">We’re committed to being transparent and giving you control over your data.</p>
                  </div>
                </div>
                <Link to="/contact" className="privacy-banner-button">Contact us</Link>
              </div>
            </article>
          </section>
        </div>
      </main>

      <footer className="zodo-privacy-footer">
        <div className="zodo-privacy-footer-inner">
          <div className="zodo-privacy-footer-top">
            <div>
              <div className="zodo-privacy-footer-logo">
                <img src="/landing/zodofavicon512by512gg.svg" alt="Zodo Icon" />
                <span>Zodo</span>
              </div>
              <h3 className="zodo-privacy-footer-heading">Stay organized and boost your productivity</h3>
            </div>
            <div className="zodo-privacy-footer-nav">
              <div className="zodo-privacy-footer-col">
                <Link to="/about">→ About Us</Link>
                <Link to="/contact">→ Contact</Link>
                <Link to="/whats-new">→ What's New</Link>
                <a href="#careers">→ Careers</a>
              </div>
              <div className="zodo-privacy-footer-col">
                <Link to="/product">→ Product</Link>
                <Link to="/solutions">→ Solutions</Link>
                <Link to="/integrations">→ Integrations</Link>
                <Link to="/pricing">→ Price</Link>
              </div>
            </div>
          </div>
          <div className="zodo-privacy-footer-bottom">
            <span>© 2026. All rights reserved.</span>
            <div className="zodo-privacy-footer-legal">
              <Link to="/privacy-policy">Privacy Policy</Link>
              <Link to="/terms-of-service">Terms of Service</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
