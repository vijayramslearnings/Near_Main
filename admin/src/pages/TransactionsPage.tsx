import { useEffect, useMemo, useState } from 'react';
import { Banknote, CreditCard, Receipt, RefreshCw, Scale, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useAsyncData } from '../lib/hooks';
import {
  TRANSACTION_STATUS_TONES,
  formatDate,
  formatMoney,
  formatNumber,
  paymentMethodLabel,
  refName,
} from '../lib/format';
import type { Transaction } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  Select,
  StatCard,
  TableWrap,
  Td,
  Th,
} from '../components/ui';

const PAGE_SIZE = 15;

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'succeeded', label: 'Succeeded' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
];

function orderNumberOf(transaction: Transaction): string {
  const order = transaction.order;
  if (order && typeof order === 'object') return order.orderNumber ?? '—';
  return '—';
}

function userNameOf(transaction: Transaction): { name: string; email: string } {
  const user = transaction.user;
  if (user && typeof user === 'object') return { name: user.name ?? '—', email: user.email ?? '' };
  return { name: refName(user, '—'), email: '' };
}

export function TransactionsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');

  useEffect(() => {
    setPage(1);
  }, [status]);

  const key = JSON.stringify({ page, status });
  const { data, error, loading, reload } = useAsyncData(
    () => api.transactions({ page, limit: PAGE_SIZE, status: status || undefined }),
    key,
  );

  const summary = useMemo(() => {
    const totals = data?.totals ?? [];
    const payments = totals.find((row) => row._id === 'payment');
    const refunds = totals.find((row) => row._id === 'refund');
    const paid = payments?.amount ?? 0;
    const refunded = refunds?.amount ?? 0;
    return {
      paid,
      paidCount: payments?.count ?? 0,
      refunded,
      refundCount: refunds?.count ?? 0,
      net: paid - refunded,
    };
  }, [data?.totals]);

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Payments and refunds recorded for orders."
        actions={
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
            Refresh
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Payments collected"
          value={formatMoney(summary.paid)}
          hint={`${formatNumber(summary.paidCount)} successful payment${summary.paidCount === 1 ? '' : 's'}`}
          icon={Wallet}
          tone="green"
          loading={loading && !data}
        />
        <StatCard
          label="Refunds"
          value={formatMoney(summary.refunded)}
          hint={`${formatNumber(summary.refundCount)} refund${summary.refundCount === 1 ? '' : 's'}`}
          icon={Receipt}
          tone="red"
          loading={loading && !data}
        />
        <StatCard
          label="Net collected"
          value={formatMoney(summary.net)}
          hint="Payments minus refunds"
          icon={Scale}
          tone="violet"
          loading={loading && !data}
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by transaction status"
            className="w-auto min-w-40"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:ml-auto">
            {data ? `${formatNumber(data.total)} transaction${data.total === 1 ? '' : 's'}` : ''}
          </p>
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading transactions…" />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={Receipt}
            title={status ? 'No transactions with this status' : 'No transactions yet'}
            description={
              status
                ? 'Try a different status filter.'
                : 'Payments and refunds will be recorded here as orders are paid or cancelled.'
            }
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Order</Th>
                  <Th>Customer</Th>
                  <Th>Method</Th>
                  <Th>Type</Th>
                  <Th>Status</Th>
                  <Th align="right">Amount</Th>
                  <Th>Reference</Th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((transaction) => {
                  const user = userNameOf(transaction);
                  const isRefund = transaction.type === 'refund';
                  return (
                    <tr key={transaction._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <Td className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(transaction.createdAt)}
                      </Td>
                      <Td className="whitespace-nowrap font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {orderNumberOf(transaction)}
                      </Td>
                      <Td>
                        <p className="text-sm text-slate-900 dark:text-slate-100">{user.name}</p>
                        {user.email && <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>}
                      </Td>
                      <Td>
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {transaction.method === 'card' ? (
                            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {paymentMethodLabel(transaction.method)}
                        </span>
                      </Td>
                      <Td>
                        <Badge tone={isRefund ? 'violet' : 'slate'}>{isRefund ? 'Refund' : 'Payment'}</Badge>
                      </Td>
                      <Td>
                        <Badge tone={TRANSACTION_STATUS_TONES[transaction.status] ?? 'slate'} dot>
                          {transaction.status}
                        </Badge>
                      </Td>
                      <Td
                        align="right"
                        className={`font-semibold tabular-nums ${
                          isRefund ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {isRefund ? '−' : '+'}
                        {formatMoney(transaction.amount)}
                      </Td>
                      <Td className="max-w-40 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {transaction.providerRef || '—'}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
            <Pagination page={data?.page ?? page} limit={PAGE_SIZE} total={data?.total ?? 0} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
