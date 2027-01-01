/* ==========================================================================
   NEARBUY — FULL-FUNCTION CLIENT CONNECTED TO REAL BACKEND API (/api/v1)
   Zero default fake data. Supports live shared DB with Admin, GPS distance,
   customer auth, promo codes, GST breakdown, UPI/COD/Card, idempotency,
   and post-order star reviews.
   ========================================================================== */

const API_BASE =
  typeof window !== "undefined" && typeof window.__NEARO_API_BASE_URL__ === "string"
    ? window.__NEARO_API_BASE_URL__.replace(/\/+$/, "")
    : "/api/v1";
const NEARO_ADMIN_URL =
  typeof window !== "undefined" && typeof window.__NEARO_ADMIN_URL__ === "string"
    ? window.__NEARO_ADMIN_URL__.replace(/\/+$/, "")
    : "http://localhost:5173";

const STORAGE_KEY = "nearbuy_client_prefs_v3";

const CATEGORIES = [
  { id: "groceries", label: "Groceries", bg: "#E7F5EE", color: "#2D8A57", icon: "basket" },
  { id: "vegetables", label: "Vegetables", bg: "#ECF6E8", color: "#3B8C40", icon: "leaf" },
  { id: "medical", label: "Medical", bg: "#FCEEEF", color: "#C84B55", icon: "plusbox" },
  { id: "hotels", label: "Hotels", bg: "#FDF3E4", color: "#C97E2A", icon: "utensils" },
  { id: "plumbers", label: "Plumbers", bg: "#EAF1FB", color: "#3464B8", icon: "wrench" },
  { id: "electrician", label: "Electrician", bg: "#FCF6DF", color: "#C4911C", icon: "zap" },
  { id: "cleaners", label: "Cleaners", bg: "#E7F6F8", color: "#288999", icon: "sparkles" },
  { id: "hardware", label: "Hardware", bg: "#EFF2F6", color: "#525D70", icon: "hammer" },
];

function categoryIconSvg(name, color) {
  const attrs = `width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
  switch (name) {
    case "basket":
      return `<svg ${attrs}><path d="M5 11l4-7"/><path d="M19 11l-4-7"/><path d="M2 11h20"/><path d="M3.5 11l1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4"/></svg>`;
    case "leaf":
      return `<svg ${attrs}><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`;
    case "plusbox":
      return `<svg ${attrs}><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>`;
    case "utensils":
      return `<svg ${attrs}><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`;
    case "wrench":
      return `<svg ${attrs}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;
    case "zap":
      return `<svg ${attrs}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
    case "sparkles":
      return `<svg ${attrs}><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z"/></svg>`;
    default:
      return `<svg ${attrs}><path d="m15 12-8.5 8.5c-.83.83-2.17.83-3 0a2.12 2.12 0 0 1 0-3L12 9"/><path d="M17.64 15 22 10.64"/><path d="m20.91 11.7-1.25-1.25c-.6-.6-.93-1.4-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91"/></svg>`;
  }
}

const ICONS = {
  nav: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>`,
  phone: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  calendar: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
  bag: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
};

const state = {
  activeTab: "home",
  location: "",
  lat: null,
  lng: null,
  radiusKm: 5,
  filter: "all",
  category: null,
  searchQuery: "",
  selectedVendorId: null,
  vendors: [],
  cart: {},
  coupon: null, // { code, discount }
  orders: [],
  user: null,
  authMode: "login",
  authRole: "customer", // "customer" | "shop_owner"
  reviewTarget: null,
  pendingShopPhotos: [],
  pendingItemPhotos: [],
};

// ---------------------------------------------------------------------------
// Google Maps dynamic loader (reads VITE_GOOGLE_MAPS_API_KEY injected by Vite)
// ---------------------------------------------------------------------------
const MAPS_API_KEY =
  typeof window !== "undefined" && typeof window.__GOOGLE_MAPS_API_KEY__ === "string"
    ? window.__GOOGLE_MAPS_API_KEY__.trim().replace(/^["']|["']$/g, "")
    : "";

let mapsLoadPromise = null;
let liveMap = null;
let liveMapMarkers = [];
let liveDirectionsRenderer = null;
let pickerMap = null;
let pickerMarker = null;

function loadGoogleMaps() {
  if (window.google && window.google.maps && window.google.maps.Map) {
    return Promise.resolve(window.google.maps);
  }
  if (!MAPS_API_KEY) {
    return Promise.reject(new Error("NO_MAPS_KEY"));
  }
  if (mapsLoadPromise) return mapsLoadPromise;
  mapsLoadPromise = new Promise((resolve, reject) => {
    window.__nearbuyMapsReady = () => {
      if (window.google?.maps) resolve(window.google.maps);
      else reject(new Error("MAPS_UNAVAILABLE"));
    };
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_API_KEY)}&libraries=places&callback=__nearbuyMapsReady`;
    s.async = true;
    s.defer = true;
    s.onerror = () => {
      mapsLoadPromise = null;
      reject(new Error("MAPS_LOAD_FAILED"));
    };
    document.head.appendChild(s);
  });
  return mapsLoadPromise;
}

// ---------------------------------------------------------------------------
// Multi-photo compression (Swiggy-style gallery uploads)
// ---------------------------------------------------------------------------
function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 800;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderPhotoPreview(containerId, photos, onRemove) {
  const wrap = $(containerId);
  if (!wrap) return;
  wrap.innerHTML = photos
    .map(
      (src, idx) => `
        <div class="photo-thumb-wrap">
          <img src="${escapeHtml(src)}" alt="Photo ${idx + 1}" />
          ${idx === 0 ? `<span class="photo-cover-badge">Cover</span>` : ""}
          <button type="button" class="photo-thumb-remove" data-rm-photo="${idx}" aria-label="Remove photo">×</button>
        </div>
      `
    )
    .join("");
  wrap.querySelectorAll("[data-rm-photo]").forEach((btn) =>
    btn.addEventListener("click", () => onRemove(Number(btn.dataset.rmPhoto)))
  );
}

function normalizeImages(obj) {
  if (Array.isArray(obj.images) && obj.images.length) return obj.images.filter(Boolean);
  if (obj.image) return [obj.image];
  return [];
}

const $ = (id) => document.getElementById(id);

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2500);
}

function savePrefs() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        location: state.location,
        lat: state.lat,
        lng: state.lng,
        radiusKm: state.radiusKm,
        cart: state.cart,
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (typeof s.location === "string") state.location = s.location;
    if (typeof s.lat === "number") state.lat = s.lat;
    if (typeof s.lng === "number") state.lng = s.lng;
    if (typeof s.radiusKm === "number") state.radiusKm = s.radiusKm;
    if (s.cart && typeof s.cart === "object") state.cart = s.cart;
  } catch {
    // Ignore
  }
}

