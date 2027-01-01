import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  Star,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { api, errorMessage, fetchAuthorizedFile } from '../lib/api';
import { useAsyncData } from '../lib/hooks';
import {
  APPROVAL_LABELS,
  APPROVAL_TONES,
  docLabel,
  formatDate,
  formatDateShort,
  formatMoney,
  formatNumber,
  refId,
  refName,
} from '../lib/format';
import type { ApprovalStatus, Rider, RiderDocument } from '../lib/types';
import { useToast } from '../context/ToastContext';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DetailRow,
  EmptyState,
  ErrorBlock,
  Field,
  LoadingBlock,
  Modal,
  PageHeader,
  StatCard,
  Tabs,
  Textarea,
  cn,
} from '../components/ui';

type TabValue = 'all' | ApprovalStatus;

interface PreviewState {
  doc: RiderDocument;
  url: string;
  type: string;
}

export function RidersPage() {
  const { toast } = useToast();
  const { data, error, loading, reload } = useAsyncData(() => api.riders(), 'riders');
  const [tab, setTab] = useState<TabValue>('pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const riders = useMemo(() => data ?? [], [data]);
  const counts = useMemo(
    () => ({
      all: riders.length,
      pending: riders.filter((rider) => rider.approvalStatus === 'pending').length,
      approved: riders.filter((rider) => rider.approvalStatus === 'approved').length,
      rejected: riders.filter((rider) => rider.approvalStatus === 'rejected').length,
    }),
    [riders],
  );
  const onlineCount = riders.filter((rider) => rider.approvalStatus === 'approved' && rider.isOnline).length;

  const visible = useMemo(
    () => (tab === 'all' ? riders : riders.filter((rider) => rider.approvalStatus === tab)),
    [riders, tab],
  );

  const selected = useMemo(() => riders.find((rider) => rider._id === selectedId) ?? null, [riders, selectedId]);

  // When data reloads after an action, the selected rider may no longer exist in this list.
  useEffect(() => {
    if (selectedId && data && !data.some((rider) => rider._id === selectedId)) setSelectedId(null);
  }, [data, selectedId]);

  return (
    <div>
      <PageHeader
        title="Riders"
        description="Review rider applications, documents and approvals."
        actions={
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
            Refresh
          </Button>
        }
      />

      {error && !data ? (
        <Card>
          <ErrorBlock message={error} onRetry={reload} />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Awaiting review"
              value={counts.pending}
              hint="Pending applications"
              icon={Clock}
              tone="amber"
              loading={loading && !data}
            />
            <StatCard
              label="Approved riders"
              value={counts.approved}
              hint="Can go online and accept deliveries"
              icon={UserCheck}
              tone="green"
              loading={loading && !data}
            />
            <StatCard
              label="Online now"
              value={onlineCount}
              hint="Approved and currently online"
              icon={Bike}
              tone="violet"
              loading={loading && !data}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'pending', label: 'Pending', count: counts.pending },
                { value: 'approved', label: 'Approved', count: counts.approved },
                { value: 'rejected', label: 'Rejected', count: counts.rejected },
                { value: 'all', label: 'All', count: counts.all },
              ]}
            />
          </div>

          {loading && !data ? (
            <Card>
              <LoadingBlock label="Loading riders…" />
            </Card>
          ) : visible.length === 0 ? (
            <Card>
              <EmptyState
                icon={Bike}
                title={
                  tab === 'pending'
                    ? 'No applications waiting for review'
                    : tab === 'all'
                      ? 'No riders yet'
                      : `No ${tab} riders`
                }
                description={
                  tab === 'pending'
                    ? 'New rider registrations from the rider app will show up here.'
                    : 'Riders appear here once they register in the rider app.'
                }
              />
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((rider) => (
                <RiderCard key={rider._id} rider={rider} onReview={() => setSelectedId(rider._id)} />
              ))}
            </div>
          )}
        </div>
      )}

      <RiderReviewModal
        rider={selected}
        onClose={() => setSelectedId(null)}
        onUpdated={(message) => {
          toast(message, { tone: 'success', title: 'Rider updated' });
          setSelectedId(null);
          reload();
        }}
      />
    </div>
  );
}

