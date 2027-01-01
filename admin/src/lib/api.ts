import type {
  AdminReview,
  AdminUser,
  AdminVendor,
  AdminVendorListResponse,
  ApprovalStatus,
  Category,
  CategoryInput,
  Coupon,
  CouponInput,
  Customer,
  Food,
  FoodInput,
  LoginResponse,
  NotificationItem,
  Order,
  OrderStatus,
  Overview,
  Paginated,
  Reports,
  Restaurant,
  RestaurantInput,
  Rider,
  StaffInput,
  StaffUser,
  TransactionsPage,
  UserRole,
} from './types';

import { DEV_TOKEN, devMockRequest } from './devMockApi';

/** Base URL of the API. Defaults to a same-origin `/api/v1` (proxied by Vite in dev). */
export const BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1').replace(/\/+$/, '');

const TOKEN_KEY = 'nearo.admin.token';

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage can be unavailable (private mode); the session then lasts until reload.
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly errorCode?: string;
  readonly fieldErrors: string[];

  constructor(message: string, status: number, errorCode?: string, fieldErrors: string[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.fieldErrors = fieldErrors;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.fieldErrors.length > 0 ? `${error.message} (${error.fieldErrors.join('; ')})` : error.message;
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

type Query = Record<string, string | number | boolean | undefined | null>;

function buildQuery(params?: Query): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

async function parseError(response: Response): Promise<ApiError> {
  let message = `Request failed (${response.status})`;
  let errorCode: string | undefined;
  const fieldErrors: string[] = [];
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object') {
      const record = body as Record<string, unknown>;
      if (typeof record.message === 'string' && record.message) message = record.message;
      if (typeof record.errorCode === 'string') errorCode = record.errorCode;
      if (Array.isArray(record.errors)) {
        for (const entry of record.errors) {
          if (entry && typeof entry === 'object') {
            const item = entry as Record<string, unknown>;
            fieldErrors.push(item.field ? `${String(item.field)}: ${String(item.message ?? 'invalid')}` : String(item.message ?? JSON.stringify(entry)));
          } else {
            fieldErrors.push(String(entry));
          }
        }
      }
    }
  } catch {
    // Non-JSON error body; keep the generic message.
  }
  return new ApiError(message, response.status, errorCode, fieldErrors);
}

const DEFAULT_TIMEOUT_MS = 15_000;

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : error instanceof Error && error.name === 'AbortError';
}

