import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AppLayout } from './layout/AppLayout';
import { BrandMark } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Spinner } from './components/ui';
import { LoginPage } from './pages/LoginPage';

// Route-level code splitting: charts (recharts) only load with the pages that use them.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const OrdersPage = lazy(() => import('./pages/OrdersPage').then((module) => ({ default: module.OrdersPage })));
const RidersPage = lazy(() => import('./pages/RidersPage').then((module) => ({ default: module.RidersPage })));
const CustomersPage = lazy(() => import('./pages/CustomersPage').then((module) => ({ default: module.CustomersPage })));
const TransactionsPage = lazy(() =>
  import('./pages/TransactionsPage').then((module) => ({ default: module.TransactionsPage })),
);
const RestaurantsPage = lazy(() =>
  import('./pages/RestaurantsPage').then((module) => ({ default: module.RestaurantsPage })),
);
const FoodsPage = lazy(() => import('./pages/FoodsPage').then((module) => ({ default: module.FoodsPage })));
const NearbyVendorsPage = lazy(() =>
  import('./pages/NearbyVendorsPage').then((module) => ({ default: module.NearbyVendorsPage })),
);
const CategoriesPage = lazy(() =>
  import('./pages/CategoriesPage').then((module) => ({ default: module.CategoriesPage })),
);
const CouponsPage = lazy(() => import('./pages/CouponsPage').then((module) => ({ default: module.CouponsPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((module) => ({ default: module.ReportsPage })));
const ReviewsPage = lazy(() => import('./pages/ReviewsPage').then((module) => ({ default: module.ReviewsPage })));
const StaffPage = lazy(() => import('./pages/StaffPage').then((module) => ({ default: module.StaffPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })));

function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 dark:bg-slate-950">
      <BrandMark className="h-11 w-11" />
      <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <Spinner />
        Restoring your session…
      </div>
    </div>
  );
}

function RouteFallback() {
  return (
    <div className="flex justify-center py-24">
      <Spinner className="h-6 w-6" />
    </div>
  );
}

/** Layout route: gates the dashboard behind an authenticated admin session. */
function ProtectedLayout() {
  const { status } = useAuth();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'anonymous') return <Navigate to="/login" replace />;
  return (
    <RealtimeProvider>
      <AppLayout />
    </RealtimeProvider>
  );
}

function LoginRoute() {
  const { status } = useAuth();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <LoginPage />;
}

export default function App() {
  return (
    <ErrorBoundary fallbackTitle="Dashboard crashed" fallbackMessage="Something unexpected stopped the application. Try again or reload the page.">
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter basename={import.meta.env.BASE_URL}>
              <Suspense fallback={<RouteFallback />}>
                <ErrorBoundary fallbackTitle="Page error" fallbackMessage="This page failed to load. You can retry or switch to another section from the sidebar.">
                  <Routes>
                    <Route path="/login" element={<LoginRoute />} />
                    <Route element={<ProtectedLayout />}>
                      <Route index element={<DashboardPage />} />
                      <Route path="orders" element={<OrdersPage />} />
                      <Route path="riders" element={<RidersPage />} />
                      <Route path="customers" element={<CustomersPage />} />
                      <Route path="transactions" element={<TransactionsPage />} />
                      <Route path="reviews" element={<ReviewsPage />} />
                      <Route path="restaurants" element={<RestaurantsPage />} />
                      <Route path="foods" element={<FoodsPage />} />
                      <Route path="vendors" element={<NearbyVendorsPage />} />
                      <Route path="categories" element={<CategoriesPage />} />
                      <Route path="coupons" element={<CouponsPage />} />
                      <Route path="reports" element={<ReportsPage />} />
                      <Route path="staff" element={<StaffPage />} />
                      <Route path="settings" element={<SettingsPage />} />
                      <Route path="*" element={<NotFoundPage />} />
                    </Route>
                  </Routes>
                </ErrorBoundary>
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
