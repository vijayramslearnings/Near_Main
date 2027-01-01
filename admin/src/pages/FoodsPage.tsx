import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FilterX,
  Leaf,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAsyncData, useDebouncedValue } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { formatMoney, refId, refName } from '../lib/format';
import type { Food, FoodInput } from '../lib/types';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBlock,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Switch,
  TableWrap,
  Td,
  Textarea,
  Th,
} from '../components/ui';

const PAGE_SIZE = 12;

interface ChoiceDraft {
  name: string;
  price: string;
}

interface OptionDraft {
  name: string;
  required: boolean;
  multiple: boolean;
  choices: ChoiceDraft[];
}

interface FoodForm {
  restaurant: string;
  category: string;
  name: string;
  description: string;
  price: string;
  image: string;
  isVeg: boolean;
  isAvailable: boolean;
  options: OptionDraft[];
}

const EMPTY_FORM: FoodForm = {
  restaurant: '',
  category: '',
  name: '',
  description: '',
  price: '',
  image: '',
  isVeg: false,
  isAvailable: true,
  options: [],
};

type FormErrors = Partial<Record<'restaurant' | 'category' | 'name' | 'description' | 'price' | 'image', string>>;

function foodToForm(food: Food): FoodForm {
  return {
    restaurant: refId(food.restaurant),
    category: refId(food.category),
    name: food.name,
    description: food.description ?? '',
    price: String(food.price),
    image: food.image ?? '',
    isVeg: food.isVeg,
    isAvailable: food.isAvailable,
    options: (food.options ?? []).map((option) => ({
      name: option.name,
      required: option.required,
      multiple: option.multiple,
      choices: option.choices.map((choice) => ({ name: choice.name, price: String(choice.price) })),
    })),
  };
}

function validate(form: FoodForm): { errors: FormErrors; optionsError: string | null } {
  const errors: FormErrors = {};
  if (!/^[a-f0-9]{24}$/i.test(form.restaurant)) errors.restaurant = 'Choose a restaurant.';
  if (!/^[a-f0-9]{24}$/i.test(form.category)) errors.category = 'Choose a category.';
  if (form.name.trim().length < 2) errors.name = 'Name must be at least 2 characters.';
  if (form.name.trim().length > 120) errors.name = 'Name must be at most 120 characters.';
  if (form.description.trim().length > 1000) errors.description = 'Description must be at most 1000 characters.';
  const price = Number(form.price);
  if (form.price.trim() === '' || Number.isNaN(price) || price < 0 || price > 100000) {
    errors.price = 'Enter a price between 0 and 100000.';
  }
  if (form.image.trim() && !/^https?:\/\//i.test(form.image.trim())) {
    errors.image = 'Image must be a full http(s) URL, or left empty.';
  }

  let optionsError: string | null = null;
  if (form.options.length > 10) optionsError = 'A food item can have at most 10 option groups.';
  for (let index = 0; index < form.options.length && !optionsError; index += 1) {
    const option = form.options[index];
    const label = `Option group ${index + 1}`;
    if (option.name.trim().length === 0) optionsError = `${label}: give the group a name (e.g. “Size”).`;
    else if (option.name.trim().length > 60) optionsError = `${label}: name must be 60 characters or fewer.`;
    else if (option.choices.length === 0) optionsError = `${label}: add at least one choice.`;
    else if (option.choices.length > 30) optionsError = `${label}: at most 30 choices are allowed.`;
    else {
      for (let choiceIndex = 0; choiceIndex < option.choices.length; choiceIndex += 1) {
        const choice = option.choices[choiceIndex];
        if (choice.name.trim().length === 0) {
          optionsError = `${label}: choice ${choiceIndex + 1} needs a name.`;
          break;
        }
        if (choice.name.trim().length > 60) {
          optionsError = `${label}: choice ${choiceIndex + 1} name must be 60 characters or fewer.`;
          break;
        }
        const choicePrice = Number(choice.price);
        if (choice.price.trim() === '' || Number.isNaN(choicePrice) || choicePrice < 0 || choicePrice > 10000) {
          optionsError = `${label}: choice ${choiceIndex + 1} needs a price between 0 and 10000.`;
          break;
        }
      }
    }
  }

  return { errors, optionsError };
}

function toPayload(form: FoodForm): FoodInput {
  return {
    restaurant: form.restaurant,
    category: form.category,
    name: form.name.trim(),
    description: form.description.trim(),
    image: form.image.trim(),
    price: Number(form.price),
    isVeg: form.isVeg,
    isAvailable: form.isAvailable,
    options: form.options.map((option) => ({
      name: option.name.trim(),
      required: option.required,
      multiple: option.multiple,
      choices: option.choices.map((choice) => ({
        name: choice.name.trim(),
        price: Number(choice.price),
      })),
    })),
  };
}

