export type RankMetric = 'OVERALL' | 'ACADEMIC' | 'LEETCODE' | 'GITHUB' | 'CODING';

export type DepartmentCode = 'CSE' | 'IT' | 'CS-AI' | 'ECE' | 'EE' | 'ME' | 'CE';

export interface RankStudentRecord {
  id: string;
  name: string;
  rollNumber: string;
  branch: DepartmentCode;
  batch: number; // Graduation year: 2026, 2027, 2028, 2029
  yearLabel: '1st Year' | '2nd Year' | '3rd Year' | '4th Year';
  avatarUrl: string | null;
  verifiedCgpa: number;
  isAcademicVerified: boolean;
  activeBacklogs: number;
  leetcodeHandle: string | null;
  leetcodeSolved: number;
  leetcodeEasy: number;
  leetcodeMedium: number;
  leetcodeHard: number;
  leetcodeRating: number;
  githubHandle: string | null;
  githubContributions: number; // Past 1 year calendar total
  githubCommits: number;
  githubPrs: number;
  githubRepos: number;
  codeforcesHandle: string | null;
  codeforcesRating: number;
  codeforcesMaxRating: number;
  codeforcesSolved: number;
  codechefRating: number | null;
  followersCount: number;
  lastSyncedAt: string;
  // Yesterday's rank snapshots (used for daily delta indicators)
  previousOverallRank: number;
  previousAcademicRank: number;
  previousLeetcodeRank: number;
  previousGithubRank: number;
  previousCodingRank: number;
}

export interface NormalizedBreakdown {
  academic: number;   // 0–100
  leetcode: number;   // 0–100
  github: number;     // 0–100
  codeforces: number; // 0–100
  followers: number;  // 0–100
}

export interface RankedStudent extends RankStudentRecord {
  overallScore: number; // 0–100 weighted composite
  breakdown: NormalizedBreakdown;
  rank: number;
  previousRank: number;
  delta: number; // positive = moved UP, negative = moved DOWN
}

// Weights sum to 1.00 (followers capped at 5% so social popularity cannot beat academics/coding)
export const OVERALL_WEIGHTS = {
  academic: 0.35,
  leetcode: 0.30,
  github: 0.20,
  codeforces: 0.10,
  followers: 0.05,
} as const;

export const SCORE_CAPS = {
  cgpa: 10,
  leetcodeSolved: 800,
  githubContributions: 1200, // Log-damped cap discourages commit farming
  codeforcesRating: 2100,
  followers: 400,
} as const;

export const DEPARTMENTS: { value: 'ALL' | DepartmentCode; label: string; short: string }[] = [
  { value: 'ALL', label: 'All departments', short: 'All' },
  { value: 'CSE', label: 'Computer Science (CSE)', short: 'CSE' },
  { value: 'IT', label: 'Information Technology (IT)', short: 'IT' },
  { value: 'CS-AI', label: 'CSE — AI & ML (CS-AI)', short: 'CS-AI' },
  { value: 'ECE', label: 'Electronics & Comm. (ECE)', short: 'ECE' },
  { value: 'EE', label: 'Electrical Engg. (EE)', short: 'EE' },
  { value: 'ME', label: 'Mechanical Engg. (ME)', short: 'ME' },
  { value: 'CE', label: 'Civil Engg. (CE)', short: 'CE' },
];

export const BATCH_YEARS: { value: string; label: string }[] = [
  { value: 'ALL', label: 'All years' },
  { value: '2026', label: '4th Year · Batch 2026' },
  { value: '2027', label: '3rd Year · Batch 2027' },
  { value: '2028', label: '2nd Year · Batch 2028' },
  { value: '2029', label: '1st Year · Batch 2029' },
];

export const METRIC_META: Record<
  RankMetric,
  { label: string; shortLabel: string; description: string; unitLabel: string }
> = {
  OVERALL: {
    label: 'Overall',
    shortLabel: 'Overall',
    description: 'Composite 0–100 score combining verified CGPA, LeetCode, GitHub, Codeforces & capped followers.',
    unitLabel: 'score',
  },
  ACADEMIC: {
    label: 'Academics',
    shortLabel: 'CGPA',
    description: 'Cumulative verified CGPA across completed semesters (official Exam Cell records).',
    unitLabel: 'CGPA',
  },
  LEETCODE: {
    label: 'LeetCode',
    shortLabel: 'LeetCode',
    description: 'Total unique accepted problems on LeetCode, tie-broken by contest rating.',
    unitLabel: 'solved',
  },
  GITHUB: {
    label: 'GitHub',
    shortLabel: 'GitHub',
    description: 'Total 1-year contribution calendar count on GitHub, tie-broken by merged PRs & commits.',
    unitLabel: 'contributions',
  },
  CODING: {
    label: 'Coding (CF)',
    shortLabel: 'Codeforces',
    description: 'Current Codeforces rating, tie-broken by peak rating and unique problems solved.',
    unitLabel: 'rating',
  },
};

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Normalizes raw heterogeneous metrics onto a fair 0–100 scale.
 * GitHub contributions & followers use logarithmic damping to reduce gaming.
 */
