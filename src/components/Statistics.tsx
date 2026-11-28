import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { recentYields, statusDistribution } from '../stats';
import { cn } from '@/lib/utils';
import type { Experiment, Status } from '../types';

const STATUS_COLOR: Record<Status, string> = {
  draft: 'var(--color-muted-foreground)',
  in_progress: 'var(--color-warning)',
  done: 'var(--color-success)',
};

const STATUS_DOT: Record<Status, string> = {
  draft: 'bg-muted-foreground',
  in_progress: 'bg-warning',
  done: 'bg-success',
};

interface TooltipEntry {
  name?: string;
  value?: number | string;
  payload?: { title?: string };
}

interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<TooltipEntry>;
  suffix?: string;
}

function ChartTooltip({ active, payload, label, suffix }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const entry = payload[0];
  const title = entry.payload?.title ?? label ?? entry.name ?? '';
  const value = typeof entry.value === 'number' ? entry.value : String(entry.value ?? '');

  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-foreground">{title}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        {value}
        {suffix ?? ''}
      </p>
    </div>
  );
}

export default function Statistics({ experiments }: { experiments: Experiment[] }) {
  const distribution = statusDistribution(experiments);
  const total = distribution.reduce((sum, item) => sum + item.value, 0);
  const yields = recentYields(experiments);

  return (
    <section className="flex flex-col gap-3" aria-label="Статистика">
      <h2 className="text-[18px] leading-snug font-semibold">Статистика</h2>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="label-caps">Эксперименты по статусам</h3>

          <div className="mt-2 flex flex-col items-center gap-2 sm:flex-row">
            <div className="relative h-[180px] w-full sm:w-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distribution}
                    dataKey="value"
                    nameKey="label"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={2}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {distribution.map((item) => (
                      <Cell key={item.status} fill={STATUS_COLOR[item.status]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={(props) => (
                      <ChartTooltip {...(props as unknown as ChartTooltipProps)} />
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[22px] leading-none font-semibold tabular-nums">{total}</span>
                <span className="mt-0.5 text-[11px] text-muted-foreground">всего</span>
              </div>
            </div>

            <ul className="flex w-full flex-1 flex-col gap-1.5">
              {distribution.map((item) => (
                <li key={item.status} className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="flex items-center gap-2">
                    <span className={cn('size-2 rounded-full', STATUS_DOT[item.status])} />
                    {item.label}
                  </span>
                  <span className="tabular-nums text-muted-foreground">{item.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="label-caps">Выход, % — последние 5 завершённых</h3>

          {yields.length === 0 ? (
            <p className="mt-6 text-center text-[13px] text-muted-foreground">
              Нет завершённых экспериментов с рассчитанным выходом.
            </p>
          ) : (
            <div className="mt-2 h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yields} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-divider)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--color-muted-foreground)', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={46}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={40}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--color-muted)' }}
                    content={(props) => (
                      <ChartTooltip {...(props as unknown as ChartTooltipProps)} suffix="%" />
                    )}
                  />
                  <Bar
                    dataKey="percent"
                    fill="var(--color-primary)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
