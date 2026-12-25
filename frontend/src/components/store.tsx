'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DEFAULT_ROLL_NO,
  applyRemoteBadge,
  createRemoteCertification,
  createRemoteProject,
  deleteRemoteCertification,
  deleteRemoteProject,
  fetchBadgeCatalog,
  fetchCurrentUser,
  fetchStudent,
  isLive,
  loginUser,
  logoutUser,
  updateRemoteProfile,
  updateRemoteProject,
} from '@/lib/api';
import { BADGE_CATALOG, MOCK_STUDENT } from '@/lib/mock-data';
import type { AcademicSemester, Badge, Certification, EditableProfileFields, Project, Student } from '@/lib/types';
import { MAX_PROJECTS, uid } from '@/lib/utils';
import { useToast } from './toast';

const KEY = 'sp:student:v1';

export type SemesterInput = Omit<AcademicSemester, 'id' | 'auditStatus' | 'auditedBy' | 'teacherReview'> & { id?: string };
export type ProjectInput = Omit<Project, 'id' | 'createdAt' | 'aiPlagScore' | 'isTeacherApproved' | 'teacherRemarks'> & { id?: string };
export type CertificationInput = Omit<Certification, 'id'> & { isInternalCourse?: boolean; certificateHash?: string | null };

interface StudentCtx {
  student: Student;
  studentDbId: string | null;
  catalog: Badge[];
  ready: boolean;
  source: 'mock' | 'api';
  authenticatedRole: string | null;
  updateProfile: (patch: Partial<EditableProfileFields>) => boolean;
  saveSemester: (input: SemesterInput) => boolean;
  removeSemester: (id: string) => boolean;
  saveProject: (input: ProjectInput) => boolean;
  removeProject: (id: string) => boolean;
  requestBadge: (badgeId: string, proofUrl: string) => boolean;
  withdrawBadge: (badgeId: string) => boolean;
  addCertification: (input: CertificationInput) => boolean;
  removeCertification: (id: string) => boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshFromBackend: () => Promise<void>;
  /** demo helpers (what a TPO "FLAGGED_FRAUD" click does server-side) */
  setFrozen: (frozen: boolean) => void;
  resetDemo: () => void;
}

const Ctx = createContext<StudentCtx | null>(null);

function handleToUrl(base: string, handle: string | null | undefined): string | null | undefined {
  if (handle === undefined) return undefined;
  if (!handle?.trim()) return null;
  const cleaned = handle.trim();
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) return cleaned;
  return `${base}${cleaned.replace(/^@/, '')}`;
}

