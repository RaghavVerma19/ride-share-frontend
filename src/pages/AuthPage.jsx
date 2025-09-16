import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import GoogleLoginButton from '../components/GoogleLoginBtn';


const AuthPage = () => {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab'); // "signup" or "login"
  const [isLogin, setIsLogin] = useState(initialTab !== 'signup');

  // form state (controlled inputs)
  const [formData, setFormData] = useState({ email: '', password: '', fullName: '' });

  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from?.pathname || '/';

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // popup refs for google flow (unchanged)
  const popupRef = useRef(null);
  const listenerRef = useRef(null);
  const popupCheckIntervalRef = useRef(null);

  // small helper used by both local and google flows
  const setAuthCookies = (accessToken, refreshToken) => {
    try {
      const options = {
        path: '/',
        sameSite: 'lax',
        secure: window.location.protocol === 'https:',
        maxAge: 30 * 24 * 60 * 60,
      };
      const serializeOptions = Object.entries(options).map(([k, v]) => `${k}=${v}`).join('; ');
      if (accessToken) document.cookie = `accessToken=${accessToken}; ${serializeOptions}`;
      if (refreshToken) document.cookie = `refreshToken=${refreshToken}; ${serializeOptions}`;
    } catch (e) {
      /* ignore */
    }
  };

  // cleanup for popup
  const cleanupPopupAndListener = useCallback(() => {
    try { if (listenerRef.current) { window.removeEventListener('message', listenerRef.current); listenerRef.current = null; } } catch {}
    try { if (popupCheckIntervalRef.current) { clearInterval(popupCheckIntervalRef.current); popupCheckIntervalRef.current = null; } } catch {}
    try { if (popupRef.current && !popupRef.current.closed) popupRef.current.close(); popupRef.current = null; } catch {}
  }, []);

  useEffect(() => {
    return () => cleanupPopupAndListener();
  }, [cleanupPopupAndListener]);

  const postJson = async (endpoint, payload) => {
    const apiUrl = import.meta.env.VITE_API_URL || '';
    const url = endpoint.startsWith('http') ? endpoint : `${apiUrl.replace(/\/$/, '')}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    console.log('[postJson] POST', url, payload);

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include', // keep this if backend uses cookies
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }

    if (!res.ok) {
      console.error('[postJson] Error response', res.status, body);
      const message = (body && (body.message || body.error)) || res.statusText || 'Request failed';
      const err = new Error(message);
      err.status = res.status;
      err.body = body;
      throw err;
    }

    return body;
  };

  const extractAuthPayload = (resp) => {
    if (!resp) return {};
    if (resp.accessToken || resp.user || resp.refreshToken) return resp;
    if (resp.data && (resp.data.accessToken || resp.data.user || resp.data.refreshToken)) return resp.data;
    return resp;
  };

  // -- handle local form submit --
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (isSubmitting) return;

    const email = (formData.email || '').trim();
    const password = (formData.password || '').trim();
    const fullName = (formData.fullName || '').trim();

    if (!email || !password || (!isLogin && !fullName)) {
      toast.error('Please fill required fields.');
      return;
    }

    setIsSubmitting(true);

    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const payload = isLogin ? { email, password } : { email, password, fullName };

      const response = await postJson(endpoint, payload);
      const { accessToken, refreshToken, user } = extractAuthPayload(response);

      if (accessToken || refreshToken) setAuthCookies(accessToken, refreshToken);
      if (user) {
        try { localStorage.setItem('user', JSON.stringify(user)); } catch {}
      }

      toast.success(isLogin ? `Welcome ${user?.fullName || 'User'}!` : 'Account created!');
      navigate(from, { replace: true });
    } catch (err) {
      console.error('Auth error:', err);
      const msg = err?.body?.message || err?.message || 'Authentication failed';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };
  
  // -- handle successful google login --
  const handleGoogleSuccess = async (token) => {
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const response = await postJson('/api/auth/google', { token });
      const { accessToken, refreshToken, user } = extractAuthPayload(response);

      if (accessToken || refreshToken) setAuthCookies(accessToken, refreshToken);
      if (user) {
        try { localStorage.setItem('user', JSON.stringify(user)); } catch {}
      }

      toast.success(`Welcome ${user?.fullName || 'User'}!`);
      navigate(from, { replace: true });

    } catch (err) {
      console.error('Google Auth error:', err);
      const msg = err?.body?.message || err?.message || 'Google authentication failed';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Toggle tabs -> sync URL once
  const toggleAuthMode = () => {
    const nextIsLogin = !isLogin;
    setIsLogin(nextIsLogin);
    navigate(`?tab=${nextIsLogin ? 'login' : 'signup'}`, { replace: true });
  };

  return (
    <div className="auth-container">
      <div className="auth-box">
        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${isLogin ? 'active' : ''}`}
            onClick={() => { if (!isLogin) toggleAuthMode(); }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab ${!isLogin ? 'active' : ''}`}
            onClick={() => { if (isLogin) toggleAuthMode(); }}
          >
            Create Account
          </button>
        </div>

        <h2 className="auth-title">{isLogin ? 'Welcome back!' : 'Create your account'}</h2>

        <form className="auth-form" onSubmit={handleSubmit}>
          {!isLogin && (
            <div className="form-group">
              <label htmlFor="fullName">Name</label>
              <input
                id="fullName"
                type="text"
                required={!isLogin}
                value={formData.fullName}
                onChange={(e) => setFormData((prev) => ({ ...prev, fullName: e.target.value }))}
                className="form-input"
              />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              value={formData.email}
              onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              value={formData.password}
              onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
              className="form-input"
              minLength={6}
            />
          </div>

          {errorMsg && <p className="auth-error" style={{ color: 'var(--red, #c00)' }}>{errorMsg}</p>}

          <button type="submit" className="auth-button" disabled={isSubmitting}>
            {isSubmitting ? (isLogin ? 'Signing in...' : 'Signing up...') : (isLogin ? 'Sign In' : 'Sign Up')}
          </button>

          <div className="divider"><span>OR</span></div>

          <GoogleLoginButton onSuccess={handleGoogleSuccess} />

          <p className="auth-switch">
            {isLogin ? "Don't have an account? " : "Already have an account? "}
            <button type="button" onClick={toggleAuthMode} className="auth-link">
              {isLogin ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
};

export default AuthPage;