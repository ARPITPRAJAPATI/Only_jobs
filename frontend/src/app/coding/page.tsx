'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Activity, CalendarClock, Code2, Database, ExternalLink, Flame, Gauge, GitCommitHorizontal, Server, Trophy } from 'lucide-react';
import { GithubIcon } from '@/components/BrandIcons';
import { Heatmap } from '@/components/Heatmap';
import { useStudent } from '@/components/store';
import { Card, CardHeader, Chip, EmptyState, PageGrid, Stat } from '@/components/ui';
import { ProfileSubnav } from '@/components/ProfileSubnav';
import { fetchStudentStatsRemote } from '@/lib/api';
import {
  githubCalendarToDays,
  leetcodeCalendarToDays,
  syncStatusLabel as statusLabel,
  syncStatusTone as statusTone,
  type LiveCodingStats as LiveStats,
} from '@/lib/coding-stats';
import { activityStats, cn, formatDateTime, githubDays, leetcodeDays, type Day } from '@/lib/utils';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthly(days: Day[]) {
  const map = new Map<string, number>();
  for (const d of days) {
    const k = d.date.slice(0, 7);
    map.set(k, (map.get(k) ?? 0) + d.count);
  }
  return [...map.entries()].slice(-12).map(([k, v]) => ({ label: MONTHS[Number(k.slice(5, 7)) - 1], value: v }));
}

