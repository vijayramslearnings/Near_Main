import { useEffect, useState } from 'react';
import { Ban, CheckCircle2, RefreshCw, UserCheck, Users } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAsyncData, useDebouncedValue } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { formatDateShort, formatMoney, formatNumber } from '../lib/format';
import type { Customer } from '../lib/types';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  SearchInput,
  TableWrap,
  Td,
  Th,
} from '../components/ui';

const PAGE_SIZE = 12;

export function CustomersPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 350);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const key = JSON.stringify({ page, search: debouncedSearch });
  const { data, error, loading, reload } = useAsyncData(
    () => api.customers({ page, limit: PAGE_SIZE, search: debouncedSearch || undefined }),
    key,
  );

  const [target, setTarget] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const confirmToggle = async () => {
    if (!target) return;
    const nextActive = !target.isActive;
    setSaving(true);
    setDialogError(null);
    try {
      await api.setCustomerActive(target._id, nextActive);
      toast(
        nextActive
          ? `${target.name} can sign in and order again.`
          : `${target.name} can no longer sign in or place orders.`,
        { tone: 'success', title: nextActive ? 'Customer reactivated' : 'Customer blocked' },
      );
      setTarget(null);
      reload();
    } catch (err) {
      setDialogError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Browse customer accounts, order history and access."
        actions={
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
            Refresh
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search name, email or phone…"
            className="sm:w-80"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:ml-auto">
            {data ? `${formatNumber(data.total)} customer${data.total === 1 ? '' : 's'}` : ''}
          </p>
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading customers…" />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={Users}
            title={debouncedSearch ? 'No customers match your search' : 'No customers yet'}
            description={
              debouncedSearch
                ? 'Try a different name, email address or phone number.'
                : 'Customers appear here after they register in the customer app.'
            }
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Phone</Th>
                  <Th align="right">Orders</Th>
                  <Th align="right">Total spent</Th>
                  <Th>Joined</Th>
                  <Th>Status</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((customer) => (
                  <tr key={customer._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={customer.name} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {customer.name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{customer.email}</p>
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">{customer.phone || '—'}</Td>
                    <Td align="right" className="tabular-nums">
                      {formatNumber(customer.orders)}
                    </Td>
                    <Td align="right" className="font-medium tabular-nums">
                      {formatMoney(customer.spent)}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                      {formatDateShort(customer.createdAt)}
                    </Td>
                    <Td>
                      <Badge tone={customer.isActive ? 'green' : 'red'} dot>
                        {customer.isActive ? 'Active' : 'Blocked'}
                      </Badge>
                    </Td>
                    <Td align="right">
                      <Button
                        variant={customer.isActive ? 'outline' : 'primary'}
                        size="sm"
                        icon={customer.isActive ? Ban : CheckCircle2}
                        onClick={() => {
                          setDialogError(null);
                          setTarget(customer);
                        }}
                      >
                        {customer.isActive ? 'Block' : 'Reactivate'}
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

      <ConfirmDialog
        open={Boolean(target)}
        title={target?.isActive ? `Block ${target?.name}?` : `Reactivate ${target?.name}?`}
        description={
          target?.isActive
            ? 'Blocked customers keep their order history but can no longer sign in, place orders or use their saved addresses.'
            : 'The customer regains access to the customer app immediately.'
        }
        confirmLabel={target?.isActive ? 'Block customer' : 'Reactivate customer'}
        tone={target?.isActive ? 'danger' : 'primary'}
        loading={saving}
        onClose={() => {
          if (!saving) setTarget(null);
        }}
        onConfirm={() => void confirmToggle()}
      >
        {dialogError && (
          <p role="alert" className="mb-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {dialogError}
          </p>
        )}
        {target && (
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-950/50">
            <UserCheck className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{target.name}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{target.email}</p>
            </div>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
