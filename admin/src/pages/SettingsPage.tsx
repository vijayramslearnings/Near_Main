import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link2, LogOut, Monitor, Moon, ShieldCheck, Sun, UserRound, Wifi, WifiOff } from 'lucide-react';
import { BASE_URL, api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useRealtime } from '../context/RealtimeContext';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  DetailRow,
  Field,
  Input,
  PageHeader,
  cn,
} from '../components/ui';

export function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Your profile, password and workspace preferences."
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <ProfileCard key={user?.id} initialName={user?.name ?? ''} initialPhone={user?.phone ?? ''} email={user?.email ?? ''} onRefresh={refreshUser} />
        <PasswordCard />
        <AppearanceCard />
        <WorkspaceCard onLogout={logout} />
      </div>
    </div>
  );
}

function ProfileCard({
  initialName,
  initialPhone,
  email,
  onRefresh,
}: {
  initialName: string;
  initialPhone: string;
  email: string;
  onRefresh: () => Promise<unknown>;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dirty = name.trim() !== initialName || phone.trim() !== initialPhone;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const payload: { name?: string; phone?: string } = {};
    if (name.trim() && name.trim() !== initialName) payload.name = name.trim();
    if (phone.trim() && phone.trim() !== initialPhone) payload.phone = phone.trim();
    if (Object.keys(payload).length === 0) {
      setError('Change your name or phone number first.');
      return;
    }
    if (payload.name !== undefined && payload.name.length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (payload.phone !== undefined && (payload.phone.length < 6 || payload.phone.length > 20)) {
      setError('Phone number must be between 6 and 20 characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.updateProfile(payload);
      await onRefresh();
      toast('Your profile was updated.', { tone: 'success', title: 'Saved' });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Profile" description="How your name appears across the admin console." />
      <form onSubmit={onSubmit} className="space-y-4 p-5" noValidate>
        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </p>
        )}
        <div className="flex items-center gap-3">
          <Avatar name={name || initialName} className="h-12 w-12 text-sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{name || initialName}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">Administrator</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="settings-name" required>
            <Input
              id="settings-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              autoComplete="name"
            />
          </Field>
          <Field label="Phone" htmlFor="settings-phone" hint="6–20 characters. Used for contact only.">
            <Input
              id="settings-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              maxLength={20}
              autoComplete="tel"
              placeholder="+251…"
            />
          </Field>
          <Field label="Email address" htmlFor="settings-email" hint="Sign-in email can't be changed here." className="sm:col-span-2">
            <Input id="settings-email" value={email} readOnly disabled />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={saving} disabled={!dirty}>
            Save profile
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { toast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setError('The new password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('The new password must be different from the current password.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('Use your new password the next time you sign in.', { tone: 'success', title: 'Password updated' });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Change password" description="Choose a strong password you don't use elsewhere." />
      <form onSubmit={onSubmit} className="space-y-4 p-5" noValidate>
        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </p>
        )}
        <Field label="Current password" htmlFor="settings-current-password" required>
          <Input
            id="settings-current-password"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New password" htmlFor="settings-new-password" required hint="At least 8 characters.">
            <Input
              id="settings-new-password"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Confirm new password" htmlFor="settings-confirm-password" required>
            <Input
              id="settings-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
            />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={saving} disabled={!currentPassword || !newPassword || !confirmPassword}>
            Update password
          </Button>
        </div>
      </form>
    </Card>
  );
}

function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  return (
    <Card>
      <CardHeader title="Appearance" description="The dashboard ships with a light and a dark theme." />
      <div className="grid gap-3 p-5 sm:grid-cols-2">
        {(
          [
            { value: 'light', label: 'Light', description: 'Bright, clean workspace.', icon: Sun },
            { value: 'dark', label: 'Dark', description: 'Easier on the eyes at night.', icon: Moon },
          ] as const
        ).map((option) => {
          const active = theme === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setTheme(option.value)}
              aria-pressed={active}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-4 text-left transition',
                active
                  ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-500/10'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/60',
              )}
            >
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                  active
                    ? 'bg-brand-600 text-white dark:bg-brand-500'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                )}
              >
                <option.icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {option.label}
                  {active && <Badge tone="violet">Active</Badge>}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{option.description}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="border-t border-slate-200/80 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <Monitor className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
        Your choice is remembered in this browser. Before you pick one, the dashboard follows your system setting.
      </div>
    </Card>
  );
}

function WorkspaceCard({ onLogout }: { onLogout: () => void }) {
  const { user } = useAuth();
  const { connected } = useRealtime();
  const [fullUrl, setFullUrl] = useState(BASE_URL);

  useEffect(() => {
    if (/^https?:\/\//i.test(BASE_URL)) {
      setFullUrl(BASE_URL);
    } else {
      setFullUrl(new URL(BASE_URL, window.location.origin).toString());
    }
  }, []);

  return (
    <Card>
      <CardHeader title="Workspace" description="Connection details for this admin session." />
      <dl className="divide-y divide-slate-100 px-5 py-3 dark:divide-slate-800">
        <DetailRow label="Signed in as">{user?.email ?? '—'}</DetailRow>
        <DetailRow label="Role">
          <Badge tone="violet">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Administrator
          </Badge>
        </DetailRow>
        <DetailRow label="API base URL">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs">
            <Link2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {fullUrl}
          </span>
        </DetailRow>
        <DetailRow label="Realtime updates">
          {connected ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              Offline — refresh manually
            </span>
          )}
        </DetailRow>
        <DetailRow label="Account">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs">
            <UserRound className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {user?.id}
          </span>
        </DetailRow>
      </dl>
      <div className="flex justify-end border-t border-slate-200/80 px-5 py-4 dark:border-slate-800">
        <Button variant="outline" icon={LogOut} onClick={onLogout}>
          Sign out
        </Button>
      </div>
    </Card>
  );
}
