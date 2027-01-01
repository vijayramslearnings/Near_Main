/**
 * NearBuy / Nearo Backend API Server (Zero-dependency Node.js HTTP server)
 * - Runs on port 5050 (avoids macOS AirPlay Receiver on :5000)
 * - Persists all user-entered data atomically to server/data/db.json
 * - Real scrypt password hashing + HMAC-SHA256 signed tokens (Bearer + HttpOnly cookie)
 * - Haversine geo-filtering, rate limiting, idempotency keys, coupons, reviews, CSV export
 * - Starts with ZERO default fake stores/orders — only the admin login from server/.env
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Minimal .env loader (no external dependency)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

const PORT = Number(process.env.PORT) || 5050;
const TOKEN_SECRET = process.env.TOKEN_SECRET || 'nearbuy-local-secret';
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const ADMIN_DIST = path.join(__dirname, '..', 'admin', 'dist');
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

function serveStatic(res, distDir, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(distDir, safePath);
  if (!filePath.startsWith(distDir)) return false;
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    const cacheHeader =
      ext === '.html' || ext === '.css' || ext === '.js'
        ? 'no-cache, must-revalidate'
        : 'public, max-age=86400';
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': cacheHeader,
    });
    fs.createReadStream(filePath).pipe(res);
    return true;
  }
  const indexHtml = path.join(distDir, 'index.html');
  if (!path.extname(safePath) && fs.existsSync(indexHtml)) {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache, must-revalidate',
    });
    fs.createReadStream(indexHtml).pipe(res);
    return true;
  }
  return false;
}

fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Password hashing & signed token helpers
// ---------------------------------------------------------------------------
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  return derived.length === keyBuf.length && crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 86400_000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Atomic JSON Database (starts completely empty except env-configured admin)
// ---------------------------------------------------------------------------
function emptyDb() {
  return {
    users: [],
    categories: [],
    restaurants: [],
    foods: [],
    riders: [],
    orders: [],
    coupons: [],
    reviews: [],
    transactions: [],
    notifications: [],
    idempotency: {},
  };
}

let db = emptyDb();
if (fs.existsSync(DB_FILE)) {
  try {
    db = { ...emptyDb(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) };
  } catch {
    db = emptyDb();
  }
}

let saveTimer = null;
function persistDb() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  }, 50);
}

// Ensure env-configured admin account exists (no fake stores/orders seeded)
const seedEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
const seedPassword = process.env.SEED_ADMIN_PASSWORD || '';
if (seedEmail && seedPassword) {
  const existing = db.users.find((u) => u.email === seedEmail);
  if (!existing) {
    db.users.push({
      _id: 'admin-seed',
      name: 'NearBuy Admin',
      email: seedEmail,
      phone: '',
      passwordHash: hashPassword(seedPassword),
      role: 'admin',
      isActive: true,
      createdAt: new Date().toISOString(),
    });
    persistDb();
  }
}

// ---------------------------------------------------------------------------
// Rate limiter (in-memory sliding window per IP)
// ---------------------------------------------------------------------------
const rateHits = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const windowMs = 60_000;
  const maxReqs = 300;
  const list = (rateHits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now);
  rateHits.set(ip, list);
  return list.length > maxReqs;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...extraHeaders,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 12 * 1024 * 1024) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function getAuthUser(req) {
  const auth = req.headers.authorization || '';
  let token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token && req.headers.cookie) {
    const m = req.headers.cookie.match(/(?:^|;\s*)nearbuy_token=([^;]+)/);
    if (m) token = decodeURIComponent(m[1]);
  }
  const payload = verifyToken(token);
  if (!payload) return null;
  return db.users.find((u) => u._id === payload.sub && u.isActive !== false) || null;
}

function publicUser(u) {
  return {
    id: u._id,
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    role: u.role,
    restaurant: u.restaurant || null,
  };
}

function paginate(items, page = 1, limit = 12) {
  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(100, Math.max(1, Number(limit) || 12));
  const start = (p - 1) * l;
  return { items: items.slice(start, start + l), total: items.length, page: p, limit: l };
}

function buildAdminVendor(r) {
  const storeFoods = db.foods.filter((f) => {
    const rid = typeof f.restaurant === 'object' ? f.restaurant._id : f.restaurant;
    return rid === r._id;
  });
  const available = storeFoods.filter((f) => f.isAvailable).length;
  const hasInventory = available > 0;
  const verification = r.verification || 'unlinked';
  const verified = verification === 'verified';
  const enabled = Boolean(r.nearbyOrderingEnabled);
  const eligible = verified && r.isActive && enabled;
  return {
    ...r,
    nearbyOrderingEnabled: enabled,
    verification,
    googlePlaceVerified: verified,
    googlePlace: r.googlePlace || null,
    inventory: {
      totalProducts: storeFoods.length,
      availableProducts: available,
      unavailableProducts: storeFoods.length - available,
      hasInventory,
    },
    eligibility: {
      verified,
      active: r.isActive,
      enabled,
      open: r.isOpen,
      hasInventory,
      eligible,
      orderingAvailable: eligible && r.isOpen && hasInventory,
    },
  };
}

function buildOverview() {
  const delivered = db.orders.filter((o) => o.status === 'delivered');
  const revenue = delivered.reduce((s, o) => s + (o.pricing?.total || 0), 0);
  const daily = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const dayOrders = db.orders.filter((o) => String(o.createdAt).startsWith(key));
    return {
      date: key,
      orders: dayOrders.length,
      revenue: dayOrders.filter((o) => o.status === 'delivered').reduce((s, o) => s + (o.pricing?.total || 0), 0),
    };
  });
  const statusMap = new Map();
  for (const o of db.orders) statusMap.set(o.status, (statusMap.get(o.status) || 0) + 1);
  return {
    totals: {
      orders: db.orders.length,
      activeOrders: db.orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length,
      revenue,
      deliveredOrders: delivered.length,
      customers: db.users.filter((u) => u.role === 'customer').length,
      restaurants: db.restaurants.filter((r) => r.isActive).length,
      pendingRiders: db.riders.filter((r) => r.approvalStatus === 'pending').length,
      onlineRiders: db.riders.filter((r) => r.isOnline).length,
    },
    daily,
    statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({ status, count })),
    recentOrders: db.orders.slice(0, 8),
  };
}

function buildReports() {
  const delivered = db.orders.filter((o) => o.status === 'delivered');
  const revenue = delivered.reduce((s, o) => s + (o.pricing?.total || 0), 0);
  const paymentMap = new Map();
  for (const o of db.orders) {
    const m = o.payment?.method || 'cod';
    paymentMap.set(m, (paymentMap.get(m) || 0) + 1);
  }
  const restAgg = new Map();
  for (const o of db.orders) {
    const name = typeof o.restaurant === 'object' ? o.restaurant.name : 'Store';
    const cur = restAgg.get(name) || { name, orders: 0, revenue: 0 };
    cur.orders += 1;
    if (o.status === 'delivered') cur.revenue += o.pricing?.total || 0;
    restAgg.set(name, cur);
  }
  return {
    summary: {
      totalOrders: db.orders.length,
      deliveredOrders: delivered.length,
      cancelledOrders: db.orders.filter((o) => o.status === 'cancelled').length,
      activeOrders: db.orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).length,
      deliveredRevenue: revenue,
      averageOrderValue: delivered.length ? Math.round(revenue / delivered.length) : 0,
      totalCustomers: db.users.filter((u) => u.role === 'customer').length,
      newCustomers: db.users.filter((u) => u.role === 'customer').length,
      totalRiders: db.riders.length,
      approvedRiders: db.riders.filter((r) => r.approvalStatus === 'approved').length,
      onlineRiders: db.riders.filter((r) => r.isOnline).length,
    },
    ordersByStatus: buildOverview().statusBreakdown,
    topRestaurants: Array.from(restAgg.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 8),
    topFoods: [],
    topCustomers: [],
    riderPerformance: [],
    paymentMix: Array.from(paymentMap.entries()).map(([method, count]) => ({ method, count })),
    ratingDistribution: [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: db.reviews.filter((r) => r.rating === rating).length,
    })),
  };
}

function addNotification(title, body, type = 'system') {
  db.notifications.unshift({
    _id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    body,
    type,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 100) db.notifications.length = 100;
}

// ---------------------------------------------------------------------------
// HTTP Request Router
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const ip = req.socket.remoteAddress || 'unknown';
  if (isRateLimited(ip)) {
    return sendJson(res, 429, { message: 'Too many requests. Please slow down.', errorCode: 'RATE_LIMITED' });
  }

  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const fullPath = url.pathname;

  // Single-server static hosting when deployed (serves admin/dist at /admin and client/dist at /)
  if (req.method === 'GET' && !fullPath.startsWith('/api/')) {
    if (fullPath === '/admin') {
      res.writeHead(302, { Location: '/admin/' });
      return res.end();
    }
    if (fullPath.startsWith('/admin/') && fs.existsSync(ADMIN_DIST)) {
      const rel = fullPath.slice('/admin/'.length) || 'index.html';
      if (serveStatic(res, ADMIN_DIST, rel)) return;
    }
    if (fs.existsSync(CLIENT_DIST)) {
      const rel = fullPath.replace(/^\/+/, '') || 'index.html';
      if (serveStatic(res, CLIENT_DIST, rel)) return;
    }
  }

  const apiPrefix = '/api/v1';
  const route = fullPath.startsWith(apiPrefix) ? fullPath.slice(apiPrefix.length) || '/' : fullPath;
  const q = Object.fromEntries(url.searchParams.entries());
  const method = req.method || 'GET';

  try {
    // Health
    if (route === '/health' && method === 'GET') {
      return sendJson(res, 200, { status: 'ok', time: new Date().toISOString(), restaurants: db.restaurants.length, orders: db.orders.length });
    }

    const body = ['POST', 'PATCH', 'PUT'].includes(method) ? await readBody(req) : {};
    const user = getAuthUser(req);

    // ---- Auth (separate roles: customer, shop_owner, admin) ----
    if (route === '/auth/register' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const name = String(body.name || email.split('@')[0] || 'User').trim();
      // Never allow self-registration as admin
      const requestedRole = body.role === 'shop_owner' ? 'shop_owner' : 'customer';
      if (!email || !email.includes('@') || password.length < 6) {
        return sendJson(res, 400, { message: 'Valid email and 6+ char password required.', errorCode: 'VALIDATION_ERROR' });
      }
      if (db.users.some((u) => u.email === email)) {
        return sendJson(res, 409, { message: 'Email already registered.', errorCode: 'EMAIL_EXISTS' });
      }
      const u = {
        _id: `u-${Date.now()}`,
        name,
        email,
        phone: String(body.phone || ''),
        shopName: requestedRole === 'shop_owner' ? String(body.shopName || '').trim() : '',
        passwordHash: hashPassword(password),
        role: requestedRole,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      db.users.push(u);
      persistDb();
      const token = signToken({ sub: u._id, role: u.role });
      return sendJson(res, 201, { data: { user: { ...publicUser(u), shopName: u.shopName }, token } }, {
        'Set-Cookie': `nearbuy_token=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/`,
      });
    }

    if (route === '/auth/login' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const expectedRole = typeof body.expectedRole === 'string' ? body.expectedRole : '';
      const u = db.users.find((x) => x.email === email && x.isActive !== false);
      if (!u || !verifyPassword(password, u.passwordHash)) {
        return sendJson(res, 401, { message: 'Invalid email or password.', errorCode: 'INVALID_CREDENTIALS' });
      }
      // Allow admin to sign in from any tab (Customer or Shop Owner) and route to Admin Console
      if (expectedRole && u.role !== 'admin' && u.role !== expectedRole) {
        const label = expectedRole === 'shop_owner' ? 'Shop Owner' : expectedRole === 'customer' ? 'Customer' : 'Admin';
        return sendJson(res, 403, {
          message: `This account is not a ${label} account. Switch to the correct tab.`,
          errorCode: 'WRONG_ROLE',
        });
      }
      const token = signToken({ sub: u._id, role: u.role });
      return sendJson(res, 200, { data: { user: { ...publicUser(u), shopName: u.shopName || '' }, token } }, {
        'Set-Cookie': `nearbuy_token=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/`,
      });
    }

    if (route === '/auth/logout' && method === 'POST') {
      return sendJson(res, 200, { data: true }, { 'Set-Cookie': 'nearbuy_token=; Max-Age=0; Path=/' });
    }

    if (route === '/auth/me' && method === 'GET') {
      if (!user) return sendJson(res, 401, { message: 'Unauthorized', errorCode: 'UNAUTHORIZED' });
      return sendJson(res, 200, { data: publicUser(user) });
    }

    if (route === '/auth/me' && method === 'PATCH') {
      if (!user) return sendJson(res, 401, { message: 'Unauthorized', errorCode: 'UNAUTHORIZED' });
      if (typeof body.name === 'string' && body.name.trim()) user.name = body.name.trim();
      if (typeof body.phone === 'string') user.phone = body.phone.trim();
      persistDb();
      return sendJson(res, 200, { data: publicUser(user) });
    }

    if (route === '/auth/change-password' && method === 'POST') {
      if (!user) return sendJson(res, 401, { message: 'Unauthorized', errorCode: 'UNAUTHORIZED' });
      if (!verifyPassword(body.currentPassword || '', user.passwordHash)) {
        return sendJson(res, 400, { message: 'Current password is incorrect.', errorCode: 'WRONG_PASSWORD' });
      }
      user.passwordHash = hashPassword(String(body.newPassword || ''));
      persistDb();
      return sendJson(res, 200, { data: true });
    }

    // ---- Public Catalog & Discovery (with real Haversine geo filter) ----
    if (route === '/restaurants' && method === 'GET') {
      const lat = q.lat !== undefined ? Number(q.lat) : null;
      const lng = q.lng !== undefined ? Number(q.lng) : null;
      const radiusKm = q.radiusKm !== undefined ? Number(q.radiusKm) : null;
      const search = String(q.search || '').toLowerCase();
      let list = db.restaurants
        .filter((r) => r.isActive !== false)
        .map((r) => {
          const item = { ...r, items: db.foods.filter((f) => (typeof f.restaurant === 'object' ? f.restaurant._id : f.restaurant) === r._id) };
          if (lat !== null && lng !== null && r.lat && r.lng) {
            item.distanceKm = Number(haversineKm(lat, lng, r.lat, r.lng).toFixed(2));
          }
          return item;
        });
      if (radiusKm && lat !== null && lng !== null) {
        list = list.filter((r) => r.distanceKm === undefined || r.distanceKm <= radiusKm);
      }
      if (search) {
        list = list.filter((r) => `${r.name} ${r.address} ${(r.cuisines || []).join(' ')}`.toLowerCase().includes(search));
      }
      return sendJson(res, 200, { data: paginate(list, q.page, q.limit || 100) });
    }

    if (route === '/restaurants' && method === 'POST') {
      if (!user || !['shop_owner', 'admin'].includes(user.role)) {
        return sendJson(res, 403, { message: 'Please sign in as a Shop Owner to add stores.', errorCode: 'FORBIDDEN' });
      }
      const images = Array.isArray(body.images)
        ? body.images.map(String).filter(Boolean).slice(0, 8)
        : body.image
          ? [String(body.image)]
          : [];
      const r = {
        _id: `rest-${Date.now()}`,
        ownerId: user._id,
        name: String(body.name || '').trim(),
        description: String(body.description || ''),
        image: images[0] || String(body.image || ''),
        images,
        cuisines: Array.isArray(body.cuisines) ? body.cuisines.map(String) : [String(body.category || 'groceries')],
        category: String(body.category || 'groceries'),
        kind: String(body.kind || 'delivery'),
        address: String(body.address || '').trim(),
        lat: Number(body.lat) || 0,
        lng: Number(body.lng) || 0,
        distanceKm: Number(body.distanceKm) || 0,
        eta: String(body.eta || ''),
        phone: String(body.phone || ''),
        deliveryFee: Number(body.deliveryFee) || 0,
        minOrder: Number(body.minOrder) || 0,
        prepTimeMinutes: Number(body.prepTimeMinutes) || 20,
        isOpen: body.isOpen !== false,
        isActive: body.isActive !== false,
        verification: 'unlinked',
        nearbyOrderingEnabled: true,
        rating: { average: 0, count: 0 },
        createdAt: new Date().toISOString(),
      };
      if (!r.name) return sendJson(res, 400, { message: 'Store name is required.', errorCode: 'VALIDATION_ERROR' });
      db.restaurants.unshift(r);
      addNotification('New store added', `${r.name} was added by ${user.name}.`, 'vendor');
      persistDb();
      return sendJson(res, 201, { data: { ...r, items: [] } });
    }

    const restMatch = route.match(/^\/restaurants\/([^/]+)$/);
    if (restMatch && method === 'PATCH') {
      const r = db.restaurants.find((x) => x._id === restMatch[1]);
      if (!r) return sendJson(res, 404, { message: 'Store not found', errorCode: 'NOT_FOUND' });
      if (!user || (user.role !== 'admin' && r.ownerId !== user._id)) {
        return sendJson(res, 403, { message: 'Only the store owner or admin can update this store.', errorCode: 'FORBIDDEN' });
      }
      Object.assign(r, body, { updatedAt: new Date().toISOString() });
      persistDb();
      return sendJson(res, 200, { data: r });
    }
    if (restMatch && method === 'DELETE') {
      const idx = db.restaurants.findIndex((x) => x._id === restMatch[1]);
      if (idx === -1) return sendJson(res, 404, { message: 'Store not found', errorCode: 'NOT_FOUND' });
      const target = db.restaurants[idx];
      if (!user || (user.role !== 'admin' && target.ownerId !== user._id)) {
        return sendJson(res, 403, { message: 'Only the store owner or admin can delete this store.', errorCode: 'FORBIDDEN' });
      }
      const [removed] = db.restaurants.splice(idx, 1);
      db.foods = db.foods.filter((f) => (typeof f.restaurant === 'object' ? f.restaurant._id : f.restaurant) !== restMatch[1]);
      persistDb();
      return sendJson(res, 200, { data: removed });
    }

    if (route === '/categories' && method === 'GET') {
      return sendJson(res, 200, { data: q.all === 'true' ? db.categories : db.categories.filter((c) => c.isActive !== false) });
    }
    if (route === '/categories' && method === 'POST') {
      const c = { _id: `cat-${Date.now()}`, name: String(body.name || '').trim(), image: String(body.image || ''), isActive: body.isActive !== false, createdAt: new Date().toISOString() };
      db.categories.unshift(c);
      persistDb();
      return sendJson(res, 201, { data: c });
    }
    const catMatch = route.match(/^\/categories\/([^/]+)$/);
    if (catMatch && method === 'PATCH') {
      const c = db.categories.find((x) => x._id === catMatch[1]);
      if (!c) return sendJson(res, 404, { message: 'Category not found' });
      Object.assign(c, body);
      persistDb();
      return sendJson(res, 200, { data: c });
    }
    if (catMatch && method === 'DELETE') {
      const idx = db.categories.findIndex((x) => x._id === catMatch[1]);
      const [removed] = idx >= 0 ? db.categories.splice(idx, 1) : [];
      persistDb();
      return sendJson(res, 200, { data: removed });
    }

    if (route === '/foods' && method === 'GET') {
      const search = String(q.search || '').toLowerCase();
      const list = db.foods.filter((f) => {
        const rid = typeof f.restaurant === 'object' ? f.restaurant._id : f.restaurant;
        const cid = typeof f.category === 'object' ? f.category._id : f.category;
        if (q.restaurant && rid !== q.restaurant) return false;
        if (q.category && cid !== q.category) return false;
        if (search && !f.name.toLowerCase().includes(search)) return false;
        return true;
      });
      return sendJson(res, 200, { data: paginate(list, q.page, q.limit || 50) });
    }
    if (route === '/foods' && method === 'POST') {
      if (!user || !['shop_owner', 'admin'].includes(user.role)) {
        return sendJson(res, 403, { message: 'Please sign in as a Shop Owner to add items.', errorCode: 'FORBIDDEN' });
      }
      const rest = db.restaurants.find((r) => r._id === body.restaurant);
      if (rest && user.role !== 'admin' && rest.ownerId !== user._id) {
        return sendJson(res, 403, { message: 'You can only add items to your own store.', errorCode: 'FORBIDDEN' });
      }
      const cat = db.categories.find((c) => c._id === body.category);
      const itemImages = Array.isArray(body.images)
        ? body.images.map(String).filter(Boolean).slice(0, 8)
        : body.image
          ? [String(body.image)]
          : [];
      const f = {
        _id: `f-${Date.now()}`,
        restaurant: rest ? { _id: rest._id, name: rest.name } : String(body.restaurant || ''),
        category: cat ? { _id: cat._id, name: cat.name } : String(body.category || ''),
        name: String(body.name || '').trim(),
        description: String(body.description || ''),
        unit: String(body.unit || ''),
        image: itemImages[0] || String(body.image || ''),
        images: itemImages,
        price: Number(body.price) || 0,
        stock: body.stock !== undefined ? Number(body.stock) : null,
        bestseller: Boolean(body.bestseller),
        isVeg: Boolean(body.isVeg),
        isAvailable: body.isAvailable !== false,
        options: Array.isArray(body.options) ? body.options : [],
        createdAt: new Date().toISOString(),
      };
      db.foods.unshift(f);
      persistDb();
      return sendJson(res, 201, { data: f });
    }
    const foodMatch = route.match(/^\/foods\/([^/]+)$/);
    if (foodMatch && method === 'PATCH') {
      const f = db.foods.find((x) => x._id === foodMatch[1]);
      if (!f) return sendJson(res, 404, { message: 'Item not found' });
      if (!user || !['shop_owner', 'admin'].includes(user.role)) {
        return sendJson(res, 403, { message: 'Forbidden', errorCode: 'FORBIDDEN' });
      }
      Object.assign(f, body);
      persistDb();
      return sendJson(res, 200, { data: f });
    }
    if (foodMatch && method === 'DELETE') {
      if (!user || !['shop_owner', 'admin'].includes(user.role)) {
        return sendJson(res, 403, { message: 'Forbidden', errorCode: 'FORBIDDEN' });
      }
      db.foods = db.foods.filter((x) => x._id !== foodMatch[1]);
      persistDb();
      return sendJson(res, 200, { data: true });
    }

    // ---- Shop Owner Orders ----
    if (route === '/shop/orders' && method === 'GET') {
      if (!user || !['shop_owner', 'admin'].includes(user.role)) {
        return sendJson(res, 403, { message: 'Shop Owner login required.', errorCode: 'FORBIDDEN' });
      }
      const ownedIds = new Set(
        user.role === 'admin'
          ? db.restaurants.map((r) => r._id)
          : db.restaurants.filter((r) => r.ownerId === user._id).map((r) => r._id)
      );
      const list = db.orders.filter((o) => ownedIds.has(o.restaurant?._id));
      return sendJson(res, 200, { data: list });
    }
    const shopOrdMatch = route.match(/^\/shop\/orders\/([^/]+)\/status$/);
    if (shopOrdMatch && method === 'PATCH') {
      if (!user || !['shop_owner', 'admin'].includes(user.role)) {
        return sendJson(res, 403, { message: 'Shop Owner login required.', errorCode: 'FORBIDDEN' });
      }
      const o = db.orders.find((x) => x._id === shopOrdMatch[1]);
      if (!o) return sendJson(res, 404, { message: 'Order not found' });
      o.status = body.status;
      o.statusHistory.push({ status: o.status, at: new Date().toISOString(), note: `Updated by ${user.name}` });
      o.updatedAt = new Date().toISOString();
      persistDb();
      return sendJson(res, 200, { data: o });
    }

    // ---- Coupons validation ----
    if (route === '/coupons/validate' && method === 'POST') {
      const code = String(body.code || '').trim().toUpperCase();
      const subtotal = Number(body.subtotal) || 0;
      const c = db.coupons.find((x) => x.code.toUpperCase() === code && x.isActive !== false);
      if (!c) return sendJson(res, 404, { message: 'Invalid or expired coupon code.', errorCode: 'INVALID_COUPON' });
      if (subtotal < (c.minOrder || 0)) {
        return sendJson(res, 400, { message: `Minimum order of ₹${c.minOrder} required.`, errorCode: 'MIN_ORDER' });
      }
      const rawDiscount = c.type === 'percent' ? (subtotal * c.value) / 100 : c.value;
      const discount = Math.min(rawDiscount, c.maxDiscount || rawDiscount, subtotal);
      return sendJson(res, 200, { data: { code: c.code, discount: Math.round(discount) } });
    }

    // ---- Customer Orders (with Idempotency-Key + GST + stock alert) ----
    if (route === '/orders' && method === 'GET') {
      const list = user && user.role === 'customer'
        ? db.orders.filter((o) => (typeof o.customer === 'object' ? o.customer._id : o.customer) === user._id)
        : db.orders;
      return sendJson(res, 200, { data: list });
    }

    if (route === '/orders' && method === 'POST') {
      const idemKey = req.headers['idempotency-key'];
      if (idemKey && db.idempotency[idemKey]) {
        return sendJson(res, 200, { data: db.idempotency[idemKey] });
      }
      const items = Array.isArray(body.items) ? body.items : [];
      if (!items.length) return sendJson(res, 400, { message: 'Order requires at least one item.', errorCode: 'EMPTY_ORDER' });
      const subtotal = items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
      const deliveryFee = Number(body.deliveryFee) || 0;
      const discount = Number(body.discount) || 0;
      const gst = Math.round(Math.max(0, subtotal - discount) * 0.05);
      const total = Math.max(0, subtotal - discount) + deliveryFee + gst;
      const rest = db.restaurants.find((r) => r._id === body.restaurantId);
      const order = {
        _id: `ord-${Date.now()}`,
        orderNumber: `NB-${String(Date.now()).slice(-5)}`,
        customer: user ? { _id: user._id, name: user.name } : { _id: 'guest', name: String(body.customerName || 'Guest') },
        restaurant: rest ? { _id: rest._id, name: rest.name } : { _id: 'unknown', name: String(body.restaurantName || 'Store') },
        rider: null,
        items: items.map((i) => ({
          food: i.id,
          name: String(i.name),
          unitPrice: Number(i.price) || 0,
          quantity: Number(i.quantity) || 1,
          lineTotal: (Number(i.price) || 0) * (Number(i.quantity) || 1),
        })),
        deliveryAddress: body.deliveryAddress || { label: 'Home', line: String(body.address || 'Local'), lat: 0, lng: 0 },
        pricing: { subtotal, deliveryFee, discount, gst, total },
        couponCode: body.couponCode || '',
        prescriptionImage: body.prescriptionImage || '',
        status: 'placed',
        statusHistory: [{ status: 'placed', at: new Date().toISOString() }],
        payment: {
          method: body.paymentMethod === 'card' || body.paymentMethod === 'upi' ? body.paymentMethod : 'cod',
          status: body.paymentMethod === 'cod' ? 'pending' : 'paid',
          paidAt: body.paymentMethod === 'cod' ? undefined : new Date().toISOString(),
        },
        note: String(body.note || ''),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      if (order.couponCode) {
        const c = db.coupons.find((x) => x.code.toUpperCase() === order.couponCode.toUpperCase());
        if (c) c.usedCount = (c.usedCount || 0) + 1;
      }
      db.orders.unshift(order);
      db.transactions.unshift({
        _id: `tx-${Date.now()}`,
        order: { _id: order._id, orderNumber: order.orderNumber },
        user: order.customer,
        amount: total,
        method: order.payment.method === 'upi' ? 'card' : order.payment.method,
        type: 'payment',
        status: order.payment.status === 'paid' ? 'succeeded' : 'pending',
        providerRef: `pay_${Date.now()}`,
        createdAt: new Date().toISOString(),
      });
      addNotification(`New order ${order.orderNumber}`, `Total ₹${total} at ${order.restaurant.name}`, 'order');
      if (idemKey) db.idempotency[idemKey] = order;
      persistDb();
      return sendJson(res, 201, { data: order });
    }

    // ---- Reviews ----
    if (route === '/reviews' && method === 'POST') {
      const review = {
        _id: `rev-${Date.now()}`,
        order: body.orderId ? { _id: body.orderId, orderNumber: body.orderNumber || '' } : null,
        customer: user ? { _id: user._id, name: user.name } : { _id: 'guest', name: 'Customer' },
        restaurant: body.restaurantId ? { _id: body.restaurantId, name: body.restaurantName || 'Store' } : null,
        rating: Math.min(5, Math.max(1, Number(body.rating) || 5)),
        comment: String(body.comment || '').trim(),
        createdAt: new Date().toISOString(),
      };
      db.reviews.unshift(review);
      if (body.restaurantId) {
        const r = db.restaurants.find((x) => x._id === body.restaurantId);
        if (r) {
          const storeRevs = db.reviews.filter((x) => x.restaurant?._id === r._id);
          r.rating = {
            average: Number((storeRevs.reduce((s, x) => s + x.rating, 0) / storeRevs.length).toFixed(1)),
            count: storeRevs.length,
          };
        }
      }
      persistDb();
      return sendJson(res, 201, { data: review });
    }

    // ---- Notifications ----
    if (route === '/notifications' && method === 'GET') {
      return sendJson(res, 200, { data: { items: db.notifications, unread: db.notifications.filter((n) => !n.isRead).length } });
    }
    if (route === '/notifications/read-all' && method === 'POST') {
      db.notifications.forEach((n) => { n.isRead = true; });
      persistDb();
      return sendJson(res, 200, { data: true });
    }
    const notifMatch = route.match(/^\/notifications\/([^/]+)\/read$/);
    if (notifMatch && method === 'PATCH') {
      const n = db.notifications.find((x) => x._id === notifMatch[1]);
      if (n) n.isRead = true;
      persistDb();
      return sendJson(res, 200, { data: n });
    }

    // ---- Admin Endpoints ----
    if (route === '/admin/overview' && method === 'GET') return sendJson(res, 200, { data: buildOverview() });
    if (route === '/admin/reports' && method === 'GET') return sendJson(res, 200, { data: buildReports() });
    if (route === '/admin/reports/export.csv' && method === 'GET') {
      const header = 'OrderNumber,Store,Customer,Status,PaymentMethod,Total\n';
      const rows = db.orders
        .map((o) =>
          [
            o.orderNumber,
            `"${String(o.restaurant?.name || '').replace(/"/g, '""')}"`,
            `"${String(o.customer?.name || '').replace(/"/g, '""')}"`,
            o.status,
            o.payment?.method || '',
            o.pricing?.total || 0,
          ].join(',')
        )
        .join('\n');
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="nearbuy-orders-report.csv"',
      });
      return res.end(header + rows);
    }

    if (route === '/admin/reviews' && method === 'GET') return sendJson(res, 200, { data: paginate(db.reviews, q.page, q.limit) });
    if (route === '/admin/customers' && method === 'GET') {
      const search = String(q.search || '').toLowerCase();
      const custs = db.users
        .filter((u) => u.role === 'customer')
        .filter((u) => !search || u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search))
        .map((u) => {
          const uOrders = db.orders.filter((o) => o.customer?._id === u._id);
          return { _id: u._id, name: u.name, email: u.email, phone: u.phone || '', isActive: u.isActive, createdAt: u.createdAt, orders: uOrders.length, spent: uOrders.reduce((s, o) => s + (o.pricing?.total || 0), 0) };
        });
      return sendJson(res, 200, { data: paginate(custs, q.page, q.limit) });
    }
    const custActiveMatch = route.match(/^\/admin\/customers\/([^/]+)\/active$/);
    if (custActiveMatch && method === 'PATCH') {
      const u = db.users.find((x) => x._id === custActiveMatch[1]);
      if (u) u.isActive = Boolean(body.isActive);
      persistDb();
      return sendJson(res, 200, { data: u });
    }

    if (route === '/admin/orders' && method === 'GET') {
      const search = String(q.search || '').toLowerCase();
      const list = db.orders.filter((o) => {
        if (q.status && o.status !== q.status) return false;
        if (search && !o.orderNumber.toLowerCase().includes(search)) return false;
        return true;
      });
      return sendJson(res, 200, { data: paginate(list, q.page, q.limit) });
    }
    const ordStatusMatch = route.match(/^\/admin\/orders\/([^/]+)\/status$/);
    if (ordStatusMatch && method === 'PATCH') {
      const o = db.orders.find((x) => x._id === ordStatusMatch[1]);
      if (!o) return sendJson(res, 404, { message: 'Order not found' });
      o.status = body.status;
      o.statusHistory.push({ status: o.status, at: new Date().toISOString(), note: String(body.note || '') });
      if (o.status === 'delivered') {
        o.deliveredAt = new Date().toISOString();
        o.payment.status = 'paid';
      }
      o.updatedAt = new Date().toISOString();
      addNotification(`Order ${o.orderNumber} updated`, `Status changed to ${o.status}.`, 'order');
      persistDb();
      return sendJson(res, 200, { data: o });
    }

    if (route === '/admin/riders' && method === 'GET') return sendJson(res, 200, { data: db.riders });
    if (route === '/admin/transactions' && method === 'GET') {
      const paged = paginate(db.transactions, q.page, q.limit);
      paged.totals = [{ _id: 'payment', amount: db.transactions.reduce((s, t) => s + t.amount, 0), count: db.transactions.length }];
      return sendJson(res, 200, { data: paged });
    }

    if (route === '/admin/coupons' && method === 'GET') return sendJson(res, 200, { data: db.coupons });
    if (route === '/admin/coupons' && method === 'POST') {
      const c = {
        _id: `cpn-${Date.now()}`,
        code: String(body.code || '').trim().toUpperCase(),
        type: body.type === 'percent' ? 'percent' : 'fixed',
        value: Number(body.value) || 0,
        minOrder: Number(body.minOrder) || 0,
        maxDiscount: Number(body.maxDiscount) || 0,
        usageLimit: Number(body.usageLimit) || 100,
        usedCount: 0,
        isActive: body.isActive !== false,
        createdAt: new Date().toISOString(),
      };
      db.coupons.unshift(c);
      persistDb();
      return sendJson(res, 201, { data: c });
    }
    const cpnMatch = route.match(/^\/admin\/coupons\/([^/]+)$/);
    if (cpnMatch && method === 'PATCH') {
      const c = db.coupons.find((x) => x._id === cpnMatch[1]);
      if (c) Object.assign(c, body);
      persistDb();
      return sendJson(res, 200, { data: c });
    }
    if (cpnMatch && method === 'DELETE') {
      const idx = db.coupons.findIndex((x) => x._id === cpnMatch[1]);
      const [removed] = idx >= 0 ? db.coupons.splice(idx, 1) : [];
      persistDb();
      return sendJson(res, 200, { data: removed });
    }

    if (route === '/admin/staff' && method === 'GET') {
      return sendJson(res, 200, { data: db.users.filter((u) => (!q.role || u.role === q.role) && ['admin', 'restaurant'].includes(u.role)).map((u) => ({ ...publicUser(u), _id: u._id, isActive: u.isActive, createdAt: u.createdAt })) });
    }
    if (route === '/admin/staff' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const u = { _id: `st-${Date.now()}`, name: String(body.name || ''), email, passwordHash: hashPassword(String(body.password || 'ChangeMe123')), role: body.role || 'admin', restaurant: body.restaurant || null, isActive: true, createdAt: new Date().toISOString() };
      db.users.push(u);
      persistDb();
      return sendJson(res, 201, { data: publicUser(u) });
    }

    if (route === '/admin/restaurants' && method === 'GET') {
      const search = String(q.search || '').toLowerCase();
      const list = db.restaurants.filter((r) => !search || r.name.toLowerCase().includes(search));
      return sendJson(res, 200, { data: paginate(list, q.page, q.limit) });
    }
    if (route === '/admin/vendors' && method === 'GET') {
      const all = db.restaurants.map(buildAdminVendor);
      const search = String(q.search || '').toLowerCase();
      const filtered = all.filter((v) => {
        if (q.status && v.verification !== q.status) return false;
        if (search && !v.name.toLowerCase().includes(search) && !v.address.toLowerCase().includes(search)) return false;
        return true;
      });
      return sendJson(res, 200, {
        data: {
          ...paginate(filtered, q.page, q.limit),
          summary: {
            total: all.length,
            verified: all.filter((v) => v.verification === 'verified').length,
            pending: all.filter((v) => v.verification === 'pending').length,
            rejected: all.filter((v) => v.verification === 'rejected').length,
            unlinked: all.filter((v) => v.verification === 'unlinked').length,
          },
        },
      });
    }

    const vendorMatch = route.match(/^\/admin\/vendors\/([^/]+)\/(google-place|eligibility)(?:\/(verify|reject))?$/);
    if (vendorMatch) {
      const [, id, resource, sub] = vendorMatch;
      const r = db.restaurants.find((x) => x._id === id);
      if (!r) return sendJson(res, 404, { message: 'Vendor not found' });
      if (resource === 'eligibility') r.nearbyOrderingEnabled = Boolean(body.nearbyOrderingEnabled);
      else if (sub === 'verify') r.verification = 'verified';
      else if (sub === 'reject') { r.verification = 'rejected'; r.nearbyOrderingEnabled = false; }
      else if (method === 'DELETE') { r.googlePlace = null; r.verification = 'unlinked'; r.nearbyOrderingEnabled = false; }
      else if (method === 'POST') {
        r.verification = 'pending';
        r.googlePlace = { placeId: String(body.placeId || ''), status: 'pending', name: r.name, formattedAddress: r.address, lat: r.lat, lng: r.lng, primaryType: r.category || 'store', types: [r.category || 'store'], snapshotAt: new Date().toISOString(), verifiedAt: null, linkDistanceMeters: 0, coordinateMismatch: false, nameLooksDifferent: false };
      }
      persistDb();
      return sendJson(res, 200, { data: buildAdminVendor(r) });
    }

    return sendJson(res, 404, { message: `Not found: ${method} ${route}`, errorCode: 'NOT_FOUND' });
  } catch (err) {
    console.error('[API Error]', err);
    return sendJson(res, 500, { message: err?.message === 'PAYLOAD_TOO_LARGE' ? 'File too large (max 5 MB).' : 'Internal server error', errorCode: 'INTERNAL_ERROR' });
  }
});

server.listen(PORT, () => {
  console.log(`NearBuy API running on http://localhost:${PORT} (zero fake seed data)`);
});