async function apiFetch(path, options = {}) {
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Request failed (${res.status})`);
  return json.data !== undefined ? json.data : json;
}

function normalizeVendor(v) {
  const images = normalizeImages(v);
  return {
    id: v._id || v.id,
    ownerId: v.ownerId || "",
    name: v.name,
    category: v.category || (v.cuisines && v.cuisines[0]?.toLowerCase()) || "groceries",
    kind: v.kind || "delivery",
    address: v.address || "",
    phone: v.phone || "",
    image: images[0] || "",
    images,
    lat: Number(v.lat) || 0,
    lng: Number(v.lng) || 0,
    distanceKm: typeof v.distanceKm === "number" ? v.distanceKm : 0,
    fee: Number(v.deliveryFee ?? v.fee ?? 0),
    eta: v.eta || (v.prepTimeMinutes ? `${v.prepTimeMinutes} mins` : ""),
    open: v.isOpen !== false,
    rating: v.rating?.average || 0,
    ratingCount: v.rating?.count || 0,
    items: (v.items || []).map((i) => {
      const itemImgs = normalizeImages(i);
      return {
        id: i._id || i.id,
        name: i.name,
        unit: i.unit || i.description || "",
        price: Number(i.price) || 0,
        image: itemImgs[0] || "",
        images: itemImgs,
        stock: i.stock !== undefined && i.stock !== null ? Number(i.stock) : null,
        bestseller: Boolean(i.bestseller),
      };
    }),
  };
}

function ownsVendor(v) {
  if (!state.user) return false;
  if (state.user.role === "admin") return true;
  return state.user.role === "shop_owner" && v.ownerId === state.user.id;
}

async function loadAllData() {
  try {
    const query =
      state.lat !== null && state.lng !== null
        ? `?limit=100&lat=${state.lat}&lng=${state.lng}&radiusKm=${state.radiusKm}`
        : "?limit=100";
    const restData = await apiFetch(`/restaurants${query}`);
    const list = Array.isArray(restData?.items) ? restData.items : Array.isArray(restData) ? restData : [];
    state.vendors = list.map(normalizeVendor);
  } catch {
    showToast("API server offline — start npm run dev");
  }
  try {
    state.user = await apiFetch("/auth/me");
  } catch {
    state.user = null;
  }

  // Always show the unified Login page first when not signed in
  if (!state.user) {
    window.location.replace(`${NEARO_ADMIN_URL}/login`);
    return;
  }

  try {
    const ordersPath = isShopOwner() ? "/shop/orders" : "/orders";
    const orders = await apiFetch(ordersPath);
    if (Array.isArray(orders)) state.orders = orders;
  } catch {
    state.orders = [];
  }
  syncHeader();
  renderVendors();
  renderMyShops();
  renderOrders();

  // Route Shop Owners straight to My Shop on first load
  if (state.user.role === "shop_owner" && state.activeTab === "home" && !loadAllData._routed) {
    loadAllData._routed = true;
    switchTab("shop");
  }
}

function syncHeader() {
  $("location-label").textContent = state.location || "Set location";
  const r = `${state.radiusKm} km`;
  $("radius-label").textContent = r;
  $("section-radius-label").textContent = r;
  $("map-radius-label").textContent = r;
  const count = state.orders.length;
  $("top-orders-badge").textContent = String(count);
  $("top-orders-badge").classList.toggle("hidden", count === 0);

  const isShop = state.user && (state.user.role === "shop_owner" || state.user.role === "admin");
  if (state.user) {
    if (isShop) {
      $("customer-login-btn").textContent = "Logout";
      $("shop-login-btn").textContent = `Shop: ${state.user.name.split(" ")[0]}`;
    } else {
      $("customer-login-btn").textContent = `${state.user.name.split(" ")[0]} (Logout)`;
      $("shop-login-btn").textContent = "Shop Login";
    }
  } else {
    $("customer-login-btn").textContent = "Customer Login";
    $("shop-login-btn").textContent = "Shop Login";
  }
  $("open-add-vendor-btn").classList.toggle("hidden", !isShop);
  $("map-add-btn").classList.toggle("hidden", !isShop);
  $("nav-shop-btn")?.classList.toggle("hidden", !isShop);
  $("mnav-shop-btn")?.classList.toggle("hidden", !isShop);
  const ordLabel = $("nav-orders-label");
  if (ordLabel) ordLabel.textContent = isShop ? "Shop Orders" : "Orders";
  const currentVendor = state.vendors.find((x) => x.id === state.selectedVendorId);
  $("detail-add-item-btn").classList.toggle("hidden", !(currentVendor && ownsVendor(currentVendor)));
}

function isShopOwner() {
  return Boolean(state.user && (state.user.role === "shop_owner" || state.user.role === "admin"));
}

function openAuthModal(role = "customer") {
  state.authRole = role === "shop_owner" ? "shop_owner" : "customer";
  state.authMode = "login";
  syncAuthModalUI();
  $("auth-modal").classList.remove("hidden");
}

function syncAuthModalUI() {
  const isShop = state.authRole === "shop_owner";
  const isReg = state.authMode === "register";
  $("role-customer-btn").classList.toggle("active", !isShop);
  $("role-shop-btn").classList.toggle("active", isShop);
  $("auth-modal-title").textContent = `${isShop ? "Shop Owner" : "Customer"} ${isReg ? "Register" : "Sign In"}`;
  $("auth-submit-btn").textContent = isReg ? `Create ${isShop ? "Shop" : "Customer"} Account` : "Sign in";
  $("auth-mode-toggle").textContent = isReg ? "Already have an account?" : "Create account";
  $("auth-shopname-wrap").classList.toggle("hidden", !(isShop && isReg));
}

function switchTab(tab) {
  state.activeTab = tab;
  ["home", "detail", "map", "orders", "shop"].forEach((t) => {
    $(`view-${t}`).classList.toggle("active", t === tab);
  });
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  if (tab === "home") renderVendors();
  if (tab === "map") renderMap();
  if (tab === "orders") renderOrders();
  if (tab === "shop") {
    renderMyShops();
    initPickerMap();
  }
}

function renderMyShops() {
  const wrap = $("my-shops-list");
  if (!wrap) return;
  const mine = state.vendors.filter((v) => ownsVendor(v));
  if (!mine.length) {
    wrap.innerHTML = `<div class="empty-state"><h3>No shop added yet</h3><p>Fill out the form below to save your shop details and start adding items.</p></div>`;
    return;
  }
  wrap.innerHTML = mine
    .map(
      (v) => `
        <article class="vendor-card">
          <div class="vendor-card-top">
            <div>
              <div class="vendor-name">${escapeHtml(v.name)}</div>
              <div class="vendor-meta">${escapeHtml(v.category)} • ${escapeHtml(v.kind)}${v.eta ? ` • ${escapeHtml(v.eta)}` : ""}</div>
              <div class="vendor-meta">${escapeHtml(v.address)}</div>
              ${v.phone ? `<div class="vendor-meta">Phone: ${escapeHtml(v.phone)}</div>` : ""}
              ${v.lat || v.lng ? `<div class="vendor-meta">Map: ${Number(v.lat).toFixed(4)}, ${Number(v.lng).toFixed(4)}</div>` : ""}
              <div class="vendor-meta">Delivery Fee: ₹${v.fee} • ${v.items.length} ${v.items.length === 1 ? "item" : "items"}</div>
            </div>
            <span class="pill ${v.open ? "delivery" : "closed"}">${v.open ? "Open" : "Closed"}</span>
          </div>
          <div class="vendor-card-foot">
            <button type="button" class="btn-outline-sm" data-myshop-del="${escapeHtml(v.id)}">${ICONS.trash}<span>Delete</span></button>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn-green" data-myshop-additem="${escapeHtml(v.id)}">+ Add Item</button>
              <button type="button" class="btn-orange" data-myshop-open="${escapeHtml(v.id)}">${ICONS.bag}<span>Manage Items</span></button>
            </div>
          </div>
        </article>
      `
    )
    .join("");

  wrap.querySelectorAll("[data-myshop-open]").forEach((btn) =>
    btn.addEventListener("click", () => openDetail(btn.dataset.myshopOpen))
  );
  wrap.querySelectorAll("[data-myshop-additem]").forEach((btn) =>
    btn.addEventListener("click", () => {
      state.selectedVendorId = btn.dataset.myshopAdditem;
      $("item-modal").classList.remove("hidden");
    })
  );
  wrap.querySelectorAll("[data-myshop-del]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      try {
        await apiFetch(`/restaurants/${btn.dataset.myshopDel}`, { method: "DELETE" });
        state.vendors = state.vendors.filter((x) => x.id !== btn.dataset.myshopDel);
        renderMyShops();
        renderVendors();
        showToast("Shop removed");
      } catch (err) {
        showToast(err.message);
      }
    })
  );
}

function renderCategories() {
  const grid = $("category-grid");
  grid.innerHTML = "";
  CATEGORIES.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cat-tile${state.category === cat.id ? " active" : ""}`;
    btn.style.backgroundColor = cat.bg;
    btn.style.color = cat.color;
    btn.innerHTML = `${categoryIconSvg(cat.icon, cat.color)}<span class="cat-title">${escapeHtml(cat.label)}</span>`;
    btn.addEventListener("click", () => {
      state.category = state.category === cat.id ? null : cat.id;
      renderCategories();
      renderVendors();
    });
    grid.appendChild(btn);
  });
}

