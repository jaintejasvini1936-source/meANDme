import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { compressImageForStorage, compressImageForVision } from '../../lib/imageUtils';
import { extractProductFromPhotos } from '../../lib/skincareApi';
import {
  addProductPhoto,
  createSkincareProduct,
  deleteProductPhoto,
  deleteSkincareProduct,
  fetchProductPhotos,
  updateSkincareProduct,
} from '../../services/skincareService';
import {
  SKINCARE_CATEGORIES,
  SKINCARE_STATUSES,
  type SkincareCategory,
  type SkincareMimeType,
  type SkincarePhotoLabel,
  type SkincareProduct,
  type SkincareProductDraft,
  type SkincareProductPhoto,
  type SkincareProductStatus,
} from '../../types/skincare';

interface SkincareInventoryTabProps {
  uid: string;
  todayKey: string;
  products: SkincareProduct[];
  onError: (msg: string) => void;
}

interface PendingPhoto {
  id: string;
  label: SkincarePhotoLabel;
  mimeType: SkincareMimeType;
  storageDataUrl: string;
  visionBase64: string;
  previewUrl: string;
}

const EMPTY_DRAFT: SkincareProductDraft = {
  name: '',
  brand: '',
  category: 'Cleanser',
  productType: '',
  ingredients: '',
  description: '',
  usageInstructions: '',
  purchaseDate: '',
  openingDate: '',
  expiryDate: '',
  notes: '',
  status: 'Currently using',
};

