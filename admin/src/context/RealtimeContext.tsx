import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { getToken } from '../lib/api';
import { STATUS_LABELS } from '../lib/format';
import type { OrderStatus } from '../lib/types';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

type Handler = (payload: unknown) => void;

interface RealtimeContextValue {
  connected: boolean;
  subscribe: (event: string, handler: Handler) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

/**
 * Keeps a Socket.IO connection open for admins (the API puts admin sockets in the
 * `admins` room). Order events are toasted globally; pages subscribe for refreshes.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [connected, setConnected] = useState(false);
  const handlersRef = useRef<Map<string, Set<Handler>>>(new Map());
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  });

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    // Skip Socket.IO in local dev mock mode so it does not spam 403 errors against macOS AirPlay on :5000.
    if (import.meta.env.DEV && token === 'nearo.dev.local.session') {
      setConnected(true);
      return () => setConnected(false);
    }
    const socketUrl = import.meta.env.VITE_SOCKET_URL as string | undefined;
    const socketOptions = {
      auth: { token },
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30_000,
      randomizationFactor: 0.5,
      timeout: 15_000,
    };
    const socket: Socket = socketUrl ? io(socketUrl, socketOptions) : io(socketOptions);

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('order:new', (payload: unknown) => {
      const orderId =
        payload && typeof payload === 'object' && 'orderId' in payload ? String((payload as { orderId: unknown }).orderId) : '';
      toastRef.current('A new order was just placed.', { title: 'New order', tone: 'info' });
      dispatch('order:new', payload, orderId);
    });

    socket.on('order:update', (payload: unknown) => {
      const data = (payload && typeof payload === 'object' ? payload : {}) as { orderNumber?: string; status?: OrderStatus };
      const label = data.status ? (STATUS_LABELS[data.status] ?? data.status) : 'updated';
      const number = data.orderNumber ? ` ${data.orderNumber}` : '';
      toastRef.current(`Order${number} is now: ${label}.`, {
        title: 'Order update',
        tone: data.status === 'cancelled' ? 'warning' : 'info',
      });
      dispatch('order:update', payload);
    });

    socket.on('notification', (payload: unknown) => {
      const data = (payload && typeof payload === 'object' ? payload : {}) as { title?: string; body?: string };
      if (data.body) toastRef.current(data.body, { title: data.title || 'Notification', tone: 'info' });
      dispatch('notification', payload);
    });

    function dispatch(event: string, payload: unknown, _orderId?: string) {
      const handlers = handlersRef.current.get(event);
      if (!handlers) return;
      for (const handler of handlers) handler(payload);
    }

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      setConnected(false);
    };
  }, [user?.id]);

  const subscribe = useCallback((event: string, handler: Handler) => {
    let handlers = handlersRef.current.get(event);
    if (!handlers) {
      handlers = new Set();
      handlersRef.current.set(event, handlers);
    }
    handlers.add(handler);
    return () => {
      handlers?.delete(handler);
    };
  }, []);

  const value = useMemo(() => ({ connected, subscribe }), [connected, subscribe]);

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeContextValue {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used inside RealtimeProvider');
  return ctx;
}

/**
 * Re-runs `refresh` whenever one of the given socket events arrives.
 * Events are coalesced over `debounceMs` so bursts of orders or updates
 * trigger a single API refresh instead of flooding the server.
 */
export function useLiveRefresh(events: string[], refresh: () => void, debounceMs = 1200): void {
  const realtime = useContext(RealtimeContext);
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });
  const key = events.join('|');
  useEffect(() => {
    if (!realtime) return;
    let timer: number | undefined;
    const schedule = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = undefined;
        refreshRef.current();
      }, debounceMs);
    };
    const offs = key
      .split('|')
      .filter(Boolean)
      .map((event) => realtime.subscribe(event, schedule));
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      offs.forEach((off) => off());
    };
  }, [realtime, key, debounceMs]);
}