export function computeScoreBreakdown(s: RankStudentRecord): {
  overallScore: number;
  breakdown: NormalizedBreakdown;
} {
  const academic = s.isAcademicVerified ? clamp((s.verifiedCgpa / SCORE_CAPS.cgpa) * 100) : 0;

  // Weighted LeetCode mix keeps hard/medium effort fairly rewarded alongside total volume
  const weightedLc = s.leetcodeEasy * 0.7 + s.leetcodeMedium * 1.15 + s.leetcodeHard * 1.8;
  const leetcode = clamp((weightedLc / (SCORE_CAPS.leetcodeSolved * 1.05)) * 100);

  const github =
    s.githubContributions > 0
      ? clamp((Math.log10(1 + s.githubContributions) / Math.log10(1 + SCORE_CAPS.githubContributions)) * 100)
      : 0;

  const codeforces =
    s.codeforcesRating > 0
      ? clamp((s.codeforcesRating / SCORE_CAPS.codeforcesRating) * 100)
      : 0;

  const followers =
    s.followersCount > 0
      ? clamp((Math.log10(1 + s.followersCount) / Math.log10(1 + SCORE_CAPS.followers)) * 100)
      : 0;

  const overallScore = Number(
    (
      academic * OVERALL_WEIGHTS.academic +
      leetcode * OVERALL_WEIGHTS.leetcode +
      github * OVERALL_WEIGHTS.github +
      codeforces * OVERALL_WEIGHTS.codeforces +
      followers * OVERALL_WEIGHTS.followers
    ).toFixed(1)
  );

  return {
    overallScore,
    breakdown: {
      academic: Math.round(academic),
      leetcode: Math.round(leetcode),
      github: Math.round(github),
      codeforces: Math.round(codeforces),
      followers: Math.round(followers),
    },
  };
}

export function getMetricPrimaryValue(s: RankedStudent, metric: RankMetric): number {
  switch (metric) {
    case 'ACADEMIC':
      return s.verifiedCgpa;
    case 'LEETCODE':
      return s.leetcodeSolved;
    case 'GITHUB':
      return s.githubContributions;
    case 'CODING':
      return s.codeforcesRating;
    case 'OVERALL':
    default:
      return s.overallScore;
  }
}

function getPreviousRankField(s: RankStudentRecord, metric: RankMetric): number {
  switch (metric) {
    case 'ACADEMIC':
      return s.previousAcademicRank;
    case 'LEETCODE':
      return s.previousLeetcodeRank;
    case 'GITHUB':
      return s.previousGithubRank;
    case 'CODING':
      return s.previousCodingRank;
    case 'OVERALL':
    default:
      return s.previousOverallRank;
  }
}

export function formatPrimaryMetric(s: RankedStudent, metric: RankMetric): string {
  switch (metric) {
    case 'ACADEMIC':
      return s.verifiedCgpa.toFixed(2);
    case 'LEETCODE':
      return s.leetcodeSolved.toLocaleString('en-IN');
    case 'GITHUB':
      return s.githubContributions.toLocaleString('en-IN');
    case 'CODING':
      return s.codeforcesRating > 0 ? s.codeforcesRating.toLocaleString('en-IN') : 'Unrated';
    case 'OVERALL':
    default:
      return s.overallScore.toFixed(1);
  }
}

/**
 * Sorts and assigns DENSE_RANK for the given cohort & metric.
 */
