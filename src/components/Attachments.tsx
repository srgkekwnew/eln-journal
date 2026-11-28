import { useRef, useState, type ChangeEvent } from 'react';
import { Download, Paperclip, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { newId } from '../factory';
import { formatDateTime } from '../format';
import {
  downloadAttachment,
  formatBytes,
  MAX_ATTACHMENT_BYTES,
} from '../files';
import type { AttachmentMeta } from '../types';

interface Props {
  attachments: AttachmentMeta[];
  onAdd: (meta: AttachmentMeta, blob: Blob) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  /** У несохранённой записи прикреплять файлы нельзя: нет experiment_id. */
  disabled?: boolean;
  /** Viewer: файлы можно только скачивать. */
  readOnly?: boolean;
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function Attachments({
  attachments,
  onAdd,
  onRemove,
  disabled = false,
  readOnly = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = disabled || readOnly;

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || locked) return;

    setError(null);
    setBusy(true);

    for (const file of Array.from(files)) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(`Файл «${file.name}» больше 25 МБ — выберите файл меньше.`);
        continue;
      }

      const meta: AttachmentMeta = {
        id: newId(),
        name: file.name,
        mime: file.type || 'application/octet-stream',
        size: file.size,
        addedAt: new Date().toISOString(),
      };

      try {
        await onAdd(meta, file);
      } catch (uploadError) {
        setError(errorText(uploadError, 'Не удалось загрузить файл в Supabase.'));
      }
    }

    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    void handleFiles(event.target.files);
  }

  async function handleDownload(attachment: AttachmentMeta) {
    setError(null);
    try {
      const blob = await downloadAttachment(attachment);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(errorText(downloadError, 'Не удалось скачать файл.'));
    }
  }

  async function handleRemove(attachment: AttachmentMeta) {
    const confirmed = window.confirm(`Удалить файл «${attachment.name}»?`);
    if (!confirmed) return;

    setError(null);
    try {
      await onRemove(attachment.id);
    } catch (removeError) {
      setError(errorText(removeError, 'Не удалось удалить файл.'));
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-3">
        {!readOnly && (
          <Button
            type="button"
            variant="dashed"
            size="sm"
            disabled={busy || disabled}
            onClick={() => inputRef.current?.click()}
          >
            <Paperclip />
            {busy ? 'Загружаю…' : 'Прикрепить файл'}
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          {readOnly
            ? 'Режим просмотра: файлы можно только скачать.'
            : disabled
              ? 'Сначала сохраните запись — потом можно прикреплять файлы.'
              : 'До 25 МБ на файл'}
        </span>
        {!readOnly && (
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleChange}
            aria-label="Выбрать файлы для вложения"
          />
        )}
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      {attachments.length === 0 ? (
        <p className="rounded-md border border-dashed border-border-strong px-4 py-6 text-center text-[13px] text-muted-foreground">
          {readOnly
            ? 'Вложений нет.'
            : 'Вложений пока нет — прикрепите спектры, изображения или протоколы.'}
        </p>
      ) : (
        <ul className="divide-y divide-divider overflow-hidden rounded-md border border-border">
          {attachments.map((attachment) => (
            <li key={attachment.id} className="flex items-center gap-3 px-3 py-2">
              <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{attachment.name}</p>
                <p className="text-[11px] tabular-nums text-muted-foreground">
                  {formatBytes(attachment.size)} · {formatDateTime(attachment.addedAt)}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Скачать файл"
                aria-label={`Скачать ${attachment.name}`}
                onClick={() => void handleDownload(attachment)}
              >
                <Download />
              </Button>
              {!readOnly && (
                <Button
                  type="button"
                  variant="danger"
                  size="icon-sm"
                  title="Удалить файл"
                  aria-label={`Удалить ${attachment.name}`}
                  onClick={() => void handleRemove(attachment)}
                >
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
