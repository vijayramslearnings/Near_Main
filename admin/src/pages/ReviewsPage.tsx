import { useEffect, useState } from 'react';
import { MessageSquareText, RefreshCw, Star } from 'lucide-react';
import { api } from '../lib/api';
import { useAsyncData, useDebouncedValue } from '../lib/hooks';
import { useLiveRefresh } from '../context/RealtimeContext';
import { formatDateShort, formatNumber, refName } from '../lib/format';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  TableWrap,
  Td,
  Th,
  cn,
} from '../components/ui';

const PAGE_SIZE = 15;

const RATING_OPTIONS = [
  { value: '', label: 'All ratings' },
  { value: '5', label: '5 stars' },
  { value: '4', label: '4 stars' },
  { value: '3', label: '3 stars' },
  { value: '2', label: '2 stars' },
  { value: '1', label: '1 star' },
];

function Stars({ rating, label }: { rating: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={label}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={cn(
            'h-3.5 w-3.5',
            value <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600',
          )}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

function orderNumberOf(review: { order?: { _id: string; orderNumber?: string } | string | null }): string {
  const order = review.order;
  if (order && typeof order === 'object') return order.orderNumber ?? '—';
  return '—';
}

export function ReviewsPage() {
  const [page, setPage] = useState(1);
  const [rating, setRating] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 350);

  useEffect(() => {
    setPage(1);
  }, [rating, debouncedSearch]);

  const key = JSON.stringify({ page, rating, search: debouncedSearch });
  const { data, error, loading, reload } = useAsyncData(
    () => api.reviews({ page, limit: PAGE_SIZE, rating: rating || undefined, search: debouncedSearch || undefined }),
    key,
  );
  useLiveRefresh(['order:update', 'order:new'], reload);

  const filtered = Boolean(rating || debouncedSearch);

  return (
    <div>
      <PageHeader
        title="Reviews"
        description="Customer ratings and comments for restaurants and riders."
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
            placeholder="Search review comments…"
            className="sm:w-80"
          />
          <Select
            value={rating}
            onChange={(event) => setRating(event.target.value)}
            aria-label="Filter by rating"
            className="w-auto min-w-36"
          >
            {RATING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:ml-auto">
            {data ? `${formatNumber(data.total)} review${data.total === 1 ? '' : 's'}` : ''}
          </p>
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading reviews…" />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={MessageSquareText}
            title={filtered ? 'No reviews match your filters' : 'No reviews yet'}
            description={
              filtered
                ? 'Try a different star rating or search term.'
                : 'Reviews appear here after customers rate their delivered orders.'
            }
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Restaurant</Th>
                  <Th>Order</Th>
                  <Th>Rating</Th>
                  <Th>Rider</Th>
                  <Th>Comment</Th>
                  <Th>Date</Th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((review) => (
                  <tr key={review._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={refName(review.customer, 'Customer')} className="h-8 w-8 text-[11px]" />
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {refName(review.customer, 'Customer')}
                        </span>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">{refName(review.restaurant, '—')}</Td>
                    <Td className="whitespace-nowrap font-mono text-xs text-slate-600 dark:text-slate-300">
                      {orderNumberOf(review)}
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <Stars rating={review.rating} label={`${review.rating} out of 5 stars`} />
                        <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                          {review.rating}.0
                        </span>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {review.riderRating ? (
                        <Badge tone="amber">
                          <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                          {review.riderRating}.0
                        </Badge>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </Td>
                    <Td className="max-w-72">
                      {review.comment ? (
                        <p className="text-sm text-slate-700 dark:text-slate-300">{review.comment}</p>
                      ) : (
                        <span className="text-xs text-slate-400">No comment</span>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                      {formatDateShort(review.createdAt)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pagination page={data?.page ?? page} limit={PAGE_SIZE} total={data?.total ?? 0} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
