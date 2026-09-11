import type { ReactNode } from "react";
import { PublicLegalPage } from "@/components/public-v2/PublicLegalPage";

type PrivacySection = { id: string; title: string; content: ReactNode };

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
  return <PublicLegalPage
    privacy
    title="Privacy Policy"
    description="Your privacy is important to us. This Privacy Policy explains how ZODO collects, uses, stores, and protects your information."
    updatedLabel="Last updated: May 20, 2025"
    sections={sections}
  />;
}
