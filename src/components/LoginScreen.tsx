import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { AlertCircle, MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  signIn,
  signInWithGoogle,
  signUp,
  validateEmail,
  validateNewPassword,
  validatePassword,
  MIN_PASSWORD_LENGTH,
  type Session,
} from '../auth';
import Logo from './Logo';

interface Props {
  onLogin: (session: Session) => void;
  /** Ошибка из URL после возврата с почты или из Google. */
  initialError?: string | null;
}

interface Errors {
  email?: string;
  password?: string;
}

type Mode = 'login' | 'signup';

/** Официальная четырёхцветная «G» — бренд-знак, а не цвет интерфейса. */
function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

export default function LoginScreen({ onLogin, initialError }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(initialError ?? null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const busy = submitting || googleLoading;

  function switchMode(next: Mode) {
    if (next === mode || busy) return;
    setMode(next);
    setPassword('');
    setErrors({});
    setSubmitError(null);
    setSuccessMessage(null);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    switchMode(mode === 'login' ? 'signup' : 'login');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const next: Errors = {};
    const emailError = validateEmail(email);
    if (emailError) next.email = emailError;
    const passwordError = mode === 'signup' ? validateNewPassword(password) : validatePassword(password);
    if (passwordError) next.password = passwordError;

    setErrors(next);
    setSubmitError(null);
    setSuccessMessage(null);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);

    if (mode === 'signup') {
      const result = await signUp(email, password);
      setSubmitting(false);

      if (result.error) {
        setSubmitError(result.error);
        return;
      }

      if (result.session) {
        setPassword('');
        onLogin(result.session);
        return;
      }

      setPassword('');
      setSuccessMessage('Проверьте вашу почту для подтверждения аккаунта');
      return;
    }

    const result = await signIn(email, password);
    setSubmitting(false);

    if (result.error || !result.session) {
      setSubmitError(result.error ?? 'Не удалось войти. Попробуйте ещё раз.');
      return;
    }

    onLogin(result.session);
  }

  async function handleGoogle() {
    setSubmitError(null);
    setSuccessMessage(null);
    setGoogleLoading(true);

    const error = await signInWithGoogle();
    if (error) {
      setGoogleLoading(false);
      setSubmitError(error);
    }
    // При успехе браузер уходит на Google — состояние загрузки оставляем.
  }

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <h1 className="sr-only">LabProb — вход в электронный лабораторный журнал</h1>
        <div className="mb-5 flex flex-col items-center gap-1 text-center">
          <Logo />
          <p className="text-[13px] text-muted-foreground">Электронный лабораторный журнал</p>
        </div>

        <div className="w-full rounded-lg border border-border bg-card p-8">
          <div
            role="tablist"
            aria-label="Вход или регистрация"
            className="mb-5 grid grid-cols-2 gap-1 rounded-md bg-muted p-[3px]"
          >
            {(['login', 'signup'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                id={`auth-tab-${value}`}
                aria-selected={mode === value}
                aria-controls="auth-panel"
                tabIndex={mode === value ? 0 : -1}
                disabled={busy}
                onClick={() => switchMode(value)}
                onKeyDown={handleTabKeyDown}
                className={cn(
                  'h-8 cursor-pointer rounded-sm text-[13px] font-semibold outline-none transition-colors',
                  'focus-visible:ring-2 focus-visible:ring-primary/20',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  mode === value
                    ? 'bg-card text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {value === 'login' ? 'Вход' : 'Регистрация'}
              </button>
            ))}
          </div>

          <div id="auth-panel" role="tabpanel" aria-labelledby={`auth-tab-${mode}`}>
            <form
              onSubmit={handleSubmit}
              aria-label={mode === 'login' ? 'Вход в журнал' : 'Регистрация в журнале'}
              noValidate
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-email">Email</Label>
                  <Input
                    id="auth-email"
                    type="email"
                    inputMode="email"
                    autoComplete={mode === 'login' ? 'username' : 'email'}
                    autoFocus
                    disabled={busy}
                    value={email}
                    placeholder="anna@example.test"
                    aria-invalid={Boolean(errors.email)}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setSubmitError(null);
                      setSuccessMessage(null);
                      if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
                    }}
                  />
                  {errors.email && <p className="text-xs text-danger">{errors.email}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-password">Пароль</Label>
                  <Input
                    id="auth-password"
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    minLength={mode === 'signup' ? MIN_PASSWORD_LENGTH : undefined}
                    disabled={busy}
                    value={password}
                    placeholder={mode === 'login' ? 'Ваш пароль' : 'Придумайте пароль'}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={mode === 'signup' && !errors.password ? 'password-hint' : undefined}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setSubmitError(null);
                      setSuccessMessage(null);
                      if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
                    }}
                  />
                  {errors.password && <p className="text-xs text-danger">{errors.password}</p>}
                  {mode === 'signup' && !errors.password && (
                    <p id="password-hint" className="text-[11px] text-muted-foreground">
                      Минимум {MIN_PASSWORD_LENGTH} символов.
                    </p>
                  )}
                </div>

                <Button type="submit" size="block" className="mt-1" disabled={busy}>
                  {submitting
                    ? mode === 'login'
                      ? 'Вхожу…'
                      : 'Регистрирую…'
                    : mode === 'login'
                      ? 'Войти'
                      : 'Зарегистрироваться'}
                </Button>
              </div>
            </form>

            {successMessage && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-lg border border-success/30 bg-success-soft px-3.5 py-2.5 text-[12px] leading-snug text-success"
              >
                <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{successMessage}</p>
                  <p className="mt-1 text-[11px] opacity-80">
                    Письмо может попасть в «Спам». Если аккаунт уже был создан, войдите с паролем.
                  </p>
                </div>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[12px] leading-snug text-danger"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p>{submitError}</p>
              </div>
            )}

            <div className="my-5 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-divider" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                или
              </span>
              <span className="h-px flex-1 bg-divider" />
            </div>

            <Button
              type="button"
              variant="secondary"
              size="block"
              disabled={busy}
              onClick={() => void handleGoogle()}
            >
              <GoogleIcon />
              {googleLoading ? 'Перехожу в Google…' : 'Войти через Google'}
            </Button>

            <p className="mt-5 text-[11px] leading-snug text-muted-foreground">
              Данные журнала хранятся в Supabase и доступны только вам. Сессия восстанавливается после
              перезагрузки страницы и после возврата по ссылке из письма или Google.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
