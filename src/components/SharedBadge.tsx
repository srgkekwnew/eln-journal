import { Badge } from '@/components/ui/badge';
import { sharedBadgeLabel } from '../permissions';
import type { Experiment } from '../types';

interface Props {
  experiment: Experiment;
}

/**
 * Бейдж совместной записи: «Shared: View» для viewer и «Shared: Edit» для
 * editor. У собственной записи бейджа нет.
 */
export default function SharedBadge({ experiment }: Props) {
  const label = sharedBadgeLabel(experiment);
  if (!label) return null;

  return (
    <Badge
      variant="primary"
      title={
        label === 'Shared: View'
          ? 'Запись коллеги: только просмотр'
          : 'Запись коллеги: можно редактировать'
      }
    >
      {label}
    </Badge>
  );
}
