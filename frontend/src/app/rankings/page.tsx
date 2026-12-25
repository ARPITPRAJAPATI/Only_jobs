'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Minus,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { RankFilterBar } from '@/components/rankings/RankFilterBar';
import { RankPodium } from '@/components/rankings/RankPodium';
import { StudentRankDrawer } from '@/components/rankings/StudentRankDrawer';
import { useStudent } from '@/components/store';
import { fetchLeaderboard, type BackendLeaderboardRow } from '@/lib/api';
import {
  LAST_SYNC_LABEL,
  METRIC_META,
  OVERALL_WEIGHTS,
  RANKINGS_PREVIEW_DATA,
  SCORE_CAPS,
  TOTAL_CAMPUS_LINKED,
  formatPrimaryMetric,
  rankStudents,
  type DepartmentCode,
  type RankMetric,
  type RankedStudent,
} from '@/lib/rankings-data';
import { cn } from '@/lib/utils';

const ITEMS_PER_PAGE = 10;

function DeltaBadge({ delta }: { delta: number }) {
  if (delta > 0) {
    return (
      <span
        className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-good"
        title={`Up ${delta} from yesterday`}
      >
        <ArrowUpRight className="h-3 w-3" />
        {delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span
        className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-bad"
        title={`Down ${Math.abs(delta)} from yesterday`}
      >
        <ArrowDownRight className="h-3 w-3" />
        {Math.abs(delta)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-[11px] text-muted" title="No change from yesterday">
      <Minus className="h-3 w-3" />
    </span>
  );
}

function MiniScoreBar({ student }: { student: RankedStudent }) {
  return (
    <div className="mt-1 flex h-1 w-24 overflow-hidden rounded-full bg-surface2" aria-hidden="true">
      <div className="h-full bg-good/85" style={{ width: `${student.breakdown.academic * 0.35}%` }} />
      <div className="h-full bg-warn/85" style={{ width: `${student.breakdown.leetcode * 0.30}%` }} />
      <div className="h-full bg-accent/85" style={{ width: `${student.breakdown.github * 0.20}%` }} />
      <div className="h-full bg-ink/55" style={{ width: `${student.breakdown.codeforces * 0.10}%` }} />
      <div className="h-full bg-muted/50" style={{ width: `${student.breakdown.followers * 0.05}%` }} />
    </div>
  );
}

function MiniLcBar({ student }: { student: RankedStudent }) {
  const total = Math.max(1, student.leetcodeEasy + student.leetcodeMedium + student.leetcodeHard);
  return (
    <div className="mt-1 flex h-1 w-24 overflow-hidden rounded-full bg-surface2" aria-hidden="true">
      <div className="h-full bg-good" style={{ width: `${(student.leetcodeEasy / total) * 100}%` }} />
      <div className="h-full bg-warn" style={{ width: `${(student.leetcodeMedium / total) * 100}%` }} />
      <div className="h-full bg-bad" style={{ width: `${(student.leetcodeHard / total) * 100}%` }} />
    </div>
  );
}

export default function RankingsPage() {
  const { student: loggedInStudent } = useStudent();

  const [metric, setMetric] = useState<RankMetric>('OVERALL');
  const [department, setDepartment] = useState<'ALL' | DepartmentCode>('ALL');
  const [batch, setBatch] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [showFormula, setShowFormula] = useState<boolean>(false);
  const [selectedStudent, setSelectedStudent] = useState<RankedStudent | null>(null);
  const [liveRows, setLiveRows] = useState<RankedStudent[] | null>(null);
  const [liveMeta, setLiveMeta] = useState<{ lastRankedAt: string | null; cohortSize: number } | null>(null);

  // Try live backend leaderboard (falls back seamlessly to preview dataset when offline/empty)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetchLeaderboard({
        metric,
        department,
        batch,
        search,
        page: 1,
        limit: 100,
      });
      if (cancelled) return;
      if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
        const mapped: RankedStudent[] = res.data.map((r: BackendLeaderboardRow) => ({
          id: r.id,
          name: r.name,
          rollNumber: r.rollNumber,
          branch: r.branch as DepartmentCode,
          batch: r.batch,
          yearLabel: (r.batch === 2026 ? '4th Year' : r.batch === 2027 ? '3rd Year' : r.batch === 2028 ? '2nd Year' : '1st Year'),
          avatarUrl: r.avatarUrl,
          verifiedCgpa: r.verifiedCgpa,
          isAcademicVerified: r.isAcademicVerified,
          activeBacklogs: r.activeBacklogs,
          leetcodeHandle: r.leetcodeHandle,
          leetcodeSolved: r.leetcodeSolved,
          leetcodeEasy: r.leetcodeEasy,
          leetcodeMedium: r.leetcodeMedium,
          leetcodeHard: r.leetcodeHard,
          leetcodeRating: r.leetcodeRating,
          githubHandle: r.githubHandle,
          githubContributions: r.githubContributions,
          githubCommits: r.githubCommits,
          githubPrs: r.githubPrs,
          githubRepos: r.githubRepos,
          codeforcesHandle: r.codeforcesHandle,
          codeforcesRating: r.codeforcesRating,
          codeforcesMaxRating: r.codeforcesMaxRating,
          codeforcesSolved: r.codeforcesSolved,
          codechefRating: null,
          followersCount: r.followersCount,
          lastSyncedAt: r.lastRankedAt ?? new Date().toISOString(),
          previousOverallRank: r.previousRank ?? r.rank,
          previousAcademicRank: r.previousRank ?? r.rank,
          previousLeetcodeRank: r.previousRank ?? r.rank,
          previousGithubRank: r.previousRank ?? r.rank,
          previousCodingRank: r.previousRank ?? r.rank,
          overallScore: r.overallScore,
          breakdown: r.breakdown,
          rank: r.rank,
          previousRank: r.previousRank ?? r.rank,
          delta: r.delta,
        }));
        setLiveRows(mapped);
        setLiveMeta({
          lastRankedAt: (res.meta?.lastRankedAt as string | null) ?? null,
          cohortSize: (res.meta?.cohortSize as number) ?? mapped.length,
        });
      } else {
        setLiveRows(null);
        setLiveMeta(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [metric, department, batch, search]);

  // Allow URL deep-links like /rankings?dept=CSE&metric=LEETCODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qMetric = params.get('metric')?.toUpperCase() as RankMetric | undefined;
    if (qMetric && qMetric in METRIC_META) setMetric(qMetric);

    const qDept = params.get('dept')?.toUpperCase() as DepartmentCode | undefined;
    if (qDept && ['CSE', 'IT', 'CS-AI', 'ECE', 'EE', 'ME', 'CE'].includes(qDept)) {
      setDepartment(qDept);
    }

    const qBatch = params.get('batch');
    if (qBatch && ['2026', '2027', '2028', '2029'].includes(qBatch)) {
      setBatch(qBatch);
    }
  }, []);

  // Step 1: Filter cohort by department & year, THEN compute DENSE_RANK within that cohort
  const cohortRanked = useMemo(() => {
    const filteredCohort = RANKINGS_PREVIEW_DATA.filter((s) => {
      if (department !== 'ALL' && s.branch !== department) return false;
      if (batch !== 'ALL' && String(s.batch) !== batch) return false;
      return true;
    });
    return rankStudents(filteredCohort, metric);
  }, [department, batch, metric]);

  // Step 2: Apply text search while preserving true cohort rank numbers
  const displayedList = useMemo(() => {
    if (liveRows) return liveRows;
    const q = search.trim().toLowerCase();
    if (!q) return cohortRanked;
    return cohortRanked.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        (s.githubHandle?.toLowerCase().includes(q) ?? false) ||
        (s.leetcodeHandle?.toLowerCase().includes(q) ?? false) ||
        (s.codeforcesHandle?.toLowerCase().includes(q) ?? false)
    );
  }, [liveRows, cohortRanked, search]);

  const myStanding = useMemo(
    () => (liveRows ?? cohortRanked).find((s) => s.rollNumber === loggedInStudent.rollNumber) ?? null,
    [liveRows, cohortRanked, loggedInStudent.rollNumber]
  );

  const totalPages = Math.max(1, Math.ceil(displayedList.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * ITEMS_PER_PAGE;
  const pageRows = displayedList.slice(startIdx, startIdx + ITEMS_PER_PAGE);

  const isGlobalCohort = department === 'ALL' && batch === 'ALL';
  const showPodium = safePage === 1 && search.trim() === '' && displayedList.length >= 2;
  const topThree = showPodium ? displayedList.slice(0, 3) : [];
  const activeTotalCount = liveMeta?.cohortSize ?? cohortRanked.length;
  const lastSyncDisplay = liveMeta?.lastRankedAt
    ? new Date(liveMeta.lastRankedAt).toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, day: 'numeric', month: 'short' }) + ' IST'
    : LAST_SYNC_LABEL;

  const handleReset = () => {
    setDepartment('ALL');
    setBatch('ALL');
    setSearch('');
    setPage(1);
  };

  const cohortLabel = [
    department === 'ALL' ? 'All departments' : department,
    batch === 'ALL' ? 'all years' : `Batch ${batch}`,
  ].join(' · ');

  return (
    <div className="min-h-screen bg-bg text-ink transition-colors">
      {/* Editorial Header */}
      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-7 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                KIET Campus · Leaderboard
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[30px] leading-tight">
                  Student Rankings
                </h1>
                <button
                  type="button"
                  aria-expanded={showFormula}
                  onClick={() => setShowFormula((v) => !v)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-colors',
                    showFormula
                      ? 'border-accent/50 bg-accentSoft/40 text-accent dark:bg-accent/15'
                      : 'border-line bg-surface2 text-muted hover:text-ink'
                  )}
                >
                  <Info className="h-3.5 w-3.5" />
                  How scores work
                </button>
              </div>
              <p className="mt-1.5 max-w-2xl text-[13.5px] text-muted leading-relaxed">
                {METRIC_META[metric].description}
              </p>
            </div>

            {/* Compact Telemetry Strip */}
            <dl className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-4 lg:border-t-0 lg:pt-0">
              <div>
                <dt className="text-[11px] font-medium text-muted">{liveRows ? 'Ranked (Live DB)' : 'Ranked (Preview)'}</dt>
                <dd className="mt-0.5 text-[18px] font-bold tabular-nums text-ink">
                  {activeTotalCount}
                  {!liveRows && (
                    <span className="ml-1 text-[11.5px] font-medium text-muted">
                      / {TOTAL_CAMPUS_LINKED.toLocaleString('en-IN')}
                    </span>
                  )}
                </dd>
              </div>
              <div className="h-7 border-l border-line" aria-hidden="true" />
              <div>
                <dt className="flex items-center gap-1 text-[11px] font-medium text-muted">
                  <Clock className="h-3 w-3" />
                  Last sync
                </dt>
                <dd className="mt-0.5 text-[13.5px] font-semibold text-ink tabular-nums">
                  {lastSyncDisplay}
                </dd>
              </div>
              <div className="hidden h-7 border-l border-line sm:block" aria-hidden="true" />
              <div className="hidden sm:block">
                <dt className="text-[11px] font-medium text-muted">Active cohort</dt>
                <dd className="mt-0.5 text-[13.5px] font-semibold text-ink">{cohortLabel}</dd>
              </div>
            </dl>
          </div>

          {/* Transparent Scoring Formula Sheet */}
          {showFormula && (
            <div className="mt-5 rounded-xl border border-line bg-surface2/55 p-4 animate-fade-in">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[13px] font-bold text-ink">
                    Overall Score Formula (Normalized 0–100 Scale)
                  </h2>
                  <p className="mt-1 text-[12px] text-muted leading-relaxed">
                    Every factor is normalized to 0–100 before weighting so a 10-point CGPA is never
                    drowned out by 1,000+ GitHub contributions. Ranks freeze during overnight sync
                    (12:00 AM – 8:00 AM IST) and recalculate together at 7:45 AM IST.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFormula(false)}
                  aria-label="Close formula explanation"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  {
                    label: 'Academics',
                    weight: `${Math.round(OVERALL_WEIGHTS.academic * 100)}%`,
                    detail: `Verified CGPA / ${SCORE_CAPS.cgpa}`,
                    dot: 'bg-good',
                  },
                  {
                    label: 'LeetCode',
                    weight: `${Math.round(OVERALL_WEIGHTS.leetcode * 100)}%`,
                    detail: 'Difficulty-weighted solved mix',
                    dot: 'bg-warn',
                  },
                  {
                    label: 'GitHub',
                    weight: `${Math.round(OVERALL_WEIGHTS.github * 100)}%`,
                    detail: `Log-scaled (cap ${SCORE_CAPS.githubContributions})`,
                    dot: 'bg-accent',
                  },
                  {
                    label: 'Codeforces',
                    weight: `${Math.round(OVERALL_WEIGHTS.codeforces * 100)}%`,
                    detail: `Rating / ${SCORE_CAPS.codeforcesRating}`,
                    dot: 'bg-ink/75',
                  },
                  {
                    label: 'Followers',
                    weight: `${Math.round(OVERALL_WEIGHTS.followers * 100)}%`,
                    detail: `Capped log-scale (${SCORE_CAPS.followers})`,
                    dot: 'bg-muted',
                  },
                ].map((f) => (
                  <div
                    key={f.label}
                    className="rounded-lg border border-line/80 bg-surface px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                        <span className={cn('h-2 w-2 rounded-full', f.dot)} />
                        {f.label}
                      </span>
                      <span className="font-mono text-[12px] font-bold tabular-nums text-ink">
                        {f.weight}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted">{f.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-16 sm:px-6 lg:px-8">
        <RankFilterBar
          metric={metric}
          onMetricChange={(m) => {
            setMetric(m);
            setPage(1);
          }}
          department={department}
          onDepartmentChange={(d) => {
            setDepartment(d);
            setPage(1);
          }}
          batch={batch}
          onBatchChange={(b) => {
            setBatch(b);
            setPage(1);
          }}
          search={search}
          onSearchChange={(q) => {
            setSearch(q);
            setPage(1);
          }}
          myBranch={loggedInStudent.branch}
          resultCount={displayedList.length}
          totalCount={cohortRanked.length}
          onReset={handleReset}
        />

        {/* Pinned "Your Standing" Strip */}
        {myStanding && (
          <section
            aria-label="Your current standing"
            className="flex flex-col gap-3 rounded-xl border border-accent/35 bg-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-accent/30 bg-accentSoft/45 font-mono text-[13px] font-extrabold tabular-nums text-accent dark:bg-accent/15">
                #{myStanding.rank}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-bold text-ink">
                    Your standing — {myStanding.name}
                  </span>
                  {isGlobalCohort && <DeltaBadge delta={myStanding.delta} />}
                </div>
                <p className="mt-0.5 text-[12px] text-muted tabular-nums">
                  Ranked <strong className="text-ink">#{myStanding.rank}</strong> of{' '}
                  {cohortRanked.length} in {cohortLabel} ·{' '}
                  {METRIC_META[metric].shortLabel}:{' '}
                  <strong className="text-ink">{formatPrimaryMetric(myStanding, metric)}</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedStudent(myStanding)}
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface2 px-3 text-[12px] font-semibold text-ink transition-colors hover:border-muted/60 hover:bg-surface"
            >
              View breakdown
            </button>
          </section>
        )}

        {/* Top 3 Editorial Podium */}
        {showPodium && (
          <RankPodium
            topThree={topThree}
            metric={metric}
            currentRollNumber={loggedInStudent.rollNumber}
            showDelta={isGlobalCohort}
            onSelect={setSelectedStudent}
          />
        )}

        {/* Rankings Ledger Table */}
        <section
          aria-label="Rankings table"
          className="overflow-hidden rounded-xl border border-line bg-surface shadow-2xs"
        >
          {pageRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-surface2 text-muted">
                <Users className="h-4 w-4" />
              </div>
              <h2 className="mt-3 text-[14px] font-bold text-ink">No matching students found</h2>
              <p className="mt-1 max-w-sm text-[12.5px] text-muted">
                Try clearing your search term or switching department and year filters.
              </p>
              <button
                type="button"
                onClick={handleReset}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface2 px-3.5 py-2 text-[12.5px] font-semibold text-ink transition hover:bg-surface"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset filters
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Dense Ledger Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface2/60 text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
                      <th className="w-[88px] py-3 pl-5 pr-3">Rank</th>
                      <th className="py-3 px-3">Student</th>
                      <th className="py-3 px-3">Dept / Year</th>

                      {metric === 'OVERALL' && (
                        <>
                          <th className="bg-accentSoft/25 py-3 px-3 text-right text-ink dark:bg-accent/10">
                            Score
                          </th>
                          <th className="py-3 px-3 text-right">CGPA</th>
                          <th className="py-3 px-3 text-right">LeetCode</th>
                          <th className="py-3 px-3 text-right">GitHub</th>
                          <th className="py-3 px-3 text-right">CF Rating</th>
                          <th className="py-3 pl-3 pr-5 text-right">Followers</th>
                        </>
                      )}

                      {metric === 'ACADEMIC' && (
                        <>
                          <th className="bg-accentSoft/25 py-3 px-3 text-right text-ink dark:bg-accent/10">
                            Cumulative CGPA
                          </th>
                          <th className="py-3 px-3 text-right">Backlogs</th>
                          <th className="py-3 px-3 text-right">Verified</th>
                          <th className="py-3 pl-3 pr-5 text-right">Overall</th>
                        </>
                      )}

                      {metric === 'LEETCODE' && (
                        <>
                          <th className="bg-accentSoft/25 py-3 px-3 text-right text-ink dark:bg-accent/10">
                            Total Solved
                          </th>
                          <th className="py-3 px-3">E / M / H</th>
                          <th className="py-3 px-3 text-right">Contest Rating</th>
                          <th className="py-3 pl-3 pr-5 text-right">Overall</th>
                        </>
                      )}

                      {metric === 'GITHUB' && (
                        <>
                          <th className="bg-accentSoft/25 py-3 px-3 text-right text-ink dark:bg-accent/10">
                            Contributions (1Y)
                          </th>
                          <th className="py-3 px-3 text-right">Commits</th>
                          <th className="py-3 px-3 text-right">PRs</th>
                          <th className="py-3 px-3 text-right">Repos</th>
                          <th className="py-3 pl-3 pr-5 text-right">Overall</th>
                        </>
                      )}

                      {metric === 'CODING' && (
                        <>
                          <th className="bg-accentSoft/25 py-3 px-3 text-right text-ink dark:bg-accent/10">
                            CF Rating
                          </th>
                          <th className="py-3 px-3 text-right">Peak Rating</th>
                          <th className="py-3 px-3 text-right">CF Solved</th>
                          <th className="py-3 px-3 text-right">CodeChef</th>
                          <th className="py-3 pl-3 pr-5 text-right">Overall</th>
                        </>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-line/80 text-[13px]">
                    {pageRows.map((student) => {
                      const isMe = student.rollNumber === loggedInStudent.rollNumber;
                      return (
                        <tr
                          key={student.id}
                          onClick={() => setSelectedStudent(student)}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedStudent(student);
                            }
                          }}
                          className={cn(
                            'group cursor-pointer transition-colors hover:bg-surface2/65 focus-visible:bg-surface2/70 focus-visible:outline-none',
                            isMe && 'border-l-2 border-l-accent bg-accentSoft/15 dark:bg-accent/5'
                          )}
                        >
                          {/* Rank + Delta */}
                          <td className="py-3.5 pl-5 pr-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  'w-8 font-mono text-[13px] font-bold tabular-nums',
                                  student.rank === 1
                                    ? 'text-warn'
                                    : student.rank <= 3
                                      ? 'text-ink'
                                      : 'text-muted'
                                )}
                              >
                                #{student.rank}
                              </span>
                              {isGlobalCohort && <DeltaBadge delta={student.delta} />}
                            </div>
                          </td>

                          {/* Student */}
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar name={student.name} src={student.avatarUrl} size={34} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-semibold text-ink transition-colors group-hover:text-accent">
                                    {student.name}
                                  </span>
                                  {student.isAcademicVerified && (
                                    <CheckCircle2
                                      aria-label="Verified"
                                      className="h-3.5 w-3.5 shrink-0 text-good"
                                    />
                                  )}
                                  {isMe && (
                                    <span className="rounded bg-accentSoft px-1.5 py-0.5 text-[10px] font-bold text-accent dark:bg-accent/20">
                                      You
                                    </span>
                                  )}
                                </div>
                                <span className="block font-mono text-[11px] text-muted">
                                  {student.rollNumber}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Dept / Year */}
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="rounded-md border border-line bg-surface2 px-1.5 py-0.5 text-[11px] font-bold text-ink">
                              {student.branch}
                            </span>
                            <span className="ml-2 text-[12px] text-muted tabular-nums">
                              {student.batch}
                            </span>
                          </td>

                          {/* Metric Columns */}
                          {metric === 'OVERALL' && (
                            <>
                              <td className="bg-accentSoft/15 py-3.5 px-3 text-right dark:bg-accent/[0.06]">
                                <div className="inline-flex flex-col items-end">
                                  <span className="font-mono text-[13.5px] font-extrabold tabular-nums text-ink">
                                    {student.overallScore.toFixed(1)}
                                  </span>
                                  <MiniScoreBar student={student} />
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] font-semibold tabular-nums text-ink">
                                {student.verifiedCgpa.toFixed(2)}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-ink">
                                {student.leetcodeSolved}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-ink">
                                {student.githubContributions.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-muted">
                                {student.codeforcesRating > 0 ? student.codeforcesRating : '—'}
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right font-mono text-[12.5px] tabular-nums text-muted">
                                {student.followersCount}
                              </td>
                            </>
                          )}

                          {metric === 'ACADEMIC' && (
                            <>
                              <td className="bg-accentSoft/15 py-3.5 px-3 text-right font-mono text-[14px] font-extrabold tabular-nums text-ink dark:bg-accent/[0.06]">
                                {student.verifiedCgpa.toFixed(2)}
                              </td>
                              <td
                                className={cn(
                                  'py-3.5 px-3 text-right font-mono text-[12.5px] font-semibold tabular-nums',
                                  student.activeBacklogs === 0 ? 'text-good' : 'text-bad'
                                )}
                              >
                                {student.activeBacklogs}
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                <span className="rounded-md border border-good/30 bg-good/10 px-2 py-0.5 text-[11px] font-semibold text-good">
                                  Exam Cell
                                </span>
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right font-mono text-[12.5px] font-semibold tabular-nums text-muted">
                                {student.overallScore.toFixed(1)}
                              </td>
                            </>
                          )}

                          {metric === 'LEETCODE' && (
                            <>
                              <td className="bg-accentSoft/15 py-3.5 px-3 text-right font-mono text-[14px] font-extrabold tabular-nums text-ink dark:bg-accent/[0.06]">
                                {student.leetcodeSolved}
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="text-[11px] font-mono tabular-nums text-muted">
                                  <span className="text-good">{student.leetcodeEasy}</span>
                                  {' / '}
                                  <span className="text-warn">{student.leetcodeMedium}</span>
                                  {' / '}
                                  <span className="text-bad">{student.leetcodeHard}</span>
                                </div>
                                <MiniLcBar student={student} />
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] font-semibold tabular-nums text-ink">
                                {student.leetcodeRating > 0 ? student.leetcodeRating : '—'}
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right font-mono text-[12.5px] tabular-nums text-muted">
                                {student.overallScore.toFixed(1)}
                              </td>
                            </>
                          )}

                          {metric === 'GITHUB' && (
                            <>
                              <td className="bg-accentSoft/15 py-3.5 px-3 text-right font-mono text-[14px] font-extrabold tabular-nums text-ink dark:bg-accent/[0.06]">
                                {student.githubContributions.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-ink">
                                {student.githubCommits.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-ink">
                                {student.githubPrs}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-muted">
                                {student.githubRepos}
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right font-mono text-[12.5px] tabular-nums text-muted">
                                {student.overallScore.toFixed(1)}
                              </td>
                            </>
                          )}

                          {metric === 'CODING' && (
                            <>
                              <td className="bg-accentSoft/15 py-3.5 px-3 text-right font-mono text-[14px] font-extrabold tabular-nums text-ink dark:bg-accent/[0.06]">
                                {student.codeforcesRating > 0 ? student.codeforcesRating : 'Unrated'}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-ink">
                                {student.codeforcesMaxRating > 0 ? student.codeforcesMaxRating : '—'}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-ink">
                                {student.codeforcesSolved > 0 ? student.codeforcesSolved : '—'}
                              </td>
                              <td className="py-3.5 px-3 text-right font-mono text-[12.5px] tabular-nums text-muted">
                                {student.codechefRating ?? '—'}
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right font-mono text-[12.5px] tabular-nums text-muted">
                                {student.overallScore.toFixed(1)}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Rows */}
              <ul className="divide-y divide-line md:hidden">
                {pageRows.map((student) => {
                  const isMe = student.rollNumber === loggedInStudent.rollNumber;
                  return (
                    <li key={student.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedStudent(student)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors active:bg-surface2',
                          isMe && 'border-l-2 border-l-accent bg-accentSoft/15 dark:bg-accent/5'
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex w-9 shrink-0 flex-col items-center">
                            <span
                              className={cn(
                                'font-mono text-[13px] font-extrabold tabular-nums',
                                student.rank === 1 ? 'text-warn' : 'text-ink'
                              )}
                            >
                              #{student.rank}
                            </span>
                            {isGlobalCohort && <DeltaBadge delta={student.delta} />}
                          </div>

                          <Avatar name={student.name} src={student.avatarUrl} size={36} />

                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-[13.5px] font-bold text-ink">
                                {student.name}
                              </span>
                              {student.isAcademicVerified && (
                                <CheckCircle2 className="h-3 w-3 shrink-0 text-good" />
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[11.5px] text-muted">
                              {student.branch} · {student.batch}
                              {isMe && <span className="ml-1.5 font-bold text-accent">You</span>}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="font-mono text-[14.5px] font-extrabold tabular-nums text-ink">
                            {formatPrimaryMetric(student, metric)}
                          </div>
                          <div className="text-[10.5px] text-muted">
                            {METRIC_META[metric].unitLabel}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Pagination Footer */}
              <div className="flex flex-col gap-3 border-t border-line bg-surface2/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <p className="text-[12px] text-muted tabular-nums">
                  Showing{' '}
                  <strong className="text-ink">
                    {startIdx + 1}–{Math.min(startIdx + ITEMS_PER_PAGE, displayedList.length)}
                  </strong>{' '}
                  of <strong className="text-ink">{displayedList.length}</strong> students
                  {search.trim() !== '' && ' (ranks kept from selected cohort)'}
                </p>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[12px] font-semibold text-ink transition hover:bg-surface2 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="px-2 font-mono text-[12px] font-semibold tabular-nums text-muted">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[12px] font-semibold text-ink transition hover:bg-surface2 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Honest Preview Data Note */}
        <p className="text-center text-[11.5px] text-muted">
          {liveRows ? (
            <>Connected live to <code className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-[11px] text-ink">GET /api/leaderboard</code>.</>
          ) : (
            <>Showing preview leaderboard dataset ({RANKINGS_PREVIEW_DATA.length} sample students). Start backend &amp; Postgres to load live <code className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-[11px] text-ink">/api/leaderboard</code> data.</>
          )}
        </p>
      </main>

      {/* Breakdown Slide-Over Drawer */}
      <StudentRankDrawer
        student={selectedStudent}
        isCurrentUser={selectedStudent?.rollNumber === loggedInStudent.rollNumber}
        showDelta={isGlobalCohort}
        onClose={() => setSelectedStudent(null)}
      />
    </div>
  );
}
