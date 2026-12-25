'use client';

import { useState } from 'react';
import { FlaskConical, Lock, Palette, RotateCcw, ShieldAlert, UserRound } from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { useStudent } from '@/components/store';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { useToast } from '@/components/toast';
import { Button, Card, CardHeader, Chip, Field, PageGrid } from '@/components/ui';
import { ProfileSubnav } from '@/components/ProfileSubnav';
import { isHttpUrl } from '@/lib/utils';

const HANDLE_RE = /^[A-Za-z0-9_.-]{1,50}$/;

function parseHandleOrUrl(key: string, input: string): string | null {
  const raw = input.trim().replace(/^@/, '');
  if (!raw) return null;
  if (HANDLE_RE.test(raw)) return raw;
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    const parts = u.pathname.split('/').filter(Boolean);
    const host = u.hostname.toLowerCase();
    if (key === 'githubHandle' && host.includes('github.com') && parts[0]) return parts[0];
    if (key === 'leetcodeHandle' && host.includes('leetcode.com')) {
      const h = parts[0]?.toLowerCase() === 'u' ? parts[1] : parts[0];
      if (h) return h;
    }
    if (key === 'codeforcesHandle' && host.includes('codeforces.com')) {
      const h = parts[0]?.toLowerCase() === 'profile' ? parts[1] : parts[0];
      if (h) return h;
    }
    if (key === 'codechefHandle' && host.includes('codechef.com')) {
      const h = parts[0]?.toLowerCase() === 'users' ? parts[1] : parts[0];
      if (h) return h;
    }
    if (key === 'gfgHandle' && host.includes('geeksforgeeks.org')) {
      const h = parts[0]?.toLowerCase() === 'user' || parts[0]?.toLowerCase() === 'profile' ? parts[1] : parts[0];
      if (h) return h;
    }
    return null;
  } catch {
    return null;
  }
}

export default function SettingsPage() {
  const { ready } = useStudent();
  // remount the form once persisted data has been loaded so inputs start with real values
  return <SettingsView key={ready ? 'ready' : 'loading'} />;
}

