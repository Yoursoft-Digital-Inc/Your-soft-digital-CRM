import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { adminLogin } from './api';
import { ShieldCheck, Loader2, ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  useEffect(() => { document.title = 'Sign in · Zodo Admin'; }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError(''); setLoading(true);
    try {
      const response = await adminLogin(email.trim(), password);
      const { token, admin } = response.data.data;
      localStorage.setItem('admin_token', token);
      localStorage.setItem('admin_user', JSON.stringify(admin));
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setError(isAxiosError(err) ? err.response?.data?.message || 'Unable to connect. Check your connection and try again.' : 'Unable to sign in. Please try again.');
    } finally { setLoading(false); }
  };

  return <div className="login-page">
    <aside className="login-aside" aria-label="Zodo platform">
      <div className="brand"><img className="brand-symbol" src="/zodo-mark.svg" width="36" height="36" alt="" /><span className="brand-word">zodo<span className="brand-tag">ADMIN</span></span></div>
      <div className="login-intro"><span className="eyebrow">Platform administration</span><h2>One workspace.<br />Every account.</h2><p>Manage your companies, keep support moving, and stay on top of your platform.</p><div className="login-art" aria-hidden="true">{[48,72,88,100].map((height,index) => <span key={index} style={{ height: `${height}%` }} />)}</div></div>
      <div className="login-aside-footer"><ShieldCheck size={15} /> Zodo administration · Authorized team members only</div>
    </aside>
    <main className="login-main">
      <div className="login-form-container">
        <div className="brand login-mobile-brand"><img className="brand-symbol" src="/zodo-mark.svg" width="36" height="36" alt="" /><span className="brand-word">zodo<span className="brand-tag">ADMIN</span></span></div>
        <span className="eyebrow">Welcome back</span><h1>Sign in to your workspace</h1><p>Use your admin account to continue.</p>
        {error && <div className="login-error" id="login-error" role="alert">{error}</div>}
        <form className="login-form" onSubmit={handleSubmit} aria-busy={loading}>
          <div><label htmlFor="admin-email">Email address</label><input id="admin-email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@company.com" required disabled={loading} aria-describedby={error ? 'login-error' : undefined} /></div>
          <div><label htmlFor="admin-password">Password</label><div className="password-field"><input id="admin-password" type={visible ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" required disabled={loading} aria-describedby={error ? 'login-error' : undefined} /><button type="button" className="icon-button" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
          <button type="submit" disabled={loading} className="btn btn-primary">{loading ? <Loader2 size={17} className="animate-spin" /> : null}{loading ? 'Signing in…' : 'Sign in'}{!loading && <ArrowRight size={16} />}</button>
        </form>
        <div className="login-footnote"><LockKeyhole size={12} /> Secure access for your admin team</div>
      </div>
    </main>
  </div>;
}
