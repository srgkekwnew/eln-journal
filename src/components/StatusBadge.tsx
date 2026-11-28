import { Badge } from '@/components/ui/badge';
import type { Status } from '@/types';

export const STATUS_LABELS: Record<Status, string> = {
  draft: 'Черновик',
  in_progress: 'В работе',
  done: 'Завершён',
};

export const STATUS_OPTIONS: Array<{ value: Status; label: string }> = [
  { value: 'draft', label: STATUS_LABELS.draft },
  { value: 'in_progress', label: STATUS_LABELS.in_progress },
  { value: 'done', label: STATUS_LABELS.done },
];

const VARIANTS = {
  draft: 'muted',
  in_progress: 'warning',
  done: 'success',
} as const;

export default function StatusBadge({ status }: { status: Status }) {
  return <Badge variant={VARIANTS[status]}>{STATUS_LABELS[status]}</Badge>;
}
