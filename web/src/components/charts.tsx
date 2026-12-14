'use client';

/*
 * Gráficas del sistema (recharts). Reglas de diseño:
 *  - Una sola serie por gráfica, en el amarillo de la marca (contraste 11.2:1 sobre la tarjeta).
 *    Las comparaciones se muestran como gráficas pequeñas separadas, nunca con doble eje.
 *  - Marcas delgadas: barras ≤ 24 px con extremo redondeado de 4 px, líneas de 2 px,
 *    puntos de radio 4 con anillo de 2 px del color de la superficie, área al 10 %.
 *  - Rejilla y ejes discretos; el texto usa los tokens de texto (nunca el color de la serie).
 *  - Tooltip al pasar el cursor y, en cada tarjeta, la opción "Ver tabla".
 *  - Etiqueta directa solo en el último punto (líneas) o en el máximo (columnas).
 */

import { BarChart3, Table2 } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtCompact } from '@/lib/format';
import { cn } from './ui';

export const chartTheme = {
  surface: '#0f1626',
  series: '#ffc21a',
  wash: 'rgba(255, 194, 26, 0.10)',
  grid: '#1f2a40',
  axis: '#2b3854',
  text: '#94a3b8',
  textStrong: '#eef2f8',
};

type Row = Record<string, string | number | null | undefined>;
type Formatter = (v: number) => string;

const defaultFormat: Formatter = (v) => v.toLocaleString('es-MX', { maximumFractionDigits: 1 });

// ---------------------------------------------------------------- Tarjeta con vista de tabla
export interface ChartTable {
  head: [string, string];
  rows: [string, string][];
}