export function rankStudents(
  records: RankStudentRecord[],
  metric: RankMetric
): RankedStudent[] {
  const enriched = records.map((r) => {
    const { overallScore, breakdown } = computeScoreBreakdown(r);
    return { ...r, overallScore, breakdown };
  });

  enriched.sort((a, b) => {
    if (metric === 'ACADEMIC') {
      return b.verifiedCgpa - a.verifiedCgpa || b.overallScore - a.overallScore;
    }
    if (metric === 'LEETCODE') {
      return b.leetcodeSolved - a.leetcodeSolved || b.leetcodeRating - a.leetcodeRating;
    }
    if (metric === 'GITHUB') {
      return b.githubContributions - a.githubContributions || b.githubPrs - a.githubPrs;
    }
    if (metric === 'CODING') {
      return (
        b.codeforcesRating - a.codeforcesRating ||
        b.codeforcesMaxRating - a.codeforcesMaxRating ||
        b.codeforcesSolved - a.codeforcesSolved
      );
    }
    return b.overallScore - a.overallScore || b.verifiedCgpa - a.verifiedCgpa;
  });

  let currentRank = 0;
  let lastKey: string | null = null;

  return enriched.map((item, idx) => {
    const key =
      metric === 'ACADEMIC'
        ? item.verifiedCgpa.toFixed(2)
        : metric === 'LEETCODE'
          ? String(item.leetcodeSolved)
          : metric === 'GITHUB'
            ? String(item.githubContributions)
            : metric === 'CODING'
              ? String(item.codeforcesRating)
              : item.overallScore.toFixed(1);

    if (key !== lastKey) {
      currentRank = idx + 1;
      lastKey = key;
    }

    const previousRank = getPreviousRankField(item, metric);
    return {
      ...item,
      rank: currentRank,
      previousRank,
      delta: previousRank - currentRank,
    };
  });
}

// ============================================================================
// Preview Dataset (24 KIET students — replaced by GET /api/leaderboard later)
// Includes Arpit Prajapati (MOCK_STUDENT) for live "Your Standing" strip.
// ============================================================================
export const LAST_SYNC_LABEL = 'Today, 7:45 AM IST';
export const TOTAL_CAMPUS_LINKED = 1482;

