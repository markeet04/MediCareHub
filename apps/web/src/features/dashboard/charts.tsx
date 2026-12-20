import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/**
 * Chart primitives with the house style baked in: one hue per chart (single
 * series), 2px lines, rounded bar ends, recessive grid/axes, and a hover tooltip.
 * Colours are CSS tokens so charts follow the theme.
 */
const SERIES = 'var(--color-primary)';
const AXIS = { fontSize: 12, fill: 'var(--color-ink-muted)' };
const GRID = 'var(--color-border)';

/** The subset of Recharts' tooltip props this component reads. */
interface TooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ value?: unknown }>;
  label?: unknown;
  unit: string;
}

function ChartTooltip({ active, payload, label, unit }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-pop">
      <p className="font-medium text-ink">{String(label ?? '')}</p>
      <p className="tabular-nums text-ink-muted">
        {value == null ? 'No data' : `${String(value)} ${unit}`}
      </p>
    </div>
  );
}

interface BarDatum {
  label: string;
  value: number;
}

/** Horizontal ranked bars (categories with long names). */
export function HorizontalBars({ data, unit, threshold, height }: { data: BarDatum[]; unit: string; threshold?: { value: number; label: string }; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height ?? Math.max(160, data.length * 44 + 56)}>
      <BarChart data={data} layout="vertical" margin={{ top: threshold ? 24 : 8, right: 24, bottom: 4, left: 8 }} barCategoryGap={10}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} unit={` ${unit}`} allowDecimals={false} />
        <YAxis type="category" dataKey="label" tick={AXIS} axisLine={false} tickLine={false} width={150} />
        <Tooltip cursor={{ fill: 'var(--color-surface-muted)' }} content={(p) => <ChartTooltip {...p} unit={unit} />} />
        {threshold && (
          <ReferenceLine
            x={threshold.value}
            stroke="var(--color-ink-subtle)"
            strokeDasharray="4 4"
            label={{ value: threshold.label, position: 'top', fill: 'var(--color-ink-muted)', fontSize: 11 }}
          />
        )}
        <Bar dataKey="value" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Vertical columns over a short time axis (weeks / days). */
export function Columns({ data, unit, height = 220 }: { data: BarDatum[]; unit: string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: -12 }} barCategoryGap="25%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip cursor={{ fill: 'var(--color-surface-muted)' }} content={(p) => <ChartTooltip {...p} unit={unit} />} />
        <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Single-series trend line with a crosshair tooltip. */
export function TrendLine({ data, unit, height = 220 }: { data: Array<{ label: string; value: number | null }>; unit: string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip cursor={{ stroke: 'var(--color-border-strong)' }} content={(p) => <ChartTooltip {...p} unit={unit} />} />
        <Line
          type="monotone"
          dataKey="value"
          stroke={SERIES}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 5, stroke: 'var(--color-surface)', strokeWidth: 2 }}
          connectNulls
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