export function ChartCard({
  title,
  subtitle,
  action,
  table,
  children,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  table?: ChartTable;
  children: ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className={cn('card flex flex-col', className)}>
      <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          {table && (
            <button
              type="button"
              onClick={() => setShowTable((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:bg-white/5 hover:text-slate-100"
              aria-pressed={showTable}
            >
              {showTable ? <BarChart3 className="h-3.5 w-3.5" aria-hidden /> : <Table2 className="h-3.5 w-3.5" aria-hidden />}
              {showTable ? 'Ver gráfica' : 'Ver tabla'}
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 px-2 pb-3 pt-2 sm:px-3">
        {showTable && table ? (
          <div className="max-h-72 overflow-y-auto px-2">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{table.head[0]}</th>
                  <th className="text-right">{table.head[1]}</th>
                </tr>
              </thead>
              <tbody>
                {table.rows.map(([a, b], i) => (
                  <tr key={`${a}-${i}`}>
                    <td>{a}</td>
                    <td className="num text-right">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

/** Construye la vista de tabla a partir de los mismos datos de la gráfica. */
export function toTable(data: Row[], labelKey: string, dataKey: string, head: [string, string], format: Formatter = defaultFormat): ChartTable {
  return {
    head,
    rows: data.map((d) => {
      const v = d[dataKey];
      return [String(d[labelKey] ?? ''), typeof v === 'number' ? format(v) : '—'];
    }),
  };
}

// ---------------------------------------------------------------- Tooltip
function TooltipBox({ label, value, unitLabel }: { label: ReactNode; value: string; unitLabel?: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-ink-800 px-3 py-2 shadow-card">
      <p className="text-[11px] text-slate-400">{label}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-slate-50">
        <span className="inline-block h-2 w-2 rounded-full" style={{ background: chartTheme.series }} aria-hidden />
        {value}
        {unitLabel && <span className="text-xs font-normal text-slate-400">{unitLabel}</span>}
      </p>
    </div>
  );
}

interface TooltipRenderProps {
  active?: boolean;
  label?: string | number;
  payload?: { value?: number | string | (number | string)[] | null }[];
}

function renderTooltip(format: Formatter, unitLabel?: string) {
  function TooltipContent({ active, payload, label }: TooltipRenderProps) {
    if (!active || !payload || payload.length === 0) return null;
    const raw = payload[0]?.value;
    const v = Array.isArray(raw) ? Number(raw[1]) : typeof raw === 'number' ? raw : raw == null ? null : Number(raw);
    if (v === null || Number.isNaN(v)) return null;
    return <TooltipBox label={label} value={format(v)} unitLabel={unitLabel} />;
  }
  return TooltipContent;
}

const axisTick = { fill: chartTheme.text, fontSize: 11 };

// ---------------------------------------------------------------- Línea / área (tendencias)
interface DotRenderProps {
  cx?: number;
  cy?: number;
  index?: number;
}

export function TrendChart({
  data,
  dataKey = 'value',
  labelKey = 'label',
  height = 220,
  format = defaultFormat,
  unitLabel,
  dots = true,
  zeroBased = false,
  endLabel = true,
  ariaLabel,
}: {
  data: Row[];
  dataKey?: string;
  labelKey?: string;
  height?: number;
  format?: Formatter;
  unitLabel?: string;
  dots?: boolean;
  zeroBased?: boolean;
  endLabel?: boolean;
  ariaLabel?: string;
}) {
  // Último índice con valor: ahí va la única etiqueta directa.
  let lastIndex = -1;
  data.forEach((d, i) => {
    if (typeof d[dataKey] === 'number') lastIndex = i;
  });
  const lastValue = lastIndex >= 0 ? (data[lastIndex][dataKey] as number) : null;

  const renderDot = (p: DotRenderProps): ReactElement<SVGElement> => {
    const key = `dot-${p.index ?? 0}`;
    if (p.cx === undefined || p.cy === undefined || Number.isNaN(p.cy)) return <g key={key} />;
    const isLast = p.index === lastIndex;
    if (!dots && !isLast) return <g key={key} />;
    return (
      <g key={key}>
        <circle cx={p.cx} cy={p.cy} r={4} fill={chartTheme.series} stroke={chartTheme.surface} strokeWidth={2} />
        {isLast && endLabel && lastValue !== null && (
          <text x={p.cx} y={p.cy - 12} textAnchor="end" fill={chartTheme.textStrong} fontSize={12} fontWeight={600}>
            {format(lastValue)}
          </text>
        )}
      </g>
    );
  };

  return (
    <div role="img" aria-label={ariaLabel} style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 22, right: 12, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="vcf-wash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={chartTheme.series} stopOpacity={0.16} />
              <stop offset="100%" stopColor={chartTheme.series} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={chartTheme.grid} />
          <XAxis dataKey={labelKey} tick={axisTick} axisLine={{ stroke: chartTheme.axis }} tickLine={false} minTickGap={16} />
          <YAxis
            width={44}
            tick={axisTick}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => fmtCompact(v)}
            domain={zeroBased ? [0, 'auto'] : ['auto', 'auto']}
            allowDecimals
          />
          <Tooltip content={renderTooltip(format, unitLabel)} cursor={{ stroke: chartTheme.axis, strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={chartTheme.series}
            strokeWidth={2}
            fill="url(#vcf-wash)"
            connectNulls
            dot={renderDot}
            activeDot={{ r: 5, fill: chartTheme.series, stroke: chartTheme.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------- Columnas (conteos por periodo)
interface LabelRenderProps {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  index?: number;
}

export function ColumnChart({
  data,
  dataKey = 'value',
  labelKey = 'label',
  height = 220,
  format = defaultFormat,
  unitLabel,
  labelMax = true,
  ariaLabel,
}: {
  data: Row[];
  dataKey?: string;
  labelKey?: string;
  height?: number;
  format?: Formatter;
  unitLabel?: string;
  labelMax?: boolean;
  ariaLabel?: string;
}) {
  let maxIndex = -1;
  let maxValue = -Infinity;
  data.forEach((d, i) => {
    const v = d[dataKey];
    if (typeof v === 'number' && v > maxValue) {
      maxValue = v;
      maxIndex = i;
    }
  });

  const renderMaxLabel = (p: LabelRenderProps): ReactNode => {
    if (!labelMax || p.index !== maxIndex || maxValue <= 0) return null;
    const x = Number(p.x) + Number(p.width) / 2;
    const y = Number(p.y) - 6;
    return (
      <text x={x} y={y} textAnchor="middle" fill={chartTheme.textStrong} fontSize={11} fontWeight={600}>
        {format(maxValue)}
      </text>
    );
  };

  return (
    <div role="img" aria-label={ariaLabel} style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={chartTheme.grid} />
          <XAxis dataKey={labelKey} tick={axisTick} axisLine={{ stroke: chartTheme.axis }} tickLine={false} minTickGap={8} interval="preserveStartEnd" />
          <YAxis width={40} tick={axisTick} axisLine={false} tickLine={false} tickFormatter={(v: number) => fmtCompact(v)} allowDecimals={false} />
          <Tooltip content={renderTooltip(format, unitLabel)} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Bar dataKey={dataKey} fill={chartTheme.series} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
            <LabelList dataKey={dataKey} content={renderMaxLabel} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------------------------------------------------------------- Barras horizontales (ranking / distribución)
export function BarList({
  items,
  format = defaultFormat,
  emptyText = 'Sin datos',
}: {
  items: { label: string; value: number; hint?: string }[];
  format?: Formatter;
  emptyText?: string;
}) {
  if (items.length === 0) return <p className="px-2 py-6 text-center text-xs text-slate-500">{emptyText}</p>;
  const max = Math.max(...items.map((i) => i.value), 0);
  return (
    <ul className="space-y-3 px-2 py-1">
      {items.map((item) => {
        const pct = max > 0 ? Math.max(2, (item.value / max) * 100) : 0;
        return (
          <li key={item.label} title={`${item.label}: ${format(item.value)}${item.hint ? ` · ${item.hint}` : ''}`}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate text-slate-300">{item.label}</span>
              <span className="num shrink-0 font-semibold text-slate-100">
                {format(item.value)}
                {item.hint && <span className="ml-1 font-normal text-slate-500">{item.hint}</span>}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-r bg-white/[0.03]">
              <div className="h-full rounded-r-[4px]" style={{ width: `${pct}%`, background: chartTheme.series }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- Mini tendencia (gráficas pequeñas múltiples)
export function MiniTrend({
  title,
  data,
  dataKey,
  labelKey = 'label',
  format = defaultFormat,
  unit,
  current,
  change,
  lowerIsBetter = false,
}: {
  title: string;
  data: Row[];
  dataKey: string;
  labelKey?: string;
  format?: Formatter;
  unit?: string;
  current?: number | null;
  change?: number | null;
  lowerIsBetter?: boolean;
}) {
  const hasData = data.some((d) => typeof d[dataKey] === 'number');
  const good = change === null || change === undefined || change === 0 ? null : change < 0 === lowerIsBetter;
  return (
    <div className="rounded-xl border border-white/[0.06] bg-ink-900/60 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">{title}</span>
        {change !== null && change !== undefined && (
          <span className={cn('text-[11px] font-medium', good === null ? 'text-slate-400' : good ? 'text-status-goodText' : 'text-red-300')}>
            {change > 0 ? '▲ +' : change < 0 ? '▼ −' : ''}
            {Math.abs(change).toLocaleString('es-MX', { maximumFractionDigits: 1 })}
            {unit ? ` ${unit}` : ''}
          </span>
        )}
      </div>
      <p className="mt-1 text-xl font-semibold text-white">
        {current !== null && current !== undefined ? format(current) : '—'}
        {unit && current !== null && current !== undefined && <span className="ml-1 text-xs font-normal text-slate-400">{unit}</span>}
      </p>
      {hasData ? (
        <TrendChart data={data} dataKey={dataKey} labelKey={labelKey} height={120} format={format} unitLabel={unit} endLabel={false} ariaLabel={title} />
      ) : (
        <p className="py-8 text-center text-xs text-slate-500">Sin registros</p>
      )}
    </div>
  );
}
