import { MOCK_STUDENT } from './mock-data';
import type { AcademicSemester, Badge, Certification, Project, Student, StudentBadge } from './types';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/$/, '');
export const isLive = API_URL.length > 0;
export const DEFAULT_ROLL_NO = process.env.NEXT_PUBLIC_DEFAULT_ROLL_NO ?? MOCK_STUDENT.rollNumber;

export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  meta?: Record<string, unknown>;
  syncQueued?: Record<string, string>;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<ApiEnvelope<T> | null> {
  if (!isLive) return null;
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
    if (!res.ok || !json) return null;
    return json;
  } catch {
    return null;
  }
}

export async function requestWithStatus<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ ok: boolean; status: number; body: ApiEnvelope<T> | null }> {
  if (!isLive) return { ok: false, status: 0, body: null };
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
    return { ok: res.ok, status: res.status, body: json };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

// ============================================================================
// AUTH & CURRENT USER
// ============================================================================
export interface AuthUser {
  id: string;
  email: string;
  role: 'ADMIN' | 'STUDENT' | 'TEACHER' | 'DEAN' | 'TPO';
}

export async function loginUser(email: string, password: string) {
  return requestWithStatus<{ user: AuthUser }>('POST', '/api/auth/login', { email, password });
}

export async function logoutUser() {
  return requestWithStatus<null>('POST', '/api/auth/logout');
}

export async function fetchCurrentUser() {
  return request<AuthUser>('GET', '/api/users/me');
}

// ============================================================================
// STUDENT FULL PROFILE & PORTFOLIO
// ============================================================================
interface BackendAcademicRecord {
  id: string;
  semester: number;
  sgpa: number;
  cgpa: number;
  backlogs: number;
  isVerified: boolean;
}

interface BackendProject {
  id: string;
  title: string;
  tagline?: string | null;
  description: string;
  githubUrl?: string | null;
  demoUrl?: string | null;
  techStack: string[];
  isPinned: boolean;
  isVerified: boolean;
  createdAt: string;
}

interface BackendCertification {
  id: string;
  title: string;
  issuer: string;
  credentialId?: string | null;
  credentialUrl?: string | null;
  certificateUrl?: string | null;
  issuedAt?: string | null;
  isVerified: boolean;
}

interface BackendStudentBadge {
  id: string;
  badgeId?: string | null;
  title: string;
  proofUrl?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  awardedBy?: string | null;
  awardedAt?: string | null;
}

interface BackendFullStudent {
  id: string;
  name: string;
  email: string;
  rollNumber: string;
  branch: string;
  batch: number;
  currentSemester?: number | null;
  studentProfile?: {
    username: string;
    bio?: string | null;
    avatarUrl?: string | null;
    githubUrl?: string | null;
    linkedinUrl?: string | null;
    leetcodeUrl?: string | null;
    codeforcesUrl?: string | null;
    codechefUrl?: string | null;
    xUrl?: string | null;
  } | null;
  academicRecords?: BackendAcademicRecord[];
  projects?: BackendProject[];
  certifications?: BackendCertification[];
  badges?: BackendStudentBadge[];
  stats?: {
    githubLastSyncedAt?: string | null;
    leetcodeLastSyncedAt?: string | null;
    codeforcesLastSyncedAt?: string | null;
    [key: string]: unknown;
  } | null;
  summary?: Record<string, number>;
}

function handleFromUrl(url: string | null | undefined, stripPrefix?: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`);
    const parts = u.pathname.split('/').filter(Boolean);
    if (stripPrefix && parts[0]?.toLowerCase() === stripPrefix) return parts[1] ?? null;
    return parts[0] ?? null;
  } catch {
    return url.trim() || null;
  }
}

export function mapBackendStudentToUi(raw: BackendFullStudent): { student: Student; dbId: string } {
  const sp = raw.studentProfile;
  const academics: AcademicSemester[] = (raw.academicRecords ?? []).map((a) => ({
    id: a.id,
    semesterNumber: a.semester,
    sgpa: a.sgpa,
    cgpaCumulative: a.cgpa,
    activeBacklogs: a.backlogs,
    deadBacklogs: 0,
    auditStatus: a.isVerified ? 'VERIFIED' : 'SELF_DECLARED',
    auditedBy: a.isVerified ? 'exam-cell' : null,
    teacherReview: a.isVerified ? 'Official university record verified by Exam Cell.' : null,
  }));

  const projects: Project[] = (raw.projects ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    shortTagline: p.tagline ?? '',
    markdownContent: p.description,
    techStack: p.techStack ?? [],
    githubRepoUrl: p.githubUrl ?? null,
    liveDemoUrl: p.demoUrl ?? null,
    aiPlagScore: null,
    isTeacherApproved: p.isVerified,
    teacherRemarks: null,
    createdAt: p.createdAt,
  }));

  const certifications: Certification[] = (raw.certifications ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    issuingOrg: c.issuer,
    isInternalCourse: false,
    certificateHash: null,
    credentialUrl: c.credentialUrl ?? c.certificateUrl ?? null,
    issueDate: c.issuedAt ?? new Date().toISOString(),
  }));

  const badges: StudentBadge[] = (raw.badges ?? []).map((b) => ({
    id: b.id,
    badgeId: b.badgeId ?? b.id,
    status: b.status,
    proofUrl: b.proofUrl ?? '',
    verifiedBy: b.reviewedBy ?? b.awardedBy ?? null,
    verifiedAt: b.reviewedAt ?? b.awardedAt ?? null,
  }));

  return {
    dbId: raw.id,
    student: {
      ...MOCK_STUDENT,
      id: raw.id,
      name: raw.name,
      email: raw.email,
      rollNumber: raw.rollNumber,
      branch: raw.branch,
      currentSemester: raw.currentSemester ?? MOCK_STUDENT.currentSemester,
      batchYear: `${raw.batch - 4}–${raw.batch}`,
      avatarUrl: sp?.avatarUrl ?? null,
      bio: sp?.bio ?? MOCK_STUDENT.bio,
      linkedinUrl: sp?.linkedinUrl ?? MOCK_STUDENT.linkedinUrl,
      xUrl: sp?.xUrl ?? MOCK_STUDENT.xUrl,
      githubHandle: handleFromUrl(sp?.githubUrl) ?? MOCK_STUDENT.githubHandle,
      leetcodeHandle: handleFromUrl(sp?.leetcodeUrl, 'u') ?? MOCK_STUDENT.leetcodeHandle,
      codeforcesHandle: handleFromUrl(sp?.codeforcesUrl, 'profile') ?? MOCK_STUDENT.codeforcesHandle,
      codechefHandle: handleFromUrl(sp?.codechefUrl, 'users') ?? MOCK_STUDENT.codechefHandle,
      academics: academics.length > 0 ? academics : MOCK_STUDENT.academics,
      projects: projects.length > 0 ? projects : MOCK_STUDENT.projects,
      certifications: certifications.length > 0 ? certifications : MOCK_STUDENT.certifications,
      badges: badges.length > 0 ? badges : MOCK_STUDENT.badges,
      lastStatsSync:
        raw.stats?.githubLastSyncedAt ??
        raw.stats?.leetcodeLastSyncedAt ??
        raw.stats?.codeforcesLastSyncedAt ??
        MOCK_STUDENT.lastStatsSync,
    },
  };
}

export async function fetchStudent(rollNo: string): Promise<{ student: Student; dbId: string } | null> {
  const res = await request<BackendFullStudent>('GET', `/api/students/${encodeURIComponent(rollNo)}/full`);
  if (!res?.data) return null;
  return mapBackendStudentToUi(res.data);
}

export async function fetchBadgeCatalog(): Promise<Badge[] | null> {
  const res = await request<Array<{ id: string; title: string; description: string; imageUrl?: string | null; category?: string | null }>>(
    'GET',
    '/api/badges/catalog',
  );
  if (!res?.data) return null;
  return res.data.map((b) => {
    const rawCat = (b.category ?? 'DEV').toUpperCase();
    const category: Badge['category'] =
      rawCat === 'DSA' || rawCat === 'OPEN_SOURCE' || rawCat === 'COMPETITIVE' ? rawCat : 'DEV';
    return {
      id: b.id,
      title: b.title,
      description: b.description,
      iconUrl: b.imageUrl ?? 'lucide:award',
      category,
    };
  });
}

export async function updateRemoteProfile(studentId: string, body: Record<string, unknown>) {
  return requestWithStatus('PATCH', `/api/profiles/${encodeURIComponent(studentId)}`, body);
}

export async function createRemoteProject(body: Record<string, unknown>) {
  return requestWithStatus<BackendProject>('POST', '/api/projects/add', body);
}

export async function updateRemoteProject(studentId: string, projectId: string, body: Record<string, unknown>) {
  return requestWithStatus<BackendProject>(
    'PATCH',
    `/api/projects/${encodeURIComponent(studentId)}/${encodeURIComponent(projectId)}`,
    body,
  );
}

export async function deleteRemoteProject(studentId: string, projectId: string) {
  return requestWithStatus(
    'DELETE',
    `/api/projects/${encodeURIComponent(studentId)}/${encodeURIComponent(projectId)}`,
  );
}

export async function createRemoteCertification(body: Record<string, unknown>) {
  return requestWithStatus<BackendCertification>('POST', '/api/certifications/add', body);
}

export async function deleteRemoteCertification(studentId: string, certificationId: string) {
  return requestWithStatus(
    'DELETE',
    `/api/certifications/${encodeURIComponent(studentId)}/${encodeURIComponent(certificationId)}`,
  );
}

export async function applyRemoteBadge(badgeId: string, proofUrl: string, studentId?: string) {
  return requestWithStatus('POST', '/api/badges/apply', { badgeId, proofUrl, studentId });
}

// Legacy upload helpers (kept exported for academics page compatibility)
export async function getUploadUrl(_sem: number) {
  return null as { uploadUrl: string; fileUrl: string } | null;
}

export async function putToPresignedUrl(uploadUrl: string, file: File) {
  try {
    const res = await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/pdf' } });
    return res.ok;
  } catch {
    return false;
  }
}

export function pushRemote(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) {
  void request(method, path, body);
}

// ============================================================================
// ALUMNI API
// ============================================================================
export interface BackendAlumniItem {
  id: string;
  name: string;
  avatarUrl?: string | null;
  company: string;
  role: string;
  batch: string;
  passoutYear: number;
  branch: string;
  domain: string;
  skills: string[];
  linkedinUrl: string;
  verifiedByTpo: boolean;
}

export async function fetchAlumniList(params: {
  search?: string;
  company?: string;
  domain?: string;
  batch?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.company && params.company !== 'ALL') qs.set('company', params.company);
  if (params.domain && params.domain !== 'ALL') qs.set('domain', params.domain);
  if (params.batch && params.batch !== 'ALL') qs.set('batch', params.batch);
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 50));
  return request<BackendAlumniItem[]>('GET', `/api/alumni?${qs.toString()}`);
}

export async function fetchAlumniStats() {
  return request<unknown>('GET', '/api/alumni/stats') as Promise<{
    success: boolean;
    stats?: {
      totalVerified: number;
      totalCompanies: number;
      companies?: string[];
      domains?: string[];
      batches?: string[];
    };
  } | null>;
}

// ============================================================================
// JOBS & PLACEMENT ENGINE API
// ============================================================================
export async function fetchJobDrives(params: { page?: number; limit?: number; search?: string; category?: string } = {}) {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 50));
  if (params.search) qs.set('search', params.search);
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  return request<Array<Record<string, unknown>>>('GET', `/api/jobs/drives?${qs.toString()}`);
}

export async function fetchOffCampusJobs(params: { page?: number; limit?: number; search?: string } = {}) {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 50));
  if (params.search) qs.set('search', params.search);
  return request<Array<Record<string, unknown>>>('GET', `/api/jobs/offcampus?${qs.toString()}`);
}

export async function fetchJobApplications() {
  return request<Array<Record<string, unknown>>>('GET', '/api/jobs/applications');
}

export async function applyToJobDriveRemote(driveId: string) {
  return requestWithStatus<Record<string, unknown>>('POST', `/api/jobs/drives/${encodeURIComponent(driveId)}/apply`);
}

export async function withdrawJobApplicationRemote(appId: string) {
  return requestWithStatus('DELETE', `/api/jobs/applications/${encodeURIComponent(appId)}`);
}

export async function acceptJobOfferRemote(appId: string) {
  return requestWithStatus<Record<string, unknown>>('PATCH', `/api/jobs/applications/${encodeURIComponent(appId)}/accept`);
}

// ============================================================================
// COURSES API
// ============================================================================
export interface BackendCourse {
  id: string;
  slug: string;
  title: string;
  category: string;
  overview: string;
  thumbnailUrl?: string | null;
  skills: string[];
  rating: number;
  reviewCount: number;
  lessonsCount: number;
  studentsCount: number;
  labHours: number;
  isRecommended?: boolean;
  matchScore?: number;
  matchReason?: string;
}

export async function fetchCoursesList(params: { category?: string; sortBy?: string; page?: number; limit?: number } = {}) {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 24));
  if (params.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params.sortBy && params.sortBy !== 'default') qs.set('sortBy', params.sortBy);
  return request<BackendCourse[]>('GET', `/api/courses?${qs.toString()}`);
}

export async function fetchRecommendedCourses() {
  return request<BackendCourse[]>('GET', '/api/courses/recommended');
}

// ============================================================================
// FEED API
// ============================================================================
export async function fetchFeedPostsRemote(filter?: string, page = 1, limit = 20) {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (filter && filter !== 'ALL') qs.set('filter', filter);
  return request<{ posts: Array<Record<string, unknown>>; pagination?: Record<string, unknown> }>(
    'GET',
    `/api/feed?${qs.toString()}`,
  );
}

export async function createFeedPostRemote(body: { type?: string; content: string; hashtags?: string[] }) {
  return requestWithStatus<Record<string, unknown>>('POST', '/api/feed', body);
}

export async function deleteFeedPostRemote(postId: string) {
  return requestWithStatus('DELETE', `/api/feed/${encodeURIComponent(postId)}`);
}

// ============================================================================
// LEADERBOARD & STATS API
// ============================================================================
export interface BackendLeaderboardRow {
  id: string;
  name: string;
  rollNumber: string;
  branch: string;
  batch: number;
  avatarUrl: string | null;
  username: string | null;
  rank: number;
  previousRank: number | null;
  delta: number;
  overallScore: number;
  breakdown: {
    academic: number;
    leetcode: number;
    github: number;
    codeforces: number;
    followers: number;
  };
  verifiedCgpa: number;
  isAcademicVerified: boolean;
  activeBacklogs: number;
  githubHandle: string | null;
  githubContributions: number;
  githubCommits: number;
  githubPrs: number;
  githubRepos: number;
  leetcodeHandle: string | null;
  leetcodeSolved: number;
  leetcodeEasy: number;
  leetcodeMedium: number;
  leetcodeHard: number;
  leetcodeRating: number;
  codeforcesHandle: string | null;
  codeforcesRating: number;
  codeforcesMaxRating: number;
  codeforcesSolved: number;
  followersCount: number;
  lastRankedAt: string | null;
  syncStatus: {
    github: string;
    leetcode: string;
    codeforces: string;
  };
}

export async function fetchLeaderboard(params: {
  metric: string;
  department: string;
  batch: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams({
    metric: params.metric,
    department: params.department,
    batch: params.batch,
    page: String(params.page ?? 1),
    limit: String(params.limit ?? 100),
  });
  if (params.search?.trim()) qs.set('search', params.search.trim());
  return request<BackendLeaderboardRow[]>('GET', `/api/leaderboard?${qs.toString()}`);
}

export async function fetchStudentStatsRemote(studentId: string) {
  return request<Record<string, unknown> | null>('GET', `/api/leaderboard/stats/${encodeURIComponent(studentId)}`);
}
