import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Star,
  Store,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAsyncData, useDebouncedValue } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { formatDateShort, formatMoney } from '../lib/format';
import type { Restaurant, RestaurantInput } from '../lib/types';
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
  Switch,
  TableWrap,
  Td,
  Textarea,
  Th,
} from '../components/ui';

const PAGE_SIZE = 12;

interface RestaurantForm {
  name: string;
  description: string;
  cuisines: string;
  phone: string;
  address: string;
  lat: string;
  lng: string;
  deliveryFee: string;
  minOrder: string;
  prepTimeMinutes: string;
  image: string;
  isOpen: boolean;
  isActive: boolean;
}

const EMPTY_FORM: RestaurantForm = {
  name: '',
  description: '',
  cuisines: '',
  phone: '',
  address: '',
  lat: '',
  lng: '',
  deliveryFee: '0',
  minOrder: '0',
  prepTimeMinutes: '20',
  image: '',
  isOpen: true,
  isActive: true,
};

function formFromRestaurant(restaurant: Restaurant): RestaurantForm {
  return {
    name: restaurant.name,
    description: restaurant.description ?? '',
    cuisines: (restaurant.cuisines ?? []).join(', '),
    phone: restaurant.phone ?? '',
    address: restaurant.address,
    lat: String(restaurant.lat),
    lng: String(restaurant.lng),
    deliveryFee: String(restaurant.deliveryFee),
    minOrder: String(restaurant.minOrder),
    prepTimeMinutes: String(restaurant.prepTimeMinutes),
    image: restaurant.image ?? '',
    isOpen: restaurant.isOpen,
    isActive: restaurant.isActive,
  };
}

type FormErrors = Partial<Record<keyof RestaurantForm, string>>;

function validate(form: RestaurantForm): FormErrors {
  const errors: FormErrors = {};
  if (form.name.trim().length < 2) errors.name = 'Name must be at least 2 characters.';
  if (form.name.trim().length > 120) errors.name = 'Name must be at most 120 characters.';
  if (form.address.trim().length < 3) errors.address = 'Address is required (at least 3 characters).';
  const lat = Number(form.lat);
  if (form.lat.trim() === '' || Number.isNaN(lat) || lat < -90 || lat > 90) {
    errors.lat = 'Enter a latitude between -90 and 90.';
  }
  const lng = Number(form.lng);
  if (form.lng.trim() === '' || Number.isNaN(lng) || lng < -180 || lng > 180) {
    errors.lng = 'Enter a longitude between -180 and 180.';
  }
  const fee = Number(form.deliveryFee);
  if (form.deliveryFee.trim() === '' || Number.isNaN(fee) || fee < 0 || fee > 1000) {
    errors.deliveryFee = 'Delivery fee must be between 0 and 1000.';
  }
  const minOrder = Number(form.minOrder);
  if (form.minOrder.trim() === '' || Number.isNaN(minOrder) || minOrder < 0) {
    errors.minOrder = 'Minimum order must be 0 or more.';
  }
  const prep = Number(form.prepTimeMinutes);
  if (form.prepTimeMinutes.trim() === '' || !Number.isInteger(prep) || prep < 0 || prep > 240) {
    errors.prepTimeMinutes = 'Prep time must be a whole number of minutes (0–240).';
  }
  const cuisines = form.cuisines.split(',').map((value) => value.trim()).filter(Boolean);
  if (cuisines.length > 10) errors.cuisines = 'Add at most 10 cuisines.';
  if (cuisines.some((cuisine) => cuisine.length > 40)) errors.cuisines = 'Each cuisine must be 40 characters or fewer.';
  if (form.image.trim() && !/^https?:\/\//i.test(form.image.trim())) {
    errors.image = 'Image must be a full http(s) URL, or left empty.';
  }
  return errors;
}