export function SkincareInventoryTab({
  uid,
  todayKey,
  products,
  onError,
}: SkincareInventoryTabProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [entryMode, setEntryMode] = useState<'manual' | 'photo'>('manual');
  const [editingProduct, setEditingProduct] = useState<SkincareProduct | null>(null);
  const [draft, setDraft] = useState<SkincareProductDraft>(EMPTY_DRAFT);

  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [extractWarnings, setExtractWarnings] = useState<string[]>([]);
  const [reviewNotice, setReviewNotice] = useState(false);
  const [saving, setSaving] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loadedPhotos, setLoadedPhotos] = useState<Record<string, SkincareProductPhoto[]>>({});
  const [loadingPhotosFor, setLoadingPhotosFor] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.ingredients.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter, statusFilter]);

  const openNewForm = (mode: 'manual' | 'photo') => {
    setEditingProduct(null);
    setDraft({ ...EMPTY_DRAFT, openingDate: todayKey });
    setPendingPhotos([]);
    setExtractWarnings([]);
    setReviewNotice(false);
    setEntryMode(mode);
    setFormOpen(true);
  };

  const openEditForm = (p: SkincareProduct) => {
    setEditingProduct(p);
    setDraft({
      name: p.name,
      brand: p.brand,
      category: p.category,
      productType: p.productType,
      ingredients: p.ingredients,
      description: p.description,
      usageInstructions: p.usageInstructions,
      purchaseDate: p.purchaseDate,
      openingDate: p.openingDate,
      expiryDate: p.expiryDate,
      notes: p.notes,
      status: p.status,
    });
    setPendingPhotos([]);
    setExtractWarnings([]);
    setReviewNotice(false);
    setEntryMode('manual');
    setFormOpen(true);
  };

  const handlePendingPhotoSelect = async (
    e: ChangeEvent<HTMLInputElement>,
    label: SkincarePhotoLabel
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (pendingPhotos.length >= 4) {
      onError('You can attach up to 4 label photos per extraction.');
      return;
    }
    try {
      const [storageImg, visionImg] = await Promise.all([
        compressImageForStorage(file, 1024),
        compressImageForVision(file),
      ]);
      setPendingPhotos((prev) => [
        ...prev,
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          label,
          mimeType: storageImg.mimeType,
          storageDataUrl: storageImg.dataUrl,
          visionBase64: visionImg.base64Body,
          previewUrl: storageImg.dataUrl,
        },
      ]);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to prepare image.');
    }
  };

  const handleExtractFromPhotos = async () => {
    if (pendingPhotos.length === 0) {
      onError('Upload at least one front-label or ingredient-label photograph first.');
      return;
    }
    setExtracting(true);
    setExtractWarnings([]);
    try {
      const res = await extractProductFromPhotos(
        pendingPhotos.map((p) => ({
          mimeType: p.mimeType,
          dataBase64: p.visionBase64,
          label: p.label,
        }))
      );
      setDraft((prev) => ({
        ...prev,
        name: res.name || prev.name,
        brand: res.brand || prev.brand,
        category: res.category || prev.category,
        productType: res.productType || prev.productType,
        ingredients: res.ingredients || prev.ingredients,
        description: res.description || prev.description,
        usageInstructions: res.usageInstructions || prev.usageInstructions,
      }));
      setExtractWarnings(res.warnings || []);
      setReviewNotice(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not extract details from photos.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) {
      onError('Please enter a product name.');
      return;
    }
    setSaving(true);
    try {
      if (editingProduct) {
        await updateSkincareProduct(uid, editingProduct.id, draft, editingProduct.photoCount);
      } else {
        await createSkincareProduct(
          uid,
          draft,
          pendingPhotos.map((p) => ({
            label: p.label,
            mimeType: p.mimeType,
            dataUrl: p.storageDataUrl,
            caption: `${p.label} label`,
          }))
        );
      }
      setFormOpen(false);
      setEditingProduct(null);
      setPendingPhotos([]);
      setReviewNotice(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleExpand = async (p: SkincareProduct) => {
    if (expandedId === p.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(p.id);
    if (p.photoCount > 0 && !loadedPhotos[p.id]) {
      setLoadingPhotosFor(p.id);
      try {
        const photos = await fetchProductPhotos(uid, p.id);
        setLoadedPhotos((prev) => ({ ...prev, [p.id]: photos }));
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Could not load product photographs.');
      } finally {
        setLoadingPhotosFor(null);
      }
    }
  };

  const handleAddPhotoToExisting = async (
    product: SkincareProduct,
    e: ChangeEvent<HTMLInputElement>,
    label: SkincarePhotoLabel
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageForStorage(file, 1024);
      const id = await addProductPhoto(uid, product, {
        label,
        mimeType: compressed.mimeType,
        dataUrl: compressed.dataUrl,
        caption: `${label} label`,
      });
      const updated = await fetchProductPhotos(uid, product.id);
      setLoadedPhotos((prev) => ({ ...prev, [product.id]: updated }));
      void id;
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not attach photograph.');
    }
  };

  const handleRemoveExistingPhoto = async (
    product: SkincareProduct,
    photoId: string
  ) => {
    try {
      await deleteProductPhoto(uid, product.id, photoId, product.photoCount);
      setLoadedPhotos((prev) => ({
        ...prev,
        [product.id]: (prev[product.id] ?? []).filter((ph) => ph.id !== photoId),
      }));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete photograph.');
    }
  };

  const handleDeleteProduct = async (product: SkincareProduct) => {
    try {
      await deleteSkincareProduct(uid, product.id);
      if (expandedId === product.id) setExpandedId(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete product.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header actions & filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-xl font-medium text-[var(--ink-primary)]">
            Product inventory
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Catalog only the skincare and haircare products you already own.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openNewForm('photo')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-paper-subtle)] transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
            Add from photos
          </button>
          <button
            type="button"
            onClick={() => openNewForm('manual')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add product
          </button>
        </div>
      </div>

      {/* Add / Edit modal sheet */}
      {formOpen && (
        <section className="notebook-card rounded-xl p-5 space-y-4 border-l-4 border-l-[var(--accent-coffee)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-serif-display text-lg font-medium text-[var(--ink-primary)]">
                {editingProduct
                  ? `Edit ${editingProduct.name}`
                  : entryMode === 'photo'
                  ? 'Add product from label photographs'
                  : 'Add owned product manually'}
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Review every detail carefully before saving. Missing ingredients are never invented.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Photo Entry panel for new products */}
          {!editingProduct && (
            <div className="p-4 rounded-lg bg-[var(--bg-paper-subtle)]/60 border border-[var(--border-subtle)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--ink-primary)]">
                  Product label photos (stored privately with your record)
                </p>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs text-[var(--ink-primary)] cursor-pointer hover:bg-[var(--bg-paper)]">
                    <Camera className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
                    Front label
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => void handlePendingPhotoSelect(e, 'front')}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs text-[var(--ink-primary)] cursor-pointer hover:bg-[var(--bg-paper)]">
                    <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-coffee)]" />
                    Ingredient label
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => void handlePendingPhotoSelect(e, 'ingredients')}
                    />
                  </label>
                </div>
              </div>

              {pendingPhotos.length > 0 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {pendingPhotos.map((ph) => (
                      <div
                        key={ph.id}
                        className="relative rounded-lg overflow-hidden border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)]"
                      >
                        <img
                          src={ph.previewUrl}
                          alt={`${ph.label} product label`}
                          className="w-full h-24 object-cover"
                        />
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[var(--ink-primary)]/80 text-[10px] text-white capitalize">
                          {ph.label}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingPhotos((prev) => prev.filter((item) => item.id !== ph.id))
                          }
                          className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                          aria-label="Remove photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={extracting}
                      onClick={() => void handleExtractFromPhotos()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--accent-olive)] text-white text-xs font-medium disabled:opacity-60 cursor-pointer"
                    >
                      {extracting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {extracting ? 'Reading labels…' : 'Extract visible details'}
                    </button>
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Uses Gemini Vision to transcribe visible text only. You review before saving.
                    </span>
                  </div>
                </div>
              )}

              {reviewNotice && (
                <div className="p-3 rounded-md bg-[var(--accent-olive-soft)] border border-[var(--accent-olive)]/25 text-xs text-[var(--ink-primary)]">
                  <strong>Please review extracted fields below.</strong> Compare them against the bottle before saving, especially the ingredient list.
                </div>
              )}

              {extractWarnings.length > 0 && (
                <div className="p-3 rounded-md bg-[var(--accent-rust-soft)] border border-[var(--accent-rust)]/25 text-xs text-[var(--accent-rust)] space-y-1">
                  <p className="font-medium">Label reading notes:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {extractWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Product name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                  placeholder="e.g. Gentle Oat Cleanser"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Brand
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={draft.brand}
                  onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Category
                </label>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as SkincareCategory })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                >
                  {SKINCARE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Product type
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.productType}
                  onChange={(e) => setDraft({ ...draft, productType: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                  placeholder="e.g. Gel cleanser, Leave-on fluid"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Status
                </label>
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value as SkincareProductStatus })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                >
                  {SKINCARE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Purchase date (optional)
                </label>
                <input
                  type="date"
                  value={draft.purchaseDate}
                  onChange={(e) => setDraft({ ...draft, purchaseDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)] font-mono-data"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Opening date
                </label>
                <input
                  type="date"
                  value={draft.openingDate}
                  onChange={(e) => setDraft({ ...draft, openingDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)] font-mono-data"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Expiry date (optional)
                </label>
                <input
                  type="date"
                  value={draft.expiryDate}
                  onChange={(e) => setDraft({ ...draft, expiryDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)] font-mono-data"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Ingredients list
              </label>
              <textarea
                rows={3}
                maxLength={4000}
                value={draft.ingredients}
                onChange={(e) => setDraft({ ...draft, ingredients: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                placeholder="Paste or verify exact printed ingredients (leave blank if unknown)"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Product description
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Usage instructions
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={draft.usageInstructions}
                  onChange={(e) => setDraft({ ...draft, usageInstructions: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Personal notes
              </label>
              <textarea
                rows={2}
                maxLength={1500}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper)] text-sm text-[var(--ink-primary)]"
                placeholder="Texture impressions, how it feels on your skin or scalp, etc."
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-lg border border-[var(--border-beige)] text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-coffee)] text-white text-xs font-medium hover:bg-[var(--accent-coffee-hover)] disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingProduct ? 'Save changes' : 'Confirm & save product'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products, brands, or ingredients…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-sm text-[var(--ink-primary)]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs text-[var(--ink-primary)]"
        >
          <option value="ALL">All categories</option>
          {SKINCARE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="px-3 py-2 rounded-lg border border-[var(--border-beige)] bg-[var(--bg-paper-elevated)] text-xs text-[var(--ink-primary)]"
        >
          <option value="ALL">All statuses</option>
          {SKINCARE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Product list */}
      {filteredProducts.length === 0 ? (
        <div className="notebook-card rounded-xl p-10 text-center">
          <p className="font-serif-display text-lg text-[var(--ink-primary)]">
            {products.length === 0 ? 'Your shelf is empty' : 'No matching products'}
          </p>
          <p className="text-xs text-[var(--ink-muted)] mt-1">
            {products.length === 0
              ? 'Add products manually or upload front and ingredient-label photographs to build your personal inventory.'
              : 'Try clearing your search or filters.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProducts.map((p) => {
            const isExpanded = expandedId === p.id;
            const photos = loadedPhotos[p.id] ?? [];
            const isExpired = Boolean(p.expiryDate && p.expiryDate < todayKey);
            return (
              <article key={p.id} className="notebook-card rounded-xl overflow-hidden">
                <div className="p-4 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleExpand(p)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-serif-display text-base font-medium text-[var(--ink-primary)]">
                        {p.name}
                      </h3>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--bg-paper-subtle)] text-[var(--ink-secondary)]">
                        {p.category}
                      </span>
                      <span className="text-[11px] text-[var(--ink-muted)]">{p.status}</span>
                      {isExpired && (
                        <span className="text-[11px] text-[var(--accent-rust)] font-medium">
                          Past expiry
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      {p.brand || 'Unbranded'}
                      {p.productType ? ` · ${p.productType}` : ''}
                      {p.photoCount > 0 ? ` · ${p.photoCount} photo${p.photoCount === 1 ? '' : 's'}` : ''}
                      {p.ingredients ? '' : ' · Ingredients not entered yet'}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(p)}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
                      aria-label={`Edit ${p.name}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(p)}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:bg-[var(--accent-rust-soft)] hover:text-[var(--accent-rust)] cursor-pointer"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleExpand(p)}
                      className="p-1.5 rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-paper-subtle)] cursor-pointer"
                      aria-label="Toggle details"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-4 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono-data text-[var(--ink-muted)]">
                      <span>Purchased: {p.purchaseDate || '—'}</span>
                      <span>Opened: {p.openingDate || '—'}</span>
                      <span>Expires: {p.expiryDate || '—'}</span>
                    </div>

                    {p.description && (
                      <div>
                        <p className="font-medium text-[var(--ink-secondary)]">Description</p>
                        <p className="text-[var(--ink-primary)] mt-0.5 leading-relaxed">{p.description}</p>
                      </div>
                    )}

                    {p.usageInstructions && (
                      <div>
                        <p className="font-medium text-[var(--ink-secondary)]">Usage instructions</p>
                        <p className="text-[var(--ink-primary)] mt-0.5 leading-relaxed">{p.usageInstructions}</p>
                      </div>
                    )}

                    <div>
                      <p className="font-medium text-[var(--ink-secondary)]">Ingredients</p>
                      <p className="text-[var(--ink-primary)] mt-0.5 leading-relaxed whitespace-pre-wrap">
                        {p.ingredients || 'No ingredient list recorded yet. Edit this product or upload an ingredient-label photo.'}
                      </p>
                    </div>

                    {p.notes && (
                      <div>
                        <p className="font-medium text-[var(--ink-secondary)]">Personal notes</p>
                        <p className="text-[var(--ink-primary)] mt-0.5 whitespace-pre-wrap">{p.notes}</p>
                      </div>
                    )}

                    {/* Stored product label photos */}
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-[var(--ink-secondary)]">
                          Attached photographs ({p.photoCount})
                        </p>
                        <div className="flex gap-2">
                          <label className="text-[11px] font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer">
                            + Add front photo
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              onChange={(e) => void handleAddPhotoToExisting(p, e, 'front')}
                            />
                          </label>
                          <label className="text-[11px] font-medium text-[var(--accent-coffee)] hover:underline cursor-pointer">
                            + Add ingredient photo
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              onChange={(e) => void handleAddPhotoToExisting(p, e, 'ingredients')}
                            />
                          </label>
                        </div>
                      </div>

                      {loadingPhotosFor === p.id ? (
                        <p className="text-[var(--ink-muted)] inline-flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading photos…
                        </p>
                      ) : photos.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {photos.map((ph) => (
                            <div
                              key={ph.id}
                              className="relative rounded-lg overflow-hidden border border-[var(--border-beige)]"
                            >
                              <img
                                src={ph.dataUrl}
                                alt={`${p.name} ${ph.label}`}
                                className="w-full h-28 object-cover"
                              />
                              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white capitalize">
                                {ph.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleRemoveExistingPhoto(p, ph.id)}
                                className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                                aria-label="Delete photo"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[var(--ink-muted)]">No photos attached yet.</p>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
