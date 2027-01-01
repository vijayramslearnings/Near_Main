# near_full — Nearo Admin + Nearby Finder Client

This folder combines both apps into one workspace while leaving the original folders on your Desktop untouched.

## Structure

| Folder | App | Dev URL | Description |
| --- | --- | --- | --- |
| `admin/` | **Nearo Admin** | `http://localhost:5173` | React 19 + TypeScript + Tailwind v4 admin dashboard (Orders, Riders, Customers, Transactions, Reviews, Restaurants, Foods, Nearby Vendors, Categories, Coupons, Reports, Staff, Settings) |
| `client/` | **Nearby Finder** | `http://localhost:5174` | Client discovery app (Google Maps live places, Haversine distance sorting, multi-modal directions, local search history, dark mode) |

Both apps proxy `/api` and `/socket.io` to `http://localhost:5000` by default (configurable via `VITE_PROXY_TARGET`).

## Quick Start

```bash
# Run both apps together (Admin on :5173, Client on :5174)
npm run dev

# Or run individually
npm run dev:admin
npm run dev:client

# Build both apps
npm run build

# Lint / typecheck both apps
npm run lint
```

## How They Integrate

1. **Non-conflicting ports:** `client/` was moved from port `5000` to `5174` so port `5000` stays free for the backend API server.
2. **Cross-app navigation:**
   - **Nearby Finder (`client/`)** includes an **Admin** button in the top header linking directly to Nearo Admin's **Nearby Vendors** page (`VITE_ADMIN_URL`, default `http://localhost:5173/vendors`).
   - **Nearo Admin (`admin/`)** includes an **Open Client App** link in the sidebar footer pointing to Nearby Finder (`VITE_CLIENT_URL`, default `http://localhost:5174`).
3. **Optional Verified Vendor Bridge:**
   - On load, `client/script.js` queries `GET /api/v1/restaurants?limit=100` (via `VITE_API_BASE_URL`).
   - When the backend API is running, discovered Google Places matching a registered vendor (by `googlePlace.placeId` or matching name within 250 m) show a **Verified on Nearo** badge (plus **Ordering open** when `nearbyOrderingEnabled` is true).
   - When no backend API is running, the client fails silently and continues working in standalone mode with Google Maps.

## Environment Variables

Copy `.env.example` to `.env` inside `admin/` or `client/` as needed:
- `admin/.env`: `VITE_PROXY_TARGET`, `VITE_API_BASE_URL`, `VITE_SOCKET_URL`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_CLIENT_URL`
- `client/.env`: `VITE_GOOGLE_MAPS_API_KEY`, `VITE_PROXY_TARGET`, `VITE_API_BASE_URL`, `VITE_ADMIN_URL` (existing `client/.env` was preserved from `Desktop/Near/.env`)
