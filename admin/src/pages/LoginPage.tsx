import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, Bike, Eye, EyeOff, Lock, Mail, Moon, ShieldCheck, Store, Sun, TrendingUp, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { BASE_URL, errorMessage, setToken } from '../lib/api';
import { Field, Input, Spinner, inputClass } from '../components/ui';
import { BrandMark } from '../components/BrandMark';

type PortalRole = 'customer' | 'shop_owner';
type AuthMode = 'login' | 'register';

const CLIENT_URL = ((import.meta.env.VITE_CLIENT_URL as string | undefined) || (import.meta.env.PROD ? '/' : 'http://localhost:5174')).replace(/\/+$/, '') || '/';

const FEATURES = [
  { icon: TrendingUp, title: 'Live operations', text: 'Track orders, revenue, and deliveries in real time.', color: 'text-[#dd6b1f] bg-[#fff2e6] dark:text-orange-300 dark:bg-orange-500/15' },
  { icon: ShieldCheck, title: 'Unified login', text: 'Customers, Shop Owners, and Admins all sign in here.', color: 'text-[#227248] bg-[#e7f5ee] dark:text-emerald-300 dark:bg-emerald-500/15' },
  { icon: Bike, title: 'Shops & delivery', text: 'Browse nearby stores, manage inventory, and track orders.', color: 'text-[#1a2335] bg-slate-100 dark:text-slate-200 dark:bg-slate-700/50' },
];

export function LoginPage() {
  const { status, refreshUser } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  const [role, setRole] = useState<PortalRole>('customer');
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'authenticated') return <Navigate to="/" replace />;

  const isShop = role === 'shop_owner';
  const isRegister = mode === 'register';

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (isRegister && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login';
      const body = isRegister
        ? {
            name: name.trim(),
            shopName: isShop ? shopName.trim() : '',
            email: email.trim(),
            password,
            role,
          }
        : {
            email: email.trim(),
            password,
            expectedRole: role,
          };

      const res = await fetch(`${BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.message || `Sign in failed (${res.status})`);
      }

      const data = payload?.data ?? payload;
      const user = data?.user;
      const token = data?.token as string | undefined;

      // Admin signed in from either tab → route straight to Admin Dashboard
      if (user?.role === 'admin' && token) {
        setToken(token);
        await refreshUser();
        navigate('/', { replace: true });
        return;
      }

      // Customer or Shop Owner → open the Client app (cookie is shared across localhost ports)
      window.location.href = CLIENT_URL;
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="near-auth-backdrop flex min-h-screen flex-col">
      <header className="w-full px-5 py-4 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div className="leading-tight">
              <p className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
                NearBuy
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Customer · Shop Owner · Admin
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white/85 px-3 text-xs font-semibold text-slate-700 backdrop-blur transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[#ef7c2d]" aria-hidden="true" />
            )}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <div className="max-w-xl">
          <h1 className="font-display text-4xl font-bold leading-[1.12] tracking-tight text-slate-900 sm:text-5xl dark:text-white">
            Run local commerce <span className="near-headline-accent">seamlessly.</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            One sign-in page for Customers, Shop Owners, and Administrators.
          </p>

          <ul className="mt-8 grid gap-3">
            {FEATURES.map((feature) => (
              <li
                key={feature.title}
                className="flex items-start gap-3.5 rounded-xl border border-slate-200/80 bg-white/85 p-3.5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-[#1a2335]/80"
              >
                <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${feature.color}`}>
                  <feature.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{feature.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{feature.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="mx-auto w-full max-w-md lg:ml-auto lg:mr-0">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-[#1a2335] dark:shadow-black/40">
            <div className="near-rainbow-bar" aria-hidden="true" />
            <div className="p-6 sm:p-8">
              {/* Role selector: Customer vs Shop Owner (Admin works in either!) */}
              <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900/80" role="tablist" aria-label="Account type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isShop}
                  onClick={() => { setRole('customer'); setError(null); }}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
                    !isShop
                      ? 'bg-[#ef7c2d] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  Customer
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isShop}
                  onClick={() => { setRole('shop_owner'); setError(null); }}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
                    isShop
                      ? 'bg-[#389a66] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Store className="h-3.5 w-3.5" aria-hidden="true" />
                  Shop Owner
                </button>
              </div>

              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {isRegister ? `Create ${isShop ? 'Shop Owner' : 'Customer'} Account` : `${isShop ? 'Shop Owner' : 'Customer'} Sign in`}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Admins can enter their email and password in either tab.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="break-words">{error}</span>
                </div>
              )}

              <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
                {isRegister && (
                  <Field label="Full Name" htmlFor="login-name" required>
                    <Input
                      id="login-name"
                      type="text"
                      required
                      placeholder="Your name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </Field>
                )}

                {isRegister && isShop && (
                  <Field label="Business / Shop Name" htmlFor="login-shop-name" required>
                    <Input
                      id="login-shop-name"
                      type="text"
                      required
                      placeholder="e.g., Sri Murugan Superstore"
                      value={shopName}
                      onChange={(event) => setShopName(event.target.value)}
                    />
                  </Field>
                )}

                <Field label="Email" htmlFor="login-email" required>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      autoFocus
                      required
                      placeholder="you@example.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className="pl-9"
                    />
                  </div>
                </Field>

                <Field label="Password" htmlFor="login-password" required>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className={`${inputClass} pl-9 pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                </Field>

                <button
                  type="submit"
                  disabled={submitting}
                  className={`mt-2 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold text-white shadow-lg transition disabled:opacity-70 ${
                    isShop
                      ? 'bg-[#389a66] shadow-emerald-600/25 hover:bg-[#2d8255]'
                      : 'near-cta-btn'
                  }`}
                >
                  {submitting && <Spinner className="h-4 w-4 text-white" />}
                  {submitting ? 'Please wait…' : isRegister ? `Create ${isShop ? 'Shop' : 'Customer'} Account` : 'Sign in'}
                </button>
              </form>

              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => { setMode(isRegister ? 'login' : 'register'); setError(null); }}
                  className="text-xs font-semibold text-[#dd6b1f] hover:underline dark:text-orange-300"
                >
                  {isRegister ? 'Already have an account? Sign in' : `New ${isShop ? 'Shop Owner' : 'Customer'}? Create account`}
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
