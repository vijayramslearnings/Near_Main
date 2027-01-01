import { Tooltip } from 'recharts';
import type { TooltipContentProps } from 'recharts';
import type { OrderStatus } from '../lib/types';

export const CHART_COLORS = ['#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#06b6d4', '#8b5cf6', '#64748b'];

export const STATUS_CHART_COLORS: Record<OrderStatus, string> = {
  placed: '#94a3b8',
  accepted: '#0ea5e9',
  preparing: '#f59e0b',
  ready: '#8b5cf6',
  picked_up: '#06b6d4',
  delivered: '#10b981',
  cancelled: '#f43f5e',
};

export const AXIS_PROPS = {
  tickLine: false,
  axisLine: false,
  tick: { fill: 'var(--chart-axis)', fontSize: 11 },
} as const;

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return String(value);
}

export type ChartTooltipProps = TooltipContentProps<number, string> & {
  valueFormatter?: (value: number, name: string) => string;
};

/** Shared Recharts tooltip styled for light and dark themes. */
export function ChartTooltip({ active, payload, label, valueFormatter }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900/95 dark:shadow-black/40">
      {label !== undefined && label !== null && (
        <p className="mb-1.5 font-semibold text-slate-900 dark:text-slate-100">{String(label)}</p>
      )}
      <ul className="space-y-1">
        {payload.map((entry, index) => {
          const name = String(entry.name ?? '');
          const raw = Array.isArray(entry.value) ? entry.value[0] : entry.value;
          const numeric = Number(raw);
          const display = valueFormatter && Number.isFinite(numeric) ? valueFormatter(numeric, name) : String(raw ?? '—');
          const color =
            (typeof entry.color === 'string' && entry.color) ||
            (entry.payload && typeof entry.payload === 'object' && 'fill' in entry.payload
              ? String((entry.payload as { fill?: unknown }).fill)
              : '#7c3aed');
          return (
            <li key={`${name}-${index}`} className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
              <span>{name}</span>
              <span className="ml-auto pl-3 font-semibold tabular-nums text-slate-900 dark:text-slate-100">{display}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Recharts <Tooltip> pre-wired with the themed tooltip. Recharts injects the tooltip
 * state props into the content element, so this wrapper keeps call sites type-safe.
 */
export function ValueTooltip({
  valueFormatter,
  cursor = 'none',
}: {
  valueFormatter?: (value: number, name: string) => string;
  cursor?: 'none' | 'line' | 'box';
}) {
  const cursorStyle =
    cursor === 'line'
      ? { stroke: 'var(--chart-grid)' }
      : cursor === 'box'
        ? { fill: 'var(--chart-grid)', fillOpacity: 0.35 }
        : false;
  return (
    <Tooltip
      cursor={cursorStyle}
      content={(props) => <ChartTooltip {...(props as ChartTooltipProps)} valueFormatter={valueFormatter} />}
    />
  );
}
