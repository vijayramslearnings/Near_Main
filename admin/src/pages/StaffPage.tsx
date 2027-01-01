import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, RefreshCw, ShieldCheck, Store, UserCog, UserPlus } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAsyncData } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { formatDateShort } from '../lib/format';
import type { StaffInput, StaffUser } from '../lib/types';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBlock,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  TableWrap,
  Tabs,
  Td,
  Th,
} from '../components/ui';

type RoleTab = 'restaurant' | 'admin';

export function StaffPage() {
  const { toast } = useToast();
  const [role, setRole] = useState<RoleTab>('restaurant');
  const { data, error, loading, reload } = useAsyncData(() => api.staff(role), `staff-${role}`);
  const restaurantsQuery = useAsyncData(() => api.adminRestaurants({ page: 1, limit: 50 }), 'staff-restaurants');
  const restaurants = useMemo(() => restaurantsQuery.data?.items ?? [], [restaurantsQuery.data]);
  const restaurantNames = useMemo(
    () => new Map(restaurants.map((restaurant) => [restaurant._id, restaurant.name])),
    [restaurants],
  );

  const [creating, setCreating] = useState(false);

  return (
    <div>
      <PageHeader
        title="Staff"
        description="Accounts for restaurant owners and administrators."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
              Refresh
            </Button>
            <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
              Add staff account
            </Button>
          </>
        }
      />

      <div className="mb-4">
        <Tabs
          value={role}
          onChange={setRole}
          tabs={[
            { value: 'restaurant', label: 'Restaurant staff' },
            { value: 'admin', label: 'Administrators' },
          ]}
        />
      </div>

      <Card>
        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading staff…" />
        ) : (data?.length ?? 0) === 0 ? (
          <EmptyState
            icon={role === 'restaurant' ? Store : ShieldCheck}
            title={role === 'restaurant' ? 'No restaurant staff accounts' : 'No additional administrators'}
            description={
              role === 'restaurant'
                ? 'Create an account for a restaurant so they can manage incoming orders.'
                : 'Administrators have full access to this dashboard and the admin API.'
            }
            action={
              <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
                Add staff account
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Role</Th>
                {role === 'restaurant' && <Th>Restaurant</Th>}
                <Th>Status</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {data?.map((member) => (
                <StaffRow key={member._id} member={member} role={role} restaurantNames={restaurantNames} />
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <StaffFormModal
        open={creating}
        restaurants={restaurants}
        defaultRole={role}
        onClose={() => setCreating(false)}
        onCreated={(name, email, createdRole) => {
          toast(`${name} (${email}) can now sign in.`, { tone: 'success', title: 'Staff account created' });
          setCreating(false);
          // Switching tabs triggers a reload through the request key; otherwise reload explicitly.
          if (createdRole !== role) setRole(createdRole);
          else reload();
        }}
      />
    </div>
  );
}

function StaffRow({
  member,
  role,
  restaurantNames,
}: {
  member: StaffUser;
  role: RoleTab;
  restaurantNames: Map<string, string>;
}) {
  const restaurantLabel =
    member.restaurant === null || member.restaurant === undefined
      ? '—'
      : restaurantNames.get(String(member.restaurant)) ?? 'Assigned restaurant';
  return (
    <tr className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
      <Td>
        <div className="flex items-center gap-3">
          <Avatar name={member.name} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{member.name}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{member.email}</p>
          </div>
        </div>
      </Td>
      <Td>
        <Badge tone={member.role === 'admin' ? 'violet' : 'blue'}>{member.role === 'admin' ? 'Administrator' : 'Restaurant'}</Badge>
      </Td>
      {role === 'restaurant' && <Td className="text-sm">{restaurantLabel}</Td>}
      <Td>
        <Badge tone={member.isActive ? 'green' : 'red'} dot>
          {member.isActive ? 'Active' : 'Disabled'}
        </Badge>
      </Td>
      <Td className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{formatDateShort(member.createdAt)}</Td>
    </tr>
  );
}

interface StaffForm {
  name: string;
  email: string;
  password: string;
  role: RoleTab;
  restaurant: string;
}

function StaffFormModal({
  open,
  restaurants,
  defaultRole,
  onClose,
  onCreated,
}: {
  open: boolean;
  restaurants: { _id: string; name: string; isActive: boolean }[];
  defaultRole: RoleTab;
  onClose: () => void;
  onCreated: (name: string, email: string, role: RoleTab) => void;
}) {
  const [form, setForm] = useState<StaffForm>({
    name: '',
    email: '',
    password: '',
    role: defaultRole,
    restaurant: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof StaffForm, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ name: '', email: '', password: '', role: defaultRole, restaurant: '' });
      setErrors({});
      setSubmitError(null);
    }
  }, [open, defaultRole]);

  const update = <K extends keyof StaffForm>(key: K, value: StaffForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: Partial<Record<keyof StaffForm, string>> = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (form.password.length < 8) nextErrors.password = 'Password must be at least 8 characters.';
    if (form.role === 'restaurant' && !/^[a-f0-9]{24}$/i.test(form.restaurant)) {
      nextErrors.restaurant = 'Choose the restaurant this account belongs to.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    setSubmitError(null);
    const payload: StaffInput = {
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
      role: form.role,
      ...(form.role === 'restaurant' ? { restaurant: form.restaurant } : {}),
    };
    try {
      const created = await api.createStaff(payload);
      onCreated(created.name ?? payload.name, created.email ?? payload.email, payload.role);
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Add staff account"
      description="Staff sign in through this dashboard, not the customer or rider apps."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" icon={UserPlus} loading={saving}>
            Create account
          </Button>
        </>
      }
    >
      <form id="staff-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {submitError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {submitError}
          </p>
        )}

        <Field label="Full name" htmlFor="staff-name" required error={errors.name}>
          <Input
            id="staff-name"
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            maxLength={100}
            placeholder="e.g. Selam Bekele"
            autoFocus
          />
        </Field>

        <Field label="Email address" htmlFor="staff-email" required error={errors.email}>
          <Input
            id="staff-email"
            type="email"
            autoComplete="off"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            placeholder="name@restaurant.com"
          />
        </Field>

        <Field label="Temporary password" htmlFor="staff-password" required error={errors.password} hint="At least 8 characters. Share it securely; they can change it in Settings.">
          <Input
            id="staff-password"
            type="text"
            autoComplete="new-password"
            value={form.password}
            onChange={(event) => update('password', event.target.value)}
            placeholder="Minimum 8 characters"
          />
        </Field>

        <Field label="Role" htmlFor="staff-role" required>
          <Select
            id="staff-role"
            value={form.role}
            onChange={(event) => update('role', event.target.value as RoleTab)}
          >
            <option value="restaurant">Restaurant staff</option>
            <option value="admin">Administrator</option>
          </Select>
        </Field>

        {form.role === 'restaurant' && (
          <Field label="Restaurant" htmlFor="staff-restaurant" required error={errors.restaurant}>
            <Select
              id="staff-restaurant"
              value={form.restaurant}
              onChange={(event) => update('restaurant', event.target.value)}
            >
              <option value="">Choose a restaurant…</option>
              {restaurants.map((restaurant) => (
                <option key={restaurant._id} value={restaurant._id}>
                  {restaurant.name}
                  {restaurant.isActive ? '' : ' (inactive)'}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
          <UserCog className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {form.role === 'admin'
            ? 'Administrators can manage orders, riders, the catalog, coupons and other staff accounts.'
            : 'Restaurant staff only see and update orders that belong to their restaurant.'}
        </p>
      </form>
    </Modal>
  );
}