export const RANKINGS_PREVIEW_DATA: RankStudentRecord[] = [
  {
    id: 'rk-01',
    name: 'Ananya Sharma',
    rollNumber: '2200290100018',
    branch: 'CSE',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 9.48,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'ananya_sharma',
    leetcodeSolved: 782,
    leetcodeEasy: 210,
    leetcodeMedium: 412,
    leetcodeHard: 160,
    leetcodeRating: 2146,
    githubHandle: 'ananya-dev',
    githubContributions: 1184,
    githubCommits: 964,
    githubPrs: 128,
    githubRepos: 44,
    codeforcesHandle: 'ananya_cf',
    codeforcesRating: 1842,
    codeforcesMaxRating: 1915,
    codeforcesSolved: 642,
    codechefRating: 1968,
    followersCount: 318,
    lastSyncedAt: '2026-12-25T07:12:00+05:30',
    previousOverallRank: 1,
    previousAcademicRank: 1,
    previousLeetcodeRank: 2,
    previousGithubRank: 2,
    previousCodingRank: 2,
  },
  {
    id: 'rk-02',
    name: 'Rohan Verma',
    rollNumber: '2200290130089',
    branch: 'CS-AI',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 9.12,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'rohan_verma',
    leetcodeSolved: 845,
    leetcodeEasy: 260,
    leetcodeMedium: 430,
    leetcodeHard: 155,
    leetcodeRating: 2218,
    githubHandle: 'rohanverma-ai',
    githubContributions: 932,
    githubCommits: 780,
    githubPrs: 96,
    githubRepos: 38,
    codeforcesHandle: 'rohan_v',
    codeforcesRating: 1924,
    codeforcesMaxRating: 1960,
    codeforcesSolved: 718,
    codechefRating: 2041,
    followersCount: 284,
    lastSyncedAt: '2026-12-25T06:58:00+05:30',
    previousOverallRank: 3,
    previousAcademicRank: 5,
    previousLeetcodeRank: 1,
    previousGithubRank: 4,
    previousCodingRank: 1,
  },
  {
    id: 'rk-03',
    name: 'Siddharth Mishra',
    rollNumber: '2200290120041',
    branch: 'IT',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.95,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'sid_mishra',
    leetcodeSolved: 694,
    leetcodeEasy: 198,
    leetcodeMedium: 374,
    leetcodeHard: 122,
    leetcodeRating: 1986,
    githubHandle: 'siddharth-m',
    githubContributions: 1340,
    githubCommits: 1090,
    githubPrs: 164,
    githubRepos: 56,
    codeforcesHandle: 'sid_cf',
    codeforcesRating: 1684,
    codeforcesMaxRating: 1732,
    codeforcesSolved: 495,
    codechefRating: 1844,
    followersCount: 392,
    lastSyncedAt: '2026-12-25T07:04:00+05:30',
    previousOverallRank: 2,
    previousAcademicRank: 7,
    previousLeetcodeRank: 3,
    previousGithubRank: 1,
    previousCodingRank: 4,
  },
  {
    id: 'rk-04',
    name: 'Priya Nair',
    rollNumber: '2200290100112',
    branch: 'CSE',
    batch: 2027,
    yearLabel: '3rd Year',
    avatarUrl: null,
    verifiedCgpa: 9.36,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'priyanair',
    leetcodeSolved: 618,
    leetcodeEasy: 224,
    leetcodeMedium: 312,
    leetcodeHard: 82,
    leetcodeRating: 1894,
    githubHandle: 'priya-nair',
    githubContributions: 760,
    githubCommits: 642,
    githubPrs: 74,
    githubRepos: 29,
    codeforcesHandle: 'priya_cf',
    codeforcesRating: 1598,
    codeforcesMaxRating: 1645,
    codeforcesSolved: 382,
    codechefRating: 1782,
    followersCount: 204,
    lastSyncedAt: '2026-12-25T06:42:00+05:30',
    previousOverallRank: 6,
    previousAcademicRank: 2,
    previousLeetcodeRank: 6,
    previousGithubRank: 7,
    previousCodingRank: 6,
  },
  {
    id: 'rk-05',
    name: 'Kabir Malhotra',
    rollNumber: '2200290100077',
    branch: 'CSE',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.68,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'kabir_m',
    leetcodeSolved: 662,
    leetcodeEasy: 180,
    leetcodeMedium: 366,
    leetcodeHard: 116,
    leetcodeRating: 2024,
    githubHandle: 'kabirmalhotra',
    githubContributions: 848,
    githubCommits: 702,
    githubPrs: 92,
    githubRepos: 34,
    codeforcesHandle: 'kabir_cp',
    codeforcesRating: 1765,
    codeforcesMaxRating: 1802,
    codeforcesSolved: 540,
    codechefRating: 1890,
    followersCount: 162,
    lastSyncedAt: '2026-12-25T07:19:00+05:30',
    previousOverallRank: 4,
    previousAcademicRank: 11,
    previousLeetcodeRank: 4,
    previousGithubRank: 5,
    previousCodingRank: 3,
  },
  {
    id: 'rk-06',
    name: 'Sneha Kulkarni',
    rollNumber: '2200290130024',
    branch: 'CS-AI',
    batch: 2027,
    yearLabel: '3rd Year',
    avatarUrl: null,
    verifiedCgpa: 9.21,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'sneha_k',
    leetcodeSolved: 548,
    leetcodeEasy: 190,
    leetcodeMedium: 282,
    leetcodeHard: 76,
    leetcodeRating: 1812,
    githubHandle: 'snehakulkarni',
    githubContributions: 1015,
    githubCommits: 834,
    githubPrs: 112,
    githubRepos: 41,
    codeforcesHandle: 'sneha_cf',
    codeforcesRating: 1476,
    codeforcesMaxRating: 1510,
    codeforcesSolved: 298,
    codechefRating: 1680,
    followersCount: 238,
    lastSyncedAt: '2026-12-25T06:51:00+05:30',
    previousOverallRank: 5,
    previousAcademicRank: 3,
    previousLeetcodeRank: 8,
    previousGithubRank: 3,
    previousCodingRank: 8,
  },
  {
    id: 'rk-07',
    name: 'Devansh Tiwari',
    rollNumber: '2200290310019',
    branch: 'ECE',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.84,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'devansh_t',
    leetcodeSolved: 604,
    leetcodeEasy: 214,
    leetcodeMedium: 304,
    leetcodeHard: 86,
    leetcodeRating: 1865,
    githubHandle: 'devanshtiwari',
    githubContributions: 612,
    githubCommits: 518,
    githubPrs: 54,
    githubRepos: 27,
    codeforcesHandle: 'devansh_ec',
    codeforcesRating: 1612,
    codeforcesMaxRating: 1658,
    codeforcesSolved: 412,
    codechefRating: 1754,
    followersCount: 118,
    lastSyncedAt: '2026-12-25T06:34:00+05:30',
    previousOverallRank: 9,
    previousAcademicRank: 8,
    previousLeetcodeRank: 7,
    previousGithubRank: 11,
    previousCodingRank: 5,
  },
  {
    id: 'sp-0001',
    name: 'Arpit Prajapati',
    rollNumber: '2100290100045',
    branch: 'CSE',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.43,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'arpit_dev',
    leetcodeSolved: 526,
    leetcodeEasy: 184,
    leetcodeMedium: 276,
    leetcodeHard: 66,
    leetcodeRating: 1742,
    githubHandle: 'arpit',
    githubContributions: 826,
    githubCommits: 690,
    githubPrs: 88,
    githubRepos: 32,
    codeforcesHandle: 'arpit_cf',
    codeforcesRating: 1312,
    codeforcesMaxRating: 1358,
    codeforcesSolved: 244,
    codechefRating: 1624,
    followersCount: 194,
    lastSyncedAt: '2026-12-25T07:14:00+05:30',
    previousOverallRank: 10,
    previousAcademicRank: 15,
    previousLeetcodeRank: 10,
    previousGithubRank: 6,
    previousCodingRank: 12,
  },
  {
    id: 'rk-09',
    name: 'Ishita Gupta',
    rollNumber: '2200290120063',
    branch: 'IT',
    batch: 2027,
    yearLabel: '3rd Year',
    avatarUrl: null,
    verifiedCgpa: 9.08,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'ishita_g',
    leetcodeSolved: 492,
    leetcodeEasy: 178,
    leetcodeMedium: 254,
    leetcodeHard: 60,
    leetcodeRating: 1768,
    githubHandle: 'ishitagupta',
    githubContributions: 714,
    githubCommits: 608,
    githubPrs: 66,
    githubRepos: 26,
    codeforcesHandle: 'ishita_cf',
    codeforcesRating: 1418,
    codeforcesMaxRating: 1448,
    codeforcesSolved: 276,
    codechefRating: 1612,
    followersCount: 146,
    lastSyncedAt: '2026-12-25T06:28:00+05:30',
    previousOverallRank: 8,
    previousAcademicRank: 6,
    previousLeetcodeRank: 11,
    previousGithubRank: 8,
    previousCodingRank: 10,
  },
  {
    id: 'rk-10',
    name: 'Harshvardhan Singh',
    rollNumber: '2200290100156',
    branch: 'CSE',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.21,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'harsh_singh',
    leetcodeSolved: 632,
    leetcodeEasy: 242,
    leetcodeMedium: 318,
    leetcodeHard: 72,
    leetcodeRating: 1824,
    githubHandle: 'harshsingh-dev',
    githubContributions: 540,
    githubCommits: 462,
    githubPrs: 42,
    githubRepos: 22,
    codeforcesHandle: 'harsh_cf',
    codeforcesRating: 1524,
    codeforcesMaxRating: 1580,
    codeforcesSolved: 356,
    codechefRating: 1710,
    followersCount: 92,
    lastSyncedAt: '2026-12-25T06:15:00+05:30',
    previousOverallRank: 11,
    previousAcademicRank: 18,
    previousLeetcodeRank: 5,
    previousGithubRank: 14,
    previousCodingRank: 7,
  },
  {
    id: 'rk-11',
    name: 'Meera Joshi',
    rollNumber: '2200290310072',
    branch: 'ECE',
    batch: 2027,
    yearLabel: '3rd Year',
    avatarUrl: null,
    verifiedCgpa: 9.18,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'meera_j',
    leetcodeSolved: 412,
    leetcodeEasy: 162,
    leetcodeMedium: 206,
    leetcodeHard: 44,
    leetcodeRating: 1648,
    githubHandle: 'meerajoshi',
    githubContributions: 688,
    githubCommits: 582,
    githubPrs: 58,
    githubRepos: 24,
    codeforcesHandle: 'meera_cf',
    codeforcesRating: 1364,
    codeforcesMaxRating: 1392,
    codeforcesSolved: 215,
    codechefRating: 1540,
    followersCount: 158,
    lastSyncedAt: '2026-12-25T06:22:00+05:30',
    previousOverallRank: 13,
    previousAcademicRank: 4,
    previousLeetcodeRank: 13,
    previousGithubRank: 9,
    previousCodingRank: 11,
  },
  {
    id: 'rk-12',
    name: 'Aarav Bansal',
    rollNumber: '2300290100021',
    branch: 'CSE',
    batch: 2028,
    yearLabel: '2nd Year',
    avatarUrl: null,
    verifiedCgpa: 8.79,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'aarav_b',
    leetcodeSolved: 445,
    leetcodeEasy: 174,
    leetcodeMedium: 222,
    leetcodeHard: 49,
    leetcodeRating: 1692,
    githubHandle: 'aaravbansal',
    githubContributions: 634,
    githubCommits: 540,
    githubPrs: 52,
    githubRepos: 19,
    codeforcesHandle: 'aarav_cf',
    codeforcesRating: 1442,
    codeforcesMaxRating: 1468,
    codeforcesSolved: 268,
    codechefRating: 1605,
    followersCount: 86,
    lastSyncedAt: '2026-12-25T06:09:00+05:30',
    previousOverallRank: 14,
    previousAcademicRank: 9,
    previousLeetcodeRank: 12,
    previousGithubRank: 10,
    previousCodingRank: 9,
  },
  {
    id: 'rk-13',
    name: 'Tanvi Saxena',
    rollNumber: '2200290120098',
    branch: 'IT',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.72,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'tanvi_s',
    leetcodeSolved: 542,
    leetcodeEasy: 228,
    leetcodeMedium: 264,
    leetcodeHard: 50,
    leetcodeRating: 1704,
    githubHandle: 'tanvisaxena',
    githubContributions: 486,
    githubCommits: 412,
    githubPrs: 36,
    githubRepos: 21,
    codeforcesHandle: 'tanvi_cf',
    codeforcesRating: 1284,
    codeforcesMaxRating: 1320,
    codeforcesSolved: 196,
    codechefRating: 1510,
    followersCount: 132,
    lastSyncedAt: '2026-12-25T05:54:00+05:30',
    previousOverallRank: 12,
    previousAcademicRank: 10,
    previousLeetcodeRank: 9,
    previousGithubRank: 15,
    previousCodingRank: 13,
  },
  {
    id: 'rk-14',
    name: 'Nikhil Chaudhary',
    rollNumber: '2200290210033',
    branch: 'EE',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.61,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'nikhil_ee',
    leetcodeSolved: 386,
    leetcodeEasy: 156,
    leetcodeMedium: 192,
    leetcodeHard: 38,
    leetcodeRating: 1612,
    githubHandle: 'nikhil-ch',
    githubContributions: 562,
    githubCommits: 488,
    githubPrs: 39,
    githubRepos: 18,
    codeforcesHandle: 'nikhil_cf',
    codeforcesRating: 1245,
    codeforcesMaxRating: 1290,
    codeforcesSolved: 184,
    codechefRating: null,
    followersCount: 74,
    lastSyncedAt: '2026-12-25T05:48:00+05:30',
    previousOverallRank: 16,
    previousAcademicRank: 12,
    previousLeetcodeRank: 15,
    previousGithubRank: 12,
    previousCodingRank: 14,
  },
  {
    id: 'rk-15',
    name: 'Riya Agarwal',
    rollNumber: '2300290130048',
    branch: 'CS-AI',
    batch: 2028,
    yearLabel: '2nd Year',
    avatarUrl: null,
    verifiedCgpa: 8.54,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'riya_ag',
    leetcodeSolved: 348,
    leetcodeEasy: 144,
    leetcodeMedium: 170,
    leetcodeHard: 34,
    leetcodeRating: 1584,
    githubHandle: 'riyaagarwal',
    githubContributions: 554,
    githubCommits: 470,
    githubPrs: 48,
    githubRepos: 22,
    codeforcesHandle: 'riya_cf',
    codeforcesRating: 1218,
    codeforcesMaxRating: 1248,
    codeforcesSolved: 162,
    codechefRating: 1478,
    followersCount: 188,
    lastSyncedAt: '2026-12-25T05:40:00+05:30',
    previousOverallRank: 17,
    previousAcademicRank: 13,
    previousLeetcodeRank: 17,
    previousGithubRank: 13,
    previousCodingRank: 15,
  },
  {
    id: 'rk-16',
    name: 'Kunal Deshmukh',
    rollNumber: '2200290400015',
    branch: 'ME',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.49,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'kunal_me',
    leetcodeSolved: 294,
    leetcodeEasy: 136,
    leetcodeMedium: 134,
    leetcodeHard: 24,
    leetcodeRating: 1538,
    githubHandle: 'kunal-deshmukh',
    githubContributions: 412,
    githubCommits: 356,
    githubPrs: 28,
    githubRepos: 16,
    codeforcesHandle: 'kunal_cf',
    codeforcesRating: 1186,
    codeforcesMaxRating: 1212,
    codeforcesSolved: 142,
    codechefRating: 1412,
    followersCount: 64,
    lastSyncedAt: '2026-12-25T05:33:00+05:30',
    previousOverallRank: 18,
    previousAcademicRank: 14,
    previousLeetcodeRank: 18,
    previousGithubRank: 17,
    previousCodingRank: 16,
  },
  {
    id: 'rk-17',
    name: 'Aditi Rao',
    rollNumber: '2200290100188',
    branch: 'CSE',
    batch: 2027,
    yearLabel: '3rd Year',
    avatarUrl: null,
    verifiedCgpa: 8.38,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'aditi_rao',
    leetcodeSolved: 406,
    leetcodeEasy: 172,
    leetcodeMedium: 196,
    leetcodeHard: 38,
    leetcodeRating: 1622,
    githubHandle: 'aditirao',
    githubContributions: 388,
    githubCommits: 320,
    githubPrs: 34,
    githubRepos: 17,
    codeforcesHandle: 'aditi_cf',
    codeforcesRating: 1142,
    codeforcesMaxRating: 1190,
    codeforcesSolved: 136,
    codechefRating: 1396,
    followersCount: 112,
    lastSyncedAt: '2026-12-25T05:27:00+05:30',
    previousOverallRank: 15,
    previousAcademicRank: 16,
    previousLeetcodeRank: 14,
    previousGithubRank: 18,
    previousCodingRank: 17,
  },
  {
    id: 'rk-18',
    name: 'Yashwant Kumar',
    rollNumber: '2200290310114',
    branch: 'ECE',
    batch: 2027,
    yearLabel: '3rd Year',
    avatarUrl: null,
    verifiedCgpa: 8.04,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'yash_ece',
    leetcodeSolved: 358,
    leetcodeEasy: 154,
    leetcodeMedium: 174,
    leetcodeHard: 30,
    leetcodeRating: 1554,
    githubHandle: 'yashwant-k',
    githubContributions: 432,
    githubCommits: 368,
    githubPrs: 26,
    githubRepos: 15,
    codeforcesHandle: 'yash_cf',
    codeforcesRating: 1098,
    codeforcesMaxRating: 1140,
    codeforcesSolved: 122,
    codechefRating: 1352,
    followersCount: 58,
    lastSyncedAt: '2026-12-25T05:20:00+05:30',
    previousOverallRank: 19,
    previousAcademicRank: 20,
    previousLeetcodeRank: 16,
    previousGithubRank: 16,
    previousCodingRank: 18,
  },
  {
    id: 'rk-19',
    name: 'Shruti Pandey',
    rollNumber: '2300290120077',
    branch: 'IT',
    batch: 2028,
    yearLabel: '2nd Year',
    avatarUrl: null,
    verifiedCgpa: 8.28,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'shruti_p',
    leetcodeSolved: 274,
    leetcodeEasy: 126,
    leetcodeMedium: 128,
    leetcodeHard: 20,
    leetcodeRating: 1492,
    githubHandle: 'shrutipandey',
    githubContributions: 342,
    githubCommits: 292,
    githubPrs: 24,
    githubRepos: 14,
    codeforcesHandle: 'shruti_cf',
    codeforcesRating: 1044,
    codeforcesMaxRating: 1086,
    codeforcesSolved: 98,
    codechefRating: null,
    followersCount: 104,
    lastSyncedAt: '2026-12-25T05:11:00+05:30',
    previousOverallRank: 20,
    previousAcademicRank: 17,
    previousLeetcodeRank: 19,
    previousGithubRank: 19,
    previousCodingRank: 19,
  },
  {
    id: 'rk-20',
    name: 'Pranav Dubey',
    rollNumber: '2200290000042',
    branch: 'CE',
    batch: 2026,
    yearLabel: '4th Year',
    avatarUrl: null,
    verifiedCgpa: 8.15,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'pranav_ce',
    leetcodeSolved: 218,
    leetcodeEasy: 110,
    leetcodeMedium: 96,
    leetcodeHard: 12,
    leetcodeRating: 1446,
    githubHandle: 'pranavdubey',
    githubContributions: 268,
    githubCommits: 230,
    githubPrs: 16,
    githubRepos: 11,
    codeforcesHandle: 'pranav_cf',
    codeforcesRating: 964,
    codeforcesMaxRating: 998,
    codeforcesSolved: 74,
    codechefRating: null,
    followersCount: 48,
    lastSyncedAt: '2026-12-25T04:56:00+05:30',
    previousOverallRank: 21,
    previousAcademicRank: 19,
    previousLeetcodeRank: 21,
    previousGithubRank: 21,
    previousCodingRank: 20,
  },
  {
    id: 'rk-21',
    name: 'Vanshika Jain',
    rollNumber: '2400290100064',
    branch: 'CSE',
    batch: 2029,
    yearLabel: '1st Year',
    avatarUrl: null,
    verifiedCgpa: 7.92,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'vanshika_j',
    leetcodeSolved: 234,
    leetcodeEasy: 132,
    leetcodeMedium: 90,
    leetcodeHard: 12,
    leetcodeRating: 1468,
    githubHandle: 'vanshikajain',
    githubContributions: 296,
    githubCommits: 248,
    githubPrs: 18,
    githubRepos: 12,
    codeforcesHandle: 'vanshika_cf',
    codeforcesRating: 912,
    codeforcesMaxRating: 940,
    codeforcesSolved: 68,
    codechefRating: 1280,
    followersCount: 82,
    lastSyncedAt: '2026-12-25T04:48:00+05:30',
    previousOverallRank: 22,
    previousAcademicRank: 21,
    previousLeetcodeRank: 20,
    previousGithubRank: 20,
    previousCodingRank: 21,
  },
  {
    id: 'rk-22',
    name: 'Mohit Rawat',
    rollNumber: '2300290210061',
    branch: 'EE',
    batch: 2028,
    yearLabel: '2nd Year',
    avatarUrl: null,
    verifiedCgpa: 7.84,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'mohit_rawat',
    leetcodeSolved: 176,
    leetcodeEasy: 98,
    leetcodeMedium: 68,
    leetcodeHard: 10,
    leetcodeRating: 1408,
    githubHandle: 'mohitrawat',
    githubContributions: 214,
    githubCommits: 184,
    githubPrs: 12,
    githubRepos: 10,
    codeforcesHandle: 'mohit_cf',
    codeforcesRating: 842,
    codeforcesMaxRating: 874,
    codeforcesSolved: 52,
    codechefRating: null,
    followersCount: 39,
    lastSyncedAt: '2026-12-25T04:39:00+05:30',
    previousOverallRank: 23,
    previousAcademicRank: 22,
    previousLeetcodeRank: 22,
    previousGithubRank: 22,
    previousCodingRank: 22,
  },
  {
    id: 'rk-23',
    name: 'Ayush Mishra',
    rollNumber: '2400290400083',
    branch: 'ME',
    batch: 2029,
    yearLabel: '1st Year',
    avatarUrl: null,
    verifiedCgpa: 7.62,
    isAcademicVerified: true,
    activeBacklogs: 0,
    leetcodeHandle: 'ayush_m',
    leetcodeSolved: 142,
    leetcodeEasy: 84,
    leetcodeMedium: 52,
    leetcodeHard: 6,
    leetcodeRating: 0,
    githubHandle: 'ayushmishra',
    githubContributions: 178,
    githubCommits: 152,
    githubPrs: 8,
    githubRepos: 8,
    codeforcesHandle: null,
    codeforcesRating: 0,
    codeforcesMaxRating: 0,
    codeforcesSolved: 0,
    codechefRating: null,
    followersCount: 28,
    lastSyncedAt: '2026-12-25T04:32:00+05:30',
    previousOverallRank: 24,
    previousAcademicRank: 23,
    previousLeetcodeRank: 23,
    previousGithubRank: 23,
    previousCodingRank: 23,
  },
  {
    id: 'rk-24',
    name: 'Kavya Saini',
    rollNumber: '2400290000091',
    branch: 'CE',
    batch: 2029,
    yearLabel: '1st Year',
    avatarUrl: null,
    verifiedCgpa: 7.45,
    isAcademicVerified: true,
    activeBacklogs: 1,
    leetcodeHandle: 'kavya_saini',
    leetcodeSolved: 108,
    leetcodeEasy: 72,
    leetcodeMedium: 32,
    leetcodeHard: 4,
    leetcodeRating: 0,
    githubHandle: 'kavyasaini',
    githubContributions: 132,
    githubCommits: 118,
    githubPrs: 5,
    githubRepos: 6,
    codeforcesHandle: null,
    codeforcesRating: 0,
    codeforcesMaxRating: 0,
    codeforcesSolved: 0,
    codechefRating: null,
    followersCount: 22,
    lastSyncedAt: '2026-12-25T04:20:00+05:30',
    previousOverallRank: 24,
    previousAcademicRank: 24,
    previousLeetcodeRank: 24,
    previousGithubRank: 24,
    previousCodingRank: 24,
  },
];
