import type { Day } from './utils';

export interface GitHubWeek {
  contributionDays: { date: string; contributionCount: number }[];
}

export interface LiveCodingStats {
  githubUsername?: string | null;
  githubContributions?: number;
  githubCommits?: number;
  githubPrs?: number;
  githubRepos?: number;
  githubFollowers?: number;
  githubCalendar?: GitHubWeek[] | null;
  githubStatus?: string;
  githubLastSyncedAt?: string | null;
  githubError?: string | null;
  leetcodeUsername?: string | null;
  leetcodeSolved?: number;
  leetcodeEasy?: number;
  leetcodeMedium?: number;
  leetcodeHard?: number;
  leetcodeRating?: number;
  leetcodeCalendar?: Record<string, number> | null;
  leetcodeStatus?: string;
  leetcodeLastSyncedAt?: string | null;
  leetcodeError?: string | null;
  codeforcesUsername?: string | null;
  codeforcesRating?: number;
  codeforcesMaxRating?: number;
  codeforcesRank?: string | null;
  codeforcesSolved?: number;
  codeforcesStatus?: string;
  codeforcesLastSyncedAt?: string | null;
  codeforcesError?: string | null;
}

export function githubCalendarToDays(weeks: GitHubWeek[]): Day[] {
  return weeks.flatMap((w) =>
    (w.contributionDays ?? []).map((d) => ({ date: d.date, count: d.contributionCount })),
  );
}

export function leetcodeCalendarToDays(cal: Record<string, number>): Day[] {
  const end = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const map = new Map<string, number>();
  for (const [ts, count] of Object.entries(cal)) {
    const sec = Number(ts);
    if (!Number.isFinite(sec)) continue;
    const key = new Date(sec * 1000).toISOString().slice(0, 10);
    map.set(key, (map.get(key) ?? 0) + (Number(count) || 0));
  }
  const out: Day[] = [];
  for (let i = 364; i >= 0; i--) {
    const date = new Date(end - i * 86400000).toISOString().slice(0, 10);
    out.push({ date, count: map.get(date) ?? 0 });
  }
  return out;
}

export function syncStatusTone(status?: string): 'good' | 'warn' | 'bad' | 'neutral' {
  if (status === 'SYNCED') return 'good';
  if (status === 'PENDING') return 'warn';
  if (status === 'FAILED') return 'bad';
  return 'neutral';
}

export function syncStatusLabel(status?: string): string {
  if (status === 'SYNCED') return 'Synced';
  if (status === 'PENDING') return 'Syncing…';
  if (status === 'FAILED') return 'Failed';
  return 'Idle';
}

export function syncPillClasses(status?: string): string {
  if (status === 'SYNCED') {
    return 'text-[#3fb950] bg-[#238636]/20 border-[#3fb950]/30';
  }
  if (status === 'PENDING') {
    return 'text-[#e3b341] bg-[#d29922]/20 border-[#e3b341]/30';
  }
  if (status === 'FAILED') {
    return 'text-[#f85149] bg-[#f85149]/15 border-[#f85149]/30';
  }
  return 'text-white/60 bg-white/[0.08] border-white/[0.14]';
}
