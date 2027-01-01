import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Pencil, Plus, Power, RefreshCw, Tags, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAsyncData } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { formatDateShort } from '../lib/format';
import type { Category, CategoryInput } from '../lib/types';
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
  Switch,
  TableWrap,
  Td,
  Th,
} from '../components/ui';

export function CategoriesPage() {
  const { toast } = useToast();
  const [showInactive, setShowInactive] = useState(true);
  const { data, error, loading, reload } = useAsyncData(
    () => api.categories(showInactive),
    `categories-${showInactive}`,
  );
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deactivating, setDeactivating] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const categories = data ?? [];
  const activeCount = categories.filter((category) => category.isActive).length;

  const reactivate = async (category: Category) => {
    setBusy(true);
    try {
      await api.updateCategory(category._id, { isActive: true });
      toast(`${category.name} is active again.`, { tone: 'success' });
      reload();
    } catch (err) {
      toast(errorMessage(err), { tone: 'error', title: 'Could not reactivate category' });
    } finally {
      setBusy(false);
    }
  };

  const confirmDeactivate = async () => {
    if (!deactivating) return;
    setBusy(true);
    setActionError(null);
    try {
      await api.deleteCategory(deactivating._id);
      toast(`${deactivating.name} was deactivated.`, { tone: 'success', title: 'Category deactivated' });
      setDeactivating(null);
      reload();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Organise the catalog into food categories."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
              Refresh
            </Button>
            <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
              Add category
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data ? `${activeCount} active · ${categories.length} total` : 'Loading…'}
          </p>
          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Show inactive
            <Switch checked={showInactive} onChange={setShowInactive} label="Show inactive categories" />
          </label>
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading categories…" />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={Tags}
            title={showInactive ? 'No categories yet' : 'No active categories'}
            description="Categories group foods so customers can browse the menu more easily."
            action={
              <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
                Add category
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>Category</Th>
                <Th>Status</Th>
                <Th>Last updated</Th>
                <Th align="right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <Td>
                    <div className="flex items-center gap-3">
                      {category.image ? (
                        <img
                          src={category.image}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                        />
                      ) : (
                        <Avatar name={category.name} className="h-9 w-9 rounded-xl" />
                      )}
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{category.name}</span>
                    </div>
                  </Td>
                  <Td>
                    <Badge tone={category.isActive ? 'green' : 'slate'} dot>
                      {category.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                    {formatDateShort(category.updatedAt ?? category.createdAt)}
                  </Td>
                  <Td align="right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditing(category)}>
                        Edit
                      </Button>
                      {category.isActive ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                          onClick={() => {
                            setActionError(null);
                            setDeactivating(category);
                          }}
                        >
                          Deactivate
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Power}
                          disabled={busy}
                          onClick={() => void reactivate(category)}
                        >
                          Activate
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <CategoryFormModal
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={(message) => {
          toast(message, { tone: 'success', title: editing === 'new' ? 'Category added' : 'Category updated' });
          setEditing(null);
          reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(deactivating)}
        title={`Deactivate ${deactivating?.name ?? 'category'}?`}
        description="Customers will no longer see this category while browsing. Existing foods keep their category and you can reactivate it at any time."
        confirmLabel="Deactivate category"
        loading={busy}
        onClose={() => {
          if (!busy) setDeactivating(null);
        }}
        onConfirm={() => void confirmDeactivate()}
      >
        {actionError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {actionError}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

function CategoryFormModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: Category | 'new' | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState('');
  const [image, setImage] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<{ name?: string; image?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editing === 'new') {
      setName('');
      setImage('');
      setIsActive(true);
    } else if (editing) {
      setName(editing.name);
      setImage(editing.image ?? '');
      setIsActive(editing.isActive);
    }
    setErrors({});
    setSubmitError(null);
  }, [editing]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: { name?: string; image?: string } = {};
    const trimmedName = name.trim();
    if (trimmedName.length < 2) nextErrors.name = 'Name must be at least 2 characters.';
    if (trimmedName.length > 60) nextErrors.name = 'Name must be at most 60 characters.';
    const trimmedImage = image.trim();
    if (trimmedImage && !/^https?:\/\//i.test(trimmedImage)) {
      nextErrors.image = 'Image must be a full http(s) URL, or left empty.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    setSubmitError(null);
    const payload: CategoryInput = { name: trimmedName, image: trimmedImage, isActive };
    try {
      if (editing === 'new') {
        await api.createCategory(payload);
        onSaved('The category is ready to be used for foods.');
      } else if (editing) {
        await api.updateCategory(editing._id, payload);
        onSaved('Category details were saved.');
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
      title={editing === 'new' ? 'Add category' : 'Edit category'}
      description="Categories group foods across all restaurants."
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" loading={saving}>
            {editing === 'new' ? 'Create category' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {submitError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {submitError}
          </p>
        )}
        <Field label="Name" htmlFor="category-name" required error={errors.name}>
          <Input
            id="category-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
            maxLength={60}
            placeholder="e.g. Burgers"
            autoFocus
          />
        </Field>
        <Field label="Image URL" htmlFor="category-image" error={errors.image} hint="Optional illustration shown in the apps.">
          <Input
            id="category-image"
            value={image}
            onChange={(event) => {
              setImage(event.target.value);
              setErrors((current) => ({ ...current, image: undefined }));
            }}
            placeholder="https://…"
          />
        </Field>
        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm dark:border-slate-800 dark:bg-slate-950/40">
          <span>
            <span className="block font-medium text-slate-800 dark:text-slate-200">Active</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">Visible to customers in the apps.</span>
          </span>
          <Switch checked={isActive} onChange={setIsActive} label="Active category" />
        </label>
      </form>
    </Modal>
  );
}
