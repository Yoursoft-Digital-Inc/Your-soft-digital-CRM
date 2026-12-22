import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";

import { OtpInput } from "@/components/signup/OtpInput";
import {
  COMPANY_TYPES,
  COUNTRIES,
  PLAN_CARDS,
  formatTimer,
  useSignupWizard,
} from "@/hooks/useSignupWizard";
import { loginPageCss } from "./Login";

const signupCss = `
  .zodo-signup-page .zodo-signin-main {
    height: auto;
    min-height: calc(100svh - 104px);
  }
  .zodo-signup-page .zodo-promo-panel { height: auto; }
  .zodo-signup-page .zodo-illus-wrap { min-height: 0; padding: 16px 36px 24px; }
  .zodo-signup-page .zodo-start-card {
    position: relative;
    left: auto;
    bottom: auto;
    width: min(276px, 100%);
  }
  .zodo-signup-page .zodo-feat-row { padding-right: 0; }
  /* Sign-up fields have no leading icon: drop the login field's icon gutter. */
  .zodo-signup-form .zodo-field-input { padding-left: 14px; }
  .zodo-signup-password { position: relative; }
  .zodo-signup-password input { padding-right: 44px; }
  .zodo-signup-password button {
    position: absolute; right: 0; top: 0; width: 42px; height: 42px;
    display: grid; place-items: center; color: #475569;
  }
  .zodo-signup-hint { color: #475569; font-size: 12px; line-height: 1.5; }
  .zodo-signup-trial { display: flex; align-items: start; gap: 8px; font-size: 13px; }
  .zodo-signup-trial input { margin-top: 3px; }
  @media (max-width: 480px) {
    .zodo-signup-header { flex-wrap: wrap; }
  }
  .zodo-signup-card {
    max-width: 460px;
  }

  .zodo-signup-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 22px;
  }

  .zodo-signup-step {
    color: #2563EB;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .zodo-signup-progress {
    height: 6px;
    width: 112px;
    overflow: hidden;
    border-radius: 999px;
    background: #E5E7EB;
  }

  .zodo-signup-progress span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: #2563EB;
    transition: width 0.2s ease;
  }

  .zodo-signup-form {
    display: grid;
    gap: 12px;
  }

  .zodo-signup-error {
    margin-top: -6px;
    color: #DC2626;
    font-size: 11px;
    line-height: 1.4;
  }

  .zodo-signup-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .zodo-choice-card,
  .zodo-plan-card {
    border: 1.5px solid #E5E7EB;
    background: #ffffff;
    border-radius: 10px;
    padding: 12px;
    text-align: left;
    transition: border-color 0.2s ease, background 0.2s ease, transform 0.2s ease;
  }

  .zodo-choice-card:hover,
  .zodo-plan-card:hover {
    border-color: #93C5FD;
    transform: translateY(-1px);
  }

  .zodo-choice-card.selected,
  .zodo-plan-card.selected {
    border-color: #2563EB;
    background: #EFF6FF;
  }

  .zodo-choice-icon {
    font-size: 20px;
    line-height: 1;
  }

  .zodo-choice-title,
  .zodo-plan-title {
    margin-top: 6px;
    color: #111827;
    font-size: 13px;
    font-weight: 800;
  }

  .zodo-choice-desc,
  .zodo-plan-desc {
    margin-top: 3px;
    color: #6B7280;
    font-size: 11px;
    line-height: 1.4;
  }

  .zodo-plan-price {
    margin-top: 6px;
    color: #2563EB;
    font-size: 18px;
    font-weight: 900;
  }

  .zodo-signup-actions {
    display: flex;
    gap: 10px;
    margin-top: 2px;
  }

  .zodo-btn-secondary {
    width: 100%;
    height: 42px;
    border: 1.5px solid #E5E7EB;
    border-radius: 8px;
    background: #ffffff;
    color: #111827;
    font-size: 14px;
    font-weight: 700;
  }

  .zodo-otp-wrap {
    display: grid;
    justify-items: center;
    gap: 12px;
    padding: 8px 0;
  }

  .zodo-otp-note {
    color: #6B7280;
    font-size: 12px;
    line-height: 1.6;
    text-align: center;
  }

  .zodo-debug-otp {
    color: #2563EB;
    font-size: 12px;
    font-weight: 800;
    text-align: center;
  }

  .zodo-resend {
    border: 0;
    background: transparent;
    color: #2563EB;
    font-size: 12px;
    font-weight: 700;
  }

  .zodo-otp-channel {
    border: 0;
    margin: 0;
    padding: 0;
  }

  .zodo-otp-channel-label {
    display: block;
    margin-bottom: 7px;
    color: #374151;
    font-size: 12px;
    font-weight: 700;
  }

  .zodo-otp-channel-options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .zodo-otp-channel-button {
    min-height: 42px;
    border: 1px solid #dbe2ea;
    border-radius: 8px;
    background: #ffffff;
    color: #475569;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }

  .zodo-otp-channel-button.selected {
    border-color: #1d4ed8;
    background: #eff6ff;
    color: #1d4ed8;
    box-shadow: 0 0 0 1px rgba(29, 78, 216, 0.08);
  }

  @media (max-height: 780px) and (min-width: 861px) {
    .zodo-signup-header {
      margin-bottom: 12px;
    }
    .zodo-signup-form {
      gap: 8px;
    }
    .zodo-choice-card,
    .zodo-plan-card {
      padding: 9px;
    }
  }
`;

