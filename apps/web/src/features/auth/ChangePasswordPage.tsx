import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAuth, useUser } from '@/auth/AuthProvider';
import { HOME_BY_ROLE } from '@/auth/roles';
import type { PasswordFormValues } from './usePasswordChange';
import { usePasswordChange } from './usePasswordChange';
import './landing.css';

const LOCK = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M19 11H5C3.89543 11 3 11.8954 3 13V20C3 21.1046 3.89543 22 5 22H19C20.1046 22 21 21.1046 21 20V13C21 11.8954 20.1046 11 19 11Z" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 11V7C7 5.67392 7.52678 4.40215 8.46447 3.46447C9.40215 2.52678 10.6739 2 12 2C13.3261 2 14.5979 2.52678 15.5355 3.46447C16.4732 4.40215 17 5.67392 17 7V11" stroke="#919191" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const FIELDS: Array<{ name: keyof PasswordFormValues; placeholder: string; autoComplete: string }> = [
  { name: 'currentPassword', placeholder: 'Temporary password', autoComplete: 'current-password' },
  { name: 'newPassword', placeholder: 'New password (10+ characters, letters and numbers)', autoComplete: 'new-password' },
  { name: 'confirm', placeholder: 'Confirm new password', autoComplete: 'new-password' },
];

/** First sign-in with a temporary password: same card style as the login screen. */
export function ChangePasswordPage() {
  const user = useUser();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { form, submit, error } = usePasswordChange(() => {
    toast.success('Password changed');
    navigate(HOME_BY_ROLE[user.role], { replace: true });
  });
  const errors = form.formState.errors;

  return (
    <div className="mch-landing">
      <div className="landing-container welcome-hidden">
        <div className="login-container card-visible">
          <div className="light-side">
            <div className="card-container">
              <form className="auth-card sign-in-card slide-in" onSubmit={submit} noValidate>
                <div className="card-header">
                  <h2>Set your password</h2>
                  <p>{user.fullName}, you signed in with a temporary password. Choose your own to continue.</p>
                </div>
                {FIELDS.map((f) => (
                  <div className="form-group" key={f.name}>
                    <div className="input-wrapper">
                      {LOCK}
                      <input type="password" placeholder={f.placeholder} aria-label={f.placeholder} autoComplete={f.autoComplete} {...form.register(f.name)} />
                    </div>
                    {errors[f.name] && <p style={{ color: '#dc3545', fontSize: '0.85rem', marginTop: 6 }}>{errors[f.name]?.message}</p>}
                  </div>
                ))}
                {error && <p style={{ color: '#dc3545', marginBottom: 12 }}>{error}</p>}
                <button type="submit" className="submit-button" disabled={form.formState.isSubmitting}>
                  <span>{form.formState.isSubmitting ? 'SAVING...' : 'SAVE PASSWORD'}</span>
                </button>
                <button type="button" className="toggle-button" onClick={() => void logout()}>
                  SIGN OUT
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
