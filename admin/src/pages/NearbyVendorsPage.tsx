import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Link2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Store,
  Unlink,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAsyncData, useDebouncedValue } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { formatDateShort, formatMoney } from '../lib/format';
import type { Tone } from '../lib/format';
import type { AdminVendor, VendorVerificationStatus } from '../lib/types';
import { VendorMap } from '../components/VendorMap';
import type { VendorMapPoint } from '../components/VendorMap';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBlock,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatCard,
  Switch,
  TableWrap,
  Td,
  Th,
} from '../components/ui';

const PAGE_SIZE = 10;
const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

const VERIFICATION_META: Record<VendorVerificationStatus, { label: string; tone: Tone }> = {
  unlinked: { label: 'Not linked', tone: 'slate' },
  pending: { label: 'Pending verification', tone: 'amber' },
  verified: { label: 'Verified', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
};

const STATUS_OPTIONS: { value: 'all' | VendorVerificationStatus; label: string }[] = [
  { value: 'all', label: 'All vendors' },
  { value: 'verified', label: 'Verified' },
  { value: 'pending', label: 'Pending verification' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'unlinked', label: 'Not linked to Google' },
];

function distanceLabel(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

function mapPoints(vendors: AdminVendor[]): VendorMapPoint[] {
  return vendors.map((vendor) => ({
    id: vendor._id,
    name: vendor.name,
    address: vendor.address,
    lat: vendor.lat,
    lng: vendor.lng,
    status: vendor.verification,
    orderingAvailable: vendor.eligibility.orderingAvailable,
    inventoryText: `${vendor.inventory.availableProducts}/${vendor.inventory.totalProducts} items available`,
  }));
}

export function NearbyVendorsPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | VendorVerificationStatus>('all');
  const debouncedSearch = useDebouncedValue(search.trim(), 350);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const key = JSON.stringify({ page, search: debouncedSearch, status });
  const { data, error, loading, reload } = useAsyncData(
    () =>
      api.vendors({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: status === 'all' ? undefined : status,
      }),
    key,
  );

  const [linkTarget, setLinkTarget] = useState<AdminVendor | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ vendor: AdminVendor; action: 'reject' | 'unlink' } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const points = useMemo(() => mapPoints(data?.items ?? []), [data]);

  const runAction = async (
    vendor: AdminVendor,
    actionKey: string,
    work: () => Promise<unknown>,
    successMessage: string,
    successTitle: string,
    failureTitle: string,
  ) => {
    setBusyKey(`${vendor._id}:${actionKey}`);
    try {
      await work();
      toast(successMessage, { tone: 'success', title: successTitle });
      reload();
      return true;
    } catch (err) {
      toast(errorMessage(err), { tone: 'error', title: failureTitle });
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const toggleActive = (vendor: AdminVendor, next: boolean) =>
    void runAction(
      vendor,
      'active',
      () => api.updateRestaurant(vendor._id, { isActive: next }),
      next
        ? `${vendor.name} is active and visible to customers again.`
        : `${vendor.name} was deactivated. It can no longer receive NEAR orders.`,
      next ? 'Vendor activated' : 'Vendor deactivated',
      'Could not update vendor',
    );

  const toggleEligibility = (vendor: AdminVendor, next: boolean) =>
    void runAction(
      vendor,
      'eligibility',
      () => api.setVendorEligibility(vendor._id, next),
      next
        ? `Nearby NEAR ordering is enabled for ${vendor.name}.`
        : `Nearby NEAR ordering is disabled for ${vendor.name}.`,
      next ? 'Ordering eligibility enabled' : 'Ordering eligibility disabled',
      'Could not update eligibility',
    );

  const verifyVendor = (vendor: AdminVendor) =>
    void runAction(
      vendor,
      'verify',
      () => api.verifyVendorPlace(vendor._id),
      `${vendor.name} is verified. Customers can order from it in Nearby discovery when it is open and has stock.`,
      'Vendor verified',
      'Verification failed',
    );

  const confirmActionDialog = async () => {
    if (!confirmAction) return;
    const { vendor, action } = confirmAction;
    setActionError(null);
    const ok = await runAction(
      vendor,
      action,
      () => (action === 'reject' ? api.rejectVendorPlace(vendor._id) : api.unlinkVendorPlace(vendor._id)),
      action === 'reject'
        ? `${vendor.name}'s Google Place association was rejected.`
        : `The Google Place link was removed from ${vendor.name}.`,
      action === 'reject' ? 'Association rejected' : 'Google Place unlinked',
      action === 'reject' ? 'Could not reject association' : 'Could not unlink Google Place',
    );
    if (ok) setConfirmAction(null);
    else setActionError('The action failed. Check the vendor state and try again.');
  };

  return (
    <div>
      <PageHeader
        title="Nearby Vendors"
        description="Verify which registered vendors are the real owners of a Google Place, review their inventory and control whether they can receive NEAR orders in Nearby discovery."
        actions={
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
            Refresh
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Registered vendors" value={data?.summary.total ?? '—'} icon={Store} tone="violet" loading={loading && !data} />
        <StatCard label="Verified" value={data?.summary.verified ?? '—'} icon={BadgeCheck} tone="green" loading={loading && !data} />
        <StatCard label="Pending review" value={data?.summary.pending ?? '—'} icon={ShieldCheck} tone="amber" loading={loading && !data} />
        <StatCard label="Rejected" value={data?.summary.rejected ?? '—'} icon={XCircle} tone="red" loading={loading && !data} />
        <StatCard label="Not linked" value={data?.summary.unlinked ?? '—'} icon={Link2} tone="blue" loading={loading && !data} />
      </div>

      <div className="mb-5 space-y-4">
        <VendorMap points={points} apiKey={GOOGLE_MAPS_API_KEY} />
        <Card className="flex items-start gap-3 p-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
          <p>
            <span className="font-semibold text-slate-800 dark:text-slate-100">Verified matching rules:</span> a vendor
            only becomes eligible for NEAR ordering when an admin links the exact Google Place ID (the business snapshot is
            always fetched from Google — it can never be typed in), the vendor coordinates are within{' '}
            <span className="font-semibold">250 m</span> of that Google place, and the association is explicitly verified.
            Similar names alone never link a shop. Customers only see NEAR ordering for vendors that are verified, active,
            enabled here, open, and have at least one in-stock menu item.
          </p>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by vendor name, address or Place ID…"
            className="sm:w-80"
          />
          <Select
            aria-label="Filter by verification status"
            value={status}
            onChange={(event) => setStatus(event.target.value as 'all' | VendorVerificationStatus)}
            className="sm:w-56"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:ml-auto">
            {data ? `${data.total} vendor${data.total === 1 ? '' : 's'}` : ''}
          </p>
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading vendors…" />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={Store}
            title={debouncedSearch || status !== 'all' ? 'No vendors match these filters' : 'No vendors yet'}
            description={
              debouncedSearch || status !== 'all'
                ? 'Try a different search or verification status.'
                : 'Add restaurants or shops in the catalog first, then link and verify their Google Places here.'
            }
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Vendor</Th>
                  <Th>Google Place</Th>
                  <Th>Inventory</Th>
                  <Th>NEAR ordering</Th>
                  <Th align="center">Listed</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((vendor) => {
                  const meta = VERIFICATION_META[vendor.verification];
                  const place = vendor.googlePlace;
                  const verifying = busyKey === `${vendor._id}:verify`;
                  const togglingActive = busyKey === `${vendor._id}:active`;
                  const togglingEligibility = busyKey === `${vendor._id}:eligibility`;
                  const blockedReasons: string[] = [];
                  if (!vendor.eligibility.verified) blockedReasons.push('Not verified');
                  if (!vendor.eligibility.active) blockedReasons.push('Vendor inactive');
                  if (!vendor.eligibility.enabled) blockedReasons.push('Disabled by admin');
                  if (vendor.eligibility.verified && !vendor.eligibility.open) blockedReasons.push('Closed now');
                  if (vendor.eligibility.verified && !vendor.eligibility.hasInventory) blockedReasons.push('No stock');

                  return (
                    <tr key={vendor._id} className="align-top transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <Td>
                        <div className="flex items-start gap-3">
                          {vendor.image ? (
                            <img
                              src={vendor.image}
                              alt=""
                              className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                            />
                          ) : (
                            <Avatar name={vendor.name} className="h-10 w-10 rounded-xl" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{vendor.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {vendor.cuisines.length > 0 ? vendor.cuisines.join(' · ') : 'No cuisines set'}
                            </p>
                            <p className="mt-1 flex items-start gap-1 text-xs text-slate-600 dark:text-slate-300">
                              <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                              <span className="line-clamp-2">{vendor.address}</span>
                            </p>
                            <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {vendor.lat.toFixed(5)}, {vendor.lng.toFixed(5)}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              Delivery fee {formatMoney(vendor.deliveryFee)} · Min order {formatMoney(vendor.minOrder)}
                            </p>
                          </div>
                        </div>
                      </Td>

                      <Td className="max-w-72">
                        <div className="flex flex-col items-start gap-1.5">
                          <Badge tone={meta.tone} dot>
                            {meta.label}
                          </Badge>
                          {place ? (
                            <>
                              <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                {place.placeId}
                              </code>
                              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                                Google name: {place.name || '—'}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {place.formattedAddress || 'No address returned by Google'}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Distance to vendor: {distanceLabel(place.linkDistanceMeters)}
                                {place.snapshotAt ? ` · Snapshot ${formatDateShort(place.snapshotAt)}` : ''}
                              </p>
                              {place.verifiedAt && (
                                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                  Verified {formatDateShort(place.verifiedAt)}
                                </p>
                              )}
                              {place.coordinateMismatch && (
                                <p className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                                  Coordinates are {distanceLabel(place.linkDistanceMeters)} from the Google place — move the
                                  vendor within 250 m (Restaurants page) before verifying.
                                </p>
                              )}
                              {place.nameLooksDifferent && (
                                <p className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                                  Vendor name and Google name look different — double-check this is the same business.
                                </p>
                              )}
                            </>
                          ) : (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Link the business&apos;s Google Place ID, then verify or reject it.
                            </p>
                          )}
                        </div>
                      </Td>

                      <Td className="whitespace-nowrap">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {vendor.inventory.availableProducts} available / {vendor.inventory.totalProducts} items
                        </p>
                        <div className="mt-1.5">
                          <Badge tone={vendor.inventory.hasInventory ? 'green' : 'red'} dot>
                            {vendor.inventory.hasInventory ? 'In stock' : 'No inventory'}
                          </Badge>
                        </div>
                        {vendor.inventory.unavailableProducts > 0 && (
                          <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                            {vendor.inventory.unavailableProducts} item
                            {vendor.inventory.unavailableProducts === 1 ? '' : 's'} out of stock
                          </p>
                        )}
                        <div className="mt-1.5">
                          <Badge tone={vendor.isOpen ? 'blue' : 'slate'} dot>
                            {vendor.isOpen ? 'Open now' : 'Closed now'}
                          </Badge>
                        </div>
                        <Link
                          to={`/foods?restaurant=${vendor._id}`}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-brand-700 hover:underline dark:text-brand-300"
                        >
                          <UtensilsCrossed className="h-3 w-3" aria-hidden="true" />
                          View menu / stock
                        </Link>
                      </Td>

                      <Td className="max-w-60">
                        <div className="flex flex-col items-start gap-1.5">
                          <Badge tone={vendor.eligibility.orderingAvailable ? 'green' : 'slate'} dot>
                            {vendor.eligibility.orderingAvailable ? 'Live for NEAR ordering' : 'Not orderable now'}
                          </Badge>
                          {blockedReasons.length > 0 && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{blockedReasons.join(' · ')}</p>
                          )}
                          <label className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                            <Switch
                              checked={vendor.nearbyOrderingEnabled}
                              onChange={(next) => toggleEligibility(vendor, next)}
                              disabled={togglingEligibility}
                              label={`Toggle nearby ordering eligibility for ${vendor.name}`}
                            />
                            <span>Nearby ordering enabled</span>
                          </label>
                        </div>
                      </Td>

                      <Td align="center">
                        <div className="flex flex-col items-center gap-1.5">
                          <Switch
                            checked={vendor.isActive}
                            onChange={(next) => toggleActive(vendor, next)}
                            disabled={togglingActive}
                            label={`${vendor.isActive ? 'Deactivate' : 'Activate'} ${vendor.name}`}
                          />
                          <Badge tone={vendor.isActive ? 'green' : 'slate'} dot>
                            {vendor.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>
                      </Td>

                      <Td align="right">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          <Button
                            variant="soft"
                            size="sm"
                            icon={Link2}
                            onClick={() => setLinkTarget(vendor)}
                            disabled={busyKey !== null}
                          >
                            {place ? 'Relink' : 'Link Place'}
                          </Button>
                          {place && vendor.verification !== 'verified' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={ShieldCheck}
                              loading={verifying}
                              disabled={busyKey !== null || place.coordinateMismatch}
                              title={
                                place.coordinateMismatch
                                  ? 'Vendor coordinates must be within 250 m of the Google place before verifying.'
                                  : 'Verify this Google Place belongs to the vendor'
                              }
                              onClick={() => verifyVendor(vendor)}
                            >
                              Verify
                            </Button>
                          )}
                          {place && vendor.verification !== 'rejected' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={XCircle}
                              disabled={busyKey !== null}
                              onClick={() => {
                                setActionError(null);
                                setConfirmAction({ vendor, action: 'reject' });
                              }}
                            >
                              Reject
                            </Button>
                          )}
                          {place && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={Unlink}
                              disabled={busyKey !== null}
                              onClick={() => {
                                setActionError(null);
                                setConfirmAction({ vendor, action: 'unlink' });
                              }}
                            >
                              Unlink
                            </Button>
                          )}
                        </div>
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

      <LinkPlaceModal
        vendor={linkTarget}
        onClose={() => setLinkTarget(null)}
        onLinked={(message) => {
          toast(message, { tone: 'success', title: 'Google Place linked' });
          setLinkTarget(null);
          reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.action === 'reject'
            ? `Reject ${confirmAction?.vendor.name}'s Google Place association?`
            : `Unlink the Google Place from ${confirmAction?.vendor.name}?`
        }
        description={
          confirmAction?.action === 'reject'
            ? 'The vendor immediately loses NEAR ordering eligibility in Nearby discovery. The Google snapshot and Place ID stay on record so you can review or verify it again later.'
            : 'The linked Google Place ID and its Google snapshot are removed from this vendor. The vendor stops appearing as a NEAR shop in Nearby discovery. Existing orders are not affected.'
        }
        confirmLabel={confirmAction?.action === 'reject' ? 'Reject association' : 'Unlink Google Place'}
        tone={confirmAction?.action === 'reject' ? 'danger' : 'danger'}
        loading={busyKey !== null && confirmAction !== null && busyKey.startsWith(`${confirmAction.vendor._id}:`)}
        onClose={() => {
          if (busyKey === null) {
            setConfirmAction(null);
            setActionError(null);
          }
        }}
        onConfirm={() => void confirmActionDialog()}
      >
        {actionError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {actionError}
          </p>
        )}
        {confirmAction?.vendor.googlePlace && (
          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <p>
              <span className="font-medium">Vendor:</span> {confirmAction.vendor.name}
            </p>
            <p className="break-all">
              <span className="font-medium">Place ID:</span> {confirmAction.vendor.googlePlace.placeId}
            </p>
            <p>
              <span className="font-medium">Google name:</span> {confirmAction.vendor.googlePlace.name || '—'}
            </p>
            {confirmAction.vendor.googlePlace.verifiedAt && (
              <p>
                <span className="font-medium">Verified:</span> {formatDateShort(confirmAction.vendor.googlePlace.verifiedAt)}
              </p>
            )}
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}

function LinkPlaceModal({
  vendor,
  onClose,
  onLinked,
}: {
  vendor: AdminVendor | null;
  onClose: () => void;
  onLinked: (message: string) => void;
}) {
  const [placeId, setPlaceId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPlaceId(vendor?.googlePlace?.placeId ?? '');
    setError(null);
    setSaving(false);
  }, [vendor]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!vendor) return;
    const trimmed = placeId.trim();
    if (!/^[A-Za-z0-9_-]{5,300}$/.test(trimmed)) {
      setError('Enter a valid Google Place ID (letters, numbers, dashes and underscores only).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.linkVendorPlace(vendor._id, trimmed);
      onLinked(
        `Google Place ${trimmed} was linked to ${vendor.name}. Review the Google snapshot in the table, then verify or reject it.`,
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={vendor !== null}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={vendor?.googlePlace ? 'Relink Google Place' : 'Link Google Place'}
      description="The backend fetches the business name, address and coordinates directly from Google Places API (New). Business details are never entered manually or fabricated."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="link-place-form" loading={saving}>
            Link &amp; fetch from Google
          </Button>
        </>
      }
    >
      <form id="link-place-form" onSubmit={onSubmit} className="space-y-5" noValidate>
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        {vendor && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/40">
            <p className="font-semibold text-slate-900 dark:text-slate-100">{vendor.name}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{vendor.address}</p>
            <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
              Saved coordinates: {vendor.lat.toFixed(5)}, {vendor.lng.toFixed(5)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Inventory: {vendor.inventory.availableProducts} of {vendor.inventory.totalProducts} items in stock
            </p>
            {vendor.googlePlace && (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                Currently linked: <code className="break-all">{vendor.googlePlace.placeId}</code> (
                {VERIFICATION_META[vendor.verification].label})
              </p>
            )}
          </div>
        )}

        <Field
          label="Google Place ID"
          htmlFor="vendor-place-id"
          required
          hint="Find the Place ID with Google's Place ID Finder (developers.google.com/maps/documentation/places/web-service/place-id). Example format: ChIJN1t_tDeuEmsRUsoyG83frY4."
        >
          <Input
            id="vendor-place-id"
            value={placeId}
            onChange={(event) => setPlaceId(event.target.value)}
            placeholder="ChIJ…"
            maxLength={300}
            autoComplete="off"
            spellCheck={false}
            required
          />
        </Field>

        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <p className="font-semibold text-slate-800 dark:text-slate-100">What happens next</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>The server looks up the Place ID through Google Places API (New) and stores a read-only snapshot.</li>
            <li>The vendor is placed in <span className="font-medium">Pending verification</span> — it cannot receive NEAR orders yet.</li>
            <li>
              An admin reviews the snapshot (name, address, distance from the vendor&apos;s saved coordinates) and chooses{' '}
              <span className="font-medium">Verify</span> or <span className="font-medium">Reject</span>.
            </li>
            <li>Verification requires the vendor coordinates to be within 250 m of the Google place and the place not to be permanently closed.</li>
          </ol>
        </div>
      </form>
    </Modal>
  );
}
