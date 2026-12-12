import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import data from '../data.js';
import { useAuth } from '../context/AuthContext.jsx';
import BrandMark from '../components/BrandMark.jsx';
import { validateSignInInput } from '../lib/authValidation.js';
import {
  PERMISSION_LABELS,
  PERMISSION_SHORT,
  ROLE_LABELS,
  ROLE_ORDER,
  ROLE_PERMISSIONS
} from '../lib/roles.js';
import { safeReturnTo } from '../lib/redirect.js';

export default function AuthView() {
  const { session, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [reveal, setReveal] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  useEffect(() => {
    document.title = 'Kavurma · Giriş';
  }, []);

  const returnTo = location.state?.from;
  const destination = safeReturnTo(returnTo);

  if (session) {
    return <Navigate to={destination} replace />;
  }

  const clearError = () => setError(null);

  const handleSubmit = (event) => {
    event.preventDefault();

    // Format checks run before the demo credential lookup, so an empty or
    // malformed address never reads as a failed sign-in attempt.
    const invalid = validateSignInInput({ email, password });
    if (invalid) {
      setError(invalid);
      if (invalid.field === 'email') {
        emailRef.current?.focus();
        emailRef.current?.select();
      } else {
        passwordRef.current?.focus();
        passwordRef.current?.select();
      }
      return;
    }

    const record = signIn(email, password);
    if (!record) {
      setError({ field: 'credentials', message: 'E-posta veya şifre hatalı.' });
      passwordRef.current?.focus();
      passwordRef.current?.select();
      return;
    }
    setError(null);
    setEmail('');
    setPassword('');
    setReveal(false);
    navigate(destination, { replace: true });
  };

  const fillAccount = (user) => {
    setEmail(user.email);
    setPassword(user.password);
    setError(null);
    setReveal(false);
    passwordRef.current?.focus();
  };

  const emailInvalid = Boolean(error) && (error.field === 'email' || error.field === 'credentials');
  const passwordInvalid = Boolean(error) && (error.field === 'password' || error.field === 'credentials');

  return (
    <section className="auth" aria-labelledby="auth-title">
      <div className="auth-frame">
        <header className="auth-brand">
          <BrandMark />
          <div>
            <span className="brand-name">Kavurma</span>
            <span className="brand-scope">Kadıköy · İstanbul</span>
          </div>
          <span className="auth-badge">Demo</span>
        </header>

        <div className="auth-sheet">
          <div className="auth-intro">
            <p className="auth-kicker">Demo girişi</p>
            <h1 id="auth-title">Abonelik panosuna giriş</h1>
            <p className="auth-lead">
              Kavurma Roasters için hazırlanmış statik bir demo. Giriş bilgileri yalnızca tarayıcıda kontrol edilir;
              sunucu, gerçek kullanıcı hesabı veya şifre doğrulaması yoktur.
            </p>

            <div className="demo-accounts">
              <div className="demo-head">
                <h2>Demo hesapları</h2>
                <span>Doldurmak için bir hesap seç</span>
              </div>
              <ul className="demo-list">
                {data.auth.users.map((user) => (
                  <li key={user.email}>
                    <button className="demo-account" type="button" onClick={() => fillAccount(user)}>
                      <span className="demo-top">
                        <span className="demo-name">{user.name}</span>
                        <span className="pill neutral">{user.roleLabel}</span>
                      </span>
                      <span className="demo-cred">
                        <span>{user.email}</span>
                        <span>{user.password}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="role-matrix">
              <button
                className="role-matrix-toggle"
                type="button"
                aria-expanded={matrixOpen}
                aria-controls="role-matrix-panel"
                onClick={() => setMatrixOpen((open) => !open)}
              >
                <span className="role-matrix-title">Rol yetkilerini karşılaştır</span>
                <span className="role-matrix-meta">4 yetki · 3 rol</span>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m4.5 6 3.5 3.5L11.5 6" />
                </svg>
              </button>
              <div className="role-matrix-panel" id="role-matrix-panel" hidden={!matrixOpen}>
                <table className="perm-table">
                  <caption className="sr-only">Demo rolleri için yetki karşılaştırması</caption>
                  <thead>
                    <tr>
                      <th scope="col">Yetki</th>
                      {ROLE_ORDER.map((role) => (
                        <th scope="col" key={role}>{ROLE_LABELS[role]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ROLE_PERMISSIONS.map((row) => (
                      <tr key={row.key}>
                        <th scope="row">{row.label}</th>
                        {ROLE_ORDER.map((role) => {
                          const level = row.levels[role];
                          return (
                            <td key={role}>
                              <span className={`perm-tag perm-${level}`} aria-hidden="true">
                                {PERMISSION_SHORT[level]}
                              </span>
                              <span className="sr-only">{PERMISSION_LABELS[level]}</span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="role-matrix-note">
                  Salt okunur roller veriyi görüntüler; abone seçimi, CSV, aksiyon ve not işlemleri kapalıdır.
                </p>
              </div>
            </div>
          </div>

          <form className="auth-form" id="signin-form" noValidate onSubmit={handleSubmit}>
            <div className="auth-form-head">
              <h2>Giriş yap</h2>
              <p>Rolüne göre pano görünümü açılır.</p>
            </div>

            <div className="auth-field">
              <label htmlFor="auth-email">E-posta</label>
              <input
                ref={emailRef}
                id="auth-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                spellCheck="false"
                required
                aria-describedby="auth-error"
                aria-invalid={emailInvalid ? 'true' : undefined}
                value={email}
                onChange={(event) => { setEmail(event.target.value); clearError(); }}
              />
            </div>

            <div className="auth-field">
              <div className="auth-label-row">
                <label htmlFor="auth-password">Şifre</label>
                <button
                  className="auth-reveal"
                  type="button"
                  aria-pressed={reveal}
                  aria-controls="auth-password"
                  onClick={() => setReveal((current) => !current)}
                >
                  {reveal ? 'Gizle' : 'Göster'}
                </button>
              </div>
              <input
                ref={passwordRef}
                id="auth-password"
                name="password"
                type={reveal ? 'text' : 'password'}
                autoComplete="current-password"
                required
                aria-describedby="auth-error"
                aria-invalid={passwordInvalid ? 'true' : undefined}
                value={password}
                onChange={(event) => { setPassword(event.target.value); clearError(); }}
              />
            </div>

            <p className="auth-error" id="auth-error" role="alert" hidden={!error}>{error?.message}</p>
            <button className="btn primary auth-submit" type="submit">Giriş yap</button>
            <p className="auth-hint">
              Oturum yalnızca bu sekmede, <code>sessionStorage</code> içinde tutulur. Sekmeyi kapatınca kapanır.
            </p>
          </form>
        </div>

        <p className="auth-foot">Kavurma Roasters · demo verisi · gerçek müşteri bilgisi içermez (canlı ortam)</p>
      </div>
    </section>
  );
}
