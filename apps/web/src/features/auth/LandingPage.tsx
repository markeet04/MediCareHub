import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import type { Role } from '@hp/shared';
import { useAuth } from '@/auth/AuthProvider';
import { HOME_BY_ROLE } from '@/auth/roles';
import { LOGIN_GROUPS, PORTALS, type LoginGroup } from '@/components/layout/portal';
import { PageSpinner } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import './landing.css';
import './landing-roles.css';

type Screen = 'welcome' | 'roles' | 'login';

const DARK_KEY = 'darkMode';
const readDark = () => {
  try {
    return localStorage.getItem(DARK_KEY) === 'true';
  } catch {
    return false;
  }
};

/**
 * Port of the Blazor LandingPage.razor: welcome screen with particles →
 * role selection → that role's login card. The patient side is gone (patients
 * use WhatsApp), and "Hospital Staff" is split into one card per role.
 */
export function LandingPage({ start = 'welcome' }: { start?: Screen }) {
  const { status, user, login } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [screen, setScreen] = useState<Screen>(from ? 'roles' : start);
  const [group, setGroup] = useState<LoginGroup | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [dark, setDark] = useState(readDark);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(errorTimer.current), []);

  if (status === 'loading') return <PageSpinner />;
  if (user && !loading) return <Navigate to={from ?? HOME_BY_ROLE[user.role]} replace />;

  const showError = (message: string) => {
    setError(message);
    window.clearTimeout(errorTimer.current);
    errorTimer.current = window.setTimeout(() => setError(null), 5000);
  };

  const toggleDark = () => {
    setDark((d) => {
      try {
        localStorage.setItem(DARK_KEY, String(!d));
      } catch {
        /* preference only */
      }
      return !d;
    });
  };

  const selectRole = (r: Role) => {
    setRole(r);
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setScreen('login');
  };

  const backToRoles = () => {
    setScreen('roles');
    setError(null);
  };

  const handleLogin = async () => {
    if (!username.trim() || !password) return showError('Please enter both username and password.');
    setLoading(true);
    setError(null);
    try {
      const u = await login({ username: username.trim(), password, role: role ?? undefined });
      navigate(u.mustChangePassword ? '/change-password' : (from ?? HOME_BY_ROLE[u.role]), { replace: true });
    } catch (err) {
      showError(errorMessage(err));
      setLoading(false);
    }
  };

  const portal = role ? PORTALS[role] : null;

  return (
    <div className="mch-landing">
      <div className={`landing-container ${screen === 'welcome' ? '' : 'welcome-hidden'} ${dark ? 'dark-mode' : ''}`}>
        <button className="dark-mode-toggle" onClick={toggleDark} aria-label={dark ? 'Light mode' : 'Dark mode'}>
          {dark ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2" />
              <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" stroke="currentColor" strokeWidth="2" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" stroke="currentColor" strokeWidth="2" />
            </svg>
          )}
        </button>

        {/* Welcome */}
        <div className="welcome-screen">
          <div className="welcome-content">
            <div className="welcome-logo">
              <svg width="80" height="80" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M20 7H4C2.9 7 2 7.9 2 9V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V9C22 7.9 21.1 7 20 7Z" stroke={dark ? '#64B5F6' : '#1E88E5'} strokeWidth="2" />
                <path d="M8 7V5C8 3.9 8.9 3 10 3H14C15.1 3 16 3.9 16 5V7" stroke={dark ? '#64B5F6' : '#1E88E5'} strokeWidth="2" />
                <path d="M12 10V18M8 14H16" stroke={dark ? '#FFFFFF' : '#1E88E5'} strokeWidth="2.5" strokeLinecap="round" />
                <rect x="3" y="8" width="18" height="12" fill={dark ? '#64B5F6' : '#1E88E5'} opacity="0.1" rx="1" />
              </svg>
            </div>
            <h1 className="welcome-title">
              Welcome to <span className="highlight">MediCare-Hub</span>
            </h1>
            <p className="welcome-subtitle">Your healthcare management platform</p>
            <div className="pulse-animation" />
            <button className="welcome-button" onClick={() => setScreen('roles')}>
              <span style={{ letterSpacing: '0.5px' }}>Get Started</span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M5 12H19" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M12 5L19 12L12 19" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
          <div className="particles">
            {Array.from({ length: 15 }, (_, i) => (
              <div key={i} className={`particle particle-${i + 1}`} />
            ))}
          </div>
        </div>

        {/* Role selection: area first, then the role — mounted per step so the entrance animation plays each time */}
        <div className={`login-container ${screen === 'roles' ? 'card-visible' : ''}`}>
          <div className="light-side">
            <div className="card-container roles-container">
              {screen === 'roles' && (
                <div key={group?.id ?? 'groups'} className="auth-card role-selection-card">
                  <div className="card-header">
                    <h2>{group ? group.title : 'How would you like to access MediCare-Hub?'}</h2>
                    <p>{group ? 'Choose your role:' : 'Choose your area to continue:'}</p>
                  </div>
                  <div className="role-options">
                    {group
                      ? group.roles.map((r) => (
                          <RoleOption key={r} icon={PORTALS[r].icon} title={PORTALS[r].card.title} description={PORTALS[r].card.description} onClick={() => selectRole(r)} />
                        ))
                      : LOGIN_GROUPS.map((g) => <RoleOption key={g.id} icon={g.icon} title={g.title} description={g.description} onClick={() => setGroup(g)} />)}
                  </div>
                  {group && (
                    <button type="button" className="roles-back" onClick={() => setGroup(null)}>
                      <i className="bi bi-arrow-left" style={{ marginRight: 8 }} />
                      Back to areas
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Login card for the chosen role */}
        <div className={`login-container ${screen === 'login' ? 'card-visible' : ''}`}>
          <div className="light-side">
            <div className="card-container">
              <form
                className="auth-card sign-in-card slide-in"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleLogin();
                }}
              >
                <div className="card-header">
                  <h2>{portal ? `${portal.card.title} Login` : 'Hospital Staff Login'}</h2>
                  <p>Enter your credentials:</p>
                  {portal && (
                    <span className="role-chip" style={{ backgroundColor: portal.color }}>
                      <i className={`bi ${portal.icon}`} /> {portal.title}
                    </span>
                  )}
                </div>

                <div className="form-group">
                  <div className="input-wrapper">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M20 21V19C20 17.9391 19.5786 16.9217 18.8284 16.1716C18.0783 15.4214 17.0609 15 16 15H8C6.93913 15 5.92172 15.4214 5.17157 16.1716C4.42143 16.9217 4 17.9391 4 19V21" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M12 11C14.2091 11 16 9.20914 16 7C16 4.79086 14.2091 3 12 3C9.79086 3 8 4.79086 8 7C8 9.20914 9.79086 11 12 11Z" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" aria-label="Username" autoComplete="username" />
                  </div>
                </div>

                <div className="form-group">
                  <div className="input-wrapper">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M19 11H5C3.89543 11 3 11.8954 3 13V20C3 21.1046 3.89543 22 5 22H19C20.1046 22 21 21.1046 21 20V13C21 11.8954 20.1046 11 19 11Z" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M7 11V7C7 5.67392 7.52678 4.40215 8.46447 3.46447C9.40215 2.52678 10.6739 2 12 2C13.3261 2 14.5979 2.52678 15.5355 3.46447C16.4732 4.40215 17 5.67392 17 7V11" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      aria-label="Password"
                      autoComplete="current-password"
                    />
                    <button type="button" className="toggle-password" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                      {showPassword ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M9.9 4.24C10.5883 4.07888 11.2931 3.99834 12 4C19 4 23 12 23 12C22.393 13.1356 21.6691 14.2047 20.84 15.19M14.12 14.12C13.8454 14.4148 13.5141 14.6512 13.1462 14.8151C12.7782 14.9791 12.3809 15.0673 11.9781 15.0744C11.5753 15.0815 11.1752 15.0074 10.8016 14.8565C10.4281 14.7056 10.0887 14.4811 9.80385 14.1962C9.51897 13.9113 9.29439 13.572 9.14351 13.1984C8.99262 12.8249 8.91853 12.4247 8.92563 12.0219C8.93274 11.6191 9.02091 11.2219 9.18488 10.8539C9.34884 10.4859 9.58524 10.1547 9.88 9.88M1 1L23 23M17.94 17.94C16.2306 19.243 14.1491 19.9649 12 20C5 20 1 12 1 12C2.24389 9.68192 3.96914 7.65663 6.06 6.06L17.94 17.94Z" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M1 12C1 12 5 4 12 4C19 4 23 12 23 12C23 12 19 20 12 20C5 20 1 12 1 12Z" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M12 15C13.6569 15 15 13.6569 15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15Z" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <button type="submit" className="submit-button" disabled={loading}>
                  {loading ? (
                    <span>SIGNING IN...</span>
                  ) : (
                    <>
                      <span>SIGN IN</span>
                      <div className="arrow-icon">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M5 12H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M12 5L19 12L12 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>
                    </>
                  )}
                </button>

                <button type="button" onClick={backToRoles} className="toggle-button">
                  BACK TO ROLE SELECTION
                </button>
              </form>
            </div>
          </div>
        </div>

        {error && (
          <div className="error-overlay show" role="alert">
            <div className="error-message">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="10" stroke="#ff4757" strokeWidth="2" />
                <path d="M15 9L9 15" stroke="#ff4757" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M9 9L15 15" stroke="#ff4757" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{error}</span>
              <button onClick={() => setError(null)} className="close-error" aria-label="Dismiss">
                ×
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** One choice on the selection card: icon disc, title and a short line, chevron on the right. */
function RoleOption({ icon, title, description, onClick }: { icon: string; title: string; description: string; onClick: () => void }) {
  return (
    <button type="button" className="role-button staff-button" onClick={onClick}>
      <div className="role-icon">
        <i className={`bi ${icon}`} />
      </div>
      <div className="role-text">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <i className="bi bi-chevron-right role-chevron" aria-hidden />
    </button>
  );
}