function getFilteredVendors() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.vendors
    .filter((v) => {
      if (!ownsVendor(v) && state.radiusKm && v.distanceKm > state.radiusKm) return false;
      if (state.category && v.category !== state.category) return false;
      if (state.filter === "delivery" && v.kind !== "delivery") return false;
      if (state.filter === "walkin" && v.kind !== "walkin") return false;
      if (state.filter === "service" && v.kind !== "service") return false;
      if (state.filter === "open" && !v.open) return false;
      if (q) {
        const hay = `${v.name} ${v.address} ${v.category} ${v.items.map((i) => i.name).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

function renderVendors() {
  const grid = $("vendor-grid");
  const list = getFilteredVendors();
  $("results-count").textContent = `${list.length} listed`;

  if (!list.length) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3>No stores or services yet</h3>
        <p>${
          isShopOwner()
            ? "Add your shop details, map location, and items to start receiving orders."
            : state.vendors.length === 0
              ? "No shops are listed yet. Shop owners can add their shop after signing in."
              : `No results match your filters within ${state.radiusKm} km.`
        }</p>
        ${isShopOwner() ? `<button type="button" class="btn-orange" id="empty-add-btn">+ Add My Shop</button>` : ""}
      </div>
    `;
    $("empty-add-btn")?.addEventListener("click", () => switchTab("shop"));
    return;
  }

  grid.innerHTML = list
    .map((v) => {
      const dist = v.distanceKm < 1 ? `${Math.round(v.distanceKm * 1000)} m` : `${v.distanceKm.toFixed(1)} km`;
      const pillClass = v.kind === "delivery" ? "delivery" : v.kind === "walkin" ? "walkin" : "service";
      const pillText = v.kind === "delivery" ? "Delivery" : v.kind === "walkin" ? "Walk-in" : "Service";
      const actionBtn =
        v.kind === "walkin"
          ? `<a class="btn-navy" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
              v.name + " " + v.address
            )}" target="_blank" rel="noopener noreferrer" data-stop>${ICONS.nav}<span>Get Directions</span></a>`
          : `<button type="button" class="${v.kind === "service" ? "btn-green" : "btn-orange"}" data-open="${escapeHtml(v.id)}">${
              v.kind === "service" ? `${ICONS.calendar}<span>Book Visit</span>` : `${ICONS.bag}<span>View Items</span>`
            }</button>`;

      const thumbHtml = v.image
        ? `<div class="vendor-cover-wrap"><img src="${escapeHtml(v.image)}" alt="${escapeHtml(v.name)}" />${v.images.length > 1 ? `<span class="photo-count-pill">+${v.images.length - 1}</span>` : ""}</div>`
        : "";
      return `
        <article class="vendor-card" data-open="${escapeHtml(v.id)}">
          <div class="vendor-card-top">
            <div style="display:flex;gap:12px;min-width:0;flex:1">
              ${thumbHtml}
              <div style="min-width:0">
                <div class="vendor-name">${escapeHtml(v.name)}</div>
                <div class="vendor-meta">${escapeHtml(v.category)} • ${dist}${v.rating > 0 ? ` • ${v.rating.toFixed(1)} ★` : ""}</div>
                <div class="vendor-meta">${escapeHtml(v.address)}</div>
              </div>
            </div>
            <span class="pill ${v.open ? pillClass : "closed"}">${v.open ? pillText : "Closed"}</span>
          </div>
          <div class="vendor-card-foot">
            <span class="muted-text">${v.items.length} ${v.items.length === 1 ? "item" : "items"}</span>
            <div style="display:flex;gap:8px;align-items:center">
              ${ownsVendor(v) ? `<button type="button" class="btn-outline-sm" data-del-vendor="${escapeHtml(v.id)}" data-stop>${ICONS.trash}<span>Delete</span></button>` : ""}
              ${actionBtn}
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  grid.querySelectorAll("[data-stop]").forEach((el) => el.addEventListener("click", (e) => e.stopPropagation()));
  grid.querySelectorAll("[data-del-vendor]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      try {
        await apiFetch(`/restaurants/${btn.dataset.delVendor}`, { method: "DELETE" });
        state.vendors = state.vendors.filter((x) => x.id !== btn.dataset.delVendor);
        renderVendors();
        showToast("Store removed");
      } catch (err) {
        showToast(err.message);
      }
    })
  );
  grid.querySelectorAll(".vendor-card, [data-open]").forEach((el) =>
    el.addEventListener("click", () => el.dataset.open && openDetail(el.dataset.open))
  );
}

function openDetail(id) {
  const v = state.vendors.find((x) => x.id === id);
  if (!v) return;
  state.selectedVendorId = id;
  $("detail-title").textContent = v.name;
  $("detail-add-item-btn").classList.toggle("hidden", !ownsVendor(v));
  renderDetailContent(v);
  switchTab("detail");
}

function renderDetailContent(v) {
  const wrap = $("detail-content");
  const isService = v.kind === "service";
  const canManage = ownsVendor(v);
  const itemsHtml = v.items.length
    ? v.items
        .map((item) => {
          const qty = state.cart[item.id]?.qty || 0;
          const outOfStock = item.stock !== null && item.stock <= 0;
          const ctrl = canManage
            ? `<span class="pill delivery">${item.stock !== null ? `${item.stock} in stock` : "Available"}</span>`
            : outOfStock
              ? `<span class="pill closed">Out of stock</span>`
              : isService
                ? `<button type="button" class="add-btn" data-book="${escapeHtml(item.id)}">BOOK</button>`
                : qty > 0
                  ? `<div class="stepper"><button type="button" data-dec="${escapeHtml(item.id)}">−</button><span>${qty}</span><button type="button" data-inc="${escapeHtml(item.id)}">+</button></div>`
                  : `<button type="button" class="add-btn" data-add="${escapeHtml(item.id)}">ADD +</button>`;
          const itemThumb = item.image
            ? `<div class="item-thumb-wrap"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" />${item.images && item.images.length > 1 ? `<span class="photo-count-pill">+${item.images.length - 1}</span>` : ""}</div>`
            : "";
          return `
            <div class="item-card">
              <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1">
                ${itemThumb}
                <div style="min-width:0">
                  <div class="item-name">${escapeHtml(item.name)}${
                    item.bestseller ? `<span class="bestseller-tag">Bestseller</span>` : ""
                  }</div>
                  <div class="muted-text">${escapeHtml(item.unit)}${item.stock !== null ? ` • Qty: ${item.stock}` : ""}</div>
                  <div class="item-price">₹${item.price}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:8px">
                ${ctrl}
                ${canManage ? `<button type="button" class="icon-btn" data-del-item="${escapeHtml(item.id)}" aria-label="Remove">×</button>` : ""}
              </div>
            </div>
          `;
        })
        .join("")
    : `<div class="empty-state"><h3>No items added yet</h3><p>${
        canManage ? `Click "+ Add Item / Stock" to add items, quantity, and prices for ${escapeHtml(v.name)}.` : "This shop hasn't listed items yet."
      }</p></div>`;

  const galleryHtml =
    v.images && v.images.length
      ? `<div class="detail-gallery">${v.images
          .map((src, idx) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(v.name)} photo ${idx + 1}" />`)
          .join("")}</div>`
      : "";

  wrap.innerHTML = `
    ${galleryHtml}
    <div class="detail-hero">
      <div>
        <div class="vendor-name" style="font-size:20px">${escapeHtml(v.name)}</div>
        <div class="vendor-meta">${escapeHtml(v.address)} • ${v.distanceKm.toFixed(1)} km away</div>
        <div class="vendor-meta">${v.kind === "delivery" ? `Delivery fee ₹${v.fee}` : isService ? "Home Service" : "Walk-in"}${
          v.rating > 0 ? ` • ${v.rating.toFixed(1)} ★ (${v.ratingCount})` : ""
        }</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn-navy" id="detail-route-btn">${ICONS.nav}<span>Route on Map</span></button>
        <a class="btn-outline-sm" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
          v.lat && v.lng ? `${v.lat},${v.lng}` : v.name + " " + v.address
        )}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
        ${v.phone ? `<a class="btn-outline-sm" href="tel:${escapeHtml(v.phone)}">${ICONS.phone}<span>Call</span></a>` : ""}
      </div>
    </div>
    <div class="items-grid">${itemsHtml}</div>
  `;

  $("detail-route-btn")?.addEventListener("click", () => {
    switchTab("map");
    drawRouteToVendor(v);
  });

  wrap.querySelectorAll("[data-add]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const item = v.items.find((i) => i.id === btn.dataset.add);
      if (!item) return;
      state.cart[item.id] = { qty: 1, vendorId: v.id, vendorName: v.name, name: item.name, price: item.price };
      savePrefs();
      syncCartBar();
      renderDetailContent(v);
    })
  );
  wrap.querySelectorAll("[data-inc]").forEach((btn) =>
    btn.addEventListener("click", () => {
      state.cart[btn.dataset.inc].qty += 1;
      savePrefs();
      syncCartBar();
      renderDetailContent(v);
    })
  );
  wrap.querySelectorAll("[data-dec]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const id = btn.dataset.dec;
      state.cart[id].qty -= 1;
      if (state.cart[id].qty <= 0) delete state.cart[id];
      savePrefs();
      syncCartBar();
      renderDetailContent(v);
    })
  );
  wrap.querySelectorAll("[data-book]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const item = v.items.find((i) => i.id === btn.dataset.book);
      if (!item) return;
      try {
        const order = await apiFetch("/orders", {
          method: "POST",
          headers: { "Idempotency-Key": `book-${v.id}-${item.id}-${Date.now()}` },
          body: {
            restaurantId: v.id,
            restaurantName: v.name,
            address: state.location || v.address,
            paymentMethod: "cod",
            items: [{ id: item.id, name: item.name, price: item.price, quantity: 1 }],
          },
        });
        state.orders.unshift(order);
        syncHeader();
        showToast(`Booked ${item.name}`);
        switchTab("orders");
      } catch (err) {
        showToast(err.message);
      }
    })
  );
  wrap.querySelectorAll("[data-del-item]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      try {
        await apiFetch(`/foods/${btn.dataset.delItem}`, { method: "DELETE" });
        v.items = v.items.filter((i) => i.id !== btn.dataset.delItem);
        delete state.cart[btn.dataset.delItem];
        savePrefs();
        syncCartBar();
        renderDetailContent(v);
      } catch (err) {
        showToast(err.message);
      }
    })
  );
}

function getCartTotals() {
  const entries = Object.entries(state.cart).map(([id, e]) => ({ id, ...e }));
  const count = entries.reduce((sum, e) => sum + e.qty, 0);
  const subtotal = entries.reduce((sum, e) => sum + e.qty * e.price, 0);
  const firstVendor = entries.length ? state.vendors.find((v) => v.id === entries[0].vendorId) : null;
  const fee = count > 0 && firstVendor && firstVendor.kind === "delivery" ? Number(firstVendor.fee || 0) : 0;
  const discount = state.coupon ? Math.min(state.coupon.discount, subtotal) : 0;
  const gst = Math.round(Math.max(0, subtotal - discount) * 0.05);
  return { count, subtotal, fee, discount, gst, total: Math.max(0, subtotal - discount) + fee + gst, entries, firstVendor };
}

function syncCartBar() {
  const { count, total } = getCartTotals();
  $("cart-bar").classList.toggle("hidden", count === 0);
  $("cart-bar-text").textContent = `${count} ${count === 1 ? "Item" : "Items"} • ₹${total}`;
}

function openCartModal() {
  const { subtotal, fee, discount, gst, total, entries } = getCartTotals();
  const list = $("cart-items-list");
  if (!entries.length) {
    list.innerHTML = `<div class="empty-state"><h3>Your cart is empty</h3></div>`;
  } else {
    list.innerHTML =
      entries
        .map(
          (e) => `
            <div class="item-card">
              <div>
                <div class="item-name">${escapeHtml(e.name)}</div>
                <div class="muted-text">₹${e.price} each</div>
              </div>
              <div class="stepper">
                <button type="button" data-cdec="${escapeHtml(e.id)}">−</button>
                <span>${e.qty}</span>
                <button type="button" data-cinc="${escapeHtml(e.id)}">+</button>
              </div>
            </div>
          `
        )
        .join("") +
      `
        <div class="muted-text" style="display:flex;justify-content:space-between"><span>Subtotal</span><span>₹${subtotal}</span></div>
        ${discount > 0 ? `<div style="display:flex;justify-content:space-between;color:var(--green-ink);font-weight:700"><span>Coupon (${escapeHtml(state.coupon.code)})</span><span>−₹${discount}</span></div>` : ""}
        <div class="muted-text" style="display:flex;justify-content:space-between"><span>GST (5%)</span><span>₹${gst}</span></div>
        <div class="muted-text" style="display:flex;justify-content:space-between"><span>Delivery fee</span><span>${fee > 0 ? `₹${fee}` : "Free"}</span></div>
      `;
    list.querySelectorAll("[data-cinc]").forEach((b) =>
      b.addEventListener("click", () => {
        state.cart[b.dataset.cinc].qty += 1;
        savePrefs();
        syncCartBar();
        openCartModal();
      })
    );
    list.querySelectorAll("[data-cdec]").forEach((b) =>
      b.addEventListener("click", () => {
        const id = b.dataset.cdec;
        state.cart[id].qty -= 1;
        if (state.cart[id].qty <= 0) delete state.cart[id];
        savePrefs();
        syncCartBar();
        openCartModal();
      })
    );
  }
  $("cart-total-display").textContent = `₹${total}`;
  $("cart-modal").classList.remove("hidden");
}

async function renderMap() {
  const wrap = $("map-canvas");
  const list = getFilteredVendors();
  try {
    const maps = await loadGoogleMaps();
    const defaultCenter =
      state.lat && state.lng
        ? { lat: state.lat, lng: state.lng }
        : list.find((v) => v.lat && v.lng)
          ? { lat: list.find((v) => v.lat && v.lng).lat, lng: list.find((v) => v.lat && v.lng).lng }
          : { lat: 13.0827, lng: 80.2707 };

    if (!liveMap) {
      wrap.innerHTML = "";
      liveMap = new maps.Map(wrap, {
        center: defaultCenter,
        zoom: 13,
        mapTypeControl: true,
        streetViewControl: false,
        fullscreenControl: true,
      });
      liveDirectionsRenderer = new maps.DirectionsRenderer({ map: liveMap, suppressMarkers: false });
    }

    liveMapMarkers.forEach((m) => m.setMap(null));
    liveMapMarkers = [];
    const bounds = new maps.LatLngBounds();
    const infoWindow = new maps.InfoWindow();
    let hasBounds = false;

    if (state.lat && state.lng) {
      const userPos = { lat: state.lat, lng: state.lng };
      const me = new maps.Marker({
        position: userPos,
        map: liveMap,
        title: "Your location",
        icon: {
          path: maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: "#ef7c2d",
          fillOpacity: 1,
          strokeColor: "#fff",
          strokeWeight: 2,
        },
      });
      liveMapMarkers.push(me);
      bounds.extend(userPos);
      hasBounds = true;
    }

    list.forEach((v) => {
      if (!v.lat || !v.lng) return;
      const pos = { lat: v.lat, lng: v.lng };
      const marker = new maps.Marker({
        position: pos,
        map: liveMap,
        title: v.name,
      });
      marker.addListener("click", () => {
        const imgTag = v.image
          ? `<img src="${escapeHtml(v.image)}" style="width:100%;height:90px;object-fit:cover;border-radius:8px;margin-bottom:6px" />`
          : "";
        infoWindow.setContent(
          `<div style="min-width:190px;font-family:DM Sans,sans-serif">
            ${imgTag}
            <div style="font-weight:800;font-size:14px">${escapeHtml(v.name)}</div>
            <div style="font-size:12px;color:#5c687a;margin:2px 0 8px">${escapeHtml(v.address)}</div>
            <div style="display:flex;gap:6px">
              <button id="iw-open-${v.id}" style="background:#ef7c2d;color:#fff;border:none;padding:6px 10px;border-radius:8px;font-weight:700;cursor:pointer">View Items</button>
              <button id="iw-route-${v.id}" style="background:#1a2335;color:#fff;border:none;padding:6px 10px;border-radius:8px;font-weight:700;cursor:pointer">Route</button>
            </div>
          </div>`
        );
        infoWindow.open(liveMap, marker);
        maps.event.addListenerOnce(infoWindow, "domready", () => {
          document.getElementById(`iw-open-${v.id}`)?.addEventListener("click", () => openDetail(v.id));
          document.getElementById(`iw-route-${v.id}`)?.addEventListener("click", () => drawRouteToVendor(v));
        });
      });
      liveMapMarkers.push(marker);
      bounds.extend(pos);
      hasBounds = true;
    });

    if (hasBounds) liveMap.fitBounds(bounds);
  } catch (err) {
    wrap.innerHTML = `<div class="empty-state" style="border:none;background:transparent"><h3>Google Maps could not load</h3><p>${
      err.message === "NO_MAPS_KEY"
        ? "Add VITE_GOOGLE_MAPS_API_KEY in client/.env and restart npm run dev."
        : "Check your Google Maps API key restrictions (Maps JavaScript API + Geocoding + Directions enabled)."
    }</p></div>`;
  }
}

async function drawRouteToVendor(v) {
  if (!v.lat || !v.lng) return showToast("This shop has no map coordinates yet.");
  try {
    const maps = await loadGoogleMaps();
    await renderMap();
    const origin =
      state.lat && state.lng
        ? { lat: state.lat, lng: state.lng }
        : await new Promise((resolve, reject) => {
            if (!navigator.geolocation) return reject(new Error("NO_GPS"));
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                state.lat = pos.coords.latitude;
                state.lng = pos.coords.longitude;
                savePrefs();
                resolve({ lat: state.lat, lng: state.lng });
              },
              () => reject(new Error("GPS_DENIED"))
            );
          });
    const service = new maps.DirectionsService();
    const result = await service.route({
      origin,
      destination: { lat: v.lat, lng: v.lng },
      travelMode: maps.TravelMode.DRIVING,
    });
    liveDirectionsRenderer?.setDirections(result);
    const leg = result.routes?.[0]?.legs?.[0];
    if (leg) {
      $("map-route-info").textContent = `Route to ${v.name}: ${leg.distance?.text || ""} • ${leg.duration?.text || ""}`;
      $("map-clear-route-btn")?.classList.remove("hidden");
    }
  } catch {
    showToast("Enable GPS or open in Google Maps for turn-by-turn directions.");
  }
}

async function initPickerMap() {
  const el = $("shop-picker-map");
  if (!el) return;
  try {
    const maps = await loadGoogleMaps();
    const lat = Number($("v-lat").value) || state.lat || 13.0827;
    const lng = Number($("v-lng").value) || state.lng || 80.2707;
    if (!pickerMap) {
      el.innerHTML = "";
      pickerMap = new maps.Map(el, {
        center: { lat, lng },
        zoom: 14,
        mapTypeControl: false,
        streetViewControl: false,
      });
      pickerMarker = new maps.Marker({ position: { lat, lng }, map: pickerMap, draggable: true });
      const updateFromLatLng = (pos) => {
        pickerMarker.setPosition(pos);
        pickerMap.panTo(pos);
        $("v-lat").value = pos.lat().toFixed(6);
        $("v-lng").value = pos.lng().toFixed(6);
        new maps.Geocoder().geocode({ location: pos }, (results, status) => {
          if (status === "OK" && results?.[0]?.formatted_address) {
            $("v-address").value = results[0].formatted_address;
          }
        });
      };
      pickerMap.addListener("click", (ev) => ev.latLng && updateFromLatLng(ev.latLng));
      pickerMarker.addListener("dragend", (ev) => ev.latLng && updateFromLatLng(ev.latLng));
    }
  } catch {
    el.textContent = "Set VITE_GOOGLE_MAPS_API_KEY in client/.env to pick location visually on Google Maps.";
  }
}

function renderOrders() {
  const list = $("orders-list");
  const isShop = isShopOwner();
  $("orders-count-text").textContent = `${state.orders.length} ${state.orders.length === 1 ? "order" : "orders"}`;
  if (!state.orders.length) {
    list.innerHTML = `<div class="empty-state"><h3>No orders yet</h3><p>${
      isShop ? "Incoming customer orders for your shop will appear here." : "Orders and bookings you place appear here."
    }</p></div>`;
    return;
  }
  list.innerHTML = state.orders
    .map(
      (o) => `
        <div class="order-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <strong>${escapeHtml(o.restaurant?.name || o.vendorName || "Store")}</strong>
            <span class="pill delivery">${escapeHtml(o.status)}</span>
          </div>
          <div class="muted-text">${escapeHtml((o.items || []).map((i) => `${i.quantity}× ${i.name}`).join(", "))}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-top:4px">
            <span class="muted-text">${escapeHtml(o.orderNumber || o._id)} • ${escapeHtml(String(o.payment?.method || "cod").toUpperCase())}</span>
            <strong>₹${o.pricing?.total ?? o.total ?? 0}</strong>
          </div>
          ${
            isShop
              ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
                  ${["accepted", "preparing", "ready", "delivered"]
                    .map(
                      (st) =>
                        `<button type="button" class="btn-outline-sm" data-shop-status="${st}" data-ord-id="${escapeHtml(o._id)}">${st}</button>`
                    )
                    .join("")}
                </div>`
              : `<button type="button" class="btn-outline-sm" data-review-order="${escapeHtml(o._id)}" style="align-self:flex-start;margin-top:4px">Leave Review</button>`
          }
        </div>
      `
    )
    .join("");

  list.querySelectorAll("[data-shop-status]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      try {
        await apiFetch(`/shop/orders/${btn.dataset.ordId}/status`, {
          method: "PATCH",
          body: { status: btn.dataset.shopStatus },
        });
        showToast(`Order marked ${btn.dataset.shopStatus}`);
        loadAllData();
      } catch (err) {
        showToast(err.message);
      }
    })
  );

  list.querySelectorAll("[data-review-order]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const ord = state.orders.find((x) => x._id === btn.dataset.reviewOrder);
      if (!ord) return;
      state.reviewTarget = ord;
      $("review-modal").classList.remove("hidden");
    })
  );
}

