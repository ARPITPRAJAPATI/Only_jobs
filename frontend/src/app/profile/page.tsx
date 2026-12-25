'use client';

import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Building2,
  Calendar,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Flame,
  FolderGit2,
  GraduationCap,
  Mail,
  Pencil,
  Trophy,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { BadgeIcon } from '@/components/BadgeIcon';
import { GithubIcon } from '@/components/BrandIcons';
import { Heatmap } from '@/components/Heatmap';
import { ProjectCard } from '@/components/ProjectCard';
import { SgpaChart } from '@/components/SgpaChart';
import { useStudent } from '@/components/store';
import { useToast } from '@/components/toast';
import { RotatingArcNavbar } from '@/components/RotatingArcNavbar';
import { ProfileSocialCard } from '@/components/ProfileSocialCard';
import { EmptyState, Stat } from '@/components/ui';
import { fetchStudentStatsRemote } from '@/lib/api';
import {
  githubCalendarToDays,
  leetcodeCalendarToDays,
  syncPillClasses,
  syncStatusLabel,
  type LiveCodingStats,
} from '@/lib/coding-stats';
import {
  MAX_PROJECTS,
  activityStats,
  cn,
  formatDate,
  formatDateTime,
  githubDays,
  latestCgpa,
  leetcodeDays,
  totalBacklogs,
  type Day,
} from '@/lib/utils';

