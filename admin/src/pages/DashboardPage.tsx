import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Bike, RefreshCw, ShoppingBag, TrendingUp, Users, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useAsyncData } from '../lib/hooks';
import { useLiveRefresh, useRealtime } from '../context/RealtimeContext';
import {
  ORDER_STATUS_TONES,
  ORDER_STATUSES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  STATUS_LABELS,
  formatMoney,
  formatNumber,
  formatRelative,
  paymentMethodLabel,
  refName,
} from '../lib/format';
import type { OrderStatus, OverviewDailyPoint } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  StatCard,
  TableWrap,
  Td,
  Th,
} from '../components/ui';
import { AXIS_PROPS, STATUS_CHART_COLORS, ValueTooltip, formatCompact } from '../components/charts';

interface SeriesPoint {
  key: string;
  label: string;
  orders: number;
  revenue: number;
}

/** Fills the 14-day window with zeroes for days that had no orders. */
function buildSeries(daily: OverviewDailyPoint[]): SeriesPoint[] {
  const byDate = new Map(daily.map((point) => [point.date, point]));
  const series: SeriesPoint[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const point = byDate.get(key);
    series.push({
      key,
      label: date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
      orders: point?.orders ?? 0,
      revenue: Math.round((point?.revenue ?? 0) * 100) / 100,
    });
  }
  return series;
}

