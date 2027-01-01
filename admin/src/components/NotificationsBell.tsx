import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { formatRelative } from '../lib/format';
import type { NotificationItem } from '../lib/types';
import { useRealtime } from '../context/RealtimeContext';
import { Spinner, cn } from './ui';

/** Topbar bell: unread admin notifications, refreshed by Socket.IO events. */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const realtime = useRealtime();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.notifications({ page: 1, limit: 12 });
      setItems(result.items ?? []);
      setUnread(result.unread ?? 0);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Refresh the list when something arrives for this admin (debounced to prevent request storms).
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = undefined;
        void load();
      }, 1000);
    };
    const offs = [
      realtime.subscribe('notification', refresh),
      realtime.subscribe('order:new', refresh),
      realtime.subscribe('order:update', refresh),
    ];
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      offs.forEach((off) => off());
    };
  }, [realtime, load]);

  useEffect(() => {
    if (!open) return;
    void load();
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, load]);

  const markRead = async (item: NotificationItem) => {
    if (item.isRead) return;
    setItems((current) => current.map((entry) => (entry._id === item._id ? { ...entry, isRead: true } : entry)));
    setUnread((count) => Math.max(0, count - 1));
    try {
      await api.markNotificationRead(item._id);
    } catch (err) {
      setError(errorMessage(err));
      void load();
    }
  };

  const markAllRead = async () => {
    if (unread === 0) return;
    setMarkingAll(true);
    try {
      await api.markAllNotificationsRead();
      setItems((current) => current.map((entry) => ({ ...entry, isRead: true })));
      setUnread(0);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={unread > 0 ? `${unread} unread notifications` : 'Notifications'}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white dark:ring-slate-950">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/40 sm:w-96">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Notifications</p>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unread === 0 || markingAll}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 transition hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-brand-300 dark:hover:text-brand-200"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {error && <p className="px-4 py-3 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
            {loading && items.length === 0 ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <BellOff className="h-5 w-5 text-slate-400" aria-hidden="true" />
                <p className="text-xs text-slate-500 dark:text-slate-400">You're all caught up.</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => (
                  <li key={item._id}>
                    <button
                      type="button"
                      onClick={() => void markRead(item)}
                      className={cn(
                        'flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60',
                        !item.isRead && 'bg-brand-50/50 dark:bg-brand-500/[0.06]',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                          item.isRead ? 'bg-transparent' : 'bg-brand-500',
                        )}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span
                            className={cn(
                              'truncate text-sm',
                              item.isRead
                                ? 'font-medium text-slate-700 dark:text-slate-300'
                                : 'font-semibold text-slate-900 dark:text-slate-100',
                            )}
                          >
                            {item.title}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-400">{formatRelative(item.createdAt)}</span>
                        </span>
                        {item.body && (
                          <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500 dark:text-slate-400">
                            {item.body}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