export default function CodingPage() {
  const { student, studentDbId, source } = useStudent();
  const [liveStats, setLiveStats] = useState<LiveStats | null>(null);

  useEffect(() => {
    if (source !== 'api' || !studentDbId) {
      setLiveStats(null);
      return;
    }

    let cancelled = false;
    let pollId: ReturnType<typeof setInterval> | null = null;

    const load = async () => {
      const res = await fetchStudentStatsRemote(studentDbId);
      if (cancelled || !res?.success || !res.data) return;
      const stats = res.data as LiveStats;
      setLiveStats(stats);

      const hasPending =
        stats.githubStatus === 'PENDING' ||
        stats.leetcodeStatus === 'PENDING' ||
        stats.codeforcesStatus === 'PENDING';

      if (!hasPending && pollId) {
        clearInterval(pollId);
        pollId = null;
      }
    };

    void load();
    pollId = setInterval(() => void load(), 5000);

    return () => {
      cancelled = true;
      if (pollId) clearInterval(pollId);
    };
  }, [source, studentDbId, student.githubHandle, student.leetcodeHandle, student.codeforcesHandle]);

  const hasLiveGhCalendar = Array.isArray(liveStats?.githubCalendar) && liveStats.githubCalendar.length > 0;
  const hasLiveLcCalendar = Boolean(liveStats?.leetcodeCalendar && Object.keys(liveStats.leetcodeCalendar).length > 0);

  const gh = useMemo<Day[]>(() => {
    if (hasLiveGhCalendar && liveStats?.githubCalendar) {
      return githubCalendarToDays(liveStats.githubCalendar);
    }
    return liveStats ? [] : githubDays(student);
  }, [hasLiveGhCalendar, liveStats, student]);

  const lc = useMemo<Day[]>(() => {
    if (hasLiveLcCalendar && liveStats?.leetcodeCalendar) {
      return leetcodeCalendarToDays(liveStats.leetcodeCalendar);
    }
    return liveStats ? [] : leetcodeDays(student);
  }, [hasLiveLcCalendar, liveStats, student]);
  const ghS = activityStats(gh);
  const lcS = activityStats(lc);
  const bars = useMemo(() => monthly(gh), [gh]);
  const maxBar = Math.max(1, ...bars.map((b) => b.value));

  const ghTotalDisplay = liveStats ? (liveStats.githubContributions ?? 0) : (student.codingStats?.github?.totalContributions ?? 0);
  const lcTotalDisplay = liveStats ? (liveStats.leetcodeSolved ?? 0) : lcS.total;
  const lcSubDisplay = liveStats
    ? `E ${liveStats.leetcodeEasy ?? 0} · M ${liveStats.leetcodeMedium ?? 0} · H ${liveStats.leetcodeHard ?? 0}`
    : `${lcS.active} active days`;

  const lastSyncIso =
    liveStats?.leetcodeLastSyncedAt ||
    liveStats?.codeforcesLastSyncedAt ||
    liveStats?.githubLastSyncedAt ||
    student.lastStatsSync;

  const handles = [
    {
      name: 'GitHub',
      handle: student.githubHandle,
      url: (h: string) => `https://github.com/${h}`,
      icon: <GithubIcon className="h-4 w-4" />,
      status: liveStats?.githubStatus,
      error: liveStats?.githubError,
      liveTracked: Boolean(liveStats),
    },
    {
      name: 'LeetCode',
      handle: student.leetcodeHandle,
      url: (h: string) => `https://leetcode.com/u/${h}`,
      icon: <Code2 className="h-4 w-4" />,
      status: liveStats?.leetcodeStatus,
      error: liveStats?.leetcodeError,
      liveTracked: Boolean(liveStats),
    },
    {
      name: 'Codeforces',
      handle: student.codeforcesHandle,
      url: (h: string) => `https://codeforces.com/profile/${h}`,
      icon: <Trophy className="h-4 w-4" />,
      status: liveStats?.codeforcesStatus,
      error: liveStats?.codeforcesError,
      liveTracked: Boolean(liveStats),
    },
    {
      name: 'CodeChef',
      handle: student.codechefHandle,
      url: (h: string) => `https://www.codechef.com/users/${h}`,
      icon: <Trophy className="h-4 w-4" />,
      status: undefined,
      error: null,
      liveTracked: false,
    },
    {
      name: 'GeeksforGeeks',
      handle: student.gfgHandle,
      url: (h: string) => `https://www.geeksforgeeks.org/user/${h}`,
      icon: <Code2 className="h-4 w-4" />,
      status: undefined,
      error: null,
      liveTracked: false,
    },
  ];

  return (
    <ProfileSubnav>
      <div className="pb-16 animate-fade-in">
      <PageGrid className="!max-w-none !min-w-0 !px-0 !py-0">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5 xl:grid-cols-4">
        <Stat
          label="GitHub contributions"
          value={ghTotalDisplay}
          sub={liveStats ? `${liveStats.githubRepos ?? 0} repos · ${liveStats.githubPrs ?? 0} PRs` : 'Last 12 months'}
          icon={<GitCommitHorizontal className="h-6 w-6" />}
        />
        <Stat
          label={liveStats ? 'Codeforces rating' : 'Current streak'}
          value={liveStats ? (liveStats.codeforcesRating ?? 0) : `${Math.max(ghS.current, lcS.current)} days`}
          sub={liveStats ? `Max ${liveStats.codeforcesMaxRating ?? 0} · ${liveStats.codeforcesSolved ?? 0} solved` : `GitHub ${ghS.current}d · LeetCode ${lcS.current}d`}
          icon={<Flame className="h-6 w-6" />}
          tone="warn"
        />
        <Stat
          label={liveStats ? 'LeetCode rating' : 'Longest streak'}
          value={liveStats ? (liveStats.leetcodeRating ?? 0) : `${Math.max(ghS.longest, lcS.longest)} days`}
          sub={liveStats ? statusLabel(liveStats.leetcodeStatus) : `GitHub ${ghS.longest}d · LeetCode ${lcS.longest}d`}
          icon={<Gauge className="h-6 w-6" />}
          tone="accent2"
        />
        <Stat
          label={liveStats ? 'LeetCode solved' : 'LeetCode submissions'}
          value={lcTotalDisplay}
          sub={lcSubDisplay}
          icon={<Code2 className="h-6 w-6" />}
          tone="good"
        />
      </div>

      <div className="grid min-w-0 gap-4 lg:gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <div className="grid min-w-0 gap-4 lg:gap-5">
          <Card className="min-w-0">
            <CardHeader
              title="GitHub contribution calendar"
              subtitle={liveStats ? `${liveStats.githubContributions ?? 0} contributions (1Y) · Status: ${statusLabel(liveStats.githubStatus)}` : `${ghS.active} active days · ${ghS.total} contributions`}
              icon={<GithubIcon className="h-4 w-4" />}
              action={student.githubHandle ? <Chip tone="accent">@{student.githubHandle}</Chip> : undefined}
            />
            {gh.length ? (
              <>
                <Heatmap days={gh} tone="github" unit="contributions" />
                <p className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-xs text-white/55">
                  <span className="font-semibold text-white">Sync note · </span>
                  {liveStats?.githubError
                    ? liveStats.githubError
                    : liveStats
                      ? hasLiveGhCalendar
                        ? `Live GitHub calendar: ${liveStats.githubContributions ?? 0} contributions, ${liveStats.githubCommits ?? 0} commits, ${liveStats.githubPrs ?? 0} PRs.`
                        : `Live GitHub count: ${liveStats.githubContributions ?? 0} contributions (add GITHUB_TOKEN to sync real daily calendar).`
                      : student.codingStats?.github?.latestActivity}
                </p>
                <div className="mt-5">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/45">Contributions per month</p>
                  <div className="flex h-28 items-end gap-2">
                    {bars.map((b, i) => (
                      <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1.5" title={`${b.label}: ${b.value}`}>
                        <div className={cn('w-full max-w-[28px] rounded-t-md transition-all', i === bars.length - 1 ? 'bg-[#3fb950]' : 'bg-[#3fb950]/35')} style={{ height: `${Math.max(8, (b.value / maxBar) * 84)}px` }} />
                        <span className="text-[10px] font-bold text-white/50">{b.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <EmptyState icon={<Activity className="h-5 w-5" />} title="No GitHub data" body="Add your handle in Settings. The first sync runs at the next midnight." action={<Link href="/settings" className="text-sm font-semibold text-[#58a6ff] hover:underline">Open settings</Link>} />
            )}
          </Card>

          <Card className="min-w-0">
            <CardHeader
              title="LeetCode submission calendar"
              subtitle={liveStats ? `${liveStats.leetcodeSolved ?? 0} solved · Status: ${statusLabel(liveStats.leetcodeStatus)}` : `${lcS.active} active days · longest streak ${lcS.longest}`}
              icon={<Code2 className="h-4 w-4" />}
              action={student.leetcodeHandle ? <Chip tone="accent">@{student.leetcodeHandle}</Chip> : undefined}
            />
            {lc.length ? (
              <>
                <Heatmap days={lc} tone="leetcode" unit="submissions" />
                <p className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-xs text-white/55">
                  <span className="font-semibold text-white">{liveStats?.leetcodeError ? 'Last sync error · ' : 'Latest status · '}</span>
                  {liveStats?.leetcodeError
                    ? liveStats.leetcodeError
                    : liveStats
                      ? hasLiveLcCalendar
                        ? `Live LeetCode calendar: ${liveStats.leetcodeSolved ?? 0} solved (Easy ${liveStats.leetcodeEasy ?? 0}, Med ${liveStats.leetcodeMedium ?? 0}, Hard ${liveStats.leetcodeHard ?? 0}) · ${lcS.active} active days.`
                        : `Live LeetCode count: ${liveStats.leetcodeSolved ?? 0} solved (Easy ${liveStats.leetcodeEasy ?? 0}, Med ${liveStats.leetcodeMedium ?? 0}, Hard ${liveStats.leetcodeHard ?? 0}).`
                      : student.codingStats?.leetcode?.latestActivity}
                </p>
              </>
            ) : (
              <EmptyState icon={<Code2 className="h-5 w-5" />} title="No LeetCode data" body="Add your LeetCode handle in Settings." action={<Link href="/settings" className="text-sm font-semibold text-[#58a6ff] hover:underline">Open settings</Link>} />
            )}
          </Card>
        </div>

        <div className="grid min-w-0 content-start gap-4 lg:gap-5">
          <Card>
            <CardHeader title="Coding handles" subtitle="Edit in Settings" icon={<Trophy className="h-4 w-4" />} />
            <ul className="space-y-2">
              {handles.map((h) => (
                <li key={h.name} className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-2.5 transition-all hover:bg-white/[0.08] hover:border-white/[0.16]">
                  <div className="flex items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.1] bg-white/[0.06] text-[#58a6ff]">{h.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white">{h.name}</p>
                      <p className="truncate text-[11px] font-mono text-white/45">{h.handle ? `@${h.handle}` : 'Not linked'}</p>
                    </div>
                    {h.handle ? (
                      <a href={h.url(h.handle)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${h.name} profile`} className="text-white/50 hover:text-[#58a6ff]">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                    {h.handle && (h.liveTracked ? <Chip tone={statusTone(h.status)}>{statusLabel(h.status)}</Chip> : <Chip>Link only</Chip>)}
                  </div>
                  {h.error && (
                    <p className="mt-1.5 pl-11 text-[11px] text-[#f85149]">{h.error}</p>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Campus sync architecture" icon={<Server className="h-4 w-4" />} />
            <div className="mb-4 flex items-center gap-3 rounded-xl border border-[#58a6ff]/30 bg-[#58a6ff]/15 p-3">
              <CalendarClock className="h-4 w-4 text-[#79c0ff] shrink-0" />
              <div className="text-xs">
                <p className="font-bold text-[#79c0ff]">{liveStats ? 'Live Sync Status' : 'Preview Mode'}</p>
                <p className="text-white/60 font-medium">{formatDateTime(lastSyncIso)} · nightly 12:00–8:00 AM IST</p>
              </div>
            </div>
            <ul className="space-y-3 text-xs text-white/60">
              <li className="flex gap-3">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#58a6ff]" />
                <span>
                  <b className="text-white">Zero live API hits.</b> This page reads cached stats from PostgreSQL, so it loads in milliseconds.
                </span>
              </li>
              <li className="flex gap-3">
                <Server className="mt-0.5 h-4 w-4 shrink-0 text-[#58a6ff]" />
                <span>
                  <b className="text-white">Throttled queue.</b> Saves queue into Postgres and drain 1 request at a time to prevent rate limits.
                </span>
              </li>
              <li className="flex gap-3">
                <Activity className="mt-0.5 h-4 w-4 shrink-0 text-[#58a6ff]" />
                <span>
                  <b className="text-white">CodeChef &amp; GFG</b> are shown as profile links until Phase 2 sync is enabled.
                </span>
              </li>
            </ul>
          </Card>
        </div>
      </div>
      </PageGrid>
      </div>
    </ProfileSubnav>
  );
}
