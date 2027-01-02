import { useEffect, useState } from 'react';
import { relativeTime } from '../lib/finance';
import {
  forcePullFromCloud,
  getCloudUser,
  isCloudConfigured,
  pullFromCloud,
  pushToCloud,
  signInWithEmail,
  signOutCloud,
  signUpWithEmail,
  SyncError,
  syncNow,
  type CloudConfig,
  type CloudUser,
  type SyncResult,
} from '../lib/sync';
import { BottomSheet, Segmented } from './ui';

interface Props {
  cloud: CloudConfig;
  dirtyCount: number;
  lastSyncAt?: string;
  onClose: () => void;
  onSchemaMissing: (sql: string) => void;
  toast: (msg: string, isError?: boolean) => void;
}

export default function SyncSheet({
  cloud,
  dirtyCount,
  lastSyncAt,
  onClose,
  onSchemaMissing,
  toast,
}: Props) {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [armedForcePull, setArmedForcePull] = useState(false);

  const configured = isCloudConfigured(cloud);

  useEffect(() => {
    let active = true;
    void getCloudUser(cloud)
      .then((u) => {
        if (active) setUser(u);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [cloud]);

  useEffect(() => {
    if (!armedForcePull) return;
    const t = window.setTimeout(() => setArmedForcePull(false), 3000);
    return () => window.clearTimeout(t);
  }, [armedForcePull]);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      toast('Enter a valid email and password (6+ chars)', true);
      return;
    }
    setBusy('auth');
    try {
      if (authMode === 'signin') {
        const u = await signInWithEmail(cloud, email, password);
        setUser(u);
        setPassword('');
        toast(`Signed in as ${u.email ?? 'user'}`);
      } else {
        const res = await signUpWithEmail(cloud, email, password);
        setPassword('');
        if (res.user) {
          setUser(res.user);
          toast(`Account created & signed in`);
        } else {
          toast('Check your email to confirm your account, then sign in');
          setAuthMode('signin');
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Authentication failed', true);
    } finally {
      setBusy(null);
    }
  }

  async function runOp(label: string, fn: () => Promise<SyncResult>) {
    setBusy(label);
    try {
      const r = await fn();
      toast(
        `${label}: ${r.pushed} pushed, ${r.pulled} pulled${r.createdSchema ? ' · tables created' : ''}`,
      );
      onClose();
    } catch (err) {
      const se = err instanceof SyncError ? err : null;
      if (se?.sql) onSchemaMissing(se.sql);
      toast(se?.message ?? `${label} failed`, true);
    } finally {
      setBusy(null);
    }
  }

  async function handleSignOut() {
    setBusy('signout');
    try {
      await signOutCloud(cloud);
      setUser(null);
      toast('Signed out of cloud sync');
    } finally {
      setBusy(null);
    }
  }

  const mode = !user && configured ? 'page' : 'modal';

  return (
    <BottomSheet title="Cloud Sync" mode={mode} onClose={onClose}>
      {!configured ? (
        <div className="form">
          <p className="muted small" style={{ margin: 0 }}>
            Cloud sync is not configured yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env.local</code> (or Vercel env vars) to enable syncing across devices.
          </p>
          <button type="button" className="cta" onClick={onClose}>
            Got it
          </button>
        </div>
      ) : checking ? (
        <p className="muted small">Checking session…</p>
      ) : !user ? (
        <form className="form" onSubmit={(e) => void handleAuth(e)}>
          <p className="muted small" style={{ margin: 0 }}>
            Sign in with the same email on your PC and phone so both devices share one Supabase source of truth with zero duplicates.
          </p>
          <Segmented
            value={authMode}
            onChange={setAuthMode}
            options={[
              { value: 'signin', label: 'Sign In' },
              { value: 'signup', label: 'Create Account' },
            ]}
          />
          <div>
            <label className="form-label" htmlFor="sync-email">Email</label>
            <input
              id="sync-email"
              type="email"
              autoComplete="email"
              required
              className="field"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="sync-pass">Password</label>
            <input
              id="sync-pass"
              type="password"
              autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
              required
              minLength={6}
              className="field"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="cta" disabled={busy !== null}>
            {busy === 'auth'
              ? 'Please wait…'
              : authMode === 'signin'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>
      ) : (
        <div className="form">
          <div className="glass-card" style={{ padding: '12px 14px', background: 'var(--glass-bg-subtle)' }}>
            <div className="row between" style={{ gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div className="truncate" style={{ fontSize: 13.5, fontWeight: 600 }}>
                  {user.email ?? 'Signed-in account'}
                </div>
                <div className="muted small num" style={{ marginTop: 2 }}>
                  {dirtyCount} local {dirtyCount === 1 ? 'change' : 'changes'} to push
                  {lastSyncAt ? ` · Last synced ${relativeTime(lastSyncAt)}` : ''}
                </div>
              </div>
              <button
                type="button"
                className="link-btn nowrap"
                style={{ color: 'var(--text-muted)' }}
                disabled={busy !== null}
                onClick={() => void handleSignOut()}
              >
                Sign out
              </button>
            </div>
          </div>

          <button
            type="button"
            className="cta"
            disabled={busy !== null}
            onClick={() => void runOp('Synced', () => syncNow(cloud))}
          >
            {busy === 'Synced' ? 'Syncing…' : 'Sync (Pull + Push)'}
          </button>

          <div className="grid-2">
            <button
              type="button"
              className="secondary-btn"
              style={{ justifyContent: 'center', height: 42 }}
              disabled={busy !== null}
              onClick={() => void runOp('Pulled', () => pullFromCloud(cloud))}
            >
              {busy === 'Pulled' ? 'Pulling…' : 'Pull from Cloud'}
            </button>
            <button
              type="button"
              className="secondary-btn"
              style={{ justifyContent: 'center', height: 42 }}
              disabled={busy !== null}
              onClick={() => void runOp('Pushed', () => pushToCloud(cloud))}
            >
              {busy === 'Pushed' ? 'Pushing…' : `Push (${dirtyCount})`}
            </button>
          </div>

          <div className="hair" style={{ textAlign: 'center' }}>
            <button
              type="button"
              className="link-btn"
              style={{ color: armedForcePull ? 'var(--rose)' : 'var(--text-muted)', fontSize: 11.5 }}
              disabled={busy !== null}
              onClick={() => {
                if (!armedForcePull) {
                  setArmedForcePull(true);
                  return;
                }
                setArmedForcePull(false);
                void runOp('Reset to Cloud', () => forcePullFromCloud(cloud));
              }}
            >
              {armedForcePull
                ? 'Tap again to replace local data with Cloud'
                : 'Reset local device to Cloud copy'}
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
