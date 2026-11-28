import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDate, truncate } from '@/format';
import { cn } from '@/lib/utils';
import type { Experiment, StatusFilter } from '@/types';
import SharedBadge from './SharedBadge';
import StatusBadge from './StatusBadge';

interface Props {
  experiments: Experiment[];
  totalCount: number;
  selectedId: string | null;
  query: string;
  statusFilter: StatusFilter;
  onQueryChange: (value: string) => void;
  onStatusFilterChange: (value: StatusFilter) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
}

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'draft', label: 'Черновики' },
  { value: 'in_progress', label: 'В работе' },
  { value: 'done', label: 'Завершённые' },
];

export default function ExperimentList({
  experiments,
  totalCount,
  selectedId,
  query,
  statusFilter,
  onQueryChange,
  onStatusFilterChange,
  onSelect,
  onCreate,
}: Props) {
  return (
    <aside
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-5 md:sticky md:top-6 md:max-h-[calc(100vh-7rem)]"
      aria-label="Список экспериментов"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Эксперименты</h2>
        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold tabular-nums text-primary">
          {totalCount}
        </span>
      </div>

      <Button type="button" size="block" onClick={onCreate}>
        <Plus />
        Новый опыт
      </Button>

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="experiment-search">Поиск</Label>
          <Input
            id="experiment-search"
            type="search"
            placeholder="Название, ход эксперимента, формула…"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </div>

        <div
          role="group"
          aria-label="Фильтр по статусу"
          className="grid grid-cols-2 gap-1 rounded-md border border-border bg-muted p-[3px]"
        >
          {FILTERS.map((filter) => {
            const isActive = statusFilter === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                aria-pressed={isActive}
                className={cn(
                  'cursor-pointer truncate rounded-sm px-2 py-1.5 text-xs transition-colors',
                  isActive
                    ? 'bg-card font-semibold text-primary'
                    : 'text-muted-foreground hover:bg-card/60',
                )}
                onClick={() => onStatusFilterChange(filter.value)}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2 overflow-y-auto pr-0.5">
        {experiments.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted-foreground">
            {totalCount === 0
              ? 'Записей пока нет — создайте первый опыт.'
              : 'Под выбранные условия ничего не подходит.'}
          </p>
        ) : (
          experiments.map((experiment) => {
            const preview = truncate(experiment.conclusion || experiment.observations, 80);
            const isSelected = experiment.id === selectedId;
            return (
              <button
                key={experiment.id}
                type="button"
                aria-current={isSelected}
                className={cn(
                  'flex w-full cursor-pointer flex-col gap-1 rounded-md border p-3 text-left transition-colors',
                  isSelected
                    ? 'border-primary bg-primary-soft'
                    : 'border-border bg-card hover:border-border-strong hover:bg-muted',
                )}
                onClick={() => onSelect(experiment.id)}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold break-words">
                    {experiment.title.trim() || 'Без названия'}
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                    {experiment.isShared && <SharedBadge experiment={experiment} />}
                    <StatusBadge status={experiment.status} />
                  </span>
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {formatDate(experiment.date)} · реагентов: {experiment.reagents.length}
                </span>
                {preview && (
                  <span className="text-xs break-words text-muted-foreground">{preview}</span>
                )}
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