export default function OverviewPage() {
  const { student, catalog, studentDbId, source } = useStudent();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [liveStats, setLiveStats] = useState<LiveCodingStats | null>(null);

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
      const stats = res.data as LiveCodingStats;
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

  const cgpa = latestCgpa(student);
  const backlogs = totalBacklogs(student);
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

  const ghStats = useMemo(() => activityStats(gh), [gh]);
  const lcStats = useMemo(() => activityStats(lc), [lc]);
  const approved = student.badges.filter((b) => b.status === 'APPROVED');
  const verifiedSems = student.academics.filter((a) => a.auditStatus === 'VERIFIED').length;

  const ghTotalDisplay = liveStats
    ? (liveStats.githubContributions ?? 0)
    : (student.codingStats?.github?.totalContributions ?? 0);
  const ghLastSyncText = liveStats
    ? (liveStats.githubLastSyncedAt ? formatDateTime(liveStats.githubLastSyncedAt) : syncStatusLabel(liveStats.githubStatus))
    : formatDateTime(student.lastStatsSync);
  const lcLastSyncText = liveStats
    ? (liveStats.leetcodeLastSyncedAt ? formatDateTime(liveStats.leetcodeLastSyncedAt) : syncStatusLabel(liveStats.leetcodeStatus))
    : formatDateTime(student.lastStatsSync);
  const cfHandleDisplay = liveStats?.codeforcesUsername || student.codeforcesHandle;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(student.email);
      setCopied(true);
      toast('Official email copied to clipboard!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Failed to copy email', 'error');
    }
  };

  return (
    <div className="min-h-screen pb-16 animate-fade-in relative overflow-x-hidden">

      {/* ── Background: true horizontally rotated (landscape) vortex image ── */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage: "url('/profile-bg.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />
      {/* Dark glassmorphic scrim on top of bg */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 bg-black/55 backdrop-blur-[1px]"
      />

      {/* ── All UI above the bg ── */}
      <div className="relative z-10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">

          {/* ════════════════════════════════════
              HORIZONTAL PROFILE HERO BANNER
          ════════════════════════════════════ */}
          <div
            id="overview"
            className="rounded-2xl border border-white/[0.14] bg-white/[0.07] backdrop-blur-2xl shadow-[0_8px_48px_rgba(0,0,0,0.45)] overflow-hidden"
          >
            {/* Top strip: avatar | name & meta | actions */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 px-7 pt-7 pb-5">

              {/* Avatar */}
              <div className="relative shrink-0 self-start sm:self-center">
                <Avatar
                  name={student.name}
                  src={student.avatarUrl}
                  size={100}
                  className="ring-[3px] ring-white/25 shadow-xl text-2xl border border-white/10 rounded-full"
                />
                <span
                  className="absolute -bottom-1 -right-1 grid h-[26px] w-[26px] place-items-center rounded-full bg-[#238636] text-white shadow ring-2 ring-black/50"
                  title="TPO Verified Student Identity"
                >
                  <CheckCircle2 className="h-[14px] w-[14px]" />
                </span>
              </div>

              {/* Identity block */}
              <div className="flex-1 min-w-0 space-y-2">
                {/* Name + badges inline */}
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[1.6rem] font-extrabold tracking-tight text-white leading-none">
                    {student.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#238636]/25 px-2.5 py-[3px] text-[11px] font-semibold text-[#3fb950] border border-[#3fb950]/30">
                    <CheckCircle2 className="h-3 w-3" />
                    TPO Verified
                  </span>
                  <span className="rounded-full bg-white/[0.08] px-2.5 py-[3px] text-[11px] font-medium text-white/55 border border-white/10">
                    {backlogs.active} Active Backlogs
                  </span>
                </div>

                {/* Handle + PRN */}
                <p className="text-[13px] font-mono text-white/50 leading-none">
                  @{student.githubHandle || 'student'}
                  <span className="mx-2 text-white/20">·</span>
                  PRN: {student.rollNumber}
                </p>

                {/* Meta pills row */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-0.5">
                  <span className="flex items-center gap-1.5 text-[12.5px] text-white/60">
                    <Building2 className="h-3.5 w-3.5 text-white/30 shrink-0" />
                    KIET Group of Institutions
                  </span>
                  <span className="flex items-center gap-1.5 text-[12.5px] text-white/60">
                    <GraduationCap className="h-3.5 w-3.5 text-white/30 shrink-0" />
                    B.Tech · {student.branch} · Sem {student.currentSemester}
                  </span>
                  <span className="flex items-center gap-1.5 text-[12.5px] text-white/60">
                    <Calendar className="h-3.5 w-3.5 text-white/30 shrink-0" />
                    Batch {student.batchYear}
                  </span>
                  <span className="flex items-center gap-1.5 text-[12.5px] text-white/60">
                    <Mail className="h-3.5 w-3.5 text-white/30 shrink-0" />
                    <span className="font-mono truncate max-w-[230px]">{student.email}</span>
                  </span>
                </div>
              </div>

              {/* Action buttons — right edge */}
              <div className="flex flex-row sm:flex-col items-center gap-2 shrink-0 self-start sm:self-center">
                <Link
                  href="/settings"
                  className="profile-hero-action inline-flex items-center gap-1.5 rounded-lg border border-white/[0.16] bg-white/[0.07] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5 text-white/55" />
                  Edit profile
                </Link>
                <button
                  onClick={handleCopyEmail}
                  className="profile-hero-action inline-flex items-center gap-1.5 rounded-lg border border-white/[0.16] bg-white/[0.07] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5 text-white/55" />
                  {copied ? 'Copied!' : 'Copy email'}
                </button>
              </div>
            </div>

            {/* Divider */}
            <div className="mx-7 border-t border-white/[0.08]" />

            {/* ── Lower Section: Arc Navigation (attached in corner) | Normal Bio (middle) | SOCIAL Card (right) ── */}
            <div className="flex flex-col lg:flex-row items-center justify-between gap-6 pl-0 pr-6 sm:pr-7 py-2 min-h-[300px]">
              {/* Left: Arc Navigation attached in the very left corner */}
              <div className="w-full lg:w-[320px] shrink-0 h-[300px] flex items-center justify-start overflow-hidden">
                <RotatingArcNavbar />
              </div>

              {/* Middle: Normal Bio (unboxed, clean typography) */}
              <div className="flex-1 min-w-0 max-w-xl py-2 px-1 lg:px-4 lg:-translate-x-3">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-white/40">Bio</span>
                  <span className="h-1 w-1 rounded-full bg-white/20" />
                  <span className="text-[10.5px] text-[#3fb950] font-semibold flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#3fb950] animate-pulse" />
                    Open to Opportunities
                  </span>
                </div>
                {student.bio ? (
                  <p className="text-[13.5px] leading-relaxed text-white/75 font-normal">
                    {student.bio}
                  </p>
                ) : (
                  <p className="text-xs text-white/30 italic">No bio added — edit profile to add one.</p>
                )}
              </div>

              {/* Right: SOCIAL Card (replaces Audit Index) */}
              <div className="w-full lg:w-[320px] shrink-0 flex items-center justify-end">
                <ProfileSocialCard />
              </div>
            </div>
          </div>

          {/* ════════════════════════════════════
              KPI STATS — 4 across
          ════════════════════════════════════ */}
          <div className="profile-overview-content grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat
              label="Cumulative CGPA"
              value={cgpa ? cgpa.toFixed(2) : '—'}
              sub={`${verifiedSems}/${student.academics.length} sems verified`}
              icon={<GraduationCap className="h-4 w-4" />}
              tone="accent"
            />
            <Stat
              label="Verified Projects"
              value={`${student.projects.length}/${MAX_PROJECTS}`}
              sub="Teacher approved AST"
              icon={<FolderGit2 className="h-4 w-4" />}
              tone="accent2"
            />
            <Stat
              label="Coding Streak"
              value={`${Math.max(ghStats.current, lcStats.current)}d`}
              sub={`Longest ${Math.max(ghStats.longest, lcStats.longest)}d · GH ${ghStats.current}d · LC ${lcStats.current}d`}
              icon={<Flame className="h-4 w-4" />}
              tone="warn"
            />
            <Stat
              label="Credential Badges"
              value={approved.length}
              sub={`${student.certifications.length} verified certs`}
              icon={<BadgeCheck className="h-4 w-4" />}
              tone="good"
            />
          </div>

          {/* ════════════════════════════════════
              PINNED REPOSITORIES
          ════════════════════════════════════ */}
          <section
            id="projects"
            className="scroll-mt-8 rounded-2xl border border-white/[0.1] bg-white/[0.06] backdrop-blur-xl shadow-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                Pinned Repositories
                <span className="text-xs text-white/45 font-normal">· {student.projects.length} verified</span>
              </h2>
              <Link href="/projects" className="text-xs font-medium text-[#58a6ff] hover:underline inline-flex items-center gap-1">
                Manage all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {student.projects.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {student.projects.map((project, i) => (
                  <ProjectCard key={project.id} project={project} index={i} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<FolderGit2 className="h-5 w-5" />}
                title="No projects pinned"
                body="Pin your best engineering work with a live demo and audited code repository."
                action={<Link href="/projects" className="text-xs font-bold text-[#58a6ff] hover:underline">Add a project</Link>}
              />
            )}
          </section>

          {/* ════════════════════════════════════
              GITHUB ACTIVITY HEATMAP
          ════════════════════════════════════ */}
          <section
            id="coding"
            className="scroll-mt-8 rounded-2xl border border-white/[0.1] bg-white/[0.06] backdrop-blur-xl shadow-xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <GithubIcon className="h-4 w-4 text-[#58a6ff] shrink-0" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-white leading-tight">
                      {ghTotalDisplay} contributions in the last year
                    </h3>
                    {liveStats && (
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2 py-[1px] text-[10px] font-bold',
                          syncPillClasses(liveStats.githubStatus),
                        )}
                      >
                        {syncStatusLabel(liveStats.githubStatus)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/45 mt-0.5">
                    {liveStats
                      ? `${liveStats.githubCommits ?? 0} commits · ${liveStats.githubPrs ?? 0} PRs · ${liveStats.githubRepos ?? 0} public repos · Last: ${ghLastSyncText}`
                      : `Synced nightly via KIET TPO · Last: ${ghLastSyncText}`}
                  </p>
                </div>
              </div>
              <Link href="/coding" className="text-xs font-medium text-[#58a6ff] hover:underline shrink-0">
                Detailed metrics →
              </Link>
            </div>
            {gh.length ? (
              <>
                <div className="overflow-x-auto">
                  <Heatmap days={gh} tone="github" unit="contributions" />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-white/[0.09] bg-white/[0.04] px-4 py-2 text-xs">
                  <span className={cn('truncate', liveStats?.githubError ? 'text-[#f85149]' : 'text-white/55')}>
                    <span className="font-semibold text-white/80">
                      {liveStats?.githubError ? 'Last sync error: ' : liveStats ? 'Live sync summary: ' : 'Latest commit: '}
                    </span>
                    {liveStats?.githubError
                      ? liveStats.githubError
                      : liveStats
                        ? `${ghStats.active} active days · ${liveStats.githubCommits ?? 0} commits · ${liveStats.githubPrs ?? 0} PRs · ${liveStats.githubRepos ?? 0} repos`
                        : student.codingStats?.github?.latestActivity}
                  </span>
                  <span className="ml-3 shrink-0 text-[10px] font-mono font-bold text-[#58a6ff] bg-[#58a6ff]/10 border border-[#58a6ff]/25 px-2 py-0.5 rounded">
                    {liveStats?.githubUsername ? `@${liveStats.githubUsername}` : 'main'}
                  </span>
                </div>
              </>
            ) : (
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title={
                  liveStats?.githubStatus === 'PENDING'
                    ? 'Syncing GitHub activity…'
                    : liveStats?.githubStatus === 'FAILED'
                      ? 'GitHub sync failed'
                      : 'No GitHub sync yet'
                }
                body={
                  liveStats?.githubError
                    ? liveStats.githubError
                    : liveStats
                      ? `Live GitHub count: ${liveStats.githubContributions ?? 0} contributions. Daily calendar will appear once synced.`
                      : 'Link your GitHub username in Settings — commits sync nightly via campus webhook.'
                }
                action={<Link href="/settings" className="text-xs font-bold text-[#58a6ff] hover:underline">Manage GitHub</Link>}
              />
            )}
          </section>

          {/* ════════════════════════════════════
              LEETCODE HEATMAP
          ════════════════════════════════════ */}
          <section
            id="coding-leetcode"
            className="scroll-mt-8 rounded-2xl border border-white/[0.1] bg-white/[0.06] backdrop-blur-xl shadow-xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <Code2 className="h-4 w-4 text-[#ffa116] shrink-0" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-white leading-tight">
                      {liveStats
                        ? `LeetCode — ${liveStats.leetcodeSolved ?? 0} solved · ${lcStats.active} active days`
                        : `LeetCode — ${lcStats.active} active practice days`}
                    </h3>
                    {liveStats && (
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2 py-[1px] text-[10px] font-bold',
                          syncPillClasses(liveStats.leetcodeStatus),
                        )}
                      >
                        {syncStatusLabel(liveStats.leetcodeStatus)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/45 mt-0.5">
                    {liveStats
                      ? `Easy ${liveStats.leetcodeEasy ?? 0} · Med ${liveStats.leetcodeMedium ?? 0} · Hard ${liveStats.leetcodeHard ?? 0} · Streak ${lcStats.current}d (Longest ${lcStats.longest}d) · Last: ${lcLastSyncText}`
                      : `Current streak: ${lcStats.current}d · Longest: ${lcStats.longest}d`}
                  </p>
                </div>
              </div>
              {student.leetcodeHandle && (
                <a
                  href={`https://leetcode.com/u/${student.leetcodeHandle}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-[#58a6ff] hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  @{student.leetcodeHandle} <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            {lc.length ? (
              <>
                <div className="overflow-x-auto">
                  <Heatmap days={lc} tone="leetcode" unit="submissions" />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-white/[0.09] bg-white/[0.04] px-4 py-2 text-xs">
                  <span className={cn('truncate', liveStats?.leetcodeError ? 'text-[#f85149]' : 'text-white/55')}>
                    <span className="font-semibold text-white/80">
                      {liveStats?.leetcodeError ? 'Last sync error: ' : liveStats ? 'Difficulty split: ' : 'Recent solution: '}
                    </span>
                    {liveStats?.leetcodeError
                      ? liveStats.leetcodeError
                      : liveStats
                        ? `Easy ${liveStats.leetcodeEasy ?? 0} · Medium ${liveStats.leetcodeMedium ?? 0} · Hard ${liveStats.leetcodeHard ?? 0}${(liveStats.leetcodeRating ?? 0) > 0 ? ` · Contest Rating ${liveStats.leetcodeRating}` : ''}`
                        : student.codingStats?.leetcode?.latestActivity}
                  </span>
                  <span className="ml-3 shrink-0 text-[10px] font-mono font-bold text-[#ffa116] bg-[#ffa116]/10 border border-[#ffa116]/25 px-2 py-0.5 rounded">
                    {liveStats ? syncStatusLabel(liveStats.leetcodeStatus) : 'Accepted'}
                  </span>
                </div>
              </>
            ) : (
              <EmptyState
                icon={<Code2 className="h-5 w-5" />}
                title={
                  liveStats?.leetcodeStatus === 'PENDING'
                    ? 'Syncing LeetCode activity…'
                    : liveStats?.leetcodeStatus === 'FAILED'
                      ? 'LeetCode sync failed'
                      : 'No LeetCode profile linked'
                }
                body={
                  liveStats?.leetcodeError
                    ? liveStats.leetcodeError
                    : liveStats
                      ? `Live LeetCode count: ${liveStats.leetcodeSolved ?? 0} solved. Daily calendar will appear once synced.`
                      : 'Connect your LeetCode handle in Settings to showcase DSA consistency.'
                }
                action={<Link href="/settings" className="text-xs font-bold text-[#58a6ff] hover:underline">Manage LeetCode</Link>}
              />
            )}

            {liveStats && cfHandleDisplay && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <Trophy className="h-3.5 w-3.5 text-[#58a6ff] shrink-0" />
                  <span className="font-semibold text-white/85">Codeforces</span>
                  <a
                    href={`https://codeforces.com/profile/${cfHandleDisplay}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[#58a6ff] hover:underline"
                  >
                    @{cfHandleDisplay}
                  </a>
                  <span className="text-white/25">·</span>
                  <span className="text-white/55">
                    Rating {liveStats.codeforcesRating ?? 0} ({liveStats.codeforcesRank || 'unrated'}) · Max {liveStats.codeforcesMaxRating ?? 0} · {liveStats.codeforcesSolved ?? 0} solved
                  </span>
                </div>
                <span
                  className={cn(
                    'inline-flex items-center rounded-full border px-2 py-[1px] text-[10px] font-bold shrink-0',
                    syncPillClasses(liveStats.codeforcesStatus),
                  )}
                >
                  {syncStatusLabel(liveStats.codeforcesStatus)}
                </span>
              </div>
            )}
          </section>

          {/* ════════════════════════════════════
              SGPA CHART + ENDORSEMENTS (2-col)
          ════════════════════════════════════ */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4">
            {/* SGPA */}
            <div
              id="academics"
              className="scroll-mt-8 rounded-2xl border border-white/[0.1] bg-white/[0.06] backdrop-blur-xl shadow-xl p-6"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-[#58a6ff]" />
                  <h3 className="text-sm font-bold text-white">SGPA Trajectory</h3>
                </div>
                <Link href="/academics" className="text-xs font-medium text-[#58a6ff] hover:underline">
                  All semesters →
                </Link>
              </div>
              <p className="text-xs text-white/45 mb-4">
                {student.academics.length} semesters · cumulative record
              </p>
              <SgpaChart semesters={student.academics} cgpa={cgpa} height={140} compact />
            </div>

            {/* Endorsements */}
            <div
              id="badges"
              className="scroll-mt-8 rounded-2xl border border-white/[0.1] bg-white/[0.06] backdrop-blur-xl shadow-xl p-6 flex flex-col"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 text-[#3fb950]" />
                  <h3 className="text-sm font-bold text-white">Faculty Endorsements</h3>
                </div>
                <Link href="/badges" className="text-xs font-medium text-[#58a6ff] hover:underline">
                  Catalog →
                </Link>
              </div>

              <div className="flex-1">
                {approved.length ? (
                  <ul className="space-y-2">
                    {approved.map((b) => {
                      const badge = catalog.find((c) => c.id === b.badgeId);
                      if (!badge) return null;
                      return (
                        <li key={b.id} className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] p-2.5 hover:bg-white/[0.08] transition-colors">
                          <BadgeIcon iconUrl={badge.iconUrl} className="!h-9 !w-9 rounded-lg shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-white">{badge.title}</p>
                            <p className="text-[10.5px] text-white/45 mt-0.5">Verified {formatDate(b.verifiedAt)}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-white/40 mt-1">No faculty badges endorsed yet.</p>
                )}
              </div>

              <div id="certifications" className="mt-4 pt-3 border-t border-white/[0.08]">
                <Link href="/certifications" className="flex items-center justify-between text-xs font-medium text-white/45 hover:text-white/80 transition-colors">
                  <span>{student.certifications.length} verified professional certifications</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
