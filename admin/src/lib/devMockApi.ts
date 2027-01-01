/**
 * Dev-only in-memory API for NearBuy Admin when no backend server is running locally.
 * Starts completely EMPTY (no default seed records) so all data comes from user input.
 * Strictly gated behind `import.meta.env.DEV && token === DEV_TOKEN`.
 */
import type {
  AdminReview,
  AdminUser,
  AdminVendor,
  AdminVendorListResponse,
  ApprovalStatus,
  Category,
  Coupon,
  Customer,
  Food,
  NotificationItem,
  Order,
  OrderStatus,
  Overview,
  Paginated,
  Reports,
  Restaurant,
  Rider,
  StaffUser,
  Transaction,
  TransactionsPage,
} from './types';

export const DEV_TOKEN = 'nearo.dev.local.session';

const nowIso = () => new Date().toISOString();

const devUser: AdminUser = {
  id: 'dev-admin',
  name: 'NearBuy Admin',
  email: (import.meta.env.VITE_DEV_ADMIN_EMAIL as string | undefined)?.trim() || 'deliveryapp06@gmail.com',
  phone: '',
  role: 'admin',
};

// Empty stores — everything is entered by the user
const categories: Category[] = [];
const restaurants: Restaurant[] = [];
const vendorMeta: Record<string, { verification: 'verified' | 'pending' | 'rejected' | 'unlinked'; enabled: boolean; placeId?: string }> = {};
const foods: Food[] = [];
const customers: Customer[] = [];
const riders: Rider[] = [];
const orders: Order[] = [];
const coupons: Coupon[] = [];
const reviews: AdminReview[] = [];
const transactions: Transaction[] = [];
const staff: StaffUser[] = [];
const notifications: NotificationItem[] = [];

function paginate<T>(items: T[], page = 1, limit = 12): Paginated<T> {
  const start = (page - 1) * limit;
  return { items: items.slice(start, start + limit), total: items.length, page, limit };
}

function buildAdminVendor(r: Restaurant): AdminVendor {
  const meta = vendorMeta[r._id] ?? { verification: 'unlinked', enabled: false };
  const storeFoods = foods.filter((f) => (typeof f.restaurant === 'object' ? f.restaurant._id : f.restaurant) === r._id);
  const available = storeFoods.filter((f) => f.isAvailable).length;
  const hasInventory = available > 0;
  const verified = meta.verification === 'verified';
  const eligible = verified && r.isActive && meta.enabled;
  return {
    ...r,
    nearbyOrderingEnabled: meta.enabled,
    verification: meta.verification,
    googlePlaceVerified: verified,
    googlePlace: meta.placeId
      ? {
          placeId: meta.placeId,
          status: meta.verification === 'unlinked' ? 'pending' : meta.verification,
          name: r.name,
          formattedAddress: r.address,
          lat: r.lat,
          lng: r.lng,
          primaryType: r.cuisines[0]?.toLowerCase() ?? 'store',
          types: r.cuisines.map((c) => c.toLowerCase()),
          snapshotAt: nowIso(),
          verifiedAt: verified ? nowIso() : null,
          linkDistanceMeters: 0,
          coordinateMismatch: false,
          nameLooksDifferent: false,
        }
      : null,
    inventory: {
      totalProducts: storeFoods.length,
      availableProducts: available,
      unavailableProducts: storeFoods.length - available,
      hasInventory,
    },
    eligibility: {
      verified,
      active: r.isActive,
      enabled: meta.enabled,
      open: r.isOpen,
      hasInventory,
      eligible,
      orderingAvailable: eligible && r.isOpen && hasInventory,
    },
  };
}

function buildOverview(): Overview {
  const delivered = orders.filter((o) => o.status === 'delivered');
  const revenue = delivered.reduce((s, o) => s + o.pricing.total, 0);
  const daily = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { date: key, orders: 0, revenue: 0 };
  });
  const statusMap = new Map<OrderStatus, number>();
  for (const o of orders) statusMap.set(o.status, (statusMap.get(o.status) ?? 0) + 1);
  return {
    totals: {
      orders: orders.length,
      activeOrders: orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length,
      revenue,
      deliveredOrders: delivered.length,
      customers: customers.length,
      restaurants: restaurants.filter((r) => r.isActive).length,
      pendingRiders: riders.filter((r) => r.approvalStatus === 'pending').length,
      onlineRiders: riders.filter((r) => r.isOnline).length,
    },
    daily,
    statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    recentOrders: orders.slice(0, 6),
  };
}

