import { useState, type FormEvent } from 'react';
import { FlaskConical, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  CODE_LENGTH,
  GOOGLE_DEMO_EMAIL,
  createSession,
  validateCode,
  validateEmail,
  validatePassword,
  type AuthMethod,
  type Session,
} from '../auth';

interface Props {
  onLogin: (session: Session) => void;
}

interface Errors {
  email?: string;
  password?: string;
  code?: string;
}

const TABS: Array<{ value: AuthMethod; label: string }> = [
  { value: 'password', label: 'Почта и пароль' },
  { value: 'email_code', label: 'Код из письма' },
  { value: 'google', label: 'Внешний аккаунт' },
];

export default function LoginScreen({ onLogin }: Props) {
  const [method, setMethod] = useState<AuthMethod>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  function switchMethod(next: AuthMethod) {
    setMethod(next);
    setErrors({});
  }

  function submitPassword() {
    const next: Errors = {};
    const emailError = validateEmail(email);
    if (emailError) next.email = emailError;
    const passwordError = validatePassword(password);
    if (passwordError) next.password = passwordError;

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    onLogin(createSession({ email, method: 'password' }));
  }

  function sendCode() {
    const next: Errors = {};
    const emailError = validateEmail(email);
    if (emailError) next.email = emailError;

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setCode('');
    setCodeSent(true);
  }

  function submitCode() {
    const next: Errors = {};
    const emailError = validateEmail(email);
    if (emailError) next.email = emailError;
    const codeError = validateCode(code);
    if (codeError) next.code = codeError;

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    onLogin(createSession({ email, method: 'email_code' }));
  }

  function loginWithGoogle() {
    setErrors({});
    onLogin(createSession({ email: GOOGLE_DEMO_EMAIL, method: 'google' }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (method === 'password') {
      submitPassword();
      return;
    }
    if (method === 'email_code') {
      if (codeSent) submitCode();
      else sendCode();
      return;
    }
    loginWithGoogle();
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
            <p className="text-[13px] text-muted-foreground">Локальный журнал экспериментов</p>
          </div>
        </div>

        <div
          role="note"
          className="mt-5 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[12px] leading-snug text-warning"
        >
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Учебный mock-вход. Не используйте настоящие пароли. Это имитация, проверки выполняются
            в браузере, данные не защищены.
          </p>
        </div>

        <div
          role="group"
          aria-label="Способ входа"
          className="mt-4 grid grid-cols-3 gap-1 rounded-md border border-border bg-muted p-[3px]"
        >
          {TABS.map((tab) => {
            const isActive = method === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                aria-pressed={isActive}
                className={cn(
                  'cursor-pointer truncate rounded-sm px-2 py-1.5 text-xs transition-colors',
                  isActive
                    ? 'bg-card font-semibold text-primary'
                    : 'text-muted-foreground hover:bg-card/60',
                )}
                onClick={() => switchMethod(tab.value)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {method === 'password' && (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="text"
                inputMode="email"
                autoComplete="username"
                autoFocus
                value={email}
                placeholder="anna@example.test"
                aria-invalid={Boolean(errors.email)}
                onChange={(event) => {
                  setEmail(event.target.value);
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
                value={password}
                placeholder="любой пароль"
                aria-invalid={Boolean(errors.password)}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
                }}
              />
              {errors.password && <p className="text-xs text-danger">{errors.password}</p>}
            </div>

            <Button type="submit" size="block" className="mt-1">
              Войти
            </Button>

            <p className="text-[11px] leading-snug text-muted-foreground">
              Пароль не проверяется: подойдёт любое непустое значение.
            </p>
          </div>
        )}

        {method === 'email_code' && (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-code-email">Email</Label>
              <Input
                id="login-code-email"
                type="text"
                inputMode="email"
                autoComplete="username"
                autoFocus
                value={email}
                placeholder="anna@example.test"
                aria-invalid={Boolean(errors.email)}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
                }}
              />
              {errors.email && <p className="text-xs text-danger">{errors.email}</p>}
            </div>

            {codeSent ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="login-code">Код из письма</Label>
                  <Input
                    id="login-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={CODE_LENGTH}
                    autoComplete="one-time-code"
                    autoFocus
                    className="tracking-[0.4em] tabular-nums"
                    value={code}
                    placeholder="0000"
                    aria-invalid={Boolean(errors.code)}
                    onChange={(event) => {
                      setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
                      if (errors.code) setErrors((current) => ({ ...current, code: undefined }));
                    }}
                  />
                  {errors.code && <p className="text-xs text-danger">{errors.code}</p>}
                </div>

                <Button type="submit" size="block">
                  Войти
                </Button>

                <p className="text-[11px] leading-snug text-muted-foreground">
                  Письмо не отправляется: подойдёт любой код из {CODE_LENGTH} цифр.
                </p>
              </>
            ) : (
              <>
                <Button type="submit" variant="secondary" size="block">
                  Получить код
                </Button>

                <p className="text-[11px] leading-snug text-muted-foreground">
                  Код придёт на указанный email — в демо-версии отправка имитируется.
                </p>
              </>
            )}
          </div>
        )}

        {method === 'google' && (
          <div className="mt-4 flex flex-col gap-3">
            <p className="text-[13px] text-muted-foreground">Выберите способ входа</p>

            <Button type="submit" size="block">
              Войти через Google
            </Button>

            <p className="text-[11px] leading-snug text-muted-foreground">
              Подтверждение у провайдера имитируется: вход выполнится сразу под {GOOGLE_DEMO_EMAIL}.
            </p>
          </div>
        )}

        <p className="mt-5 text-[11px] leading-snug text-muted-foreground">
          Сессия хранится в этом браузере; журнал остаётся на машине.
        </p>
      </form>
    </div>
  );
}
