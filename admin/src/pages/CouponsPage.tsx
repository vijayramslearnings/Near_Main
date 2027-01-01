import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarClock, Pencil, Percent, Plus, Power, RefreshCw, Ticket, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAsyncData } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { formatDateShort, formatMoney, formatNumber } from '../lib/format';
import type { Coupon, CouponInput } from '../lib/types';
import {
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
  Select,
  Switch,
  TableWrap,
  Td,
  Th,
} from '../components/ui';

function toLocalInput(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function describeDiscount(coupon: Coupon): string {
  if (coupon.type === 'percent') {
    const base = `${coupon.value}% off`;
    return coupon.maxDiscount > 0 ? `${base}, up to ${formatMoney(coupon.maxDiscount)}` : base;
  }
  return `${formatMoney(coupon.value)} off`;
}

function isExpired(coupon: Coupon): boolean {
  if (!coupon.expiresAt) return false;
  const time = new Date(coupon.expiresAt).getTime();
  return !Number.isNaN(time) && time < Date.now();
}

interface CouponForm {
  code: string;
  type: 'percent' | 'fixed';
  value: string;
  minOrder: string;
  maxDiscount: string;
  usageLimit: string;
  expiresAt: string;
  isActive: boolean;
}

const EMPTY_FORM: CouponForm = {
  code: '',
  type: 'percent',
  value: '',
  minOrder: '0',
  maxDiscount: '0',
  usageLimit: '0',
  expiresAt: '',
  isActive: true,
};

type FormErrors = Partial<Record<keyof CouponForm, string>>;

export function CouponsPage() {
  const { toast } = useToast();
  const { data, error, loading, reload } = useAsyncData(() => api.coupons(), 'coupons');
  const [editing, setEditing] = useState<Coupon | 'new' | null>(null);
  const [deactivating, setDeactivating] = useState<Coupon | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const coupons = data ?? [];

  const reactivate = async (coupon: Coupon) => {
    setBusyId(coupon._id);
    try {
      await api.updateCoupon(coupon._id, { isActive: true });
      toast(`${coupon.code} is active again.`, { tone: 'success' });
      reload();
    } catch (err) {
      toast(errorMessage(err), { tone: 'error', title: 'Could not activate coupon' });
    } finally {
      setBusyId(null);
    }
  };

  const confirmDeactivate = async () => {
    if (!deactivating) return;
    setBusyId(deactivating._id);
    setDialogError(null);
    try {
      await api.deleteCoupon(deactivating._id);
      toast(`${deactivating.code} can no longer be redeemed.`, { tone: 'success', title: 'Coupon deactivated' });
      setDeactivating(null);
      reload();
    } catch (err) {
      setDialogError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Coupons"
        description="Create and control discount codes."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
              Refresh
            </Button>
            <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
              New coupon
            </Button>
          </>
        }
      />

      <Card>
        <CardHeaderRow count={coupons.length} />
        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading coupons…" />
        ) : coupons.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title="No coupons yet"
            description="Create a discount code to share with customers at checkout."
            action={
              <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
                New coupon
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Discount</Th>
                <Th align="right">Min order</Th>
                <Th>Usage</Th>
                <Th>Expires</Th>
                <Th>Status</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((coupon) => {
                const expired = isExpired(coupon);
                const usage = coupon.usageLimit > 0 ? `${formatNumber(coupon.usedCount)} / ${formatNumber(coupon.usageLimit)}` : `${formatNumber(coupon.usedCount)} / ∞`;
                return (
                  <tr key={coupon._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <Td>
                      <span className="inline-flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
                          {coupon.type === 'percent' ? (
                            <Percent className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Ticket className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                        <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">{coupon.code}</span>
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-sm">{describeDiscount(coupon)}</Td>
                    <Td align="right" className="tabular-nums">
                      {formatMoney(coupon.minOrder)}
                    </Td>
                    <Td className="whitespace-nowrap text-xs tabular-nums">{usage}</Td>
                    <Td className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                      {coupon.expiresAt ? (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatDateShort(coupon.expiresAt)}
                        </span>
                      ) : (
                        'Never'
                      )}
                    </Td>
                    <Td>
                      {expired ? (
                        <Badge tone="amber" dot>
                          Expired
                        </Badge>
                      ) : (
                        <Badge tone={coupon.isActive ? 'green' : 'slate'} dot>
                          {coupon.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      )}
                    </Td>
                    <Td align="right">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditing(coupon)}>
                          Edit
                        </Button>
                        {coupon.isActive ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            onClick={() => {
                              setDialogError(null);
                              setDeactivating(coupon);
                            }}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Power}
                            disabled={busyId === coupon._id}
                            onClick={() => void reactivate(coupon)}
                          >
                            Activate
                          </Button>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <CouponFormModal
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={(message) => {
          toast(message, { tone: 'success', title: editing === 'new' ? 'Coupon created' : 'Coupon updated' });
          setEditing(null);
          reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(deactivating)}
        title={`Deactivate ${deactivating?.code ?? 'coupon'}?`}
        description="Customers will no longer be able to redeem this code. You can activate it again later."
        confirmLabel="Deactivate coupon"
        loading={busyId !== null && busyId === deactivating?._id}
        onClose={() => {
          if (busyId === null) setDeactivating(null);
        }}
        onConfirm={() => void confirmDeactivate()}
      >
        {dialogError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {dialogError}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

function CardHeaderRow({ count }: { count: number }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
      <div>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">All coupons</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {count} coupon{count === 1 ? '' : 's'} · discount is applied at checkout after validation
        </p>
      </div>
    </div>
  );
}

function CouponFormModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: Coupon | 'new' | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<CouponForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isEdit = editing !== null && editing !== 'new';

  useEffect(() => {
    if (editing === 'new') {
      setForm(EMPTY_FORM);
    } else if (editing) {
      setForm({
        code: editing.code,
        type: editing.type,
        value: String(editing.value),
        minOrder: String(editing.minOrder),
        maxDiscount: String(editing.maxDiscount),
        usageLimit: String(editing.usageLimit),
        expiresAt: toLocalInput(editing.expiresAt),
        isActive: editing.isActive,
      });
    }
    setErrors({});
    setSubmitError(null);
  }, [editing]);

  const update = <K extends keyof CouponForm>(key: K, value: CouponForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: FormErrors = {};
    const code = form.code.trim();
    if (code.length < 3) nextErrors.code = 'Code must be at least 3 characters.';
    if (code.length > 30) nextErrors.code = 'Code must be at most 30 characters.';

    const value = Number(form.value);
    if (form.value.trim() === '' || Number.isNaN(value) || value < 0) {
      nextErrors.value = 'Enter a discount value of 0 or more.';
    } else if (form.type === 'percent' && value > 100) {
      nextErrors.value = 'A percentage discount cannot exceed 100.';
    }

    const minOrder = Number(form.minOrder);
    if (form.minOrder.trim() === '' || Number.isNaN(minOrder) || minOrder < 0) {
      nextErrors.minOrder = 'Minimum order must be 0 or more.';
    }
    const maxDiscount = Number(form.maxDiscount);
    if (form.maxDiscount.trim() === '' || Number.isNaN(maxDiscount) || maxDiscount < 0) {
      nextErrors.maxDiscount = 'Maximum discount must be 0 or more.';
    }
    const usageLimit = Number(form.usageLimit);
    if (form.usageLimit.trim() === '' || !Number.isInteger(usageLimit) || usageLimit < 0) {
      nextErrors.usageLimit = 'Usage limit must be a whole number (0 = unlimited).';
    }
    if (form.expiresAt) {
      const date = new Date(form.expiresAt);
      if (Number.isNaN(date.getTime())) nextErrors.expiresAt = 'Enter a valid expiry date.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload: CouponInput = {
      code,
      type: form.type,
      value,
      minOrder,
      maxDiscount,
      usageLimit,
      isActive: form.isActive,
      ...(form.expiresAt ? { expiresAt: new Date(form.expiresAt).toISOString() } : {}),
    };

    setSaving(true);
    setSubmitError(null);
    try {
      if (editing === 'new') {
        await api.createCoupon(payload);
        onSaved(`${code} is ready to share with customers.`);
      } else if (editing) {
        await api.updateCoupon(editing._id, payload);
        onSaved('Coupon details were saved.');
      }
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={editing !== null}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={editing === 'new' ? 'New coupon' : 'Edit coupon'}
      description="Customers enter the code at checkout. Discounts apply to the order subtotal."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="coupon-form" loading={saving}>
            {editing === 'new' ? 'Create coupon' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form id="coupon-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {submitError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {submitError}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" htmlFor="coupon-code" required error={errors.code} hint="e.g. WELCOME10">
            <Input
              id="coupon-code"
              value={form.code}
              onChange={(event) => update('code', event.target.value.toUpperCase())}
              maxLength={30}
              placeholder="WELCOME10"
              className="font-mono uppercase"
              autoFocus
            />
          </Field>
          <Field label="Type" htmlFor="coupon-type" required>
            <Select
              id="coupon-type"
              value={form.type}
              onChange={(event) => update('type', event.target.value as 'percent' | 'fixed')}
            >
              <option value="percent">Percentage off</option>
              <option value="fixed">Fixed amount off</option>
            </Select>
          </Field>

          <Field
            label={form.type === 'percent' ? 'Percentage (%)' : 'Amount off'}
            htmlFor="coupon-value"
            required
            error={errors.value}
          >
            <Input
              id="coupon-value"
              type="number"
              min="0"
              max={form.type === 'percent' ? 100 : undefined}
              step="0.01"
              inputMode="decimal"
              value={form.value}
              onChange={(event) => update('value', event.target.value)}
              placeholder={form.type === 'percent' ? '10' : '50'}
            />
          </Field>
          <Field label="Minimum order" htmlFor="coupon-min" required error={errors.minOrder} hint="0 = no minimum.">
            <Input
              id="coupon-min"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.minOrder}
              onChange={(event) => update('minOrder', event.target.value)}
            />
          </Field>

          <Field
            label="Maximum discount"
            htmlFor="coupon-max"
            error={errors.maxDiscount}
            hint="Cap for percentage coupons. 0 = no cap."
          >
            <Input
              id="coupon-max"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.maxDiscount}
              onChange={(event) => update('maxDiscount', event.target.value)}
            />
          </Field>
          <Field
            label="Usage limit"
            htmlFor="coupon-limit"
            required
            error={errors.usageLimit}
            hint="Total redemptions allowed. 0 = unlimited."
          >
            <Input
              id="coupon-limit"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={form.usageLimit}
              onChange={(event) => update('usageLimit', event.target.value)}
            />
          </Field>

          <Field
            label="Expires at"
            htmlFor="coupon-expires"
            error={errors.expiresAt}
            hint={isEdit ? 'Leave blank to keep the current expiry (or no expiry).' : 'Optional. Leave blank for no expiry.'}
            className="sm:col-span-2"
          >
            <Input
              id="coupon-expires"
              type="datetime-local"
              value={form.expiresAt}
              onChange={(event) => update('expiresAt', event.target.value)}
            />
          </Field>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm dark:border-slate-800 dark:bg-slate-950/40">
          <span>
            <span className="block font-medium text-slate-800 dark:text-slate-200">Active</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">Inactive coupons are rejected at checkout.</span>
          </span>
          <Switch checked={form.isActive} onChange={(next) => update('isActive', next)} label="Active coupon" />
        </label>
      </form>
    </Modal>
  );
}