function buildReports(): Reports {
  const delivered = orders.filter((o) => o.status === 'delivered');
  const revenue = delivered.reduce((s, o) => s + o.pricing.total, 0);
  return {
    summary: {
      totalOrders: orders.length,
      deliveredOrders: delivered.length,
      cancelledOrders: orders.filter((o) => o.status === 'cancelled').length,
      activeOrders: orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length,
      deliveredRevenue: revenue,
      averageOrderValue: delivered.length ? Math.round(revenue / delivered.length) : 0,
      totalCustomers: customers.length,
      newCustomers: customers.length,
      totalRiders: riders.length,
      approvedRiders: riders.filter((r) => r.approvalStatus === 'approved').length,
      onlineRiders: riders.filter((r) => r.isOnline).length,
    },
    ordersByStatus: buildOverview().statusBreakdown,
    topRestaurants: [],
    topFoods: [],
    topCustomers: [],
    riderPerformance: [],
    paymentMix: [],
    ratingDistribution: [],
  };
}

export async function devMockRequest<T>(
  method: string,
  path: string,
  options: { body?: unknown; query?: Record<string, string | number | boolean | undefined | null> } = {},
): Promise<T> {
  const q = options.query ?? {};
  const page = Number(q.page) || 1;
  const limit = Number(q.limit) || 12;
  const search = String(q.search ?? '').toLowerCase();
  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<string, unknown>;

  if (path === '/auth/me' && method === 'GET') return devUser as T;
  if (path === '/auth/me' && method === 'PATCH') {
    if (typeof body.name === 'string') devUser.name = body.name;
    if (typeof body.phone === 'string') devUser.phone = body.phone;
    return devUser as T;
  }
  if (path === '/auth/change-password') return undefined as T;

  if (path === '/notifications') {
    return { items: notifications, unread: notifications.filter((n) => !n.isRead).length } as T;
  }
  if (path === '/notifications/read-all') {
    notifications.forEach((n) => { n.isRead = true; });
    return undefined as T;
  }
  const readMatch = path.match(/^\/notifications\/([^/]+)\/read$/);
  if (readMatch) {
    const item = notifications.find((n) => n._id === readMatch[1]);
    if (item) item.isRead = true;
    return item as T;
  }

  if (path === '/admin/overview') return buildOverview() as T;
  if (path === '/admin/reports') return buildReports() as T;
  if (path === '/admin/reviews') return paginate(reviews, page, limit) as T;
  if (path === '/admin/customers') {
    const list = customers.filter((c) => !search || c.name.toLowerCase().includes(search) || c.email.toLowerCase().includes(search));
    return paginate(list, page, limit) as T;
  }
  const custActiveMatch = path.match(/^\/admin\/customers\/([^/]+)\/active$/);
  if (custActiveMatch && method === 'PATCH') {
    const c = customers.find((x) => x._id === custActiveMatch[1]);
    if (c) c.isActive = Boolean(body.isActive);
    return c as T;
  }

  if (path === '/admin/orders') {
    const list = orders.filter((o) => {
      if (q.status && o.status !== q.status) return false;
      if (search && !o.orderNumber.toLowerCase().includes(search)) return false;
      return true;
    });
    return paginate(list, page, limit) as T;
  }
  const ordStatusMatch = path.match(/^\/admin\/orders\/([^/]+)\/status$/);
  if (ordStatusMatch && method === 'PATCH') {
    const o = orders.find((x) => x._id === ordStatusMatch[1]);
    if (o) {
      o.status = body.status as OrderStatus;
      o.statusHistory.push({ status: o.status, at: nowIso(), note: String(body.note ?? '') });
      o.updatedAt = nowIso();
    }
    return o as T;
  }

  if (path === '/admin/riders') return riders as T;
  const riderMatch = path.match(/^\/admin\/riders\/([^/]+)\/approval$/);
  if (riderMatch && method === 'PATCH') {
    const r = riders.find((x) => (typeof x.user === 'object' ? x.user._id : x.user) === riderMatch[1]);
    if (r) {
      r.approvalStatus = body.status as ApprovalStatus;
      r.rejectionReason = String(body.rejectionReason ?? '');
    }
    return r as T;
  }

  if (path === '/admin/transactions') {
    const paged = paginate(transactions, page, limit) as TransactionsPage;
    paged.totals = [{ _id: 'payment', amount: transactions.reduce((s, t) => s + t.amount, 0), count: transactions.length }];
    return paged as T;
  }

  if (path === '/admin/coupons' && method === 'GET') return coupons as T;
  if (path === '/admin/coupons' && method === 'POST') {
    const c: Coupon = {
      _id: `cpn-${Date.now()}`,
      code: String(body.code ?? 'NEW'),
      type: (body.type as 'percent' | 'fixed') ?? 'fixed',
      value: Number(body.value) || 0,
      minOrder: Number(body.minOrder) || 0,
      maxDiscount: Number(body.maxDiscount) || 0,
      usageLimit: Number(body.usageLimit) || 100,
      usedCount: 0,
      isActive: body.isActive !== false,
      createdAt: nowIso(),
    };
    coupons.unshift(c);
    return c as T;
  }
  const cpnMatch = path.match(/^\/admin\/coupons\/([^/]+)$/);
  if (cpnMatch && method === 'PATCH') {
    const c = coupons.find((x) => x._id === cpnMatch[1]);
    if (c) Object.assign(c, body);
    return c as T;
  }
  if (cpnMatch && method === 'DELETE') {
    const idx = coupons.findIndex((x) => x._id === cpnMatch[1]);
    const [removed] = idx >= 0 ? coupons.splice(idx, 1) : [];
    return removed as T;
  }

  if (path === '/admin/staff' && method === 'GET') {
    return staff.filter((s) => !q.role || s.role === q.role) as T;
  }
  if (path === '/admin/staff' && method === 'POST') {
    const s: StaffUser = {
      _id: `st-${Date.now()}`,
      name: String(body.name ?? ''),
      email: String(body.email ?? ''),
      role: (body.role as 'admin' | 'restaurant') ?? 'admin',
      restaurant: (body.restaurant as string | null) ?? null,
      isActive: true,
      createdAt: nowIso(),
    };
    staff.unshift(s);
    return { id: s._id, name: s.name, email: s.email, role: s.role, restaurant: s.restaurant } as T;
  }

  if (path === '/admin/restaurants') {
    const list = restaurants.filter((r) => !search || r.name.toLowerCase().includes(search));
    return paginate(list, page, limit) as T;
  }
  if (path === '/restaurants' && method === 'POST') {
    const r: Restaurant = {
      _id: `rest-${Date.now()}`,
      name: String(body.name ?? 'New Store'),
      description: String(body.description ?? ''),
      image: String(body.image ?? ''),
      cuisines: Array.isArray(body.cuisines) ? body.cuisines.map(String) : [],
      address: String(body.address ?? ''),
      lat: Number(body.lat) || 0,
      lng: Number(body.lng) || 0,
      phone: String(body.phone ?? ''),
      deliveryFee: Number(body.deliveryFee) || 0,
      minOrder: Number(body.minOrder) || 0,
      prepTimeMinutes: Number(body.prepTimeMinutes) || 20,
      isOpen: Boolean(body.isOpen ?? true),
      isActive: body.isActive !== false,
      rating: { average: 0, count: 0 },
      createdAt: nowIso(),
    };
    restaurants.unshift(r);
    vendorMeta[r._id] = { verification: 'unlinked', enabled: false };
    return r as T;
  }
  const restMatch = path.match(/^\/restaurants\/([^/]+)$/);
  if (restMatch && method === 'PATCH') {
    const r = restaurants.find((x) => x._id === restMatch[1]);
    if (r) Object.assign(r, body);
    return r as T;
  }
  if (restMatch && method === 'DELETE') {
    const idx = restaurants.findIndex((x) => x._id === restMatch[1]);
    const [removed] = idx >= 0 ? restaurants.splice(idx, 1) : [];
    return removed as T;
  }

  if (path === '/categories' && method === 'GET') {
    return (q.all === 'true' ? categories : categories.filter((c) => c.isActive)) as T;
  }
  if (path === '/categories' && method === 'POST') {
    const c: Category = {
      _id: `cat-${Date.now()}`,
      name: String(body.name ?? ''),
      image: String(body.image ?? ''),
      isActive: body.isActive !== false,
      createdAt: nowIso(),
    };
    categories.unshift(c);
    return c as T;
  }
  const catMatch = path.match(/^\/categories\/([^/]+)$/);
  if (catMatch && method === 'PATCH') {
    const c = categories.find((x) => x._id === catMatch[1]);
    if (c) Object.assign(c, body);
    return c as T;
  }
  if (catMatch && method === 'DELETE') {
    const idx = categories.findIndex((x) => x._id === catMatch[1]);
    const [removed] = idx >= 0 ? categories.splice(idx, 1) : [];
    return removed as T;
  }

  if (path === '/foods' && method === 'GET') {
    const list = foods.filter((f) => {
      if (q.restaurant && (typeof f.restaurant === 'object' ? f.restaurant._id : f.restaurant) !== q.restaurant) return false;
      if (q.category && (typeof f.category === 'object' ? f.category._id : f.category) !== q.category) return false;
      if (search && !f.name.toLowerCase().includes(search)) return false;
      return true;
    });
    return paginate(list, page, limit) as T;
  }
  if (path === '/foods' && method === 'POST') {
    const rest = restaurants.find((r) => r._id === body.restaurant);
    const cat = categories.find((c) => c._id === body.category);
    const f: Food = {
      _id: `f-${Date.now()}`,
      restaurant: rest ? { _id: rest._id, name: rest.name } : String(body.restaurant ?? ''),
      category: cat ? { _id: cat._id, name: cat.name } : String(body.category ?? ''),
      name: String(body.name ?? ''),
      description: String(body.description ?? ''),
      image: String(body.image ?? ''),
      price: Number(body.price) || 0,
      isVeg: Boolean(body.isVeg),
      isAvailable: body.isAvailable !== false,
      options: [],
      createdAt: nowIso(),
    };
    foods.unshift(f);
    return f as T;
  }
  const foodMatch = path.match(/^\/foods\/([^/]+)$/);
  if (foodMatch && method === 'PATCH') {
    const f = foods.find((x) => x._id === foodMatch[1]);
    if (f) Object.assign(f, body);
    return f as T;
  }
  if (foodMatch && method === 'DELETE') {
    const idx = foods.findIndex((x) => x._id === foodMatch[1]);
    if (idx >= 0) foods.splice(idx, 1);
    return undefined as T;
  }

  if (path === '/admin/vendors') {
    const all = restaurants.map(buildAdminVendor);
    const filtered = all.filter((v) => {
      if (q.status && v.verification !== q.status) return false;
      if (search && !v.name.toLowerCase().includes(search) && !v.address.toLowerCase().includes(search)) return false;
      return true;
    });
    const res: AdminVendorListResponse = {
      ...paginate(filtered, page, limit),
      summary: {
        total: all.length,
        verified: all.filter((v) => v.verification === 'verified').length,
        pending: all.filter((v) => v.verification === 'pending').length,
        rejected: all.filter((v) => v.verification === 'rejected').length,
        unlinked: all.filter((v) => v.verification === 'unlinked').length,
      },
    };
    return res as T;
  }

  const vendorMatch = path.match(/^\/admin\/vendors\/([^/]+)\/(google-place|eligibility)(?:\/(verify|reject))?$/);
  if (vendorMatch) {
    const [, id, resource, sub] = vendorMatch;
    const r = restaurants.find((x) => x._id === id);
    if (r) {
      const m = vendorMeta[id] ?? (vendorMeta[id] = { verification: 'unlinked', enabled: false });
      if (resource === 'eligibility') m.enabled = Boolean(body.nearbyOrderingEnabled);
      else if (sub === 'verify') m.verification = 'verified';
      else if (sub === 'reject') { m.verification = 'rejected'; m.enabled = false; }
      else if (method === 'DELETE') { m.placeId = undefined; m.verification = 'unlinked'; m.enabled = false; }
      else if (method === 'POST') { m.placeId = String(body.placeId ?? ''); m.verification = 'pending'; }
      return buildAdminVendor(r) as T;
    }
  }

  return undefined as T;
}
