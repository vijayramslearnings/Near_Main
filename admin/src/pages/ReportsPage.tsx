import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Bike, CreditCard, RefreshCw, ShoppingBag, Star, TrendingUp, Users, UtensilsCrossed, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useAsyncData } from '../lib/hooks';
import { useLiveRefresh } from '../context/RealtimeContext';
import {
  ORDER_STATUS_TONES,
  STATUS_LABELS,
  formatMoney,
  formatNumber,
  paymentMethodLabel,
} from '../lib/format';
import {
  Avatar,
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
  cn,
} from '../components/ui';
import { AXIS_PROPS, CHART_COLORS, ValueTooltip, formatCompact } from '../components/charts';

const PAYMENT_COLORS: Record<string, string> = { card: '#7c3aed', cod: '#10b981' };

export function ReportsPage() {
  const { data, error, loading, reload } = useAsyncData(() => api.reports(), 'reports');
  useLiveRefresh(['order:update', 'order:new'], reload);

  const paymentMix = useMemo(
    () =>
      (data?.paymentMix ?? [])
        .filter((row) => row.count > 0)
        .map((row) => ({
          method: row.method,
          name: paymentMethodLabel(row.method),
          value: row.count,
          fill: PAYMENT_COLORS[row.method] ?? CHART_COLORS[7],
        })),
    [data?.paymentMix],
  );
  const paymentTotal = paymentMix.reduce((sum, row) => sum + row.value, 0);

  const ratings = useMemo(() => {
    const counts = new Map((data?.ratingDistribution ?? []).map((row) => [row.rating, row.count]));
    const rows = [1, 2, 3, 4, 5].map((rating) => ({
      rating,
      label: `${rating}★`,
      count: counts.get(rating) ?? 0,
    }));
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    const average = total > 0 ? rows.reduce((sum, row) => sum + row.rating * row.count, 0) / total : 0;
    return { rows, total, average };
  }, [data?.ratingDistribution]);

  const topFoods = data?.topFoods ?? [];
  const topRestaurants = data?.topRestaurants ?? [];
  const maxQuantity = Math.max(1, ...topFoods.map((food) => food.quantity));
  const summary = data?.summary;
  const statusRows = useMemo(
    () =>
      [...(data?.ordersByStatus ?? [])]
        .filter((row) => row.count > 0)
        .sort((a, b) => b.count - a.count)
        .map((row) => ({
          ...row,
          label: STATUS_LABELS[row.status] ?? row.status,
          tone: ORDER_STATUS_TONES[row.status] ?? ('slate' as const),
        })),
    [data?.ordersByStatus],
  );
  const statusTotal = statusRows.reduce((sum, row) => sum + row.count, 0);
  const topCustomers = data?.topCustomers ?? [];
  const riderPerformance = data?.riderPerformance ?? [];

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Revenue, orders, customers, restaurants, riders, payments and ratings."
        actions={
          <div className="flex items-center gap-2">
            <a
              href="/api/v1/admin/reports/export.csv"
              download="nearbuy-orders-report.csv"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Export CSV
            </a>
            <Button onClick={reload} disabled={loading} variant="outline" size="sm" icon={RefreshCw}>
              Refresh
            </Button>
          </div>
        }
      />

      {error && !data ? (
        <Card>
          <ErrorBlock message={error} onRetry={reload} />
        </Card>
      ) : loading && !data ? (
        <Card>
          <LoadingBlock label="Loading reports…" />
        </Card>
      ) : (
        <div className="space-y-6">
          <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Revenue, restaurant, food and rider rankings are based on <span className="font-medium text-slate-700 dark:text-slate-200">delivered orders</span>.
            Payment mix and order status cover all placed orders, and ratings come from customer reviews.
          </p>

          {summary && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
              <StatCard
                label="Delivered revenue"
                value={formatMoney(summary.deliveredRevenue)}
                hint={`${formatNumber(summary.deliveredOrders)} delivered orders`}
                icon={Wallet}
                tone="green"
              />
              <StatCard
                label="Average order value"
                value={formatMoney(summary.averageOrderValue)}
                hint="Delivered orders"
                icon={TrendingUp}
                tone="violet"
              />
              <StatCard
                label="Total orders"
                value={formatNumber(summary.totalOrders)}
                hint={`${formatNumber(summary.cancelledOrders)} cancelled · ${formatNumber(summary.activeOrders)} in progress`}
                icon={ShoppingBag}
                tone="blue"
              />
              <StatCard
                label="Customers"
                value={formatNumber(summary.totalCustomers)}
                hint={`+${formatNumber(summary.newCustomers)} in the last 30 days`}
                icon={Users}
                tone="amber"
              />
              <StatCard
                label="Approved riders"
                value={formatNumber(summary.approvedRiders)}
                hint={`${formatNumber(summary.onlineRiders)} online · ${formatNumber(summary.totalRiders)} total`}
                icon={Bike}
                tone="cyan"
              />
            </div>
          )}

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader
                title="Top restaurants by revenue"
                description="Delivered orders · top 5"
                action={<Badge tone="violet">Revenue</Badge>}
              />
              {topRestaurants.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="No delivered orders yet"
                  description="Rankings appear here once orders are delivered."
                />
              ) : (
                <>
                  <div className="h-64 px-2 py-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={topRestaurants}
                        layout="vertical"
                        margin={{ top: 4, right: 20, left: 8, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--chart-grid)" />
                        <XAxis type="number" tickFormatter={(value: number) => formatCompact(value)} {...AXIS_PROPS} />
                        <YAxis type="category" dataKey="name" width={120} {...AXIS_PROPS} />
                        <ValueTooltip cursor="box" valueFormatter={(value) => formatMoney(value)} />
                        <Bar dataKey="revenue" name="Revenue" fill="#7c3aed" radius={[0, 6, 6, 0]} barSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="divide-y divide-slate-100 border-t border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
                    {topRestaurants.map((restaurant, index) => (
                      <li key={`${restaurant.name}-${index}`} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-200">
                          {restaurant.name}
                        </span>
                        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                          {formatNumber(restaurant.orders)} orders
                        </span>
                        <span className="w-24 shrink-0 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatMoney(restaurant.revenue)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Best-selling foods"
                description="By quantity sold on delivered orders · top 5"
                action={<Badge tone="green">Quantity</Badge>}
              />
              {topFoods.length === 0 ? (
                <EmptyState
                  icon={UtensilsCrossed}
                  title="No food sales yet"
                  description="Once orders are delivered, your best sellers show up here."
                />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topFoods.map((food, index) => (
                    <li key={`${food.name}-${index}`} className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                          {food.name}
                        </span>
                        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                          {formatNumber(food.quantity)} sold
                        </span>
                        <span className="w-24 shrink-0 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatMoney(food.revenue)}
                        </span>
                      </div>
                      <div className="mt-2 ml-9 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={cn('h-full rounded-full', index === 0 ? 'bg-brand-500' : 'bg-brand-400/70')}
                          style={{ width: `${Math.max(6, Math.round((food.quantity / maxQuantity) * 100))}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader title="Payment mix" description="Share of orders by payment method" />
              {paymentMix.length === 0 ? (
                <EmptyState
                  icon={CreditCard}
                  title="No payment data yet"
                  description="Payment method totals appear after the first order."
                />
              ) : (
                <div className="flex flex-col items-center gap-6 px-5 py-6 sm:flex-row">
                  <div className="relative h-48 w-48 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentMix}
                          dataKey="value"
                          nameKey="name"
                          innerRadius="64%"
                          outerRadius="88%"
                          paddingAngle={3}
                          stroke="none"
                        >
                          {paymentMix.map((entry) => (
                            <Cell key={entry.method} fill={entry.fill} />
                          ))}
                        </Pie>
                        <ValueTooltip valueFormatter={(value) => `${formatNumber(value)} orders`} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatNumber(paymentTotal)}
                      </span>
                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Orders</span>
                    </div>
                  </div>
                  <ul className="w-full flex-1 space-y-3">
                    {paymentMix.map((entry) => {
                      const share = paymentTotal > 0 ? Math.round((entry.value / paymentTotal) * 100) : 0;
                      return (
                        <li key={entry.method}>
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                              {entry.method === 'card' ? (
                                <CreditCard className="h-4 w-4 text-brand-500" aria-hidden="true" />
                              ) : (
                                <Wallet className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                              )}
                              {entry.name}
                            </span>
                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatNumber(entry.value)} · {share}%
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div className="h-full rounded-full" style={{ width: `${share}%`, backgroundColor: entry.fill }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Customer ratings"
                description="Review score distribution"
                action={
                  ratings.total > 0 ? (
                    <Badge tone="amber">
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                      {ratings.average.toFixed(2)} avg · {formatNumber(ratings.total)} reviews
                    </Badge>
                  ) : undefined
                }
              />
              {ratings.total === 0 ? (
                <EmptyState
                  icon={Star}
                  title="No reviews yet"
                  description="Ratings appear here after customers review their delivered orders."
                />
              ) : (
                <div className="h-64 px-2 py-4 sm:px-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ratings.rows} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                      <XAxis dataKey="label" {...AXIS_PROPS} />
                      <YAxis allowDecimals={false} {...AXIS_PROPS} />
                      <ValueTooltip
                        cursor="box"
                        valueFormatter={(value) => `${formatNumber(value)} review${value === 1 ? '' : 's'}`}
                      />
                      <Bar dataKey="count" name="Reviews" fill="#f59e0b" radius={[6, 6, 0, 0]} barSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader title="Orders by status" description="Share of all orders at each stage" />
              {statusRows.length === 0 ? (
                <EmptyState
                  icon={ShoppingBag}
                  title="No orders yet"
                  description="The status breakdown appears after the first order."
                />
              ) : (
                <ul className="space-y-3 px-5 py-5">
                  {statusRows.map((row) => {
                    const share = statusTotal > 0 ? Math.round((row.count / statusTotal) * 100) : 0;
                    return (
                      <li key={row.status}>
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <Badge tone={row.tone}>{row.label}</Badge>
                          <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatNumber(row.count)} · {share}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(2, share)}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Top customers"
              description="Customers ranked by total spent on non-cancelled orders · top 5"
              action={<Badge tone="amber">Customer report</Badge>}
            />
            {topCustomers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No customer activity yet"
                description="Customer spending appears once orders are placed."
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th className="w-12">#</Th>
                    <Th>Customer</Th>
                    <Th align="right">Orders</Th>
                    <Th align="right">Total spent</Th>
                    <Th align="right">Avg. order</Th>
                  </tr>
                </thead>
                <tbody>
                  {topCustomers.map((customer, index) => (
                    <tr key={customer.email || `customer-${index}`}>
                      <Td className="text-xs text-slate-400">{index + 1}</Td>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={customer.name} className="h-8 w-8 text-[11px]" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{customer.name}</p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{customer.email}</p>
                          </div>
                        </div>
                      </Td>
                      <Td align="right">{formatNumber(customer.orders)}</Td>
                      <Td align="right" className="font-semibold tabular-nums">
                        {formatMoney(customer.spent)}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatMoney(customer.orders > 0 ? customer.spent / customer.orders : 0)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Rider performance"
              description="Deliveries and earnings from completed orders · top 10"
              action={<Badge tone="violet">Rider report</Badge>}
            />
            {riderPerformance.length === 0 ? (
              <EmptyState
                icon={Bike}
                title="No rider activity yet"
                description="Rider performance appears after an order is assigned and delivered."
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Rider</Th>
                    <Th>Status</Th>
                    <Th align="right">Delivered</Th>
                    <Th align="right">In progress</Th>
                    <Th align="right">Assigned</Th>
                    <Th align="right">Earnings</Th>
                    <Th align="right">Rating</Th>
                  </tr>
                </thead>
                <tbody>
                  {riderPerformance.map((rider) => (
                    <tr key={rider.riderId}>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={rider.name} className="h-8 w-8 text-[11px]" />
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{rider.name}</span>
                        </div>
                      </Td>
                      <Td>
                        <Badge tone={rider.online ? 'green' : 'slate'} dot>
                          {rider.online ? 'Online' : 'Offline'}
                        </Badge>
                      </Td>
                      <Td align="right">{formatNumber(rider.delivered)}</Td>
                      <Td align="right">{formatNumber(rider.active)}</Td>
                      <Td align="right">{formatNumber(rider.totalAssigned)}</Td>
                      <Td align="right" className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatMoney(rider.earnings)}
                      </Td>
                      <Td align="right">
                        {rider.ratingCount > 0 ? `${rider.rating.toFixed(1)} (${rider.ratingCount})` : '—'}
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