export function DashboardPage() {
  const { data, error, loading, reload } = useAsyncData(() => api.overview(), 'overview');
  const { connected } = useRealtime();
  useLiveRefresh(['order:new', 'order:update', 'notification'], reload);

  const series = useMemo(() => buildSeries(data?.daily ?? []), [data?.daily]);
  const statusData = useMemo(
    () =>
      (data?.statusBreakdown ?? [])
        .filter((row) => ORDER_STATUSES.includes(row.status))
        .map((row) => ({
          status: row.status,
          name: STATUS_LABELS[row.status],
          value: row.count,
          fill: STATUS_CHART_COLORS[row.status],
        })),
    [data?.statusBreakdown],
  );
  const statusTotal = statusData.reduce((sum, row) => sum + row.value, 0);
  const totals = data?.totals;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Live snapshot of orders, revenue, customers and riders."
        actions={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
              {connected ? 'Live' : 'Manual refresh'}
            </span>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
              Refresh
            </Button>
          </>
        }
      />

      {error && !data ? (
        <Card>
          <ErrorBlock message={error} onRetry={reload} />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Delivered revenue"
              value={formatMoney(totals?.revenue)}
              hint={`${formatNumber(totals?.deliveredOrders)} delivered orders`}
              icon={Wallet}
              tone="green"
              loading={loading && !data}
            />
            <StatCard
              label="Total orders"
              value={formatNumber(totals?.orders)}
              hint={`${formatNumber(totals?.activeOrders)} in progress`}
              icon={ShoppingBag}
              tone="violet"
              loading={loading && !data}
            />
            <StatCard
              label="Customers"
              value={formatNumber(totals?.customers)}
              hint={`${formatNumber(totals?.restaurants)} active restaurants`}
              icon={Users}
              tone="blue"
              loading={loading && !data}
            />
            <StatCard
              label="Riders online"
              value={formatNumber(totals?.onlineRiders)}
              hint={`${formatNumber(totals?.pendingRiders)} awaiting approval`}
              icon={Bike}
              tone="amber"
              loading={loading && !data}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader
                title="Orders & revenue"
                description="Last 14 days · delivered revenue only"
                action={
                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-brand-500" aria-hidden="true" />
                      Orders
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                      Revenue
                    </span>
                  </div>
                }
              />
              <div className="h-72 px-2 py-4 sm:px-4">
                {loading && !data ? (
                  <LoadingBlock label="Loading chart…" className="h-full py-0" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="ordersFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#ef7c2d" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="#ef7c2d" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#389a66" stopOpacity={0.24} />
                          <stop offset="100%" stopColor="#389a66" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                      <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={24} {...AXIS_PROPS} />
                      <YAxis yAxisId="orders" allowDecimals={false} width={44} {...AXIS_PROPS} />
                      <YAxis
                        yAxisId="revenue"
                        orientation="right"
                        width={52}
                        tickFormatter={(value: number) => formatCompact(value)}
                        {...AXIS_PROPS}
                      />
                      <ValueTooltip
                        cursor="line"
                        valueFormatter={(value, name) =>
                          name === 'Revenue' ? formatMoney(value) : `${formatNumber(value)} orders`
                        }
                      />
                      <Area
                        yAxisId="orders"
                        type="monotone"
                        dataKey="orders"
                        name="Orders"
                        stroke="#ef7c2d"
                        strokeWidth={2.2}
                        fill="url(#ordersFill)"
                        activeDot={{ r: 4 }}
                      />
                      <Area
                        yAxisId="revenue"
                        type="monotone"
                        dataKey="revenue"
                        name="Revenue"
                        stroke="#389a66"
                        strokeWidth={2.2}
                        fill="url(#revenueFill)"
                        activeDot={{ r: 4 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Orders by status" description="All orders, by current state" />
              {statusData.length === 0 ? (
                <EmptyState
                  icon={TrendingUp}
                  title="No orders yet"
                  description="Status totals will appear here once customers start ordering."
                />
              ) : (
                <div className="px-5 py-4">
                  <div className="relative mx-auto h-52 w-full max-w-[16rem]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={statusData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius="64%"
                          outerRadius="88%"
                          paddingAngle={3}
                          stroke="none"
                        >
                          {statusData.map((entry) => (
                            <Cell key={entry.status} fill={entry.fill} />
                          ))}
                        </Pie>
                        <ValueTooltip valueFormatter={(value) => `${formatNumber(value)} orders`} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatNumber(statusTotal)}
                      </span>
                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Orders</span>
                    </div>
                  </div>
                  <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
                    {statusData.map((entry) => (
                      <li key={entry.status} className="flex items-center gap-2 text-xs">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: entry.fill }} aria-hidden="true" />
                        <span className="truncate text-slate-600 dark:text-slate-300">{entry.name}</span>
                        <span className="ml-auto font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatNumber(entry.value)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Recent orders"
              description="The latest orders placed across all restaurants"
              action={
                <Link to="/orders">
                  <Button variant="ghost" size="sm">
                    View all
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              }
            />
            {loading && !data ? (
              <LoadingBlock label="Loading recent orders…" />
            ) : (data?.recentOrders.length ?? 0) === 0 ? (
              <EmptyState
                icon={ShoppingBag}
                title="No orders yet"
                description="New orders will show up here in real time as soon as they are placed."
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Order</Th>
                    <Th>Customer</Th>
                    <Th>Restaurant</Th>
                    <Th align="right">Total</Th>
                    <Th>Payment</Th>
                    <Th>Status</Th>
                    <Th>Placed</Th>
                  </tr>
                </thead>
                <tbody>
                  {data?.recentOrders.map((order) => (
                    <tr key={order._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <Td className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {order.orderNumber}
                      </Td>
                      <Td>{refName(order.customer)}</Td>
                      <Td>{refName(order.restaurant)}</Td>
                      <Td align="right" className="font-medium tabular-nums">
                        {formatMoney(order.pricing?.total)}
                      </Td>
                      <Td>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs">{paymentMethodLabel(order.payment.method)}</span>
                          <Badge tone={PAYMENT_STATUS_TONES[order.payment.status]}>
                            {PAYMENT_STATUS_LABELS[order.payment.status]}
                          </Badge>
                        </div>
                      </Td>
                      <Td>
                        <Badge tone={ORDER_STATUS_TONES[order.status as OrderStatus]} dot>
                          {STATUS_LABELS[order.status as OrderStatus] ?? order.status}
                        </Badge>
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                        {formatRelative(order.createdAt)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
