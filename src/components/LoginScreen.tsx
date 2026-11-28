import { useState, type FormEvent } from 'react';
import { AlertCircle, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signIn, validateEmail, validatePassword, type Session } from '../auth';

interface Props {
  onLogin: (session: Session) => void;
}

interface Errors {
  email?: string;
  password?: string;
}

export default function LoginScreen({ onLogin }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const next: Errors = {};
    const emailError = validateEmail(email);
    if (emailError) next.email = emailError;
    const passwordError = validatePassword(password);
    if (passwordError) next.password = passwordError;

    setErrors(next);
    setSubmitError(null);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    const result = await signIn(email, password);
    setSubmitting(false);

    if (result.error || !result.session) {
      setSubmitError(result.error ?? 'Не удалось войти. Попробуйте ещё раз.');
      return;
    }

    onLogin(result.session);
  }

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <form
        className="w-full max-w-md rounded-lg border border-border bg-card p-8"
        onSubmit={handleSubmit}
        aria-label="Вход в журнал"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary">
            <FlaskConical className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[20px] leading-tight font-semibold">Лабораторный журнал</h1>
            <p className="text-[13px] text-muted-foreground">Вход в журнал экспериментов</p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              type="text"
              inputMode="email"
              autoComplete="username"
              autoFocus
              disabled={submitting}
              value={email}
              placeholder="anna@example.test"
              aria-invalid={Boolean(errors.email)}
              onChange={(event) => {
                setEmail(event.target.value);
                setSubmitError(null);
                if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
              }}
            />
            {errors.email && <p className="text-xs text-danger">{errors.email}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="login-password">Пароль</Label>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              disabled={submitting}
              value={password}
              placeholder="Ваш пароль"
              aria-invalid={Boolean(errors.password)}
              onChange={(event) => {
                setPassword(event.target.value);
                setSubmitError(null);
                if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
              }}
            />
            {errors.password && <p className="text-xs text-danger">{errors.password}</p>}
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[12px] leading-snug text-danger"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{submitError}</p>
            </div>
          )}

          <Button type="submit" size="block" className="mt-1" disabled={submitting}>
            {submitting ? 'Вхожу…' : 'Войти'}
          </Button>
        </div>

        <p className="mt-5 text-[11px] leading-snug text-muted-foreground">
          Данные журнала хранятся в Supabase и доступны только вам. Сессия восстанавливается после
          перезагрузки страницы.
        </p>
      </form>
    </div>
  );
}
