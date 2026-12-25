'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import {
  ChevronDown,
  Code2,
  GraduationCap,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { GithubIcon } from '@/components/BrandIcons';
import {
  BATCH_YEARS,
  DEPARTMENTS,
  METRIC_META,
  type DepartmentCode,
  type RankMetric,
} from '@/lib/rankings-data';
import { cn } from '@/lib/utils';

interface SelectMenuProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

function SelectMenu({ label, value, options, onChange }: SelectMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative min-w-[170px] flex-1 sm:flex-none">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-3 text-[12.5px] font-medium transition-colors',
          value !== 'ALL'
            ? 'border-accent/50 bg-accentSoft/40 text-ink dark:bg-accent/15'
            : 'border-line bg-surface text-ink hover:border-muted/60'
        )}
      >
        <span className="truncate">{selected?.label ?? value}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn('h-3.5 w-3.5 shrink-0 text-muted transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={label}
          className="absolute left-0 top-[calc(100%+6px)] z-40 w-60 rounded-xl border border-line bg-surface p-1 shadow-pop"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[12.5px] transition-colors',
                  active
                    ? 'bg-surface2 font-semibold text-ink'
                    : 'font-medium text-muted hover:bg-surface2/60 hover:text-ink'
                )}
              >
                <span className="truncate">{opt.label}</span>
                {active && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const METRIC_ICONS: Record<RankMetric, ComponentType<{ className?: string }>> = {
  OVERALL: Sparkles,
  ACADEMIC: GraduationCap,
  LEETCODE: Code2,
  GITHUB: GithubIcon,
  CODING: Terminal,
};

const METRIC_ORDER: RankMetric[] = ['OVERALL', 'ACADEMIC', 'LEETCODE', 'GITHUB', 'CODING'];

interface RankFilterBarProps {
  metric: RankMetric;
  onMetricChange: (m: RankMetric) => void;
  department: 'ALL' | DepartmentCode;
  onDepartmentChange: (d: 'ALL' | DepartmentCode) => void;
  batch: string;
  onBatchChange: (b: string) => void;
  search: string;
  onSearchChange: (q: string) => void;
  myBranch: string;
  resultCount: number;
  totalCount: number;
  onReset: () => void;
}

export function RankFilterBar({
  metric,
  onMetricChange,
  department,
  onDepartmentChange,
  batch,
  onBatchChange,
  search,
  onSearchChange,
  myBranch,
  resultCount,
  totalCount,
  onReset,
}: RankFilterBarProps) {
  const hasFilters = department !== 'ALL' || batch !== 'ALL' || search.trim() !== '';
  const isMyDeptActive = department === myBranch;

  return (
    <section aria-label="Ranking filters" className="space-y-4">
      {/* Primary Metric Underline Tabs */}
      <div className="flex flex-col gap-3 border-b border-line sm:flex-row sm:items-end sm:justify-between">
        <div
          role="tablist"
          aria-label="Ranking category"
          className="-mb-px flex items-center gap-1 overflow-x-auto"
        >
          {METRIC_ORDER.map((id) => {
            const Icon = METRIC_ICONS[id];
            const active = metric === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onMetricChange(id)}
                className={cn(
                  'relative inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] transition-colors whitespace-nowrap',
                  active
                    ? 'border-accent font-bold text-ink'
                    : 'border-transparent font-medium text-muted hover:border-line hover:text-ink'
                )}
              >
                <Icon className={cn('h-3.5 w-3.5', active ? 'text-accent' : 'text-muted')} />
                <span>{METRIC_META[id].label}</span>
              </button>
            );
          })}
        </div>

        <p className="hidden pb-2.5 text-[12px] text-muted lg:block">
          Showing <span className="font-semibold tabular-nums text-ink">{resultCount}</span> of{' '}
          <span className="tabular-nums">{totalCount}</span> students
        </p>
      </div>

      {/* Secondary Search & Filter Controls */}
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-xs lg:max-w-sm">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name, roll no, or handle..."
            className="h-9 w-full rounded-lg border border-line bg-surface pl-9 pr-8 text-[12.5px] text-ink outline-none transition placeholder:text-muted/80 focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SelectMenu
            label="Department"
            value={department}
            options={DEPARTMENTS.map((d) => ({ value: d.value, label: d.label }))}
            onChange={(v) => onDepartmentChange(v as 'ALL' | DepartmentCode)}
          />

          <SelectMenu
            label="Year / Batch"
            value={batch}
            options={BATCH_YEARS}
            onChange={onBatchChange}
          />

          {DEPARTMENTS.some((d) => d.value === myBranch) && (
            <button
              type="button"
              aria-pressed={isMyDeptActive}
              onClick={() =>
                onDepartmentChange(isMyDeptActive ? 'ALL' : (myBranch as DepartmentCode))
              }
              className={cn(
                'h-9 rounded-lg border px-3 text-[12.5px] font-semibold transition-colors whitespace-nowrap',
                isMyDeptActive
                  ? 'border-accent bg-accent text-accentInk'
                  : 'border-line bg-surface text-muted hover:border-muted/60 hover:text-ink'
              )}
            >
              My Dept ({myBranch})
            </button>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-transparent px-2.5 text-[12px] font-semibold text-muted transition-colors hover:bg-surface2 hover:text-ink"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
