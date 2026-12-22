import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { parseAuthSessionResponse } from "@/features/auth/lib/auth-session-response";
import { TwoStepDialog, parseTwoStepChallenge, type TwoStepChallenge } from "@/features/auth/components/TwoStepDialog";
import { useLocation } from "react-router-dom";
import type { AuthApiResponse } from "@/features/auth/services/auth-service";

import { useToast } from "@/components/ui/use-toast";
import {
  getSocialAuthProviders,
  getSocialProviderStartUrl,
  login,
  setAuthSession,
  type SocialProvider,
  type SocialProviderAvailability,
} from "@/features/auth";
import {
  APP_FEATURE_IDS,
  getFeatureAccessFromTenant,
  isOnboardingRequired,
  normalizeEnabledFeatures,
  setAvailableFeatures,
  setEnabledFeatures,
  setOnboardingCompleted,
} from "@/lib/enabled-features";

export const loginPageCss = `
  .zodo-signin-page,
  .zodo-signin-page * {
    box-sizing: border-box;
  }

  .zodo-signin-page {
    min-height: 100vh;
    width: 100%;
    overflow: hidden;
    background: #F8FAFC;
    color: #111827;
    display: flex;
    flex-direction: column;
    padding: 0 16px 12px;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .zodo-signin-page a {
    text-decoration: none;
    color: inherit;
  }

  .zodo-signin-page button {
    cursor: pointer;
    font-family: inherit;
  }

  .zodo-util-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 24px;
    height: 52px;
    background: transparent;
    width: 100%;
    max-width: 1360px;
    margin: 0 auto;
    flex-shrink: 0;
  }

  .zodo-util-logo {
    height: 28px;
    width: auto;
    display: block;
  }

  .zodo-util-right {
    display: flex;
    align-items: center;
    gap: 20px;
  }

  .zodo-util-link {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 500;
    color: #374151;
    transition: color 0.2s;
    border: 0;
    background: transparent;
    padding: 0;
  }

  .zodo-util-link:hover {
    color: #1D4ED8;
  }

  .zodo-util-link svg {
    width: 15px;
    height: 15px;
    flex-shrink: 0;
  }

  .zodo-signin-main {
    flex: 1;
    display: grid;
    grid-template-columns: 52% 48%;
    width: 100%;
    max-width: 1360px;
    margin: 0 auto;
    height: calc(100vh - 52px - 40px - 12px);
    border: 1px solid #E2E8F0;
    border-radius: 16px;
    overflow: hidden;
    background: #ffffff;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.03);
  }

  .zodo-promo-panel {
    background-color: #EEF3FB;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-right: 1px solid #E2E8F0;
  }

  .zodo-promo-panel::before {
    content: "";
    position: absolute;
    inset: 0 0 12px;
    background-image: url("/landing/signinroofing.webp");
    background-size: cover;
    background-position: center bottom;
    background-repeat: no-repeat;
    z-index: 0;
  }

  .zodo-promo-body,
  .zodo-illus-wrap,
  .zodo-stats-strip {
    position: relative;
    z-index: 1;
  }

  .zodo-promo-body {
    padding: 26px 48px 12px;
    background: transparent;
    flex-shrink: 0;
  }

  .zodo-crm-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 12px;
    background: #DBEAFE;
    border-radius: 20px;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #1D4ED8;
    text-transform: uppercase;
    margin-bottom: 6px;
  }

  .zodo-crm-badge svg {
    width: 13px;
    height: 13px;
  }

  .zodo-promo-title {
    font-size: 28px;
    font-weight: 800;
    line-height: 1.2;
    color: #0F172A;
    margin: 0 0 10px;
    letter-spacing: -0.02em;
  }

  .zodo-promo-title .blue {
    color: #1D67E8;
  }

  .zodo-promo-sub {
    font-size: 14px;
    font-weight: 400;
    color: #4B5563;
    line-height: 1.55;
    max-width: 440px;
    margin: 0 0 14px;
  }

  .zodo-feat-row {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0;
    padding-right: 104px;
    align-items: start;
  }

  .zodo-feat-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 8px;
    border-right: 2px solid #c5c5c5;
  }

  .zodo-feat-card:last-child {
    border-right: 0;
  }

  .zodo-feat-icon-box {
    width: 42px;
    height: 42px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    box-shadow: 0 4px 10px rgba(0,0,0,0.04);
  }

  .zodo-feat-icon-box svg {
    width: 20px;
    height: 20px;
    color: #fff;
  }

  .zodo-icon-blue { background: #2563EB; }
  .zodo-icon-green { background: #10B981; }
  .zodo-icon-indigo { background: #6366F1; }
  .zodo-icon-orange { background: #F97316; }

  .zodo-feat-label {
    font-size: 11px;
    font-weight: 600;
    color: #1F2937;
    line-height: 1.3;
  }

  .zodo-illus-wrap {
    position: relative;
    width: 100%;
    flex: 1;
    min-height: 180px;
  }

  .zodo-start-card {
    position: absolute;
    bottom: 16px;
    left: 36px;
    width: 276px;
    background: #ffffff;
    border-radius: 12px;
    padding: 16px;
    box-shadow: 0 10px 28px rgba(15, 23, 42, 0.14);
    z-index: 2;
  }

  .zodo-start-kicker {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
    color: #2563EB;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .zodo-start-kicker svg {
    width: 14px;
    height: 14px;
  }

  .zodo-start-title {
    margin: 0 0 6px;
    color: #111827;
    font-size: 14px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .zodo-start-text {
    margin: 0 0 12px;
    color: #374151;
    font-size: 11.5px;
    line-height: 1.5;
  }

  .zodo-start-list {
    display: grid;
    gap: 7px;
  }

  .zodo-start-item {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #1F2937;
    font-size: 11px;
    font-weight: 650;
  }

  .zodo-start-check {
    width: 16px;
    height: 16px;
    border-radius: 999px;
    background: #22C55E;
    color: #ffffff;
    display: inline-grid;
    place-items: center;
    flex: 0 0 auto;
  }

  .zodo-stats-strip {
    background: #0B193C;
    display: flex;
    align-items: center;
    justify-content: space-around;
    padding: 14px 24px 14px 36px;
    gap: 8px;
    width: 100%;
    flex-shrink: 0;
    height: 130px;
  }

  .zodo-s-stat {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .zodo-s-icon-box {
    width: 50px;
    height: 50px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    overflow: hidden;
  }

  .zodo-s-icon-box img {
    width: 24px;
    height: 24px;
    display: block;
    border-radius: 50%;
  }

  .zodo-si-blue { background: #1E40AF; }
  .zodo-si-green { background: #047857; }
  .zodo-si-purple { background: #5B21B6; }

  .zodo-s-stat-num {
    font-size: 15px;
    font-weight: 800;
    color: #ffffff;
    line-height: 1.1;
  }

  .zodo-s-stat-label {
    font-size: 10.5px;
    font-weight: 400;
    color: #ffffff;
  }

  .zodo-s-divider {
    width: 1px;
    height: 28px;
    background: rgba(255,255,255,0.12);
  }

  .zodo-login-panel {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    padding: 16px 40px 16px 48px;
    background: #ffffff;
    height: 100%;
    overflow-y: auto;
  }

  .zodo-login-card {
    width: 100%;
    max-width: 410px;
  }

  .zodo-login-heading {
    font-size: 22px;
    font-weight: 800;
    color: #0F172A;
    margin: 0 0 4px;
    letter-spacing: -0.01em;
  }

  .zodo-login-sub {
    font-size: 13px;
    color: #6B7280;
    margin: 0 0 30px;
  }

  .zodo-field-label {
    display: block;
    font-size: 12.5px;
    font-weight: 700;
    color: #212121;
    margin-bottom: 4px;
  }

  .zodo-field-wrap {
    position: relative;
    margin-bottom: 12px;
  }

  .zodo-field-icon {
    position: absolute;
    left: 12px;
    top: 50%;
    transform: translateY(-50%);
    color: #5f5f5f;
    pointer-events: none;
  }

  .zodo-field-icon svg {
    width: 16px;
    height: 16px;
  }

  .zodo-field-input {
    width: 100%;
    height: 42px;
    border: 1.5px solid #E5E7EB;
    border-radius: 8px;
    padding: 0 40px 0 38px;
    font-size: 13.5px;
    font-family: Inter, sans-serif;
    color: #111827;
    background: #fff;
    outline: none;
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  .zodo-field-input::placeholder {
    color: #9CA3AF;
  }

  /* The auth pages are light-only: the app's dark-theme input colours
     (html.dark input) must not turn these fields black on the white card. */
  html.dark .zodo-field-input {
    background: #fff;
    color: #111827;
    border-color: #E5E7EB;
    color-scheme: light;
  }

  .zodo-field-input:focus {
    border-color: #2563EB;
    box-shadow: 0 0 0 3px rgba(37,99,235,0.12);
  }

  .zodo-eye-toggle {
    position: absolute;
    right: 12px;
    top: 50%;
    transform: translateY(-50%);
    background: none;
    border: none;
    padding: 4px;
    color: #9CA3AF;
    cursor: pointer;
    display: flex;
    align-items: center;
    transition: color 0.2s;
  }

  .zodo-eye-toggle:hover {
    color: #374151;
  }

  .zodo-eye-toggle svg {
    width: 16px;
    height: 16px;
  }

  .zodo-options-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }

  .zodo-remember-label {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    color: #374151;
    cursor: pointer;
    user-select: none;
    min-height: 44px;
  }

  .zodo-remember-checkbox {
    width: 15px;
    height: 15px;
    min-width: 15px !important;
    min-height: 15px !important;
    border-radius: 4px;
    border: 1.5px solid #D1D5DB;
    appearance: none;
    -webkit-appearance: none;
    background: #fff;
    cursor: pointer;
    position: relative;
    flex-shrink: 0;
    transition: background 0.2s, border-color 0.2s;
  }

  .zodo-remember-checkbox:checked {
    background: #2563EB;
    border-color: #2563EB;
  }

  .zodo-remember-checkbox:checked::after {
    content: "";
    position: absolute;
    left: 4.5px;
    top: 2px;
    width: 4px;
    height: 8px;
    border: 2px solid #fff;
    border-top: none;
    border-left: none;
    transform: rotate(45deg);
  }

  .zodo-forgot-link {
    font-size: 13px;
    font-weight: 600;
    color: #2563EB;
    transition: color 0.2s;
  }

  .zodo-forgot-link:hover {
    color: #1D4ED8;
  }

  .zodo-btn-login {
    width: 100%;
    height: 42px;
    background: #2563EB;
    color: #fff;
    font-size: 14.5px;
    font-weight: 700;
    border: none;
    border-radius: 8px;
    letter-spacing: 0.01em;
    transition: background 0.2s, transform 0.15s, box-shadow 0.2s;
    box-shadow: 0 2px 10px rgba(37,99,235,0.3);
    margin-bottom: 14px;
  }

  .zodo-btn-login:hover:not(:disabled) {
    background: #1D4ED8;
    transform: translateY(-1px);
    box-shadow: 0 4px 14px rgba(37,99,235,0.4);
  }

  .zodo-btn-login:disabled {
    cursor: not-allowed;
    opacity: 0.65;
  }

  .zodo-auth-switch {
    margin: -4px 0 14px;
    text-align: center;
    color: #6B7280;
    font-size: 13px;
  }

  .zodo-auth-switch a {
    color: #2563EB;
    font-weight: 700;
  }

  .zodo-or-divider {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 12px;
  }

  .zodo-or-divider::before,
  .zodo-or-divider::after {
    content: "";
    flex: 1;
    height: 1px;
    background: #E5E7EB;
  }

  .zodo-or-text {
    font-size: 12px;
    color: #5a5a5a;
    white-space: nowrap;
    font-weight: 500;
  }

  .zodo-social-col {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 14px;
  }

  .zodo-btn-social {
    width: 100%;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    background: #fff;
    border: 1.5px solid #E5E7EB;
    border-radius: 8px;
    font-size: 13.5px;
    font-weight: 600;
    color: #1F2937;
    transition: background 0.2s, border-color 0.2s, transform 0.15s;
  }

  .zodo-btn-social:hover {
    background: #F9FAFB;
    border-color: #D1D5DB;
    transform: translateY(-1px);
  }

  .zodo-btn-social:disabled {
    cursor: not-allowed;
    opacity: 0.52;
    transform: none;
  }

  .zodo-social-note {
    margin: -4px 0 10px;
    color: #64748B;
    font-size: 11px;
    line-height: 1.45;
    text-align: center;
  }

  .zodo-google-icon,
  .zodo-ms-icon,
  .zodo-apple-icon {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
  }

  .zodo-secure-card {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 12px;
    background: #EFF6FF;
    border: 1px solid #BFDBFE;
    border-radius: 8px;
  }

  .zodo-secure-icon {
    flex-shrink: 0;
    margin-top: 1px;
  }

  .zodo-secure-icon svg {
    width: 18px;
    height: 18px;
    color: #2563EB;
  }

  .zodo-secure-title {
    font-size: 12.5px;
    font-weight: 700;
    color: #2663EB;
    margin-bottom: 1px;
  }

  .zodo-secure-desc {
    font-size: 14px;
    color: #4B5563;
    line-height: 1.4;
  }

  .zodo-site-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 24px 0;
    height: 40px;
    background: transparent;
    width: 100%;
    max-width: 1360px;
    margin: 0 auto;
    flex-shrink: 0;
  }

  .zodo-footer-copy,
  .zodo-footer-link {
    font-size: 12px;
    color: #4e4e4e;
  }

  .zodo-footer-nav {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .zodo-footer-link {
    transition: color 0.2s;
  }

  .zodo-footer-link:hover {
    color: #1D4ED8;
  }

  .zodo-footer-dot {
    font-size: 11px;
    color: #4e4e4e;
  }

  @media (min-width: 861px) and (max-height: 720px) {
    .zodo-signin-page { padding: 0 8px 8px; }
    .zodo-signin-main { height: calc(100vh - 48px - 36px - 8px); border-radius: 12px; }
    .zodo-promo-body { padding: 18px 24px 8px 36px; }
    .zodo-promo-title { font-size: 24px; margin-bottom: 6px; }
    .zodo-promo-sub { margin-bottom: 12px; }
    .zodo-login-panel { padding: 12px 32px; }
    .zodo-login-sub { margin-bottom: 10px; }
    .zodo-field-wrap { margin-bottom: 8px; }
    .zodo-field-input { height: 38px; }
    .zodo-btn-login { height: 38px; margin-bottom: 10px; }
    .zodo-social-col { gap: 6px; margin-bottom: 10px; }
    .zodo-btn-social { height: 36px; }
    .zodo-secure-card { padding: 8px 10px; }
  }

  @media (max-width: 860px) {
    .zodo-signin-page {
      min-height: 100vh;
      overflow-x: hidden;
      overflow-y: auto;
      padding: 0 12px 16px;
    }

    .zodo-util-bar {
      padding: 10px 8px;
      height: auto;
      min-height: 48px;
    }

    .zodo-signin-main {
      display: flex;
      flex-direction: column;
      height: auto;
      min-height: auto;
      border-radius: 16px;
      margin: 0 auto;
      overflow: visible;
    }

    .zodo-promo-panel {
      display: none;
    }

    .zodo-login-panel {
      padding: 28px 20px;
      height: auto;
      justify-content: center;
      overflow-y: visible;
    }

    .zodo-login-card {
      max-width: 440px;
      width: 100%;
      margin: 0 auto;
    }

    .zodo-login-heading {
      font-size: 22px;
    }

    .zodo-login-sub {
      font-size: 14px;
      margin-bottom: 22px;
    }

    .zodo-field-input {
      height: 44px;
      font-size: 14px;
    }

    .zodo-btn-login {
      height: 44px;
      font-size: 15px;
    }

    .zodo-btn-social {
      height: 42px;
      font-size: 13.5px;
    }

    .zodo-site-footer {
      flex-direction: column;
      gap: 8px;
      padding: 14px 16px 20px;
      height: auto;
      text-align: center;
    }
  }

  @media (max-width: 480px) {
    .zodo-signin-page { padding: 0 8px 12px; }
    .zodo-util-bar { padding: 8px 4px; }
    .zodo-util-logo { height: 24px; }
    .zodo-util-right { gap: 12px; }
    .zodo-util-link { font-size: 12px; }
    .zodo-signin-main { border-radius: 12px; }
    .zodo-login-panel { padding: 6px 14px; }
    .zodo-login-heading { font-size: 20px; }
    .zodo-login-sub { margin-bottom: 14px; }
    .zodo-field-label { font-size: 12px; }
    .zodo-field-input { height: 42px; font-size: 13.5px; }
    .zodo-options-row { margin-bottom: 12px; }
    .zodo-remember-label,
    .zodo-forgot-link { font-size: 12px; }
    .zodo-btn-login { height: 42px; font-size: 14px; }
    .zodo-btn-social { height: 40px; font-size: 13px; }
    .zodo-secure-card { padding: 10px 12px; }
    .zodo-secure-title { font-size: 12px; }
    .zodo-secure-desc { font-size: 11px; }
    .zodo-site-footer { padding: 12px 8px 16px; }
    .zodo-footer-copy,
    .zodo-footer-link { font-size: 11px; }
    .zodo-footer-nav { gap: 8px 16px; flex-wrap: wrap; justify-content: center; }
    .zodo-footer-nav .zodo-footer-dot { display: none; }
    .zodo-remember-label { flex-shrink: 0; }
    .zodo-forgot-link { min-height: 44px; display: inline-flex; align-items: center; }
  }
`;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [challenge, setChallenge] = useState<TwoStepChallenge | null>(() => parseTwoStepChallenge(location.state?.twoStep));
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [socialProviders, setSocialProviders] = useState<SocialProviderAvailability>({ google: false, microsoft: false, apple: false });

  useEffect(() => {
    let cancelled = false;
    void getSocialAuthProviders()
      .then((providers) => { if (!cancelled) setSocialProviders(providers); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const socialError = searchParams.get("socialError");
    if (socialError) toast({ title: "Social sign-in failed", description: socialError, variant: "destructive" });
    if (searchParams.get("passwordReset") === "success") toast({ title: "Password updated", description: "Sign in with your new password." });
  }, [searchParams, toast]);

  const startSocialSignIn = (provider: SocialProvider) => {
    if (!socialProviders[provider]) return;
    window.location.assign(getSocialProviderStartUrl(provider));
  };

  const completeLogin = (response: AuthApiResponse) => {
    const data = response?.data as Record<string, any> | undefined;
    if (!response?.success) throw new Error(response?.message || "Invalid sign-in response.");
    setAuthSession(parseAuthSessionResponse(response));
    const availableFeatures = getFeatureAccessFromTenant(data?.tenant) ?? [...APP_FEATURE_IDS];
    const enabledFeatures = normalizeEnabledFeatures(data?.tenant?.enabledFeatures);
    setAvailableFeatures(availableFeatures);
    setEnabledFeatures(enabledFeatures.length > 0 ? enabledFeatures : availableFeatures);
    setOnboardingCompleted(data?.tenant?.onboardingCompleted === true);
    navigate(isOnboardingRequired() ? "/onboarding" : "/dashboard", { replace: true });
  };

  const handleSignIn = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

    if (!email.trim() || !password) {
      toast({
        title: "Missing details",
        description: "Enter your email and password to continue.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await login({
        email: email.trim().toLowerCase(),
        password,
      });

      const pending = response.success ? parseTwoStepChallenge(response.data) : null;
      if (pending) { setPassword(""); setChallenge(pending); }
      else completeLogin(response);
    } catch (error: any) {
      toast({
        title: "Login failed",
        description: error?.response?.data?.message || error?.message || "Unable to sign in right now.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="zodo-signin-page">
      {challenge && <TwoStepDialog key={challenge.challengeId} challenge={challenge} onComplete={completeLogin} onCancel={() => { setChallenge(null); navigate("/login", { replace: true, state: null }); }} />}
      <style>{loginPageCss}</style>

      <header className="zodo-util-bar">
        <Link to="/" aria-label="ZODO home">
          <img src="/landing/zodofavicon512by512.svg" alt="ZODO" className="zodo-util-logo" />
        </Link>
        <div className="zodo-util-right">
          {/* English is the only language today, so this is a label, not a button that does nothing. */}
          <span className="zodo-util-link" aria-label="Language: English">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M2 12h20" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
            EN
          </span>
          <Link to="/contact" className="zodo-util-link">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 1 1 5.82 1c0 2-3 2-3 4" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            Need help?
          </Link>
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
              <div className="zodo-feat-card">
                <div className="zodo-feat-icon-box zodo-icon-blue">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
                <span className="zodo-feat-label">
                  Capture &amp; Manage
                  <br />
                  More Leads
                </span>
              </div>
              <div className="zodo-feat-card">
                <div className="zodo-feat-icon-box zodo-icon-green">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                </div>
                <span className="zodo-feat-label">
                  Create Winning
                  <br />
                  Estimates
                </span>
              </div>
              <div className="zodo-feat-card">
                <div className="zodo-feat-icon-box zodo-icon-indigo">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                  </svg>
                </div>
                <span className="zodo-feat-label">
                  Track Projects
                  <br />
                  With Ease
                </span>
              </div>
              <div className="zodo-feat-card">
                <div className="zodo-feat-icon-box zodo-icon-orange">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="12" y1="1" x2="12" y2="23" />
                    <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                  </svg>
                </div>
                <span className="zodo-feat-label">
                  Boost Sales &amp;
                  <br />
                  Grow Revenue
                </span>
              </div>
            </div>
          </div>

          <div className="zodo-illus-wrap">
            <div className="zodo-start-card">
              <div className="zodo-start-kicker">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2v20" />
                  <path d="m17 5-5-3-5 3" />
                  <path d="m17 19-5 3-5-3" />
                </svg>
                Getting started
              </div>
              <p className="zodo-start-title">Your roofing workspace is ready</p>
              <p className="zodo-start-text">
                Organize leads, estimates, jobs, files, and follow-ups from one secure dashboard built for roofing operations.
              </p>
              <div className="zodo-start-list">
                <div className="zodo-start-item">
                  <span className="zodo-start-check">✓</span>
                  Lead pipeline and reminders
                </div>
                <div className="zodo-start-item">
                  <span className="zodo-start-check">✓</span>
                  Estimate and job tracking
                </div>
                <div className="zodo-start-item">
                  <span className="zodo-start-check">✓</span>
                  Secure client records
                </div>
              </div>
            </div>
          </div>

          <div className="zodo-stats-strip">
            <div className="zodo-s-stat">
              <div className="zodo-s-icon-box zodo-si-blue">
                <img src="/landing/signin-graphics/usersblue.svg" alt="Lead CRM" />
              </div>
              <div>
                <div className="zodo-s-stat-num">Pipeline</div>
                <div className="zodo-s-stat-label">Lead CRM</div>
              </div>
            </div>
            <div className="zodo-s-divider" />
            <div className="zodo-s-stat">
              <div className="zodo-s-icon-box zodo-si-green">
                <img src="/landing/signin-graphics/roofhousesignin.svg" alt="AI Estimates" />
              </div>
              <div>
                <div className="zodo-s-stat-num">Quotes</div>
                <div className="zodo-s-stat-label">AI Estimates</div>
              </div>
            </div>
            <div className="zodo-s-divider" />
            <div className="zodo-s-stat">
              <div className="zodo-s-icon-box zodo-si-purple">
                <img src="/landing/signin-graphics/secureshield.svg" alt="Uptime" />
              </div>
              <div>
                <div className="zodo-s-stat-num">Protected</div>
                <div className="zodo-s-stat-label">Secure Data</div>
              </div>
            </div>
          </div>
        </section>

        <section className="zodo-login-panel">
          <div className="zodo-login-card">
            <h2 className="zodo-login-heading">Welcome back!</h2>
            <p className="zodo-login-sub">Log in to your ZODO account</p>

            <form onSubmit={(event) => void handleSignIn(event)} noValidate>
              <label className="zodo-field-label" htmlFor="signin-email">Email address</label>
              <div className="zodo-field-wrap">
                <span className="zodo-field-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                    <polyline points="22,6 12,13 2,6" />
                  </svg>
                </span>
                <input
                  type="email"
                  id="signin-email"
                  name="email"
                  className="zodo-field-input"
                  placeholder="Enter your email address"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>

              <label className="zodo-field-label" htmlFor="signin-password">Password</label>
              <div className="zodo-field-wrap">
                <span className="zodo-field-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    <circle cx="12" cy="16" r="1.5" fill="currentColor" stroke="none" />
                    <path d="M12 16v2" stroke="currentColor" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  type={showPassword ? "text" : "password"}
                  id="signin-password"
                  name="password"
                  className="zodo-field-input"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="zodo-eye-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>

              <div className="zodo-options-row">
                <label className="zodo-remember-label" htmlFor="rememberMe">
                  <input
                    type="checkbox"
                    id="rememberMe"
                    className="zodo-remember-checkbox"
                    name="remember"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                  />
                  Remember me
                </label>
                <Link to="/forgot-password" className="zodo-forgot-link">Forgot password?</Link>
              </div>

              <button type="submit" className="zodo-btn-login" disabled={isSubmitting || !email.trim() || !password}>
                {isSubmitting ? "Logging in..." : "Log in"}
              </button>
            </form>

            <p className="zodo-auth-switch">
              Don&apos;t have an account? <Link to="/signup">Sign up</Link>
            </p>

            {/* Only identity providers that are configured are offered; none configured hides the block. */}
            {Object.values(socialProviders).some(Boolean) ? (
              <>
                <div className="zodo-or-divider">
                  <span className="zodo-or-text">or continue with</span>
                </div>

                <div className="zodo-social-col">
                  {socialProviders.google ? (
                    <button className="zodo-btn-social" type="button" onClick={() => startSocialSignIn("google")}>
                      <svg className="zodo-google-icon" viewBox="0 0 48 48">
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      </svg>
                      Continue with Google
                    </button>
                  ) : null}

                  {socialProviders.microsoft ? (
                    <button className="zodo-btn-social" type="button" onClick={() => startSocialSignIn("microsoft")}>
                      <svg className="zodo-ms-icon" viewBox="0 0 23 23">
                        <rect x="1" y="1" width="10" height="10" fill="#F25022" />
                        <rect x="12" y="1" width="10" height="10" fill="#7FBA00" />
                        <rect x="1" y="12" width="10" height="10" fill="#00A4EF" />
                        <rect x="12" y="12" width="10" height="10" fill="#FFB900" />
                      </svg>
                      Continue with Microsoft
                    </button>
                  ) : null}

                  {socialProviders.apple ? (
                    <button className="zodo-btn-social" type="button" onClick={() => startSocialSignIn("apple")}>
                      <svg className="zodo-apple-icon" viewBox="0 0 814 1000" fill="currentColor">
                        <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76 0-103.7 40.8-165.9 40.8s-105-43.9-150.3-108.8c-52.4-73.5-96.9-187.8-96.9-296.4 0-196.9 128.4-301.5 254.1-301.5 66.9 0 122.6 44.2 164.4 44.2 40 0 103.2-46.6 175.1-46.6 28.1 0 128.5 2.5 193.8 101.8zm-234.2-186.3c28.1-33.1 48.2-79.1 48.2-125.1 0-5.8-.6-12.2-1.9-17.3-46.2 1.9-101 30.8-133.8 67.3-25.7 28.8-49.2 74.8-49.2 121.4 0 6.4 1.3 12.8 1.9 14.7 2.5.3 6.5 1 10.4 1 40.6 0 87.4-27.2 124.4-62z" />
                      </svg>
                      Continue with Apple
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}

            <div className="zodo-secure-card">
              <div className="zodo-secure-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <polyline points="9 12 11 14 15 10" />
                </svg>
              </div>
              <div>
                <div className="zodo-secure-title">Your data is secure</div>
                <div className="zodo-secure-desc">We use industry-standard encryption to keep your data safe and private.</div>
              </div>
            </div>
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
