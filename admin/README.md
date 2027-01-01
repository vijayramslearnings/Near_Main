# Nearo Admin — Men Delivery

Admin dashboard for the Men Delivery platform. React 19 + TypeScript + Vite + Tailwind CSS v4, with Recharts for charts and Socket.IO for live updates. Every screen calls real API routes from `api/` (no mock data).

## Pages

| Route | What it does | API routes used |
| --- | --- | --- |
| `/login` | Admin sign-in (rejects non-admin accounts) | `POST /auth/login` |
| `/` | Overview: KPIs, 14-day orders & revenue chart, order status donut, recent orders | `GET /admin/overview` |
| `/orders` | Search / status / restaurant filters, order detail, status transitions | `GET /admin/orders`, `PATCH /admin/orders/:id/status` |
| `/riders` | Approval queue, rider details (deliveries, earnings, recent completed deliveries), private document viewer, approve / reject / reset | `GET /admin/riders`, `PATCH /admin/riders/:user/approval`, `GET /files/riders/:name` |
| `/customers` | Search customers, block / reactivate accounts | `GET /admin/customers`, `PATCH /admin/customers/:id/active` |
| `/transactions` | Payments & refunds with totals and status filter | `GET /admin/transactions` |
| `/reviews` | Customer reviews with rating filter, comment search and pagination | `GET /admin/reviews` |
| `/restaurants` | Create, edit, open/close, deactivate / reactivate restaurants | `GET /admin/restaurants`, `POST/PATCH/DELETE /restaurants`, `GET /restaurants/:id` |
| `/foods` | Menu items with option groups, filters, create / edit / delete | `GET/POST/PATCH/DELETE /foods` |
| `/categories` | Categories incl. inactive, create / edit / deactivate / activate | `GET/POST/PATCH/DELETE /categories` |
| `/coupons` | Coupon list, create / edit, activate / deactivate | `GET/POST/PATCH/DELETE /admin/coupons` |
| `/reports` | Summary KPIs, revenue/order/customer/restaurant/rider reports: orders by status, top customers, rider performance, top restaurants, top foods, payment mix, ratings | `GET /admin/reports` |
| `/staff` | Restaurant staff & admin accounts, create accounts | `GET/POST /admin/staff` |
| `/settings` | Profile, change password, theme, connection details | `GET/PATCH /auth/me`, `POST /auth/change-password` |

The topbar bell reads `GET /notifications` and marks notifications read. Order and notification events arrive over Socket.IO (`order:new`, `order:update`, `notification`) and refresh the visible lists automatically.

## Configuration

Copy `.env.example` to `.env` if you need to override defaults:

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_PROXY_TARGET` | `http://localhost:5000` | Where the Vite dev server proxies `/api` and `/socket.io` |
| `VITE_API_BASE_URL` | `/api/v1` | API base URL baked into the frontend (use the full URL for builds served elsewhere) |
| `VITE_SOCKET_URL` | same origin | Socket.IO server URL for non-proxied deployments |

The API's `CORS_ORIGINS` already allows `http://localhost:5173`.

### Production build

Set `VITE_API_BASE_URL=https://<your-api-host>/api/v1` and `VITE_SOCKET_URL=https://<your-api-host>` before `npm run build` (Vite bakes them in at build time). Vercel/Render settings and the included `vercel.json` SPA rewrite are documented in [`../../DEPLOYMENT_GUIDE.md`](../../DEPLOYMENT_GUIDE.md). Add the deployed admin origin to the API's `CORS_ORIGINS`. Do not set `VITE_PROXY_TARGET` in production.

## Run locally

```bash
# 1. API (from ../../api)
npm run dev        # listens on http://localhost:5000

# 2. Admin (from this folder)
npm install
npm run dev        # http://localhost:5173
```

Sign in with the admin account created by `npm run seed` in `api/`, using the `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` values from `api/.env`.

## Scripts

```bash
npm run dev      # Vite dev server
npm run build    # tsc -b && vite build (output in dist/)
npm run lint     # oxlint
npm run preview  # preview the production build
```

## Notes

- **Theme:** light and dark themes, toggled from the topbar or Settings; the choice is stored in `localStorage` and the first paint follows the OS preference.
- **Live updates:** the sidebar shows the Socket.IO connection state. When realtime is offline the pages still work with explicit Refresh buttons.
- **Rider documents** are private (`GET /api/v1/files/riders/:name` requires the admin bearer token), so the dashboard fetches them with `fetch` and renders an object URL in the review modal.
- **Order statuses** follow the same state machine as the backend (`placed → accepted → preparing → ready → picked_up → delivered`, with `cancelled` allowed until pickup).
