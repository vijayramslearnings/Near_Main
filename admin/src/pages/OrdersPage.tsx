import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CreditCard,
  ExternalLink,
  Eye,
  FilterX,
  MapPin,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAsyncData, useDebouncedValue } from '../lib/hooks';
import { useLiveRefresh } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import {
  NEXT_STATUSES,
  ORDER_STATUSES,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  STATUS_LABELS,
  formatDate,
  formatMoney,
  formatRelative,
  paymentMethodLabel,
  refName,
} from '../lib/format';
import type { Order, OrderStatus } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DetailRow,
  EmptyState,
  ErrorBlock,
  Field,
  LoadingBlock,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  TableWrap,
  Td,
  Th,
  Textarea,
  cn,
} from '../components/ui';

const PAGE_SIZE = 12;

export function OrdersPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [restaurant, setRestaurant] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 350);

  const restaurants = useAsyncData(() => api.adminRestaurants({ page: 1, limit: 50 }), 'order-restaurants');
  const restaurantOptions = useMemo(() => restaurants.data?.items ?? [], [restaurants.data]);

  // Reset to the first page whenever a filter changes.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, restaurant]);

  const key = JSON.stringify({ page, status, restaurant, search: debouncedSearch });
  const { data, error, loading, reload } = useAsyncData(
    () =>
      api.orders({
        page,
        limit: PAGE_SIZE,
        status: status || undefined,
        restaurant: restaurant || undefined,
        search: debouncedSearch || undefined,
      }),
    key,
  );

  useLiveRefresh(['order:new', 'order:update'], reload);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(
    () => data?.items.find((order) => order._id === selectedId) ?? null,
    [data, selectedId],
  );
  const [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null);
  const [note, setNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const filtersActive = Boolean(status || restaurant || search.trim());

  const clearFilters = () => {
    setStatus('');
    setRestaurant('');
    setSearch('');
  };

  const openOrder = (order: Order) => {
    setSelectedId(order._id);
    setNote('');
    setUpdateError(null);
    setPendingStatus(null);
  };

  const closeOrder = () => {
    setSelectedId(null);
    setPendingStatus(null);
    setUpdateError(null);
  };

  const confirmStatusChange = async () => {
    if (!selected || !pendingStatus) return;
    setUpdating(true);
    setUpdateError(null);
    try {
      await api.updateOrderStatus(selected._id, pendingStatus, note.trim());
      toast(`Order ${selected.orderNumber} moved to ${STATUS_LABELS[pendingStatus]}.`, {
        tone: 'success',
        title: 'Order updated',
      });
      setPendingStatus(null);
      setSelectedId(null);
      setNote('');
      reload();
    } catch (err) {
      setUpdateError(errorMessage(err));
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Orders"
        description="Track every order and move it through the delivery pipeline."
        actions={
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
            Refresh
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800 lg:flex-row lg:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search order number…"
            className="lg:w-64"
          />
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <Select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Filter by status"
              className="w-auto min-w-36 flex-1 sm:flex-none"
            >
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
            <Select
              value={restaurant}
              onChange={(event) => setRestaurant(event.target.value)}
              aria-label="Filter by restaurant"
              className="w-auto min-w-44 flex-1 sm:flex-none"
            >
              <option value="">All restaurants</option>
              {restaurantOptions.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            {filtersActive && (
              <Button variant="ghost" size="sm" icon={FilterX} onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 lg:ml-auto">
            {data ? `${data.total} order${data.total === 1 ? '' : 's'}` : ''}
          </p>
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading orders…" />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title={filtersActive ? 'No orders match these filters' : 'No orders yet'}
            description={
              filtersActive
                ? 'Try clearing the filters or searching for a different order number.'
                : 'Orders placed by customers will appear here as soon as they check out.'
            }
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" icon={FilterX} onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Customer</Th>
                  <Th>Restaurant</Th>
                  <Th align="center">Items</Th>
                  <Th align="right">Total</Th>
                  <Th>Payment</Th>
                  <Th>Status</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((order) => (
                  <tr key={order._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <Td>
                      <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {order.orderNumber}
                      </p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDate(order.createdAt)}
                      </p>
                    </Td>
                    <Td>{refName(order.customer)}</Td>
                    <Td>{refName(order.restaurant)}</Td>
                    <Td align="center" className="tabular-nums">
                      {order.items.reduce((sum, item) => sum + item.quantity, 0)}
                    </Td>
                    <Td align="right" className="font-medium tabular-nums">
                      {formatMoney(order.pricing.total)}
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {order.payment.method === 'card' ? (
                            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {paymentMethodLabel(order.payment.method)}
                        </span>
                        <Badge tone={PAYMENT_STATUS_TONES[order.payment.status]}>
                          {PAYMENT_STATUS_LABELS[order.payment.status]}
                        </Badge>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={ORDER_STATUS_TONES[order.status]} dot>
                        {STATUS_LABELS[order.status]}
                      </Badge>
                    </Td>
                    <Td align="right">
                      <Button variant="outline" size="sm" icon={Eye} onClick={() => openOrder(order)}>
                        Manage
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pagination page={data?.page ?? page} limit={PAGE_SIZE} total={data?.total ?? 0} onPage={setPage} />
          </>
        )}
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={closeOrder}
        title={
          selected ? (
            <span className="flex items-center gap-2">
              <span className="font-mono">{selected.orderNumber}</span>
              <Badge tone={ORDER_STATUS_TONES[selected.status]} dot>
                {STATUS_LABELS[selected.status]}
              </Badge>
            </span>
          ) : (
            'Order'
          )
        }
        description={selected ? `Placed ${formatDate(selected.createdAt)}` : undefined}
        size="lg"
        footer={
          <Button variant="outline" onClick={closeOrder}>
            Close
          </Button>
        }
      >
        {selected && (
          <div className="space-y-6">
            <section className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                <DetailRow label="Customer">{refName(selected.customer)}</DetailRow>
                <DetailRow label="Restaurant">{refName(selected.restaurant)}</DetailRow>
                <DetailRow label="Payment">
                  <span className="inline-flex items-center gap-1.5">
                    {paymentMethodLabel(selected.payment.method)}
                    <Badge tone={PAYMENT_STATUS_TONES[selected.payment.status]}>
                      {PAYMENT_STATUS_LABELS[selected.payment.status]}
                    </Badge>
                  </span>
                </DetailRow>
                <DetailRow label="Rider">{selected.rider ? refName(selected.rider) : 'Not assigned'}</DetailRow>
              </dl>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                <DetailRow label="Coupon">{selected.couponCode || '—'}</DetailRow>
                <DetailRow label="Paid at">{selected.payment.paidAt ? formatDate(selected.payment.paidAt) : '—'}</DetailRow>
                <DetailRow label="Delivered at">{selected.deliveredAt ? formatDate(selected.deliveredAt) : '—'}</DetailRow>
                <DetailRow label="Last update">{formatRelative(selected.updatedAt ?? selected.createdAt)}</DetailRow>
              </dl>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Delivery address
              </h3>
              <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex min-w-0 items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {selected.deliveryAddress.label}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">{selected.deliveryAddress.line}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      {selected.deliveryAddress.lat.toFixed(5)}, {selected.deliveryAddress.lng.toFixed(5)}
                    </p>
                  </div>
                </div>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${selected.deliveryAddress.lat}&mlon=${selected.deliveryAddress.lng}#map=16/${selected.deliveryAddress.lat}/${selected.deliveryAddress.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/10"
                >
                  Map
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Items
              </h3>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {selected.items.map((item, index) => (
                  <li key={`${item.name}-${index}`} className="flex items-start justify-between gap-4 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        <span className="mr-1.5 inline-block rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          ×{item.quantity}
                        </span>
                        {item.name}
                      </p>
                      {item.options && item.options.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {item.options.map((option, optionIndex) => (
                            <li key={`${option.name}-${optionIndex}`}>
                              {option.name}: {option.choices.map((choice) => choice.name).join(', ')}
                            </li>
                          ))}
                        </ul>
                      )}
                      {item.note && (
                        <p className="mt-1 text-xs italic text-slate-500 dark:text-slate-400">Note: {item.note}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatMoney(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 ml-auto max-w-xs space-y-1 text-sm">
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums">{formatMoney(selected.pricing.subtotal)}</dd>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <dt>Delivery fee</dt>
                  <dd className="tabular-nums">{formatMoney(selected.pricing.deliveryFee)}</dd>
                </div>
                {selected.pricing.discount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <dt>Discount{selected.couponCode ? ` (${selected.couponCode})` : ''}</dt>
                    <dd className="tabular-nums">−{formatMoney(selected.pricing.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-semibold text-slate-900 dark:border-slate-800 dark:text-white">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{formatMoney(selected.pricing.total)}</dd>
                </div>
              </dl>
            </section>

            {selected.note && (
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Customer note
                </h3>
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
                  {selected.note}
                </p>
              </section>
            )}

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Status history
              </h3>
              <ol className="space-y-2.5">
                {selected.statusHistory.map((entry, index) => (
                  <li key={`${entry.status}-${index}`} className="flex items-start gap-2.5 text-sm">
                    <span
                      className={cn(
                        'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                        index === selected.statusHistory.length - 1 ? 'bg-brand-500' : 'bg-slate-300 dark:bg-slate-600',
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {STATUS_LABELS[entry.status] ?? entry.status}
                      </p>
                      {entry.note && <p className="text-xs text-slate-500 dark:text-slate-400">{entry.note}</p>}
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-xs text-slate-400">{formatDate(entry.at)}</span>
                  </li>
                ))}
              </ol>
            </section>

            {NEXT_STATUSES[selected.status].length > 0 && (
              <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Move order forward</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Only valid next steps are shown. The customer, rider and restaurant are notified automatically.
                </p>
                <Field label="Status note (optional)" htmlFor="order-status-note" className="mt-3">
                  <Textarea
                    id="order-status-note"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={300}
                    placeholder="Add context for the status history, e.g. “Customer asked to cancel”."
                  />
                </Field>
                <div className="mt-3 flex flex-wrap gap-2">
                  {NEXT_STATUSES[selected.status].map((next) => (
                    <Button
                      key={next}
                      variant={next === 'cancelled' ? 'danger' : 'primary'}
                      size="sm"
                      onClick={() => {
                        setUpdateError(null);
                        setPendingStatus(next);
                      }}
                    >
                      Mark as {STATUS_LABELS[next]}
                    </Button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingStatus && selected)}
        title={pendingStatus && selected ? `Move ${selected.orderNumber} to “${STATUS_LABELS[pendingStatus]}”?` : 'Update order'}
        description={
          pendingStatus === 'cancelled'
            ? 'Cancelling is final. Any paid card amount is refunded through the payment provider.'
            : 'The new status is applied immediately and everyone involved is notified.'
        }
        confirmLabel={pendingStatus ? `Yes, mark ${STATUS_LABELS[pendingStatus]}` : 'Confirm'}
        tone={pendingStatus === 'cancelled' ? 'danger' : 'primary'}
        loading={updating}
        onClose={() => {
          if (!updating) {
            setPendingStatus(null);
            setUpdateError(null);
          }
        }}
        onConfirm={() => void confirmStatusChange()}
      >
        {updateError && (
          <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {updateError}
          </p>
        )}
        {pendingStatus && selected && (
          <dl className="space-y-1 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm dark:bg-slate-950/50">
            <DetailRow label="Current status">{STATUS_LABELS[selected.status]}</DetailRow>
            <DetailRow label="New status">{STATUS_LABELS[pendingStatus]}</DetailRow>
            {note.trim() && <DetailRow label="Note">{note.trim()}</DetailRow>}
          </dl>
        )}
      </ConfirmDialog>
    </div>
  );
}