function bindEvents() {
  $("admin-link").href = `${NEARO_ADMIN_URL}/vendors`;
  $("brand-home-btn").addEventListener("click", () => switchTab("home"));
  $("open-add-vendor-btn").addEventListener("click", () => switchTab("shop"));
  $("map-add-btn").addEventListener("click", () => switchTab("shop"));
  $("detail-back-btn").addEventListener("click", () => switchTab("home"));

  document.querySelectorAll("[data-tab]").forEach((btn) =>
    btn.addEventListener("click", () => switchTab(btn.dataset.tab))
  );

  $("search-input").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderVendors();
  });

  $("voice-btn").addEventListener("click", () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return showToast("Voice search not supported here");
    const rec = new SR();
    rec.lang = "en-IN";
    rec.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript || "";
      $("search-input").value = text;
      state.searchQuery = text;
      renderVendors();
    };
    rec.start();
  });

  $("filter-pills").addEventListener("click", (e) => {
    const pill = e.target.closest(".filter-pill");
    if (!pill) return;
    state.filter = pill.dataset.filter;
    document.querySelectorAll(".filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
    renderVendors();
  });

  // Location & GPS modal
  const openLoc = () => {
    $("loc-input").value = state.location;
    $("loc-radius").value = String(state.radiusKm);
    $("location-modal").classList.remove("hidden");
  };
  $("location-btn").addEventListener("click", openLoc);
  $("radius-btn").addEventListener("click", openLoc);
  $("loc-modal-close").addEventListener("click", () => $("location-modal").classList.add("hidden"));
  $("loc-cancel-btn").addEventListener("click", () => $("location-modal").classList.add("hidden"));
  $("use-gps-btn").addEventListener("click", () => {
    if (!navigator.geolocation) return showToast("GPS not supported");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.lat = pos.coords.latitude;
        state.lng = pos.coords.longitude;
        $("loc-input").value = `${state.lat.toFixed(4)}, ${state.lng.toFixed(4)}`;
        showToast("GPS coordinates captured!");
      },
      () => showToast("Location permission denied")
    );
  });
  $("location-form").addEventListener("submit", (e) => {
    e.preventDefault();
    state.location = $("loc-input").value.trim();
    state.radiusKm = Number($("loc-radius").value) || 5;
    savePrefs();
    loadAllData();
    $("location-modal").classList.add("hidden");
    showToast("Location updated");
  });

  // Sign out redirects cleanly back to the unified Login page
  $("customer-login-btn").addEventListener("click", async () => {
    if (state.user) {
      await apiFetch("/auth/logout", { method: "POST" }).catch(() => {});
      state.user = null;
      window.location.replace(`${NEARO_ADMIN_URL}/login`);
      return;
    }
    window.location.replace(`${NEARO_ADMIN_URL}/login`);
  });
  $("shop-login-btn").addEventListener("click", () => {
    if (isShopOwner()) {
      switchTab("shop");
      return;
    }
    window.location.replace(`${NEARO_ADMIN_URL}/login`);
  });
  $("role-customer-btn").addEventListener("click", () => {
    state.authRole = "customer";
    syncAuthModalUI();
  });
  $("role-shop-btn").addEventListener("click", () => {
    state.authRole = "shop_owner";
    syncAuthModalUI();
  });
  $("auth-modal-close").addEventListener("click", () => $("auth-modal").classList.add("hidden"));
  $("auth-mode-toggle").addEventListener("click", () => {
    state.authMode = state.authMode === "login" ? "register" : "login";
    syncAuthModalUI();
  });
  $("customer-auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const isReg = state.authMode === "register";
      const path = isReg ? "/auth/register" : "/auth/login";
      const payload = isReg
        ? {
            name: $("auth-name").value.trim(),
            shopName: $("auth-shopname").value.trim(),
            email: $("auth-email").value.trim(),
            password: $("auth-password").value,
            role: state.authRole,
          }
        : {
            email: $("auth-email").value.trim(),
            password: $("auth-password").value,
            expectedRole: state.authRole,
          };
      const res = await apiFetch(path, { method: "POST", body: payload });
      state.user = res.user;
      syncHeader();
      renderVendors();
      $("auth-modal").classList.add("hidden");
      e.target.reset();
      showToast(`Signed in as ${state.user.role === "shop_owner" ? "Shop Owner" : "Customer"}: ${state.user.name}`);
      if (state.user.role === "shop_owner") switchTab("shop");
    } catch (err) {
      showToast(err.message);
    }
  });

  // Map controls
  $("map-locate-btn")?.addEventListener("click", () => {
    if (!navigator.geolocation) return showToast("GPS not supported");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.lat = pos.coords.latitude;
        state.lng = pos.coords.longitude;
        savePrefs();
        renderMap();
        liveMap?.panTo({ lat: state.lat, lng: state.lng });
        showToast("Centered on your location");
      },
      () => showToast("Location permission denied")
    );
  });
  $("map-clear-route-btn")?.addEventListener("click", () => {
    liveDirectionsRenderer?.setDirections({ routes: [] });
    $("map-route-info").textContent = `Showing places within ${state.radiusKm} km`;
    $("map-clear-route-btn").classList.add("hidden");
  });

  // Google Map address search on Shop form
  $("v-map-search-btn")?.addEventListener("click", async () => {
    const q = $("v-map-search").value.trim();
    if (!q) return;
    try {
      const maps = await loadGoogleMaps();
      await initPickerMap();
      new maps.Geocoder().geocode({ address: q }, (results, status) => {
        if (status === "OK" && results?.[0]) {
          const loc = results[0].geometry.location;
          $("v-lat").value = loc.lat().toFixed(6);
          $("v-lng").value = loc.lng().toFixed(6);
          $("v-address").value = results[0].formatted_address || q;
          pickerMarker?.setPosition(loc);
          pickerMap?.panTo(loc);
          pickerMap?.setZoom(16);
          showToast("Location found on map!");
        } else {
          showToast("Address not found — try adding city name.");
        }
      });
    } catch {
      showToast("Google Maps unavailable.");
    }
  });

  // Shop multi-photo upload & URL add
  $("v-photos-input")?.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 6);
    for (const file of files) {
      try {
        const dataUrl = await compressImageFile(file);
        state.pendingShopPhotos.push(dataUrl);
      } catch {
        // skip unreadable
      }
    }
    e.target.value = "";
    const redraw = () =>
      renderPhotoPreview("v-photos-preview", state.pendingShopPhotos, (idx) => {
        state.pendingShopPhotos.splice(idx, 1);
        redraw();
      });
    redraw();
  });
  $("v-photo-url-btn")?.addEventListener("click", () => {
    const url = $("v-photo-url").value.trim();
    if (!url) return;
    state.pendingShopPhotos.push(url);
    $("v-photo-url").value = "";
    const redraw = () =>
      renderPhotoPreview("v-photos-preview", state.pendingShopPhotos, (idx) => {
        state.pendingShopPhotos.splice(idx, 1);
        redraw();
      });
    redraw();
  });

  // Item multi-photo upload & URL add
  $("i-photos-input")?.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []).slice(0, 6);
    for (const file of files) {
      try {
        const dataUrl = await compressImageFile(file);
        state.pendingItemPhotos.push(dataUrl);
      } catch {
        // skip
      }
    }
    e.target.value = "";
    const redraw = () =>
      renderPhotoPreview("i-photos-preview", state.pendingItemPhotos, (idx) => {
        state.pendingItemPhotos.splice(idx, 1);
        redraw();
      });
    redraw();
  });
  $("i-photo-url-btn")?.addEventListener("click", () => {
    const url = $("i-photo-url").value.trim();
    if (!url) return;
    state.pendingItemPhotos.push(url);
    $("i-photo-url").value = "";
    const redraw = () =>
      renderPhotoPreview("i-photos-preview", state.pendingItemPhotos, (idx) => {
        state.pendingItemPhotos.splice(idx, 1);
        redraw();
      });
    redraw();
  });

  // GPS map location for Shop Owner form
  $("v-gps-btn")?.addEventListener("click", () => {
    if (!navigator.geolocation) return showToast("GPS not supported");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        $("v-lat").value = lat.toFixed(6);
        $("v-lng").value = lng.toFixed(6);
        try {
          const maps = await loadGoogleMaps();
          await initPickerMap();
          const ll = new maps.LatLng(lat, lng);
          pickerMarker?.setPosition(ll);
          pickerMap?.panTo(ll);
          pickerMap?.setZoom(16);
          new maps.Geocoder().geocode({ location: ll }, (results, status) => {
            if (status === "OK" && results?.[0]?.formatted_address) {
              $("v-address").value = results[0].formatted_address;
            }
          });
        } catch {
          // coords already filled
        }
        showToast("Shop map coordinates captured!");
      },
      () => showToast("Location permission denied")
    );
  });

  // Add Store / Service → Live API (Shop Owners & Admin only)
  $("add-vendor-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isShopOwner()) {
      openAuthModal("shop_owner");
      return showToast("Please sign in as a Shop Owner first");
    }
    try {
      const created = await apiFetch("/restaurants", {
        method: "POST",
        body: {
          name: $("v-name").value.trim(),
          category: $("v-category").value,
          kind: $("v-kind").value,
          distanceKm: Number($("v-distance").value) || 0,
          address: $("v-address").value.trim(),
          phone: $("v-phone").value.trim(),
          deliveryFee: Number($("v-fee").value) || 0,
          eta: $("v-eta").value.trim(),
          isOpen: $("v-open").checked,
          lat: Number($("v-lat").value) || state.lat || 0,
          lng: Number($("v-lng").value) || state.lng || 0,
          images: state.pendingShopPhotos,
          image: state.pendingShopPhotos[0] || "",
        },
      });
      const v = normalizeVendor(created);
      state.vendors.unshift(v);
      state.pendingShopPhotos = [];
      $("v-photos-preview").innerHTML = "";
      e.target.reset();
      $("v-open").checked = true;
      renderMyShops();
      renderVendors();
      showToast(`${v.name} saved! Now add your items.`);
      openDetail(v.id);
    } catch (err) {
      showToast(err.message);
    }
  });

  // Add Item → Live API
  $("detail-add-item-btn").addEventListener("click", () => $("item-modal").classList.remove("hidden"));
  $("item-modal-close").addEventListener("click", () => $("item-modal").classList.add("hidden"));
  $("item-cancel-btn").addEventListener("click", () => $("item-modal").classList.add("hidden"));
  $("add-item-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = state.vendors.find((x) => x.id === state.selectedVendorId);
    if (!v) return;
    try {
      const created = await apiFetch("/foods", {
        method: "POST",
        body: {
          restaurant: v.id,
          name: $("i-name").value.trim(),
          unit: $("i-unit").value.trim(),
          price: Number($("i-price").value) || 0,
          stock: Number($("i-stock").value),
          bestseller: $("i-bestseller").checked,
          isAvailable: Number($("i-stock").value) > 0,
          images: state.pendingItemPhotos,
          image: state.pendingItemPhotos[0] || "",
        },
      });
      const itemImgs = normalizeImages(created);
      v.items.push({
        id: created._id,
        name: created.name,
        unit: created.unit || "",
        price: Number(created.price) || 0,
        image: itemImgs[0] || "",
        images: itemImgs,
        stock: created.stock !== undefined && created.stock !== null ? Number(created.stock) : null,
        bestseller: Boolean(created.bestseller),
      });
      state.pendingItemPhotos = [];
      $("i-photos-preview").innerHTML = "";
      e.target.reset();
      $("item-modal").classList.add("hidden");
      renderMyShops();
      renderVendors();
      if (state.activeTab === "detail") renderDetailContent(v);
      else openDetail(v.id);
      showToast("Item added!");
    } catch (err) {
      showToast(err.message);
    }
  });

  // Coupons + Cart + Place Order (with Idempotency-Key)
  $("cart-bar").addEventListener("click", openCartModal);
  $("cart-modal-close").addEventListener("click", () => $("cart-modal").classList.add("hidden"));
  $("apply-coupon-btn").addEventListener("click", async () => {
    const code = $("coupon-input").value.trim();
    if (!code) return;
    const { subtotal } = getCartTotals();
    try {
      const res = await apiFetch("/coupons/validate", { method: "POST", body: { code, subtotal } });
      state.coupon = res;
      openCartModal();
      showToast(`Applied ${res.code} (−₹${res.discount})`);
    } catch (err) {
      state.coupon = null;
      showToast(err.message);
    }
  });
  $("place-order-btn").addEventListener("click", async () => {
    const { count, fee, discount, entries, firstVendor } = getCartTotals();
    if (!count) return;
    try {
      const order = await apiFetch("/orders", {
        method: "POST",
        headers: { "Idempotency-Key": `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
        body: {
          restaurantId: firstVendor?.id,
          restaurantName: firstVendor?.name || "Store",
          address: state.location || firstVendor?.address || "Local",
          deliveryFee: fee,
          discount,
          couponCode: state.coupon?.code || "",
          paymentMethod: $("payment-method").value,
          items: entries.map((e) => ({ id: e.id, name: e.name, price: e.price, quantity: e.qty })),
        },
      });
      state.orders.unshift(order);
      state.cart = {};
      state.coupon = null;
      savePrefs();
      syncCartBar();
      syncHeader();
      $("cart-modal").classList.add("hidden");
      showToast(`Order ${order.orderNumber} placed!`);
      switchTab("orders");
    } catch (err) {
      showToast(err.message);
    }
  });

  // Reviews modal
  $("review-modal-close").addEventListener("click", () => $("review-modal").classList.add("hidden"));
  $("review-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ord = state.reviewTarget;
    if (!ord) return;
    try {
      await apiFetch("/reviews", {
        method: "POST",
        body: {
          orderId: ord._id,
          orderNumber: ord.orderNumber,
          restaurantId: ord.restaurant?._id,
          restaurantName: ord.restaurant?.name,
          rating: Number($("review-rating").value) || 5,
          comment: $("review-comment").value.trim(),
        },
      });
      $("review-modal").classList.add("hidden");
      e.target.reset();
      showToast("Review submitted!");
      loadAllData();
    } catch (err) {
      showToast(err.message);
    }
  });

  $("clear-all-data-btn")?.addEventListener("click", () => {
    state.cart = {};
    state.coupon = null;
    state.location = "";
    savePrefs();
    syncHeader();
    syncCartBar();
    showToast("Local preferences cleared");
  });
}

document.addEventListener("DOMContentLoaded", () => {
  loadPrefs();
  renderCategories();
  syncCartBar();
  bindEvents();
  loadAllData();
});