function combineSignals(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  timedOut: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let didTimeout = false;

  const timer = window.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    timedOut: () => didTimeout,
    cleanup: () => {
      window.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function request<T>(
  method: string,
  path: string,
  options: { body?: unknown; query?: Query; signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<T> {
  const token = getToken();
  // Local dev-only mock mode when signed in with the local dev fallback (no backend on :5000).
  if (import.meta.env.DEV && token === DEV_TOKEN) {
    return devMockRequest<T>(method, path, { body: options.body, query: options.query });
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const { signal, timedOut, cleanup } = combineSignals(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, options.signal);
  const init: RequestInit = { method, headers, signal };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}${buildQuery(options.query)}`, init);
  } catch (err) {
    if (isAbortError(err)) {
      if (timedOut()) {
        throw new ApiError('The API request timed out. Please try again.', 408, 'REQUEST_TIMEOUT');
      }
      throw err;
    }
    throw new ApiError('Cannot reach the API server. Make sure it is running and reachable.', 0);
  } finally {
    cleanup();
  }

  if (!response.ok) {
    const error = await parseError(response);
    if (response.status === 401 && token) unauthorizedHandler?.();
    throw error;
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (!text) return undefined as T;
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return undefined as T;
  }
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export const api = {
  // ---- Auth ----
  login: (email: string, password: string) => request<LoginResponse>('POST', '/auth/login', { body: { email, password } }),
  me: () => request<AdminUser>('GET', '/auth/me'),
  updateProfile: (body: { name?: string; phone?: string }) => request<AdminUser>('PATCH', '/auth/me', { body }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('POST', '/auth/change-password', { body: { currentPassword, newPassword } }),

  // ---- Notifications (any signed-in user) ----
  notifications: (query: { page: number; limit: number }) =>
    request<{ items: NotificationItem[]; unread: number }>('GET', '/notifications', { query }),
  markNotificationRead: (id: string) => request<NotificationItem>('PATCH', `/notifications/${id}/read`),
  markAllNotificationsRead: () => request<void>('POST', '/notifications/read-all'),

  // ---- Admin ----
  overview: () => request<Overview>('GET', '/admin/overview'),
  reports: () => request<Reports>('GET', '/admin/reports'),
  reviews: (query: { page: number; limit: number; rating?: string; search?: string }) =>
    request<Paginated<AdminReview>>('GET', '/admin/reviews', { query }),
  customers: (query: { page: number; limit: number; search?: string }) =>
    request<Paginated<Customer>>('GET', '/admin/customers', { query }),
  setCustomerActive: (id: string, isActive: boolean) =>
    request<Customer>('PATCH', `/admin/customers/${id}/active`, { body: { isActive } }),
  orders: (query: { page: number; limit: number; status?: string; search?: string; restaurant?: string }) =>
    request<Paginated<Order>>('GET', '/admin/orders', { query }),
  updateOrderStatus: (id: string, status: OrderStatus, note: string) =>
    request<Order>('PATCH', `/admin/orders/${id}/status`, { body: { status, note } }),
  riders: () => request<Rider[]>('GET', '/admin/riders'),
  setRiderApproval: (riderUserId: string, status: ApprovalStatus, rejectionReason = '') =>
    request<Rider>('PATCH', `/admin/riders/${riderUserId}/approval`, { body: { status, rejectionReason } }),
  transactions: (query: { page: number; limit: number; status?: string }) =>
    request<TransactionsPage>('GET', '/admin/transactions', { query }),
  coupons: () => request<Coupon[]>('GET', '/admin/coupons'),
  createCoupon: (body: CouponInput) => request<Coupon>('POST', '/admin/coupons', { body }),
  updateCoupon: (id: string, body: Partial<CouponInput>) => request<Coupon>('PATCH', `/admin/coupons/${id}`, { body }),
  deleteCoupon: (id: string) => request<Coupon>('DELETE', `/admin/coupons/${id}`),
  staff: (role: 'restaurant' | 'admin') => request<StaffUser[]>('GET', '/admin/staff', { query: { role } }),
  createStaff: (body: StaffInput) =>
    request<{ id: string; name: string; email: string; role: UserRole; restaurant: string | null }>('POST', '/admin/staff', { body }),

  // ---- Catalog (admin list + writes) ----
  adminRestaurants: (query: { page: number; limit: number; search?: string }) =>
    request<Paginated<Restaurant>>('GET', '/admin/restaurants', { query }),
  createRestaurant: (body: RestaurantInput) => request<Restaurant>('POST', '/restaurants', { body }),
  updateRestaurant: (id: string, body: Partial<RestaurantInput>) =>
    request<Restaurant>('PATCH', `/restaurants/${id}`, { body }),
  deleteRestaurant: (id: string) => request<Restaurant>('DELETE', `/restaurants/${id}`),
  categories: (includeInactive = false) =>
    request<Category[]>('GET', '/categories', { query: includeInactive ? { all: 'true' } : undefined }),
  createCategory: (body: CategoryInput) => request<Category>('POST', '/categories', { body }),
  updateCategory: (id: string, body: Partial<CategoryInput>) => request<Category>('PATCH', `/categories/${id}`, { body }),
  deleteCategory: (id: string) => request<Category>('DELETE', `/categories/${id}`),
  foods: (query: { page: number; limit: number; search?: string; restaurant?: string; category?: string; veg?: string }) =>
    request<Paginated<Food>>('GET', '/foods', { query }),
  createFood: (body: FoodInput) => request<Food>('POST', '/foods', { body }),
  updateFood: (id: string, body: Partial<FoodInput>) => request<Food>('PATCH', `/foods/${id}`, { body }),
  deleteFood: (id: string) => request<void>('DELETE', `/foods/${id}`),

  // ---- Nearby vendors (Google Place verification & NEAR ordering eligibility) ----
  vendors: (query: { page: number; limit: number; search?: string; status?: string }) =>
    request<AdminVendorListResponse>('GET', '/admin/vendors', { query }),
  linkVendorPlace: (id: string, placeId: string) =>
    request<AdminVendor>('POST', `/admin/vendors/${id}/google-place`, { body: { placeId } }),
  verifyVendorPlace: (id: string) =>
    request<AdminVendor>('POST', `/admin/vendors/${id}/google-place/verify`, { body: {} }),
  rejectVendorPlace: (id: string) =>
    request<AdminVendor>('POST', `/admin/vendors/${id}/google-place/reject`, { body: {} }),
  unlinkVendorPlace: (id: string) => request<AdminVendor>('DELETE', `/admin/vendors/${id}/google-place`),
  setVendorEligibility: (id: string, nearbyOrderingEnabled: boolean) =>
    request<AdminVendor>('PATCH', `/admin/vendors/${id}/eligibility`, { body: { nearbyOrderingEnabled } }),
};

/**
 * Rider documents are private, so they are fetched with the bearer token and turned
 * into a temporary object URL. Remember to call `URL.revokeObjectURL` when done.
 */
export async function fetchAuthorizedFile(fileUrl: string): Promise<{ url: string; type: string }> {
  const token = getToken();
  let target = fileUrl;
  if (/^https?:\/\//i.test(BASE_URL)) {
    target = new URL(fileUrl, BASE_URL).toString();
  }
  const { signal, timedOut, cleanup } = combineSignals(30_000);
  let response: Response;
  try {
    response = await fetch(target, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal });
  } catch (err) {
    if (isAbortError(err) && timedOut()) {
      throw new ApiError('Downloading the file timed out. Please try again.', 408, 'REQUEST_TIMEOUT');
    }
    throw new ApiError('Could not download the file. Check the connection to the API.', 0);
  } finally {
    cleanup();
  }
  if (!response.ok) {
    throw new ApiError('This file is not available on the server.', response.status);
  }
  const blob = await response.blob();
  return { url: URL.createObjectURL(blob), type: blob.type };
}
