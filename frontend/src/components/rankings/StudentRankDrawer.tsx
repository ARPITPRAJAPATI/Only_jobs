'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Minus,
  X,
} from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { GithubIcon } from '@/components/BrandIcons';
import {
  OVERALL_WEIGHTS,
  type RankedStudent,
} from '@/lib/rankings-data';
import { cn } from '@/lib/utils';

interface StudentRankDrawerProps {
  student: RankedStudent | null;
  isCurrentUser: boolean;
  showDelta?: boolean;
  onClose: () => void;
}

export function StudentRankDrawer({ student, isCurrentUser, showDelta = true, onClose }: StudentRankDrawerProps) {
  useEffect(() => {
    if (!student) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [student, onClose]);

  if (!student) return null;

  const totalLc = Math.max(1, student.leetcodeEasy + student.leetcodeMedium + student.leetcodeHard);

  const contributions = [
    {
      label: 'Verified Academics',
      weight: '35%',
      raw: `${student.verifiedCgpa.toFixed(2)} CGPA`,
      normalized: student.breakdown.academic,
      weightedPts: (student.breakdown.academic * OVERALL_WEIGHTS.academic).toFixed(1),
      barClass: 'bg-good',
    },
    {
      label: 'LeetCode',
      weight: '30%',
      raw: `${student.leetcodeSolved} solved`,
      normalized: student.breakdown.leetcode,
      weightedPts: (student.breakdown.leetcode * OVERALL_WEIGHTS.leetcode).toFixed(1),
      barClass: 'bg-warn',
    },
    {
      label: 'GitHub (1-Year)',
      weight: '20%',
      raw: `${student.githubContributions.toLocaleString('en-IN')} contribs`,
      normalized: student.breakdown.github,
      weightedPts: (student.breakdown.github * OVERALL_WEIGHTS.github).toFixed(1),
      barClass: 'bg-accent',
    },
    {
      label: 'Codeforces',
      weight: '10%',
      raw: student.codeforcesRating > 0 ? `${student.codeforcesRating} rating` : 'Unrated',
      normalized: student.breakdown.codeforces,
      weightedPts: (student.breakdown.codeforces * OVERALL_WEIGHTS.codeforces).toFixed(1),
      barClass: 'bg-ink/75',
    },
    {
      label: 'Followers (Capped)',
      weight: '5%',
      raw: `${student.followersCount} followers`,
      normalized: student.breakdown.followers,
      weightedPts: (student.breakdown.followers * OVERALL_WEIGHTS.followers).toFixed(1),
      barClass: 'bg-muted',
    },
  ];

  const syncedTime = new Date(student.lastSyncedAt).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rank-drawer-title"
    >
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[1px] animate-fade-in"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-pop animate-fade-in">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={student.name} src={student.avatarUrl} size={48} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 id="rank-drawer-title" className="truncate text-[16px] font-bold tracking-tight text-ink">
                  {student.name}
                </h2>
                {student.isAcademicVerified && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-good" />
                )}
              </div>
              <p className="mt-0.5 text-[12px] text-muted">
                {student.branch} · {student.yearLabel} ·{' '}
                <span className="font-mono">{student.rollNumber}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close breakdown"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-transparent text-muted transition-colors hover:border-line hover:bg-surface2 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Headline Standing */}
          <div
            className={cn(
              'grid divide-x divide-line rounded-xl border border-line bg-surface2/50',
              showDelta ? 'grid-cols-3' : 'grid-cols-2'
            )}
          >
            <div className="px-3 py-3 text-center">
              <div className="text-[11px] font-medium text-muted">
                {showDelta ? 'Current Rank' : 'Cohort Rank'}
              </div>
              <div className="mt-1 flex items-center justify-center gap-1 font-mono text-xl font-extrabold tabular-nums text-ink">
                #{student.rank}
              </div>
            </div>
            <div className="px-3 py-3 text-center">
              <div className="text-[11px] font-medium text-muted">Overall Score</div>
              <div className="mt-1 text-xl font-extrabold tabular-nums text-accent">
                {student.overallScore.toFixed(1)}
              </div>
            </div>
            {showDelta && (
              <div className="px-3 py-3 text-center">
                <div className="text-[11px] font-medium text-muted">vs Yesterday</div>
                <div
                  className={cn(
                    'mt-1 inline-flex items-center justify-center gap-0.5 text-xl font-extrabold tabular-nums',
                    student.delta > 0
                      ? 'text-good'
                      : student.delta < 0
                        ? 'text-bad'
                        : 'text-muted'
                  )}
                >
                  {student.delta > 0 ? (
                    <>
                      <ArrowUpRight className="h-4 w-4" />
                      {student.delta}
                    </>
                  ) : student.delta < 0 ? (
                    <>
                      <ArrowDownRight className="h-4 w-4" />
                      {Math.abs(student.delta)}
                    </>
                  ) : (
                    <Minus className="h-4 w-4" />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Score Contribution Breakdown */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[12.5px] font-bold tracking-tight text-ink">
                Score Composition (0–100 Scale)
              </h3>
              <span className="text-[11px] text-muted">Weighted points</span>
            </div>

            <div className="space-y-3 rounded-xl border border-line bg-surface p-3.5">
              {contributions.map((c) => (
                <div key={c.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-[12px]">
                    <div className="min-w-0">
                      <span className="font-semibold text-ink">{c.label}</span>
                      <span className="ml-1.5 text-[11px] text-muted">({c.weight})</span>
                    </div>
                    <div className="shrink-0 tabular-nums">
                      <span className="text-muted">{c.raw}</span>
                      <span className="mx-1.5 text-line">·</span>
                      <span className="font-bold text-ink">+{c.weightedPts}</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface2">
                    <div
                      className={cn('h-full rounded-full transition-all duration-500', c.barClass)}
                      style={{ width: `${c.normalized}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* LeetCode Difficulty Split */}
          {student.leetcodeSolved > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-[12.5px] font-bold tracking-tight text-ink">
                LeetCode Difficulty Mix
              </h3>
              <div className="rounded-xl border border-line bg-surface p-3.5 space-y-2.5">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface2">
                  <div
                    className="h-full bg-good"
                    style={{ width: `${(student.leetcodeEasy / totalLc) * 100}%` }}
                  />
                  <div
                    className="h-full bg-warn"
                    style={{ width: `${(student.leetcodeMedium / totalLc) * 100}%` }}
                  />
                  <div
                    className="h-full bg-bad"
                    style={{ width: `${(student.leetcodeHard / totalLc) * 100}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11.5px] tabular-nums">
                  <div>
                    <span className="text-muted">Easy</span>
                    <div className="font-bold text-ink">{student.leetcodeEasy}</div>
                  </div>
                  <div>
                    <span className="text-muted">Medium</span>
                    <div className="font-bold text-ink">{student.leetcodeMedium}</div>
                  </div>
                  <div>
                    <span className="text-muted">Hard</span>
                    <div className="font-bold text-ink">{student.leetcodeHard}</div>
                  </div>
                </div>
                {student.leetcodeRating > 0 && (
                  <p className="border-t border-line/70 pt-2 text-[11.5px] text-muted tabular-nums">
                    Contest rating:{' '}
                    <span className="font-bold text-ink">{student.leetcodeRating}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* External Handles */}
          <div className="space-y-2">
            <h3 className="text-[12.5px] font-bold tracking-tight text-ink">Linked Platforms</h3>
            <div className="flex flex-wrap gap-2">
              {student.githubHandle && (
                <a
                  href={`https://github.com/${student.githubHandle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface2 px-3 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:border-muted/60 hover:bg-surface"
                >
                  <GithubIcon className="h-3.5 w-3.5" />
                  @{student.githubHandle}
                  <ExternalLink className="h-3 w-3 text-muted" />
                </a>
              )}
              {student.leetcodeHandle && (
                <a
                  href={`https://leetcode.com/u/${student.leetcodeHandle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface2 px-3 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:border-muted/60 hover:bg-surface"
                >
                  LeetCode · {student.leetcodeHandle}
                  <ExternalLink className="h-3 w-3 text-muted" />
                </a>
              )}
              {student.codeforcesHandle && (
                <a
                  href={`https://codeforces.com/profile/${student.codeforcesHandle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface2 px-3 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:border-muted/60 hover:bg-surface"
                >
                  CF · {student.codeforcesHandle}
                  <ExternalLink className="h-3 w-3 text-muted" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-line/80 bg-surface2/50 px-3 py-2.5 text-[11.5px] text-muted">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>
              Last synced today at <strong className="text-ink">{syncedTime} IST</strong> · Ranks
              refresh daily at 8:00 AM IST.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5">
          {isCurrentUser && (
            <Link
              href="/profile"
              onClick={onClose}
              className="rounded-lg border border-accent bg-accent px-3.5 py-2 text-[12.5px] font-semibold text-accentInk transition hover:opacity-90"
            >
              Open My Profile
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line bg-surface2 px-3.5 py-2 text-[12.5px] font-semibold text-ink transition hover:bg-surface"
          >
            Close
          </button>
        </div>
      </aside>
    </div>
  );
}