export function FoodsPage() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 350);
  const [restaurant, setRestaurant] = useState(() => searchParams.get('restaurant') ?? '');
  const [category, setCategory] = useState('');
  const [veg, setVeg] = useState('');

  const restaurantsQuery = useAsyncData(() => api.adminRestaurants({ page: 1, limit: 50 }), 'food-restaurants');
  const categoriesQuery = useAsyncData(() => api.categories(true), 'food-categories');
  const restaurants = useMemo(() => restaurantsQuery.data?.items ?? [], [restaurantsQuery.data]);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const restaurantNames = useMemo(
    () => new Map(restaurants.map((item) => [item._id, item.name])),
    [restaurants],
  );
  const categoryNames = useMemo(
    () => new Map(categories.map((item) => [item._id, item.name])),
    [categories],
  );

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, restaurant, category, veg]);

  const key = JSON.stringify({ page, search: debouncedSearch, restaurant, category, veg });
  const { data, error, loading, reload } = useAsyncData(
    () =>
      api.foods({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch || undefined,
        restaurant: restaurant || undefined,
        category: category || undefined,
        veg: veg || undefined,
      }),
    key,
  );

  const [editing, setEditing] = useState<Food | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Food | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtersActive = Boolean(restaurant || category || veg || search.trim());
  const clearFilters = () => {
    setRestaurant('');
    setCategory('');
    setVeg('');
    setSearch('');
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    setDeleteError(null);
    try {
      await api.deleteFood(deleting._id);
      toast(`${deleting.name} was removed from the menu.`, { tone: 'success', title: 'Food deleted' });
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Foods"
        description="Manage menu items, prices and options across restaurants."
        actions={
          <>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={reload} disabled={loading}>
              Refresh
            </Button>
            <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
              Add food
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search foods…"
              className="lg:w-64"
            />
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <Select
                value={restaurant}
                onChange={(event) => setRestaurant(event.target.value)}
                aria-label="Filter by restaurant"
                className="w-auto min-w-40 flex-1 sm:flex-none"
              >
                <option value="">All restaurants</option>
                {restaurants.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                    {item.isActive ? '' : ' (inactive)'}
                  </option>
                ))}
              </Select>
              <Select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                aria-label="Filter by category"
                className="w-auto min-w-36 flex-1 sm:flex-none"
              >
                <option value="">All categories</option>
                {categories.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                  </option>
                ))}
              </Select>
              <Select
                value={veg}
                onChange={(event) => setVeg(event.target.value)}
                aria-label="Filter by vegetarian"
                className="w-auto min-w-36 flex-1 sm:flex-none"
              >
                <option value="">Veg &amp; non-veg</option>
                <option value="true">Vegetarian</option>
                <option value="false">Non-vegetarian</option>
              </Select>
              {filtersActive && (
                <Button variant="ghost" size="sm" icon={FilterX} onClick={clearFilters}>
                  Clear
                </Button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 lg:ml-auto">
              {data ? `${data.total} item${data.total === 1 ? '' : 's'}` : ''}
            </p>
          </div>
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock label="Loading foods…" />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={UtensilsCrossed}
            title={filtersActive ? 'No foods match these filters' : 'No foods yet'}
            description={
              filtersActive
                ? 'Try clearing the filters or widening your search.'
                : 'Add dishes to a restaurant menu so customers can order them.'
            }
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" icon={FilterX} onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button size="sm" icon={Plus} onClick={() => setEditing('new')}>
                  Add food
                </Button>
              )
            }
          />
        ) : (
          <>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Food</Th>
                  <Th>Restaurant</Th>
                  <Th>Category</Th>
                  <Th align="right">Price</Th>
                  <Th>Available</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((food) => {
                  const restaurantName = restaurantNames.get(refId(food.restaurant)) ?? refName(food.restaurant, 'Unknown restaurant');
                  const categoryName = categoryNames.get(refId(food.category)) ?? refName(food.category, '—');
                  return (
                    <tr key={food._id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <Td>
                        <div className="flex items-center gap-3">
                          {food.image ? (
                            <img
                              src={food.image}
                              alt=""
                              className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                            />
                          ) : (
                            <Avatar name={food.name} className="h-10 w-10 rounded-xl" />
                          )}
                          <div className="min-w-0 max-w-72">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                {food.name}
                              </p>
                              {food.isVeg && (
                                <Leaf
                                  className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                                  aria-label="Vegetarian"
                                />
                              )}
                            </div>
                            {food.description && (
                              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{food.description}</p>
                            )}
                          </div>
                        </div>
                      </Td>
                      <Td className="whitespace-nowrap text-xs">{restaurantName}</Td>
                      <Td className="whitespace-nowrap text-xs">
                        <Badge tone="slate">{categoryName}</Badge>
                      </Td>
                      <Td align="right" className="font-medium tabular-nums">
                        {formatMoney(food.price)}
                      </Td>
                      <Td>
                        <Badge tone={food.isAvailable ? 'green' : 'amber'} dot>
                          {food.isAvailable ? 'Available' : 'Hidden'}
                        </Badge>
                      </Td>
                      <Td align="right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditing(food)}>
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleting(food);
                            }}
                          >
                            Delete
                          </Button>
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

      <FoodFormModal
        editing={editing}
        restaurants={restaurants}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaved={(message) => {
          toast(message, { tone: 'success', title: editing === 'new' ? 'Food added' : 'Food updated' });
          setEditing(null);
          reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.name ?? 'food'}?`}
        description="This permanently removes the item from the menu. Orders that already contain it keep their history."
        confirmLabel="Delete food"
        loading={deletingBusy}
        onClose={() => {
          if (!deletingBusy) setDeleting(null);
        }}
        onConfirm={() => void confirmDelete()}
      >
        {deleteError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {deleteError}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

function FoodFormModal({
  editing,
  restaurants,
  categories,
  onClose,
  onSaved,
}: {
  editing: Food | 'new' | null;
  restaurants: { _id: string; name: string; isActive: boolean }[];
  categories: { _id: string; name: string; isActive: boolean }[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<FoodForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editing === 'new') {
      setForm(EMPTY_FORM);
    } else if (editing) {
      setForm(foodToForm(editing));
    }
    setErrors({});
    setOptionsError(null);
    setSubmitError(null);
  }, [editing]);

  const update = <K extends keyof FoodForm>(key: K, value: FoodForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (key !== 'options') {
      setErrors((current) => ({ ...current, [key]: undefined }));
    }
  };

  const addOption = () => {
    if (form.options.length >= 10) return;
    update('options', [
      ...form.options,
      { name: '', required: false, multiple: false, choices: [{ name: '', price: '0' }] },
    ]);
    setOptionsError(null);
  };

  const removeOption = (optionIndex: number) => {
    update(
      'options',
      form.options.filter((_, index) => index !== optionIndex),
    );
  };

  const patchOption = (optionIndex: number, patch: Partial<OptionDraft>) => {
    update(
      'options',
      form.options.map((option, index) => (index === optionIndex ? { ...option, ...patch } : option)),
    );
  };

  const addChoice = (optionIndex: number) => {
    const option = form.options[optionIndex];
    if (!option || option.choices.length >= 30) return;
    patchOption(optionIndex, { choices: [...option.choices, { name: '', price: '0' }] });
  };

  const removeChoice = (optionIndex: number, choiceIndex: number) => {
    const option = form.options[optionIndex];
    if (!option) return;
    patchOption(optionIndex, { choices: option.choices.filter((_, index) => index !== choiceIndex) });
  };

  const patchChoice = (optionIndex: number, choiceIndex: number, patch: Partial<ChoiceDraft>) => {
    const option = form.options[optionIndex];
    if (!option) return;
    patchOption(optionIndex, {
      choices: option.choices.map((choice, index) => (index === choiceIndex ? { ...choice, ...patch } : choice)),
    });
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const result = validate(form);
    setErrors(result.errors);
    setOptionsError(result.optionsError);
    if (Object.keys(result.errors).some((key) => result.errors[key as keyof FormErrors]) || result.optionsError) return;

    setSaving(true);
    setSubmitError(null);
    try {
      const payload = toPayload(form);
      if (editing === 'new') {
        await api.createFood(payload);
        onSaved('The item is now on the menu.');
      } else if (editing) {
        await api.updateFood(editing._id, payload);
        onSaved('Food details were saved.');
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
      title={editing === 'new' ? 'Add food' : 'Edit food'}
      description="Menu items belong to one restaurant and one category. Options add sizes, extras and add-ons."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="food-form" loading={saving}>
            {editing === 'new' ? 'Create food' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form id="food-form" onSubmit={onSubmit} className="space-y-5" noValidate>
        {submitError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {submitError}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Restaurant" htmlFor="food-restaurant" required error={errors.restaurant}>
            <Select
              id="food-restaurant"
              value={form.restaurant}
              onChange={(event) => update('restaurant', event.target.value)}
            >
              <option value="">Choose a restaurant…</option>
              {restaurants.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                  {item.isActive ? '' : ' (inactive)'}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category" htmlFor="food-category" required error={errors.category}>
            <Select
              id="food-category"
              value={form.category}
              onChange={(event) => update('category', event.target.value)}
            >
              <option value="">Choose a category…</option>
              {categories.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                  {item.isActive ? '' : ' (inactive)'}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Name" htmlFor="food-name" required error={errors.name} className="sm:col-span-2">
            <Input
              id="food-name"
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              maxLength={120}
              placeholder="e.g. Doro Wat"
              required
            />
          </Field>

          <Field label="Description" htmlFor="food-description" error={errors.description} className="sm:col-span-2">
            <Textarea
              id="food-description"
              value={form.description}
              onChange={(event) => update('description', event.target.value)}
              maxLength={1000}
              placeholder="Ingredients, portion size, what makes it tasty…"
            />
          </Field>

          <Field label="Price" htmlFor="food-price" required error={errors.price}>
            <Input
              id="food-price"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.price}
              onChange={(event) => update('price', event.target.value)}
              placeholder="0.00"
              required
            />
          </Field>

          <Field label="Image URL" htmlFor="food-image" error={errors.image} hint="Optional (http/https).">
            <Input
              id="food-image"
              value={form.image}
              onChange={(event) => update('image', event.target.value)}
              placeholder="https://…"
            />
          </Field>
        </div>

        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40 sm:grid-cols-2">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              <span className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                <Leaf className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                Vegetarian
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Shown with a veg badge in the apps.</span>
            </span>
            <Switch checked={form.isVeg} onChange={(next) => update('isVeg', next)} label="Vegetarian" />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>
              <span className="block font-medium text-slate-800 dark:text-slate-200">Available</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Turn off to hide it from customers.</span>
            </span>
            <Switch checked={form.isAvailable} onChange={(next) => update('isAvailable', next)} label="Available" />
          </label>
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Options</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Optional groups such as Size or Extras. Prices are added on top of the base price.
              </p>
            </div>
            <Button variant="outline" size="sm" icon={Plus} onClick={addOption} disabled={form.options.length >= 10}>
              Add group
            </Button>
          </div>

          {optionsError && (
            <p role="alert" className="mb-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {optionsError}
            </p>
          )}

          {form.options.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No option groups. Customers will order this item as-is.
            </p>
          ) : (
            <ul className="space-y-3">
              {form.options.map((option, optionIndex) => (
                <li
                  key={optionIndex}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label={`Group ${optionIndex + 1} name`} className="min-w-40 flex-1">
                      <Input
                        value={option.name}
                        onChange={(event) => patchOption(optionIndex, { name: event.target.value })}
                        maxLength={60}
                        placeholder="e.g. Size"
                        aria-label={`Option group ${optionIndex + 1} name`}
                      />
                    </Field>
                    <div className="flex items-center gap-4 pb-2">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                          checked={option.required}
                          onChange={(event) => patchOption(optionIndex, { required: event.target.checked })}
                        />
                        Required
                      </label>
                      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                          checked={option.multiple}
                          onChange={(event) => patchOption(optionIndex, { multiple: event.target.checked })}
                        />
                        Multiple
                      </label>
                      <IconButton
                        label={`Remove option group ${optionIndex + 1}`}
                        icon={X}
                        onClick={() => removeOption(optionIndex)}
                        className="text-rose-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10"
                      />
                    </div>
                  </div>

                  <ul className="mt-2.5 space-y-2">
                    {option.choices.map((choice, choiceIndex) => (
                      <li key={choiceIndex} className="flex items-center gap-2">
                        <Input
                          value={choice.name}
                          onChange={(event) => patchChoice(optionIndex, choiceIndex, { name: event.target.value })}
                          maxLength={60}
                          placeholder="Choice name (e.g. Large)"
                          aria-label={`Option group ${optionIndex + 1} choice ${choiceIndex + 1} name`}
                          className="flex-1"
                        />
                        <Input
                          type="number"
                          min="0"
                          max="10000"
                          step="0.01"
                          value={choice.price}
                          onChange={(event) => patchChoice(optionIndex, choiceIndex, { price: event.target.value })}
                          placeholder="0.00"
                          aria-label={`Option group ${optionIndex + 1} choice ${choiceIndex + 1} extra price`}
                          className="w-24"
                        />
                        <IconButton
                          label={`Remove choice ${choiceIndex + 1}`}
                          icon={X}
                          size="sm"
                          onClick={() => removeChoice(optionIndex, choiceIndex)}
                          disabled={option.choices.length <= 1}
                        />
                      </li>
                    ))}
                  </ul>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Plus}
                    className="mt-2"
                    onClick={() => addChoice(optionIndex)}
                    disabled={option.choices.length >= 30}
                  >
                    Add choice
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </form>
    </Modal>
  );
}