function RiderCard({ rider, onReview }: { rider: Rider; onReview: () => void }) {
  const name = refName(rider.user, 'Rider');
  const email = typeof rider.user === 'object' && rider.user ? String(rider.user.email ?? '') : '';
  const phone = typeof rider.user === 'object' && rider.user ? String(rider.user.phone ?? '') : '';
  const stats = rider.stats;
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start gap-3">
        <Avatar name={name} className="h-11 w-11 text-sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{name}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{email || 'No email'}</p>
          {phone && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <Phone className="h-3 w-3" aria-hidden="true" />
              {phone}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Badge tone={APPROVAL_TONES[rider.approvalStatus]} dot>
            {APPROVAL_LABELS[rider.approvalStatus]}
          </Badge>
          {rider.approvalStatus === 'approved' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className={cn('h-1.5 w-1.5 rounded-full', rider.isOnline ? 'bg-emerald-500' : 'bg-slate-400')} aria-hidden="true" />
              {rider.isOnline ? 'Online' : 'Offline'}
            </span>
          )}
        </div>
      </div>

      <dl className="mt-4 space-y-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-950/50">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 dark:text-slate-400">Vehicle</dt>
          <dd className="text-right font-medium text-slate-800 dark:text-slate-200">
            {rider.vehicleType} · {rider.vehicleNumber}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 dark:text-slate-400">Licence</dt>
          <dd className="truncate text-right font-medium text-slate-800 dark:text-slate-200">{rider.licenseNumber}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 dark:text-slate-400">Documents</dt>
          <dd className="text-right font-medium text-slate-800 dark:text-slate-200">{rider.documents.length} uploaded</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 dark:text-slate-400">Deliveries</dt>
          <dd className="text-right font-medium text-slate-800 dark:text-slate-200">
            {formatNumber(stats?.deliveries ?? 0)}
            {(stats?.activeDeliveries ?? 0) > 0 && (
              <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">· {stats?.activeDeliveries} active</span>
            )}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 dark:text-slate-400">Earnings</dt>
          <dd className="text-right font-medium text-slate-800 dark:text-slate-200">{formatMoney(stats?.earnings ?? 0)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500 dark:text-slate-400">Applied</dt>
          <dd className="text-right font-medium text-slate-800 dark:text-slate-200">{formatDateShort(rider.createdAt)}</dd>
        </div>
      </dl>

      {rider.approvalStatus === 'rejected' && rider.rejectionReason && (
        <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
          Reason: {rider.rejectionReason}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
          {rider.rating.count > 0
            ? `${rider.rating.average.toFixed(1)} (${rider.rating.count})`
            : 'No ratings yet'}
        </span>
        <Button variant={rider.approvalStatus === 'pending' ? 'primary' : 'outline'} size="sm" onClick={onReview}>
          {rider.approvalStatus === 'pending' ? 'Review application' : 'View details'}
        </Button>
      </div>
    </Card>
  );
}

function RiderReviewModal({
  rider,
  onClose,
  onUpdated,
}: {
  rider: Rider | null;
  onClose: () => void;
  onUpdated: (message: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [saving, setSaving] = useState<ApprovalStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [previewLoading, setPreviewLoading] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const previewRef = useRef<PreviewState | null>(null);

  // Reset local state whenever a different rider is opened.
  useEffect(() => {
    setReason('');
    setRejecting(false);
    setActionError(null);
    setDocError(null);
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  }, [rider?._id]);

  // Revoke object URLs when the preview is replaced or the modal closes.
  useEffect(() => {
    previewRef.current = preview;
  }, [preview]);
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current.url);
    },
    [],
  );

  const riderUserId = rider ? refId(rider.user) : '';
  const name = rider ? refName(rider.user, 'Rider') : '';
  const user = rider && typeof rider.user === 'object' && rider.user ? rider.user : null;

  const close = () => {
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
    onClose();
  };

  const resetDocumentPreview = () => {
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
    setDocError(null);
  };

  const viewDocument = async (doc: RiderDocument) => {
    setDocError(null);
    setPreviewLoading(doc.fileUrl);
    try {
      const file = await fetchAuthorizedFile(doc.fileUrl);
      setPreview((current) => {
        if (current) URL.revokeObjectURL(current.url);
        return { doc, url: file.url, type: file.type };
      });
    } catch (err) {
      setDocError(errorMessage(err));
    } finally {
      setPreviewLoading(null);
    }
  };

  const applyStatus = async (status: ApprovalStatus) => {
    if (!rider) return;
    const trimmedReason = reason.trim();
    if (status === 'rejected' && !trimmedReason) {
      setActionError('Please give the rider a reason for rejecting the application.');
      return;
    }
    setSaving(status);
    setActionError(null);
    try {
      await api.setRiderApproval(riderUserId, status, status === 'rejected' ? trimmedReason : '');
      onUpdated(
        status === 'approved'
          ? `${name} is approved and can start accepting deliveries.`
          : status === 'rejected'
            ? `${name}'s application was rejected.`
            : `${name}'s application is back in the review queue.`,
      );
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setSaving(null);
    }
  };

  const already = rider?.approvalStatus;

  return (
    <Modal
      open={Boolean(rider)}
      onClose={close}
      title={name || 'Rider application'}
      description={rider ? `Applied ${formatDate(rider.createdAt)}` : undefined}
      size="lg"
      footer={
        rider && (
          <>
            <Button variant="outline" onClick={close} disabled={saving !== null}>
              Close
            </Button>
            {already !== 'pending' && (
              <Button variant="outline" icon={RotateCcw} onClick={() => void applyStatus('pending')} loading={saving === 'pending'} disabled={saving !== null}>
                Back to pending
              </Button>
            )}
            {rejecting ? (
              <Button variant="danger" icon={XCircle} onClick={() => void applyStatus('rejected')} loading={saving === 'rejected'} disabled={saving !== null}>
                Confirm rejection
              </Button>
            ) : (
              <Button
                variant="outline"
                icon={XCircle}
                onClick={() => {
                  setRejecting(true);
                  setActionError(null);
                }}
                disabled={saving !== null || already === 'rejected'}
              >
                Reject
              </Button>
            )}
            <Button
              icon={CheckCircle2}
              onClick={() => void applyStatus('approved')}
              loading={saving === 'approved'}
              disabled={saving !== null || already === 'approved'}
            >
              Approve rider
            </Button>
          </>
        )
      }
    >
      {rider && (
        <div className="space-y-6">
          {actionError && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {actionError}
            </p>
          )}

          <section className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/40">
            <Avatar name={name} className="h-11 w-11 text-sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user?.email ?? '—'}
                {user?.phone ? ` · ${user.phone}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {rider.approvalStatus === 'approved' && (
                <Badge tone={rider.isOnline ? 'green' : 'slate'} dot>
                  {rider.isOnline ? 'Online' : 'Offline'}
                </Badge>
              )}
              <Badge tone={APPROVAL_TONES[rider.approvalStatus]} dot>
                {APPROVAL_LABELS[rider.approvalStatus]}
              </Badge>
            </div>
          </section>

          <section className="grid gap-x-6 sm:grid-cols-2">
            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
              <DetailRow label="Vehicle">{rider.vehicleType}</DetailRow>
              <DetailRow label="Plate number">{rider.vehicleNumber}</DetailRow>
              <DetailRow label="Licence number">{rider.licenseNumber}</DetailRow>
            </dl>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800">
              <DetailRow label="Rating">
                {rider.rating.count > 0 ? `${rider.rating.average.toFixed(1)} (${rider.rating.count} ratings)` : 'No ratings yet'}
              </DetailRow>
              <DetailRow label="Location">
                {rider.currentLocation ? (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-brand-500" aria-hidden="true" />
                    {rider.currentLocation.lat.toFixed(4)}, {rider.currentLocation.lng.toFixed(4)}
                  </span>
                ) : (
                  'Not shared yet'
                )}
              </DetailRow>
              <DetailRow label="Account">
                {user?.isActive === false ? 'Disabled' : 'Active'}
              </DetailRow>
              <DetailRow label="Deliveries">
                {formatNumber(rider.stats?.deliveries ?? 0)} completed
                {(rider.stats?.activeDeliveries ?? 0) > 0 ? ` · ${rider.stats?.activeDeliveries} in progress` : ''}
              </DetailRow>
              <DetailRow label="Earnings">
                {formatMoney(rider.stats?.earnings ?? 0)}
              </DetailRow>
            </dl>
          </section>

          {(rider.stats?.recentDeliveries.length ?? 0) > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recent deliveries
              </h3>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {rider.stats?.recentDeliveries.map((delivery) => (
                  <li key={delivery.orderId} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5 text-sm">
                    <span className="font-medium text-slate-900 dark:text-slate-100">{delivery.orderNumber}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {delivery.deliveredAt ? formatDate(delivery.deliveredAt) : 'Delivered'}
                    </span>
                    <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
                      Order {formatMoney(delivery.total)}
                    </span>
                    <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      +{formatMoney(delivery.deliveryFee)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {already === 'rejected' && rider.rejectionReason && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
              Previous rejection reason: {rider.rejectionReason}
            </p>
          )}

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Documents ({rider.documents.length})
              </h3>
              {preview && (
                <Button variant="ghost" size="sm" onClick={resetDocumentPreview}>
                  Back to documents
                </Button>
              )}
            </div>

            {docError && (
              <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {docError}
              </p>
            )}

            {preview ? (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{docLabel(preview.doc.type)}</p>
                  <a
                    href={preview.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline dark:text-brand-300"
                  >
                    Open in new tab
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
                {preview.type.startsWith('image/') ? (
                  <div className="flex max-h-[28rem] items-center justify-center bg-slate-100 p-3 dark:bg-slate-950">
                    <img
                      src={preview.url}
                      alt={`${docLabel(preview.doc.type)} of ${name}`}
                      className="max-h-[26rem] w-auto max-w-full rounded-lg object-contain shadow-sm"
                    />
                  </div>
                ) : preview.type === 'application/pdf' ? (
                  <iframe
                    src={preview.url}
                    title={`${docLabel(preview.doc.type)} PDF`}
                    className="h-[26rem] w-full bg-white"
                  />
                ) : (
                  <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    This file type can't be previewed here. Use “Open in new tab” to view it.
                  </div>
                )}
              </div>
            ) : rider.documents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center dark:border-slate-700">
                <FileText className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">No documents uploaded yet</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  You can still approve the rider if you have verified them another way.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {rider.documents.map((doc) => (
                  <li key={`${doc.type}-${doc.fileUrl}`} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{docLabel(doc.type)}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {doc.uploadedAt ? `Uploaded ${formatDate(doc.uploadedAt)}` : 'Uploaded'}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={previewLoading === doc.fileUrl}
                      onClick={() => void viewDocument(doc)}
                      disabled={previewLoading !== null}
                    >
                      View
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(rejecting || already === 'rejected') && (
            <section>
              <Field
                label="Rejection reason"
                htmlFor="rider-rejection-reason"
                required
                hint="Shown to the rider in the app. Be specific so they can fix the issue."
              >
                <Textarea
                  id="rider-rejection-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={300}
                  placeholder="e.g. Licence photo is blurry and the expiry date is not visible."
                />
              </Field>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