function SettingsView() {
  const { student, updateProfile, setFrozen, resetDemo, source, login, logout, refreshFromBackend, authenticatedRole } = useStudent();
  const toast = useToast();
  const [authEmail, setAuthEmail] = useState('arpit.prajapati@kiet.edu');
  const [authPassword, setAuthPassword] = useState('Password@123');
  const [authBusy, setAuthBusy] = useState(false);

  const handleBackendLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      await login(authEmail, authPassword);
    } finally {
      setAuthBusy(false);
    }
  };

  const [bio, setBio] = useState(student.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(student.avatarUrl ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(student.linkedinUrl ?? '');
  const [xUrl, setXUrl] = useState(student.xUrl ?? '');
  const [handles, setHandles] = useState({
    githubHandle: student.githubHandle ?? '',
    leetcodeHandle: student.leetcodeHandle ?? '',
    codeforcesHandle: student.codeforcesHandle ?? '',
    codechefHandle: student.codechefHandle ?? '',
    gfgHandle: student.gfgHandle ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const locked: [string, string][] = [
    ['Full name', student.name],
    ['Roll number / PRN', student.rollNumber],
    ['Official email', student.email],
    ['Department / branch', student.branch],
    ['Current semester', `Semester ${student.currentSemester}`],
    ['Batch', student.batchYear],
  ];

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (avatarUrl && !isHttpUrl(avatarUrl)) err.avatarUrl = 'Must be a valid http(s) URL';
    if (linkedinUrl && !isHttpUrl(linkedinUrl)) err.linkedinUrl = 'Must be a valid http(s) URL';
    if (xUrl && !isHttpUrl(xUrl)) err.xUrl = 'Must be a valid http(s) URL';
    const parsedHandles: Record<keyof typeof handles, string | null> = {
      githubHandle: null,
      leetcodeHandle: null,
      codeforcesHandle: null,
      codechefHandle: null,
      gfgHandle: null,
    };
    (Object.keys(handles) as (keyof typeof handles)[]).forEach((k) => {
      if (!handles[k].trim()) return;
      const parsed = parseHandleOrUrl(k, handles[k]);
      if (!parsed) err[k] = 'Enter a valid username or profile URL';
      else parsedHandles[k] = parsed;
    });
    setErrors(err);
    if (Object.keys(err).length) return;

    const n = (v: string) => v.trim() || null;
    const ok = updateProfile({
      bio: n(bio),
      avatarUrl: n(avatarUrl),
      linkedinUrl: n(linkedinUrl),
      xUrl: n(xUrl),
      githubHandle: parsedHandles.githubHandle,
      leetcodeHandle: parsedHandles.leetcodeHandle,
      codeforcesHandle: parsedHandles.codeforcesHandle,
      codechefHandle: parsedHandles.codechefHandle,
      gfgHandle: parsedHandles.gfgHandle,
    });
    setHandles({
      githubHandle: parsedHandles.githubHandle ?? '',
      leetcodeHandle: parsedHandles.leetcodeHandle ?? '',
      codeforcesHandle: parsedHandles.codeforcesHandle ?? '',
      codechefHandle: parsedHandles.codechefHandle ?? '',
      gfgHandle: parsedHandles.gfgHandle ?? '',
    });
    if (ok) toast('Profile saved. Coding stats queued for sync.');
  };

  const handleField = (key: keyof typeof handles, label: string, placeholder: string) => (
    <Field label={label} error={errors[key]}>
      <input className="input" value={handles[key]} placeholder={placeholder} onChange={(e) => setHandles({ ...handles, [key]: e.target.value })} />
    </Field>
  );

  return (
    <ProfileSubnav>
      <div className="pb-16 animate-fade-in">
      <PageGrid className="!max-w-none !px-0 !py-0">
      <div className="grid gap-4 lg:gap-5 xl:grid-cols-3">
        <form onSubmit={save} className="grid gap-4 lg:gap-5 xl:col-span-2">
          <Card>
            <CardHeader title="Public profile" subtitle="What recruiters and peers see" icon={<UserRound className="h-4 w-4" />} />
            <div className="flex flex-col gap-5 sm:flex-row">
              <div className="flex flex-col items-center gap-2">
                <Avatar name={student.name} src={isHttpUrl(avatarUrl) ? avatarUrl : null} size={96} />
                <span className="text-[11px] text-muted">Preview</span>
              </div>
              <div className="flex-1 space-y-4">
                <Field label="Avatar URL" error={errors.avatarUrl} hint="Link to a square image. Leave empty to use your initials.">
                  <input className="input" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://…" />
                </Field>
                <Field label={`Bio (${bio.length}/300)`}>
                  <textarea className="input min-h-[96px] resize-y" maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A line or two about what you build and what you’re looking for." />
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Social & coding handles" subtitle="GitHub and LeetCode are synced nightly" icon={<UserRound className="h-4 w-4" />} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="LinkedIn URL" error={errors.linkedinUrl}>
                <input className="input" value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/…" />
              </Field>
              <Field label="X (Twitter) URL" error={errors.xUrl}>
                <input className="input" value={xUrl} onChange={(e) => setXUrl(e.target.value)} placeholder="https://x.com/…" />
              </Field>
              {handleField('githubHandle', 'GitHub username or URL', 'https://github.com/octocat')}
              {handleField('leetcodeHandle', 'LeetCode username or URL', 'https://leetcode.com/u/lee215')}
              {handleField('codeforcesHandle', 'Codeforces handle or URL', 'https://codeforces.com/profile/tourist')}
              {handleField('codechefHandle', 'CodeChef handle or URL', 'gennady')}
              {handleField('gfgHandle', 'GeeksforGeeks handle or URL', 'username')}
            </div>
            <div className="mt-5 flex justify-end">
              <Button type="submit">Save changes</Button>
            </div>
          </Card>
        </form>

        <div className="grid content-start gap-4 lg:gap-5">
          <Card>
            <CardHeader title="College records" subtitle="Managed by the TPO office — read-only" icon={<Lock className="h-4 w-4" />} />
            <dl className="space-y-2.5">
              {locked.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3 rounded-xl border border-line/80 bg-surface2/40 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <dt className="text-[10.5px] uppercase font-bold tracking-wider text-muted">{k}</dt>
                    <dd className="truncate text-xs font-bold text-ink font-mono">{v}</dd>
                  </div>
                  <Lock className="h-3.5 w-3.5 shrink-0 text-muted" />
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-muted font-medium">Spotted an error? Contact Dean Academics or TPO office — student modification is locked for integrity.</p>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title="Appearance & Themes" subtitle="Institutional color systems calibrated for campus readability" icon={<Palette className="h-4 w-4" />} />
        <ThemeSwitcher variant="cards" />
      </Card>

      <Card>
        <CardHeader
          title="Backend Session (Testing)"
          subtitle="Keep Arpit as active user and connect to Express + PostgreSQL"
          icon={<Lock className="h-4 w-4" />}
          action={<Chip tone={source === 'api' ? 'good' : 'warn'}>{source === 'api' ? `Live (${authenticatedRole ?? 'AUTH'})` : 'Preview Mode'}</Chip>}
        />
        {source === 'api' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/80 bg-surface2/40 p-4">
            <div className="text-xs text-muted">
              Connected as <strong className="text-ink">{student.name}</strong> ({student.email}). Profile edits, projects, badges, certifications, and job applications now sync with PostgreSQL.
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => void refreshFromBackend()}>
                Refresh
              </Button>
              <Button size="sm" variant="danger" onClick={() => void logout()}>
                Disconnect
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleBackendLogin} className="grid gap-3 sm:grid-cols-3 sm:items-end">
            <Field label="Email">
              <input className="input" type="email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} />
            </Field>
            <Field label="Password">
              <input className="input" type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} />
            </Field>
            <Button type="submit" disabled={authBusy}>
              {authBusy ? 'Connecting…' : 'Connect to Backend'}
            </Button>
          </form>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Demo Controls"
          subtitle="Preview simulated verification states and fine flags"
          icon={<FlaskConical className="h-4 w-4" />}
          action={<Chip tone={source === 'api' ? 'good' : 'warn'}>{source === 'api' ? 'Live API' : 'Audited Mock'}</Chip>}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-line/80 bg-surface2/40 p-4">
            <div>
              <p className="flex items-center gap-2 text-xs font-bold text-ink">
                <ShieldAlert className="h-4 w-4 text-bad" /> Simulate Fraud Flag
              </p>
              <p className="text-xs text-muted font-medium mt-0.5">Freezes the account, marks trust score, and logs ₹500 fine.</p>
            </div>
            <Button size="sm" variant={student.isAccountFrozen ? 'secondary' : 'danger'} onClick={() => setFrozen(!student.isAccountFrozen)}>
              {student.isAccountFrozen ? 'Unfreeze' : 'Freeze'}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-line/80 bg-surface2/40 p-4">
            <div>
              <p className="flex items-center gap-2 text-xs font-bold text-ink">
                <RotateCcw className="h-4 w-4" /> Reset Demo Data
              </p>
              <p className="text-xs text-muted font-medium mt-0.5">Discards local test edits and restores baseline KIET record.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={resetDemo}>
              Reset
            </Button>
          </div>
        </div>
      </Card>
      </PageGrid>
      </div>
    </ProfileSubnav>
  );
}
