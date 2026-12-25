'use client';

import { ArrowDownRight, ArrowUpRight, CheckCircle2, Minus } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import {
  METRIC_META,
  formatPrimaryMetric,
  type RankMetric,
  type RankedStudent,
} from '@/lib/rankings-data';
import { cn } from '@/lib/utils';

interface RankPodiumProps {
  topThree: RankedStudent[];
  metric: RankMetric;
  currentRollNumber: string;
  showDelta?: boolean;
  onSelect: (student: RankedStudent) => void;
}

const RANK_STYLE: Record<number, { accentBar: string; numClass: string; badgeClass: string }> = {
  1: {
    accentBar: 'bg-warn',
    numClass: 'text-warn',
    badgeClass: 'border-warn/35 bg-warn/10 text-warn',
  },
  2: {
    accentBar: 'bg-muted/70',
    numClass: 'text-ink',
    badgeClass: 'border-line bg-surface2 text-ink',
  },
  3: {
    accentBar: 'bg-[#b46d3d]',
    numClass: 'text-[#b46d3d] dark:text-[#d69a6c]',
    badgeClass: 'border-[#b46d3d]/30 bg-[#b46d3d]/10 text-[#9c5b2f] dark:text-[#e2aa7e]',
  },
};

function DeltaPill({ delta }: { delta: number }) {
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-good">
        <ArrowUpRight className="h-3 w-3" />
        {delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-bad">
        <ArrowDownRight className="h-3 w-3" />
        {Math.abs(delta)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-[11px] font-medium text-muted">
      <Minus className="h-3 w-3" />
    </span>
  );
}

export function RankPodium({ topThree, metric, currentRollNumber, showDelta = true, onSelect }: RankPodiumProps) {
  if (topThree.length === 0) return null;

  // Classic editorial order on desktop: #2 | #1 | #3
  const ordered =
    topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;

  return (
    <section aria-label="Top ranked students" className="grid gap-3 md:grid-cols-3 md:items-end">
      {ordered.map((student) => {
        const isFirst = student.rank === 1 && topThree.length === 3;
        const style = RANK_STYLE[student.rank] ?? RANK_STYLE[2];
        const isMe = student.rollNumber === currentRollNumber;

        return (
          <button
            key={student.id}
            type="button"
            onClick={() => onSelect(student)}
            className={cn(
              'group relative flex w-full flex-col overflow-hidden rounded-xl border border-line bg-surface p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-muted/60 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:p-5',
              isFirst && 'md:pb-6 md:pt-5',
              isMe && 'border-accent/60'
            )}
          >
            {/* Thin single-color hairline top rule */}
            <span aria-hidden="true" className={cn('absolute inset-x-0 top-0 h-[2px]', style.accentBar)} />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  name={student.name}
                  src={student.avatarUrl}
                  size={isFirst ? 44 : 40}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-[14px] font-bold tracking-tight text-ink group-hover:text-accent transition-colors">
                      {student.name}
                    </h3>
                    {student.isAcademicVerified && (
                      <CheckCircle2
                        aria-label="Verified academic record"
                        className="h-3.5 w-3.5 shrink-0 text-good"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted">
                    <span className="font-semibold text-ink/80">{student.branch}</span>
                    {' · '}
                    <span>{student.yearLabel}</span>
                    {isMe && (
                      <span className="ml-1.5 rounded bg-accentSoft px-1.5 py-0.5 text-[10px] font-bold text-accent dark:bg-accent/20">
                        You
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <span
                  className={cn(
                    'rounded-md border px-2 py-0.5 font-mono text-[11.5px] font-bold tabular-nums',
                    style.badgeClass
                  )}
                >
                  #{student.rank}
                </span>
                {showDelta && <DeltaPill delta={student.delta} />}
              </div>
            </div>

            {/* Hero Metric Number */}
            <div className="mt-5 flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span
                  className={cn(
                    'font-extrabold tracking-tight tabular-nums leading-none',
                    isFirst ? 'text-[30px]' : 'text-[26px]',
                    style.numClass
                  )}
                >
                  {formatPrimaryMetric(student, metric)}
                </span>
                <span className="text-[11.5px] font-medium text-muted">
                  {metric === 'OVERALL' ? '/ 100' : METRIC_META[metric].unitLabel}
                </span>
              </div>

              <span className="font-mono text-[10.5px] text-muted">
                {student.rollNumber.slice(-5)}
              </span>
            </div>

            {/* Proportional Breakdown Strip (Overall) or Contextual Sub-Metrics */}
            {metric === 'OVERALL' ? (
              <div className="mt-3.5 space-y-1.5">
                <div
                  className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface2"
                  aria-hidden="true"
                >
                  <div
                    className="h-full bg-good/85"
                    style={{ width: `${student.breakdown.academic * 0.35}%` }}
                  />
                  <div
                    className="h-full bg-warn/85"
                    style={{ width: `${student.breakdown.leetcode * 0.30}%` }}
                  />
                  <div
                    className="h-full bg-accent/85"
                    style={{ width: `${student.breakdown.github * 0.20}%` }}
                  />
                  <div
                    className="h-full bg-ink/55"
                    style={{ width: `${student.breakdown.codeforces * 0.10}%` }}
                  />
                  <div
                    className="h-full bg-muted/50"
                    style={{ width: `${student.breakdown.followers * 0.05}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted tabular-nums">
                  <span>CGPA {student.verifiedCgpa.toFixed(2)}</span>
                  <span>LC {student.leetcodeSolved}</span>
                  <span>GH {student.githubContributions}</span>
                </div>
              </div>
            ) : (
              <div className="mt-3.5 flex items-center justify-between border-t border-line/70 pt-2.5 text-[11.5px] text-muted tabular-nums">
                <span>
                  {metric === 'ACADEMIC'
                    ? `Backlogs: ${student.activeBacklogs}`
                    : metric === 'LEETCODE'
                      ? `Rating: ${student.leetcodeRating || '—'}`
                      : metric === 'GITHUB'
                        ? `${student.githubPrs} PRs · ${student.githubRepos} repos`
                        : `Peak: ${student.codeforcesMaxRating || '—'}`}
                </span>
                <span className="font-semibold text-ink/80">
                  Overall {student.overallScore.toFixed(1)}
                </span>
              </div>
            )}
          </button>
        );
      })}
    </section>
  );
}