export function StudentProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  // Arpit Prajapati (MOCK_STUDENT) always stays the default current user
  const [student, setStudent] = useState<Student>(MOCK_STUDENT);
  const [studentDbId, setStudentDbId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<Badge[]>(BADGE_CATALOG);
  const [ready, setReady] = useState(false);
  const [source, setSource] = useState<'mock' | 'api'>('mock');
  const [authenticatedRole, setAuthenticatedRole] = useState<string | null>(null);
  const hydrated = useRef(false);

  const loadFromBackend = useCallback(async () => {
    if (!isLive) return false;
    const me = await fetchCurrentUser();
    if (!me?.data) {
      setAuthenticatedRole(null);
      return false;
    }

    setAuthenticatedRole(me.data.role);

    const [remoteStudent, remoteCatalog] = await Promise.all([
      fetchStudent(DEFAULT_ROLL_NO),
      fetchBadgeCatalog(),
    ]);

    if (remoteCatalog && remoteCatalog.length > 0) {
      setCatalog(remoteCatalog);
    }

    if (remoteStudent) {
      setStudent(remoteStudent.student);
      setStudentDbId(remoteStudent.dbId);
      setSource('api');
      return true;
    }

    return false;
  }, []);

  /* Hydrate: live authenticated API first (keeps Arpit), otherwise localStorage, otherwise mock Arpit. */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let connected = false;
      if (isLive) {
        connected = await loadFromBackend();
      }
      if (!connected && !cancelled) {
        try {
          const raw = localStorage.getItem(KEY);
          if (raw) setStudent({ ...MOCK_STUDENT, ...(JSON.parse(raw) as Student) });
        } catch {
          /* ignore corrupt storage */
        }
      }
      if (!cancelled) {
        hydrated.current = true;
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadFromBackend]);

  /* Persist demo edits locally when not connected to live DB. */
  useEffect(() => {
    if (!hydrated.current || source === 'api') return;
    try {
      localStorage.setItem(KEY, JSON.stringify(student));
    } catch {
      /* quota */
    }
  }, [student, source]);

  const login = useCallback<StudentCtx['login']>(
    async (email, password) => {
      const res = await loginUser(email, password);
      if (!res.ok || !res.body?.data?.user) {
        toast(res.body?.message || 'Login failed. Check backend/DB status and credentials.', 'error');
        return false;
      }
      const connected = await loadFromBackend();
      if (connected) {
        toast(`Connected live as ${res.body.data.user.email} (${res.body.data.user.role})`, 'success');
      } else {
        toast(`Logged in (${res.body.data.user.role}), keeping Arpit profile preview.`, 'info');
      }
      return true;
    },
    [loadFromBackend, toast],
  );

  const logout = useCallback<StudentCtx['logout']>(async () => {
    await logoutUser();
    setAuthenticatedRole(null);
    setSource('mock');
    setStudentDbId(null);
    setStudent(MOCK_STUDENT);
    toast('Disconnected from backend session — showing Arpit preview.', 'info');
  }, [toast]);

  const refreshFromBackend = useCallback<StudentCtx['refreshFromBackend']>(async () => {
    const ok = await loadFromBackend();
    if (ok) toast('Synced latest profile data from backend.', 'success');
    else toast('Backend not reachable or not logged in.', 'info');
  }, [loadFromBackend, toast]);

  const guard = useCallback(() => {
    if (student.isAccountFrozen) {
      toast('Your account is frozen. Contact the TPO office to resolve the audit.', 'error');
      return false;
    }
    return true;
  }, [student.isAccountFrozen, toast]);

  const updateProfile = useCallback<StudentCtx['updateProfile']>(
    (patch) => {
      if (!guard()) return false;
      setStudent((s) => ({ ...s, ...patch }));
      if (source === 'api' && studentDbId) {
        const body: Record<string, unknown> = {};
        if ('bio' in patch) body.bio = patch.bio;
        if ('avatarUrl' in patch) body.avatarUrl = patch.avatarUrl;
        if ('linkedinUrl' in patch) body.linkedinUrl = patch.linkedinUrl;
        if ('xUrl' in patch) body.xUrl = patch.xUrl;
        if ('githubHandle' in patch) body.githubUrl = handleToUrl('https://github.com/', patch.githubHandle);
        if ('leetcodeHandle' in patch) body.leetcodeUrl = handleToUrl('https://leetcode.com/u/', patch.leetcodeHandle);
        if ('codeforcesHandle' in patch) body.codeforcesUrl = handleToUrl('https://codeforces.com/profile/', patch.codeforcesHandle);
        if ('codechefHandle' in patch) body.codechefUrl = handleToUrl('https://www.codechef.com/users/', patch.codechefHandle);
        void updateRemoteProfile(studentDbId, body).then((res) => {
          if (res.ok && res.body?.syncQueued && Object.keys(res.body.syncQueued).length > 0) {
            toast('Coding stats queued for background sync.', 'success');
          }
        });
      }
      return true;
    },
    [guard, source, studentDbId, toast],
  );

  const saveSemester = useCallback<StudentCtx['saveSemester']>(
    (input) => {
      if (!guard()) return false;
      setStudent((s) => {
        const existing = s.academics.find((a) => a.semesterNumber === input.semesterNumber);
        const next: AcademicSemester = existing
          ? { ...existing, ...input, id: existing.id, auditStatus: 'SELF_DECLARED', auditedBy: null }
          : { ...input, id: uid(), auditStatus: 'SELF_DECLARED', auditedBy: null, teacherReview: null };
        const rest = s.academics.filter((a) => a.semesterNumber !== input.semesterNumber);
        return { ...s, academics: [...rest, next].sort((a, b) => a.semesterNumber - b.semesterNumber) };
      });
      return true;
    },
    [guard],
  );

  const removeSemester = useCallback<StudentCtx['removeSemester']>(
    (id) => {
      if (!guard()) return false;
      setStudent((s) => ({ ...s, academics: s.academics.filter((a) => a.id !== id) }));
      return true;
    },
    [guard],
  );

  const saveProject = useCallback<StudentCtx['saveProject']>(
    (input) => {
      if (!guard()) return false;
      if (!input.id && student.projects.length >= MAX_PROJECTS) {
        toast(`You can pin at most ${MAX_PROJECTS} projects. Remove one first.`, 'error');
        return false;
      }
      const tempId = input.id ?? uid();
      setStudent((s) => {
        if (input.id) {
          return { ...s, projects: s.projects.map((p) => (p.id === input.id ? { ...p, ...input, id: p.id } : p)) };
        }
        const project: Project = {
          ...input,
          id: tempId,
          createdAt: new Date().toISOString(),
          aiPlagScore: null,
          isTeacherApproved: false,
          teacherRemarks: null,
        };
        return { ...s, projects: [...s.projects, project] };
      });
      if (source === 'api' && studentDbId) {
        const payload = {
          studentId: studentDbId,
          title: input.title,
          tagline: input.shortTagline,
          description: input.markdownContent,
          githubUrl: input.githubRepoUrl || null,
          demoUrl: input.liveDemoUrl || null,
          techStack: input.techStack,
        };
        if (input.id) {
          void updateRemoteProject(studentDbId, input.id, payload);
        } else {
          void createRemoteProject(payload).then((res) => {
            if (res.ok && res.body?.data?.id) {
              const realId = res.body.data.id;
              setStudent((s) => ({
                ...s,
                projects: s.projects.map((p) => (p.id === tempId ? { ...p, id: realId } : p)),
              }));
            }
          });
        }
      }
      return true;
    },
    [guard, student.projects.length, source, studentDbId, toast],
  );

  const removeProject = useCallback<StudentCtx['removeProject']>(
    (id) => {
      if (!guard()) return false;
      setStudent((s) => ({ ...s, projects: s.projects.filter((p) => p.id !== id) }));
      if (source === 'api' && studentDbId) {
        void deleteRemoteProject(studentDbId, id);
      }
      return true;
    },
    [guard, source, studentDbId],
  );

  const requestBadge = useCallback<StudentCtx['requestBadge']>(
    (badgeId, proofUrl) => {
      if (!guard()) return false;
      setStudent((s) => {
        const rest = s.badges.filter((b) => b.badgeId !== badgeId);
        return { ...s, badges: [...rest, { id: uid(), badgeId, status: 'PENDING', proofUrl }] };
      });
      if (source === 'api' && studentDbId) {
        void applyRemoteBadge(badgeId, proofUrl, studentDbId);
      }
      return true;
    },
    [guard, source, studentDbId],
  );

  const withdrawBadge = useCallback<StudentCtx['withdrawBadge']>(
    (badgeId) => {
      if (!guard()) return false;
      setStudent((s) => ({ ...s, badges: s.badges.filter((b) => b.badgeId !== badgeId) }));
      return true;
    },
    [guard],
  );

  const addCertification = useCallback<StudentCtx['addCertification']>(
    (input) => {
      if (!guard()) return false;
      const tempId = uid();
      setStudent((s) => ({
        ...s,
        certifications: [
          ...s.certifications,
          {
            ...input,
            id: tempId,
            isInternalCourse: input.isInternalCourse ?? false,
            certificateHash: input.certificateHash ?? null,
          },
        ],
      }));
      if (source === 'api' && studentDbId) {
        void createRemoteCertification({
          studentId: studentDbId,
          title: input.title,
          issuer: input.issuingOrg,
          credentialUrl: input.credentialUrl || null,
          issuedAt: input.issueDate || null,
        }).then((res) => {
          if (res.ok && res.body?.data?.id) {
            const realId = res.body.data.id;
            setStudent((s) => ({
              ...s,
              certifications: s.certifications.map((c) => (c.id === tempId ? { ...c, id: realId } : c)),
            }));
          }
        });
      }
      return true;
    },
    [guard, source, studentDbId],
  );

  const removeCertification = useCallback<StudentCtx['removeCertification']>(
    (id) => {
      if (!guard()) return false;
      setStudent((s) => ({ ...s, certifications: s.certifications.filter((c) => c.id !== id) }));
      if (source === 'api' && studentDbId) {
        void deleteRemoteCertification(studentDbId, id);
      }
      return true;
    },
    [guard, source, studentDbId],
  );

  const setFrozen = useCallback((frozen: boolean) => {
    setStudent((s) => ({
      ...s,
      isAccountFrozen: frozen,
      pendingFine: frozen ? 500 : 0,
      fraudRemarks: frozen ? 'Fake academic marks detected during verification.' : null,
    }));
  }, []);

  const resetDemo = useCallback(() => {
    setStudent(MOCK_STUDENT);
    setSource('mock');
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    toast('Demo data restored.', 'info');
  }, [toast]);

  const value = useMemo<StudentCtx>(
    () => ({
      student,
      studentDbId,
      catalog,
      ready,
      source,
      authenticatedRole,
      updateProfile,
      saveSemester,
      removeSemester,
      saveProject,
      removeProject,
      requestBadge,
      withdrawBadge,
      addCertification,
      removeCertification,
      login,
      logout,
      refreshFromBackend,
      setFrozen,
      resetDemo,
    }),
    [
      student,
      studentDbId,
      catalog,
      ready,
      source,
      authenticatedRole,
      updateProfile,
      saveSemester,
      removeSemester,
      saveProject,
      removeProject,
      requestBadge,
      withdrawBadge,
      addCertification,
      removeCertification,
      login,
      logout,
      refreshFromBackend,
      setFrozen,
      resetDemo,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStudent() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStudent must be used inside <StudentProvider>');
  return ctx;
}
