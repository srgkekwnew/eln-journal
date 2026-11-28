import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, UserCheck, UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { validateEmail } from '../auth';
import { shareExperiment } from '../storage';
import type { ShareRole } from '../types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** У несохранённой записи ещё нет id — приглашать некого. */
  experimentId: string;
}

/**
 * Диалог «Поделиться»: приглашает зарегистрированного пользователя по email.
 * Анимация появления/закрытия общая — её задаёт ui/dialog.tsx.
 */
export default function ShareDialog({ open, onOpenChange, experimentId }: Props) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ShareRole>('editor');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Каждое открытие начинается с чистого поля и без старых сообщений.
  useEffect(() => {
    if (!open) return;
    setEmail('');
    setRole('editor');
    setError(null);
    setSuccess(null);
    setSubmitting(false);
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const validationError = validateEmail(email);
    if (validationError) {
      setError(validationError);
      setSuccess(null);
      return;
    }

    if (!experimentId) {
      setError('Сначала сохраните запись, затем приглашайте коллег');
      setSuccess(null);
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    const result = await shareExperiment(experimentId, email, role);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    setSuccess(result.success);
    setEmail('');
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary"
              aria-hidden="true"
            >
              <Users className="size-4" />
            </span>
            <span>Поделиться экспериментом</span>
          </DialogTitle>
          <DialogDescription>
            Укажите email коллеги, который уже зарегистрирован в LabProb, и выберите
            уровень доступа: редактирование или только просмотр.
          </DialogDescription>
        </DialogHeader>

        <form className="mt-4 flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="share-email">Email коллеги</Label>
            <Input
              id="share-email"
              type="email"
              className="w-full"
              value={email}
              placeholder="anna@example.test"
              autoComplete="email"
              disabled={submitting}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'share-error' : undefined}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="share-role">Уровень доступа</Label>
            <Select
              value={role}
              onValueChange={(value) => {
                setRole(value as ShareRole);
                setError(null);
              }}
              disabled={submitting}
            >
              <SelectTrigger id="share-role" className="w-full" aria-label="Уровень доступа коллеги">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="min-w-[var(--radix-select-trigger-width)]">
                <SelectItem value="editor">Редактирование</SelectItem>
                <SelectItem value="viewer">Только просмотр</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <p className="text-xs text-muted-foreground">
            Письмо не отправляется: у коллеги должен быть аккаунт в LabProb. Повторное
            приглашение с другим уровнем изменит доступ.
          </p>

          {error && (
            <div
              id="share-error"
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13px] leading-snug text-danger"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p className="min-w-0">{error}</p>
            </div>
          )}

          {success && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-success/30 bg-success-soft px-3.5 py-2.5 text-[13px] leading-snug text-success"
            >
              <UserCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p className="min-w-0">{success}</p>
            </div>
          )}

          <DialogFooter className="mt-0">
            <DialogClose asChild>
              <Button
                type="button"
                variant="secondary"
                className="flex-1 sm:flex-none"
                disabled={submitting}
              >
                Отмена
              </Button>
            </DialogClose>
            <Button type="submit" className="flex-1 sm:flex-none" disabled={submitting}>
              <UserPlus />
              {submitting ? 'Приглашаю…' : 'Пригласить'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
