import { type FormEvent, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { requestPasswordReset, resetPassword } from "@/features/auth";

const recoveryCss = `
  .auth-recovery-page { min-height:100vh; display:grid; place-items:center; padding:24px; background:#f8fafc; color:#0f172a; font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
  .auth-recovery-card { width:min(100%,460px); padding:32px; border:1px solid #e2e8f0; border-radius:12px; background:#fff; box-shadow:0 18px 45px rgba(15,23,42,.08); }
  .auth-recovery-logo { display:block; width:54px; height:54px; margin:0 auto 24px; }
  .auth-recovery-icon { display:grid; width:44px; height:44px; place-items:center; margin:0 auto 14px; border-radius:10px; background:#eef2ff; color:#5b4bd5; }
  .auth-recovery-card h1 { margin:0; text-align:center; font-size:26px; line-height:1.2; }
  .auth-recovery-copy { margin:10px 0 24px; text-align:center; color:#64748b; font-size:14px; line-height:1.6; }
  .auth-recovery-field { margin-bottom:16px; }
  .auth-recovery-field label { display:block; margin-bottom:7px; font-size:13px; font-weight:650; }
  .auth-recovery-input-wrap { position:relative; }
  .auth-recovery-field input { width:100%; height:46px; padding:0 42px 0 42px; border:1px solid #cbd5e1; border-radius:8px; font:inherit; outline:none; }
  .auth-recovery-field input:focus { border-color:#6c5ce7; box-shadow:0 0 0 3px rgba(108,92,231,.13); }
  .auth-recovery-field svg { position:absolute; left:14px; top:14px; width:18px; height:18px; color:#94a3b8; }
  .auth-recovery-reveal { position:absolute; right:8px; top:7px; display:grid; width:32px; height:32px; place-items:center; border:0; background:transparent; color:#64748b; cursor:pointer; }
  .auth-recovery-reveal svg { position:static; }
  .auth-recovery-submit { width:100%; height:46px; border:0; border-radius:8px; background:#6c5ce7; color:#fff; font-size:14px; font-weight:700; cursor:pointer; }
  .auth-recovery-submit:disabled { opacity:.55; cursor:not-allowed; }
  .auth-recovery-back { display:block; margin-top:20px; text-align:center; color:#5b4bd5; font-size:13px; font-weight:650; }
  .auth-recovery-error { margin:0 0 16px; padding:10px 12px; border-radius:8px; background:#fef2f2; color:#b91c1c; font-size:13px; }
  .auth-recovery-success { text-align:center; }
  @media (max-width:480px) { .auth-recovery-page{padding:14px}.auth-recovery-card{padding:24px 18px}.auth-recovery-card h1{font-size:23px} }
`;

function RecoveryShell({ children }: { children: React.ReactNode }) {
  return <div className="auth-recovery-page"><style>{recoveryCss}</style><main className="auth-recovery-card"><Link to="/" aria-label="ZODO home"><img className="auth-recovery-logo" src="/landing/zodofavicon512by512.svg" alt="ZODO" /></Link>{children}</main></div>;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      await requestPasswordReset(email.trim().toLowerCase());
      setSent(true);
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || "We could not start password recovery. Please try again.");
    } finally { setLoading(false); }
  };

  return <RecoveryShell>{sent ? <div className="auth-recovery-success" data-testid="password-reset-requested"><div className="auth-recovery-icon"><CheckCircle2 /></div><h1>Check your email</h1><p className="auth-recovery-copy">If a ZODO account exists for {email}, a one-time reset link is on its way. It expires in 60 minutes.</p><Link className="auth-recovery-back" to="/login">Return to login</Link></div> : <><div className="auth-recovery-icon"><Mail /></div><h1>Reset your password</h1><p className="auth-recovery-copy">Enter the email connected to your ZODO account.</p>{error && <p className="auth-recovery-error" role="alert">{error}</p>}<form onSubmit={submit}><div className="auth-recovery-field"><label htmlFor="recovery-email">Email address</label><div className="auth-recovery-input-wrap"><Mail /><input id="recovery-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div></div><button className="auth-recovery-submit" disabled={loading || !email.trim()}>{loading ? "Sending..." : "Send reset link"}</button></form><Link className="auth-recovery-back" to="/login">Back to login</Link></>}</RecoveryShell>;
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const validPassword = useMemo(() => /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password) && /[!@#$%^&*(),.?":{}|<>]/.test(password) && password.length >= 8, [password]);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    if (!token) return setError("This reset link is missing its secure token.");
    if (!validPassword) return setError("Use at least 8 characters with uppercase, lowercase, a number, and a special character.");
    if (password !== confirm) return setError("The passwords do not match.");
    setLoading(true);
    try {
      await resetPassword(token, password);
      navigate("/login?passwordReset=success", { replace: true });
    } catch (requestError: any) {
      setError(requestError?.response?.data?.message || "This reset link is invalid or expired.");
    } finally { setLoading(false); }
  };

  return <RecoveryShell><div className="auth-recovery-icon"><KeyRound /></div><h1>Choose a new password</h1><p className="auth-recovery-copy">Your new password will sign out every other active session.</p>{error && <p className="auth-recovery-error" role="alert">{error}</p>}<form onSubmit={submit}><div className="auth-recovery-field"><label htmlFor="new-password">New password</label><div className="auth-recovery-input-wrap"><KeyRound /><input id="new-password" type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button className="auth-recovery-reveal" type="button" onClick={() => setShow((value) => !value)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff /> : <Eye />}</button></div></div><div className="auth-recovery-field"><label htmlFor="confirm-password">Confirm password</label><div className="auth-recovery-input-wrap"><KeyRound /><input id="confirm-password" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required /></div></div><button className="auth-recovery-submit" disabled={loading || !password || !confirm}>{loading ? "Updating..." : "Update password"}</button></form><Link className="auth-recovery-back" to="/login">Back to login</Link></RecoveryShell>;
}