const stepTitle: Record<number, string> = {
  1: "Create your account",
  2: "Company details",
  3: "Contact information",
  4: "Choose your plan",
  5: "Verify your phone",
};

const stepSubtitle: Record<number, string> = {
  1: "Start with your owner login details.",
  2: "Tell us about your roofing business.",
  3: "Add your contact number and country.",
  4: "Pick the workspace access level.",
  5: "Enter the OTP sent to your phone.",
};

export default function SignupPage() {
  const wizard = useSignupWizard(true);
  const selectedCountry = COUNTRIES.find((country) => country.code === wizard.form.countryCode) || COUNTRIES[0];

  const next = () => wizard.goNext();
  const back = () => wizard.goBack();

  return (
    <div className="zodo-signin-page zodo-signup-page">
      <style>{loginPageCss}</style>
      <style>{signupCss}</style>

      <header className="zodo-util-bar">
        <Link to="/" aria-label="ZODO home">
          <img src="/landing/zodofavicon512by512.svg" alt="ZODO" className="zodo-util-logo" />
        </Link>
        <div className="zodo-util-right">
          <Link to="/sign-in.html" className="zodo-util-link">Sign in</Link>
          <Link to="/contact" className="zodo-util-link">Need help?</Link>
        </div>
      </header>

      <main className="zodo-signin-main">
        <section className="zodo-promo-panel">
          <div className="zodo-promo-body">
            <div className="zodo-crm-badge">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              #1 CRM FOR ROOFING BUSINESSES
            </div>
            <h1 className="zodo-promo-title">
              Manage your roofing
              <br />
              business. <span className="blue">Close more deals.</span>
            </h1>
            <p className="zodo-promo-sub">
              ZODO CRM helps roofing companies manage leads, jobs, estimates, projects, and customers — all in one place.
            </p>
            <div className="zodo-feat-row">
              <Feature icon="users" label={<>Capture &amp; Manage<br />More Leads</>} tone="zodo-icon-blue" />
              <Feature icon="doc" label={<>Create Winning<br />Estimates</>} tone="zodo-icon-green" />
              <Feature icon="screen" label={<>Track Projects<br />With Ease</>} tone="zodo-icon-indigo" />
              <Feature icon="money" label={<>Boost Sales &amp;<br />Grow Revenue</>} tone="zodo-icon-orange" />
            </div>
          </div>

          <div className="zodo-illus-wrap">
            <div className="zodo-start-card">
              <div className="zodo-start-kicker">Getting started</div>
              <p className="zodo-start-title">Create your roofing workspace</p>
              <p className="zodo-start-text">
                We&apos;ll set up your company workspace, your owner login and team permissions, then walk you through onboarding.
              </p>
              <div className="zodo-start-list">
                <div className="zodo-start-item"><span className="zodo-start-check">✓</span>Phone OTP verification</div>
                <div className="zodo-start-item"><span className="zodo-start-check">✓</span>Secure workspace setup</div>
                <div className="zodo-start-item"><span className="zodo-start-check">✓</span>Onboarding after signup</div>
              </div>
            </div>
          </div>

          <div className="zodo-stats-strip">
            <Stat img="/landing/signin-graphics/usersblue.svg" value="Pipeline" label="Lead CRM" />
            <div className="zodo-s-divider" />
            <Stat img="/landing/signin-graphics/roofhousesignin.svg" value="Quotes" label="AI Estimates" />
            <div className="zodo-s-divider" />
            <Stat img="/landing/signin-graphics/secureshield.svg" value="Protected" label="Secure Data" />
          </div>
        </section>

        <section className="zodo-login-panel">
          <div className="zodo-login-card zodo-signup-card">
            <div className="zodo-signup-header">
              <div>
                <h2 className="zodo-login-heading">{stepTitle[wizard.step]}</h2>
                <p className="zodo-login-sub">{stepSubtitle[wizard.step]}</p>
              </div>
              <div>
                <div className="zodo-signup-step">Step {wizard.step}/5</div>
                <div className="zodo-signup-progress"><span style={{ width: `${wizard.progress}%` }} /></div>
              </div>
            </div>

            {wizard.step === 1 ? (
              <div className="zodo-signup-form">
                <Field label="Full name" error={wizard.fieldError("name")}>
                  <input className="zodo-field-input" value={wizard.form.name} onBlur={() => wizard.markTouched(["name"])} onChange={(event) => wizard.setField("name", event.target.value)} placeholder="Alex Morgan" />
                </Field>
                <Field label="Work email" error={wizard.fieldError("email")}>
                  <input className="zodo-field-input" type="email" value={wizard.form.email} onBlur={() => wizard.markTouched(["email"])} onChange={(event) => wizard.setField("email", event.target.value)} placeholder="alex@company.com" />
                </Field>
                <Field label="Password" error={wizard.fieldError("password")}>
                  <div className="zodo-signup-password">
                  <input className="zodo-field-input" type={wizard.showPassword ? "text" : "password"} value={wizard.form.password} onBlur={() => wizard.markTouched(["password"])} onChange={(event) => wizard.setField("password", event.target.value)} placeholder="Minimum 8 characters" />
                    <button type="button" aria-label={wizard.showPassword ? "Hide password" : "Show password"} aria-pressed={wizard.showPassword} onClick={() => wizard.setShowPassword(!wizard.showPassword)}>
                      {wizard.showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <p className="zodo-signup-hint">At least 8 characters with upper and lower case, a number and a special character. Both passwords must match.</p>
                </Field>
                <Field label="Confirm password" error={wizard.fieldError("confirmPassword")}>
                  <div className="zodo-signup-password">
                  <input className="zodo-field-input" type={wizard.showConfirmPassword ? "text" : "password"} value={wizard.form.confirmPassword} onBlur={() => wizard.markTouched(["confirmPassword"])} onChange={(event) => wizard.setField("confirmPassword", event.target.value)} placeholder="Re-enter password" />
                    <button type="button" aria-label={wizard.showConfirmPassword ? "Hide confirm password" : "Show confirm password"} aria-pressed={wizard.showConfirmPassword} onClick={() => wizard.setShowConfirmPassword(!wizard.showConfirmPassword)}>
                      {wizard.showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </Field>
                <button className="zodo-btn-login" type="button" onClick={next}>Continue</button>
                <p className="zodo-auth-switch">Already have an account? <Link to="/sign-in.html">Sign in</Link></p>
              </div>
            ) : null}

            {wizard.step === 2 ? (
              <div className="zodo-signup-form">
                <Field label="Company name" error={wizard.fieldError("companyName")}>
                  <input className="zodo-field-input" value={wizard.form.companyName} onBlur={() => wizard.markTouched(["companyName"])} onChange={(event) => wizard.setField("companyName", event.target.value)} placeholder="Acme Roofing" />
                </Field>
                <div className="zodo-signup-grid">
                  {COMPANY_TYPES.map((type) => (
                    <button key={type.value} className={`zodo-choice-card ${wizard.form.companyType === type.value ? "selected" : ""}`} type="button" onClick={() => wizard.setField("companyType", type.value)}>
                      <div className="zodo-choice-icon">{type.icon}</div>
                      <div className="zodo-choice-title">{type.label}</div>
                      <div className="zodo-choice-desc">{type.desc}</div>
                    </button>
                  ))}
                </div>
                <Actions onBack={back} onNext={next} />
              </div>
            ) : null}

            {wizard.step === 3 ? (
              <div className="zodo-signup-form">
                <Field label="Country" error={wizard.fieldError("countryCode")}>
                  <select className="zodo-field-input" value={wizard.form.countryCode} onBlur={() => wizard.markTouched(["countryCode"])} onChange={(event) => wizard.setField("countryCode", event.target.value)}>
                    {COUNTRIES.map((country) => <option key={country.code} value={country.code}>{country.flag} {country.name} ({country.dialCode})</option>)}
                  </select>
                </Field>
                <Field label={`Phone number (${selectedCountry.dialCode})`} error={wizard.fieldError("phone")}>
                  <input className="zodo-field-input" value={wizard.form.phone} onBlur={() => wizard.markTouched(["phone"])} onChange={(event) => wizard.setField("phone", event.target.value)} placeholder="555 010 2200" />
                </Field>
                {wizard.signupWhatsAppEnabled ? (
                  <fieldset className="zodo-otp-channel">
                    <legend className="zodo-otp-channel-label">Send verification code by</legend>
                    <div className="zodo-otp-channel-options">
                      <button
                        className={`zodo-otp-channel-button ${wizard.otpChannel === "sms" ? "selected" : ""}`}
                        type="button"
                        aria-pressed={wizard.otpChannel === "sms"}
                        onClick={() => wizard.setOtpChannel("sms")}
                      >
                        Text message
                      </button>
                      <button
                        className={`zodo-otp-channel-button ${wizard.otpChannel === "whatsapp" ? "selected" : ""}`}
                        type="button"
                        aria-pressed={wizard.otpChannel === "whatsapp"}
                        onClick={() => wizard.setOtpChannel("whatsapp")}
                      >
                        WhatsApp
                      </button>
                    </div>
                  </fieldset>
                ) : null}
                <Actions onBack={back} onNext={next} />
              </div>
            ) : null}

            {wizard.step === 4 ? (
              <div className="zodo-signup-form">
                <div className="zodo-signup-grid">
                  {PLAN_CARDS.map((plan) => (
                    <button key={plan.key} aria-pressed={wizard.form.plan === plan.key} className={`zodo-plan-card ${wizard.form.plan === plan.key ? "selected" : ""}`} type="button" onClick={() => wizard.setField("plan", plan.key)}>
                      <div className="zodo-plan-title">{plan.name}</div>
                      <div className="zodo-plan-price">{plan.price}<span style={{ fontSize: 11, color: "#6B7280" }}>/mo</span></div>
                      <div className="zodo-plan-desc">{plan.description}</div>
                    </button>
                  ))}
                </div>
                <label className="zodo-signup-trial">
                  <input type="checkbox" checked={wizard.trialSelected} onChange={(event) => wizard.setTrialSelected(event.target.checked)} />
                  Start my 14-day free trial of {PLAN_CARDS.find((plan) => plan.key === wizard.form.plan)?.name}
                </label>
                {wizard.touched.plan && !wizard.trialSelected ? <p role="alert" className="zodo-signup-error">Choose the free trial to continue.</p> : null}
                <Actions onBack={back} onNext={next} />
              </div>
            ) : null}

            {wizard.step === 5 ? (
              <div className="zodo-signup-form">
                <div className="zodo-otp-wrap">
                  <p className="zodo-otp-note">
                    {wizard.isSendingOtp ? "Sending code..." : wizard.hasSentOtp ? <>Sent by {wizard.otpChannel === "whatsapp" ? "WhatsApp" : "text message"} to {wizard.otpSentTo || wizard.form.phone}. Expires {formatTimer(wizard.otpExpiresIn || 0)}.</> : "A verification code has not been sent. Check your phone number or try again."}
                  </p>
                  {wizard.otpSendError ? <p className="zodo-signup-error" id="otp-send-error">{wizard.otpSendError}</p> : null}
                  {wizard.otpDebugCode ? <p className="zodo-debug-otp">Debug OTP: {wizard.otpDebugCode}</p> : null}
                  <OtpInput disabled={wizard.isSubmitting || wizard.isSendingOtp || !wizard.hasSentOtp} onChange={wizard.setOtpCode} value={wizard.otpCode} variant="friendly" />
                  <button className="zodo-resend" type="button" disabled={wizard.isSendingOtp || wizard.isSubmitting} aria-describedby={wizard.otpSendError ? "otp-send-error" : undefined} onClick={() => void wizard.requestOtp()}>{wizard.isSendingOtp ? "Sending code..." : wizard.hasSentOtp ? "Resend code" : "Try sending again"}</button>
                </div>
                <div className="zodo-signup-actions">
                  <button className="zodo-btn-secondary" type="button" disabled={wizard.isSubmitting} onClick={back}>Back</button>
                  <button className="zodo-btn-login" type="button" disabled={!wizard.stepValid[5] || wizard.isSubmitting} onClick={() => void wizard.handleVerifyAndSignup()}>
                    {wizard.isSubmitting ? "Creating..." : "Verify & Create"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </main>

      <footer className="zodo-site-footer">
        <p className="zodo-footer-copy">© {new Date().getFullYear()} ZODO CRM. All rights reserved.</p>
        <nav className="zodo-footer-nav" aria-label="Legal links">
          <Link to="/privacy-policy" className="zodo-footer-link">Privacy Policy</Link>
          <span className="zodo-footer-dot">•</span>
          <Link to="/terms-of-service" className="zodo-footer-link">Terms of Service</Link>
          <span className="zodo-footer-dot">•</span>
          <Link to="/contact" className="zodo-footer-link">Support</Link>
        </nav>
      </footer>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error: string | null; children: React.ReactNode }) {
  return (
    <label>
      <span className="zodo-field-label">{label}</span>
      <div className="zodo-field-wrap">{children}</div>
      {error ? <p className="zodo-signup-error">{error}</p> : null}
    </label>
  );
}

function Actions({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  return (
    <div className="zodo-signup-actions">
      <button className="zodo-btn-secondary" type="button" onClick={onBack}>Back</button>
      <button className="zodo-btn-login" type="button" onClick={onNext}>Continue</button>
    </div>
  );
}

function Stat({ img, value, label }: { img: string; value: string; label: string }) {
  return (
    <div className="zodo-s-stat">
      <div className="zodo-s-icon-box zodo-si-blue"><img src={img} alt={label} /></div>
      <div><div className="zodo-s-stat-num">{value}</div><div className="zodo-s-stat-label">{label}</div></div>
    </div>
  );
}

function Feature({ icon, label, tone }: { icon: "users" | "doc" | "screen" | "money"; label: React.ReactNode; tone: string }) {
  const icons = {
    users: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
    doc: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></>,
    screen: <><rect x="2" y="3" width="20" height="14" rx="2" ry="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" /></>,
    money: <><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
  };
  return (
    <div className="zodo-feat-card">
      <div className={`zodo-feat-icon-box ${tone}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">{icons[icon]}</svg>
      </div>
      <span className="zodo-feat-label">{label}</span>
    </div>
  );
}