function toPayload(form: RestaurantForm): RestaurantInput {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    cuisines: form.cuisines.split(',').map((value) => value.trim()).filter(Boolean),
    phone: form.phone.trim(),
    address: form.address.trim(),
    lat: Number(form.lat),
    lng: Number(form.lng),
    deliveryFee: Number(form.deliveryFee),
    minOrder: Number(form.minOrder),
    prepTimeMinutes: Number(form.prepTimeMinutes),
    image: form.image.trim(),
    isOpen: form.isOpen,
    isActive: form.isActive,
  };
}

export function RestaurantsPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 350);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const key = JSON.stringify({ page, search: debouncedSearch });
  const { data, error, loading, reload } = useAsyncData(
    () => api.adminRestaurants({ page, limit: PAGE_SIZE, search: debouncedSearch || undefined }),
    key,
  );

  const [editing, setEditing] = useState<Restaurant | 'new' | null>(null);
  const [deleting, setDeleting] = useState<{ restaurant: Restaurant; reactivate: boolean } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const toggleOpen = async (restaurant: Restaurant, next: boolean) => {
    setBusyId(restaurant._id);
    try {
      await api.updateRestaurant(restaurant._id, { isOpen: next });
      toast(`${restaurant.name} is now ${next ? 'open for orders' : 'closed'}.`, { tone: 'success' });
      reload();
    } catch (err) {
      toast(errorMessage(err), { tone: 'error', title: 'Could not update restaurant' });
    } finally {
      setBusyId(null);
    }
  };

  const confirmActiveChange = async () => {
    if (!deleting) return;
    setBusyId(deleting.restaurant._id);
    setActionError(null);
    try {
      const nextActive = deleting.reactivate;
      if (nextActive) await api.updateRestaurant(deleting.restaurant._id, { isActive: true });
      else await api.deleteRestaurant(deleting.restaurant._id);
      toast(
        nextActive
          ? `${deleting.restaurant.name} is visible to customers again.`
          : `${deleting.restaurant.name} was deactivated and hidden from customers.`,
        { tone: 'success', title: nextActive ? 'Restaurant reactivated' : 'Restaurant deactivated' },
      );
      setDeleting(null);
      reload();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Restaurants"
        description="Manage partner restaurants, availability and delivery settings."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
              Refresh
            </Button>
            <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
              Add restaurant
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by name or cuisine…"
            className="sm:w-80"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:ml-auto">
            {data ? `${data.total} restaurant${data.total === 1 ? '' : 's'}` : ''}
          </p>
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading restaurants…" />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={Store}
            title={debouncedSearch ? 'No restaurants match your search' : 'No restaurants yet'}
            description={
              debouncedSearch
                ? 'Try a different name or cuisine.'
                : 'Add your first restaurant to start building the catalog.'
            }
            action={
              !debouncedSearch ? (
                <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
                  Add restaurant
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Restaurant</Th>
                  <Th>Address</Th>
                  <Th align="right">Delivery</Th>
                  <Th>Rating</Th>
                  <Th align="center">Open</Th>
                  <Th>Status</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((restaurant) => (
                  <tr key={restaurant._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <Td>
                      <div className="flex items-center gap-3">
                        {restaurant.image ? (
                          <img
                            src={restaurant.image}
                            alt=""
                            className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                          />
                        ) : (
                          <Avatar name={restaurant.name} className="h-10 w-10 rounded-xl" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {restaurant.name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {restaurant.cuisines.length > 0 ? restaurant.cuisines.join(' · ') : 'No cuisines set'}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-56">
                      <p className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="line-clamp-2">{restaurant.address}</span>
                      </p>
                      {restaurant.phone && (
                        <p className="mt-0.5 pl-5 text-xs text-slate-500 dark:text-slate-400">{restaurant.phone}</p>
                      )}
                    </Td>
                    <Td align="right" className="whitespace-nowrap text-xs">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {formatMoney(restaurant.deliveryFee)} fee
                      </p>
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                        min {formatMoney(restaurant.minOrder)} · {restaurant.prepTimeMinutes} min
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                        {restaurant.rating.count > 0
                          ? `${restaurant.rating.average.toFixed(1)} (${restaurant.rating.count})`
                          : '—'}
                      </span>
                    </Td>
                    <Td align="center">
                      <Switch
                        checked={restaurant.isOpen}
                        onChange={(next) => void toggleOpen(restaurant, next)}
                        disabled={busyId === restaurant._id || !restaurant.isActive}
                        label={`${restaurant.isOpen ? 'Close' : 'Open'} ${restaurant.name}`}
                      />
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={restaurant.isActive ? 'green' : 'slate'} dot>
                          {restaurant.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                        {!restaurant.isOpen && restaurant.isActive && <span className="text-[11px] text-amber-600 dark:text-amber-400">Closed now</span>}
                      </div>
                    </Td>
                    <Td align="right">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/foods?restaurant=${restaurant._id}`}
                          title="View menu items"
                          aria-label={`View menu items of ${restaurant.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditing(restaurant)}>
                          Edit
                        </Button>
                        {restaurant.isActive ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            onClick={() => {
                              setActionError(null);
                              setDeleting({ restaurant, reactivate: false });
                            }}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Power}
                            onClick={() => {
                              setActionError(null);
                              setDeleting({ restaurant, reactivate: true });
                            }}
                          >
                            Reactivate
                          </Button>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <Pagination page={data?.page ?? page} limit={PAGE_SIZE} total={data?.total ?? 0} onPage={setPage} />
          </>
        )}
      </Card>

      <RestaurantFormModal
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={(message) => {
          toast(message, { tone: 'success', title: editing === 'new' ? 'Restaurant added' : 'Restaurant updated' });
          setEditing(null);
          reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting?.reactivate ? `Reactivate ${deleting?.restaurant.name}?` : `Deactivate ${deleting?.restaurant.name}?`}
        description={
          deleting?.reactivate
            ? 'The restaurant becomes visible to customers and can receive orders again.'
            : 'Customers will no longer see this restaurant or its menu. Existing orders are not affected, and you can reactivate it later.'
        }
        confirmLabel={deleting?.reactivate ? 'Reactivate' : 'Deactivate restaurant'}
        tone={deleting?.reactivate ? 'primary' : 'danger'}
        loading={busyId !== null && busyId === deleting?.restaurant._id}
        onClose={() => {
          if (busyId === null) setDeleting(null);
        }}
        onConfirm={() => void confirmActiveChange()}
      >
        {actionError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {actionError}
          </p>
        )}
        {deleting && !actionError && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Added {formatDateShort(deleting.restaurant.createdAt)}
            {deleting.restaurant.updatedAt ? ` · Last updated ${formatDateShort(deleting.restaurant.updatedAt)}` : ''}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

function RestaurantFormModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: Restaurant | 'new' | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<RestaurantForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editing === 'new') {
      setForm(EMPTY_FORM);
    } else if (editing) {
      setForm(formFromRestaurant(editing));
    }
    setErrors({});
    setSubmitError(null);
  }, [editing]);

  const update = <K extends keyof RestaurantForm>(key: K, value: RestaurantForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).some((key) => nextErrors[key as keyof RestaurantForm])) return;
    setSaving(true);
    setSubmitError(null);
    try {
      const payload = toPayload(form);
      if (editing === 'new') {
        await api.createRestaurant(payload);
        onSaved('The restaurant is now part of the catalog.');
      } else if (editing) {
        await api.updateRestaurant(editing._id, payload);
        onSaved('Restaurant details were saved.');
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
      title={editing === 'new' ? 'Add restaurant' : 'Edit restaurant'}
      description={
        editing === 'new'
          ? 'Create a new partner restaurant. Coordinates are used to calculate delivery distance.'
          : 'Update the restaurant profile, delivery pricing and availability.'
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="restaurant-form" loading={saving}>
            {editing === 'new' ? 'Create restaurant' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form id="restaurant-form" onSubmit={onSubmit} className="space-y-5" noValidate>
        {submitError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {submitError}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="restaurant-name" required error={errors.name} className="sm:col-span-2">
            <Input
              id="restaurant-name"
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              maxLength={120}
              placeholder="e.g. Abyssinia Kitchen"
              required
            />
          </Field>

          <Field
            label="Cuisines"
            htmlFor="restaurant-cuisines"
            hint="Comma separated, up to 10 (e.g. Ethiopian, Italian)."
            error={errors.cuisines}
            className="sm:col-span-2"
          >
            <Input
              id="restaurant-cuisines"
              value={form.cuisines}
              onChange={(event) => update('cuisines', event.target.value)}
              placeholder="Ethiopian, Fast food"
            />
          </Field>

          <Field label="Description" htmlFor="restaurant-description" error={errors.description} className="sm:col-span-2">
            <Textarea
              id="restaurant-description"
              value={form.description}
              onChange={(event) => update('description', event.target.value)}
              maxLength={1000}
              placeholder="What makes this restaurant special?"
            />
          </Field>

          <Field label="Phone" htmlFor="restaurant-phone" hint="Optional contact number.">
            <Input
              id="restaurant-phone"
              value={form.phone}
              onChange={(event) => update('phone', event.target.value)}
              maxLength={20}
              placeholder="+251 11 123 4567"
            />
          </Field>

          <Field label="Image URL" htmlFor="restaurant-image" error={errors.image} hint="Optional cover photo (http/https).">
            <Input
              id="restaurant-image"
              value={form.image}
              onChange={(event) => update('image', event.target.value)}
              placeholder="https://…"
            />
          </Field>

          <Field label="Address" htmlFor="restaurant-address" required error={errors.address} className="sm:col-span-2">
            <Input
              id="restaurant-address"
              value={form.address}
              onChange={(event) => update('address', event.target.value)}
              maxLength={300}
              placeholder="Street, area, city"
              required
            />
          </Field>

          <Field label="Latitude" htmlFor="restaurant-lat" required error={errors.lat} hint="Decimal degrees, -90 to 90.">
            <Input
              id="restaurant-lat"
              type="number"
              step="any"
              inputMode="decimal"
              value={form.lat}
              onChange={(event) => update('lat', event.target.value)}
              placeholder="e.g. 9.0300"
              required
            />
          </Field>

          <Field label="Longitude" htmlFor="restaurant-lng" required error={errors.lng} hint="Decimal degrees, -180 to 180.">
            <Input
              id="restaurant-lng"
              type="number"
              step="any"
              inputMode="decimal"
              value={form.lng}
              onChange={(event) => update('lng', event.target.value)}
              placeholder="e.g. 38.7400"
              required
            />
          </Field>

          <Field label="Delivery fee" htmlFor="restaurant-fee" required error={errors.deliveryFee}>
            <Input
              id="restaurant-fee"
              type="number"
              min="0"
              max="1000"
              step="0.01"
              inputMode="decimal"
              value={form.deliveryFee}
              onChange={(event) => update('deliveryFee', event.target.value)}
              required
            />
          </Field>

          <Field label="Minimum order" htmlFor="restaurant-min" required error={errors.minOrder}>
            <Input
              id="restaurant-min"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.minOrder}
              onChange={(event) => update('minOrder', event.target.value)}
              required
            />
          </Field>

          <Field label="Prep time (minutes)" htmlFor="restaurant-prep" required error={errors.prepTimeMinutes}>
            <Input
              id="restaurant-prep"
              type="number"
              min="0"
              max="240"
              step="1"
              inputMode="numeric"
              value={form.prepTimeMinutes}
              onChange={(event) => update('prepTimeMinutes', event.target.value)}
              required
            />
          </Field>
        </div>

        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40 sm:grid-cols-2">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              <span className="block font-medium text-slate-800 dark:text-slate-200">Accepting orders</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Customers can order when open.</span>
            </span>
            <Switch checked={form.isOpen} onChange={(next) => update('isOpen', next)} label="Accepting orders" />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              <span className="block font-medium text-slate-800 dark:text-slate-200">Listed on the app</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Hidden restaurants can't be ordered from.</span>
            </span>
            <Switch checked={form.isActive} onChange={(next) => update('isActive', next)} label="Listed on the app" />
          </label>
        </div>
      </form>
    </Modal>
  );
}
