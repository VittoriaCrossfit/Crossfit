'use client';

import { ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '@/lib/api';
import { levelLabel } from '@/lib/labels';
import type { AthleteListItem } from '@/lib/types';
import { Avatar, cn } from './ui';

/** Selector de atleta con búsqueda (solo personal del box). */
export function AthletePicker({
  value,
  onChange,
  placeholder = 'Selecciona un atleta',
  mine = false,
  className,
  allowClear = false,
}: {
  value: string | null | undefined;
  onChange: (id: string | null, athlete?: AthleteListItem) => void;
  placeholder?: string;
  mine?: boolean;
  className?: string;
  allowClear?: boolean;
}) {
  const { data, isLoading } = useApi<AthleteListItem[]>(`/api/athletes${mine ? '?mine=true' : ''}`);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => data?.find((a) => a.id === value), [data, value]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data ?? [];
    return (q ? list.filter((a) => a.fullName.toLowerCase().includes(q) || a.email.toLowerCase().includes(q)) : list).slice(0, 60);
  }, [data, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    inputRef.current?.focus();
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div className={cn('relative', className)} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="input flex items-center gap-2 text-left"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {selected ? (
          <>
            <Avatar name={selected.fullName} url={selected.avatarUrl} size={22} />
            <span className="flex-1 truncate">{selected.fullName}</span>
          </>
        ) : (
          <span className="flex-1 truncate text-slate-500">{isLoading ? 'Cargando atletas…' : placeholder}</span>
        )}
        {allowClear && selected ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="Quitar selección"
            onClick={(e) => {
              e.stopPropagation();
              onChange(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onChange(null);
            }}
            className="rounded p-0.5 text-slate-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </span>
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden />
        )}
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[260px] overflow-hidden rounded-xl border border-white/10 bg-ink-800 shadow-card">
          <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2">
            <Search className="h-4 w-4 text-slate-500" aria-hidden />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o correo"
              className="w-full bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-500"
            />
          </div>
          <ul role="listbox" className="max-h-72 overflow-y-auto py-1">
            {filtered.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-500">Sin resultados</li>}
            {filtered.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={a.id === value}
                  onClick={() => {
                    onChange(a.id, a);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={cn('flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-white/[0.04]', a.id === value && 'bg-brand/10')}
                >
                  <Avatar name={a.fullName} url={a.avatarUrl} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-100">{a.fullName}</span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {levelLabel[a.level]} {a.coachName ? `· ${a.coachName}` : ''}
                    </span>
                  </span>
                  {!a.isActive && <span className="text-[10px] text-slate-500">inactivo</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
