import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Edit2, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { ModalPortal } from '../../components/common/ModalPortal';
import { api } from '../../services/api';
import { Category, FoodItem } from '../../types';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function AdminMenuPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'foods' | 'categories' | 'addons'>('foods');
  const [newCatName, setNewCatName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatOrder, setNewCatOrder] = useState<number>(1);
  const [newCatImage, setNewCatImage] = useState('');
  const [uploadingCatImg, setUploadingCatImg] = useState(false);
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonPriceRupees, setNewAddonPriceRupees] = useState(30);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [editPriceMajor, setEditPriceMajor] = useState(0);
  const [editOriginalPriceMajor, setEditOriginalPriceMajor] = useState(0);
  const [editPrepTime, setEditPrepTime] = useState(20);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editVariations, setEditVariations] = useState<Array<{ name: string; finalPriceRupees: number }>>([]);
  const [editAddonIds, setEditAddonIds] = useState<string[]>([]);
  const [uploadingNewImg, setUploadingNewImg] = useState(false);
  const [uploadingEditImg, setUploadingEditImg] = useState(false);
  const [newFood, setNewFood] = useState({
    name: '',
    description: '',
    categoryId: '',
    originalPriceMajor: 250,
    sellingPriceMajor: 200,
    dietaryType: 'veg',
    prepTimeMinutes: 25,
    imageUrl: '',
    variations: [] as Array<{ name: string; finalPriceRupees: number }>,
    addonIds: [] as string[],
  });

  const resolveImgSrc = (url?: string) => {
    if (!url) return 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600';
    if (url.startsWith('/uploads')) {
      const origin = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
      return `${origin}${url}`;
    }
    return url;
  };

  const handleImageUpload = async (file: File, target: 'new' | 'edit') => {
    const formData = new FormData();
    formData.append('image', file);
    if (target === 'new') setUploadingNewImg(true);
    else setUploadingEditImg(true);
    try {
      const res = await api.post('/foods/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = res.data.data.url as string;
      if (target === 'new') setNewFood((prev) => ({ ...prev, imageUrl: url }));
      else setEditImageUrl(url);
      dispatch(addToast({ type: 'success', message: 'Image uploaded to Cloudinary' }));
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Image upload failed';
      dispatch(addToast({ type: 'error', message: msg }));
    } finally {
      if (target === 'new') setUploadingNewImg(false);
      else setUploadingEditImg(false);
    }
  };

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['admin-categories'],
    queryFn: async () => (await api.get('/categories?includeInactive=true')).data.data,
  });

  const { data: foods = [] } = useQuery<FoodItem[]>({
    queryKey: ['admin-foods'],
    queryFn: async () => (await api.get('/foods?includeUnavailable=true&limit=60')).data.data,
  });

  const { data: addons = [] } = useQuery<Array<{ _id: string; name: string; priceMinor: number }>>({
    queryKey: ['admin-addons'],
    queryFn: async () => (await api.get('/addons')).data.data,
  });

  const createAddonMut = useMutation({
    mutationFn: async () =>
      api.post('/addons', {
        name: newAddonName.trim(),
        priceMinor: Math.round(Number(newAddonPriceRupees || 0) * 100),
      }),
    onSuccess: () => {
      setNewAddonName('');
      setNewAddonPriceRupees(30);
      queryClient.invalidateQueries({ queryKey: ['admin-addons'] });
      dispatch(addToast({ type: 'success', message: 'Add-on created' }));
    },
  });

  const deleteAddonMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/addons/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-addons'] });
      dispatch(addToast({ type: 'info', message: 'Add-on removed' }));
    },
  });

  const createCatMut = useMutation({
    mutationFn: async () =>
      api.post('/categories', {
        name: newCatName.trim(),
        ...(newCatSlug.trim() ? { slug: newCatSlug.trim().toLowerCase() } : {}),
        displayOrder: Number(newCatOrder) || 1,
        ...(newCatImage ? { image: newCatImage } : {}),
      }),
    onSuccess: () => {
      setNewCatName('');
      setNewCatSlug('');
      setNewCatOrder(categories.length + 2);
      setNewCatImage('');
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      dispatch(addToast({ type: 'success', message: 'Category created' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Failed to create category' })
      );
    },
  });

  const deleteCatMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/categories/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      dispatch(addToast({ type: 'info', message: 'Category deleted' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Cannot delete category' })
      );
    },
  });

  const createFoodMut = useMutation({
    mutationFn: async () =>
      api.post('/foods', {
        name: newFood.name,
        description: newFood.description || `Delicious ${newFood.name}`,
        categoryId: newFood.categoryId || categories[0]?._id,
        originalPriceMinor: Math.round((newFood.originalPriceMajor || newFood.sellingPriceMajor) * 100),
        sellingPriceMinor: Math.round(newFood.sellingPriceMajor * 100),
        dietaryType: newFood.dietaryType,
        prepTimeMinutes: Number(newFood.prepTimeMinutes) || 20,
        images: [
          newFood.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600',
        ],
        addonIds: newFood.addonIds,
        variations: newFood.variations
          .filter((v) => v.name.trim())
          .map((v, idx) => ({
            name: v.name.trim(),
            priceDeltaMinor: Math.round((v.finalPriceRupees - newFood.sellingPriceMajor) * 100),
            isDefault: idx === 0,
          })),
      }),
    onSuccess: () => {
      setNewFood({ ...newFood, name: '', description: '', imageUrl: '', variations: [], addonIds: [] });
      queryClient.invalidateQueries({ queryKey: ['admin-foods'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      dispatch(addToast({ type: 'success', message: 'Food item added' }));
    },
  });

  const toggleAvailMut = useMutation({
    mutationFn: async ({ id, isAvailable }: { id: string; isAvailable: boolean }) =>
      api.put(`/foods/${id}`, { isAvailable }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-foods'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
  });

  const updateFoodMut = useMutation({
    mutationFn: async () =>
      api.put(`/foods/${editingFood!._id}`, {
        name: editName,
        description: editDesc,
        originalPriceMinor: Math.round((editOriginalPriceMajor || editPriceMajor) * 100),
        sellingPriceMinor: Math.round(editPriceMajor * 100),
        prepTimeMinutes: Number(editPrepTime) || 20,
        ...(editImageUrl ? { images: [editImageUrl] } : {}),
        addonIds: editAddonIds,
        variations: editVariations
          .filter((v) => v.name.trim())
          .map((v, idx) => ({
            name: v.name.trim(),
            priceDeltaMinor: Math.round((v.finalPriceRupees - editPriceMajor) * 100),
            isDefault: idx === 0,
          })),
      }),
    onSuccess: () => {
      setEditingFood(null);
      queryClient.invalidateQueries({ queryKey: ['admin-foods'] });
      dispatch(addToast({ type: 'success', message: 'Food item updated' }));
    },
  });

  const deleteFoodMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/foods/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-foods'] });
      dispatch(addToast({ type: 'info', message: 'Food item archived' }));
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Menu & Category Management</h1>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('foods')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold ${
              tab === 'foods' ? 'bg-[#EA580C] text-white' : 'bg-white border border-gray-200'
            }`}
          >
            Food Items ({foods.length})
          </button>
          <button
            onClick={() => setTab('categories')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold ${
              tab === 'categories' ? 'bg-[#EA580C] text-white' : 'bg-white border border-gray-200'
            }`}
          >
            Categories ({categories.length})
          </button>
          <button
            onClick={() => setTab('addons')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold ${
              tab === 'addons' ? 'bg-[#EA580C] text-white' : 'bg-white border border-gray-200'
            }`}
          >
            Add-ons ({addons.length})
          </button>
        </div>
      </div>

      {tab === 'foods' ? (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-3 items-end">
            <div>
              <label className="text-xs font-semibold block mb-1">Food Name</label>
              <input
                value={newFood.name}
                onChange={(e) => setNewFood({ ...newFood, name: e.target.value })}
                placeholder="e.g. Chicken Biryani"
                className="w-full rounded-xl border border-gray-200 p-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Category</label>
              <select
                value={newFood.categoryId || categories[0]?._id || ''}
                onChange={(e) => setNewFood({ ...newFood, categoryId: e.target.value })}
                className="w-full rounded-xl border border-gray-200 p-2 text-xs"
              >
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Original Price (₹)</label>
              <input
                type="number"
                min={0}
                value={newFood.originalPriceMajor}
                onChange={(e) => setNewFood({ ...newFood, originalPriceMajor: Number(e.target.value) })}
                placeholder="250"
                className="w-full rounded-xl border border-gray-200 p-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Selling Price (₹)</label>
              <input
                type="number"
                min={0}
                value={newFood.sellingPriceMajor}
                onChange={(e) => setNewFood({ ...newFood, sellingPriceMajor: Number(e.target.value) })}
                placeholder="200"
                className="w-full rounded-xl border border-gray-200 p-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Type</label>
              <select
                value={newFood.dietaryType}
                onChange={(e) => setNewFood({ ...newFood, dietaryType: e.target.value })}
                className="w-full rounded-xl border border-gray-200 p-2 text-xs"
              >
                <option value="veg">Veg</option>
                <option value="non-veg">Non-Veg</option>
                <option value="vegan">Vegan</option>
                <option value="egg">Egg</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Prep Time (min)</label>
              <input
                type="number"
                min={1}
                value={newFood.prepTimeMinutes}
                onChange={(e) => setNewFood({ ...newFood, prepTimeMinutes: Number(e.target.value) })}
                placeholder="25"
                className="w-full rounded-xl border border-gray-200 p-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Food Image</label>
              <label className="flex items-center justify-center gap-1.5 w-full rounded-xl border border-dashed border-gray-300 hover:border-[#EA580C] p-2 text-xs cursor-pointer bg-gray-50">
                {newFood.imageUrl ? (
                  <img
                    src={resolveImgSrc(newFood.imageUrl)}
                    alt="Preview"
                    className="w-5 h-5 rounded object-cover"
                  />
                ) : (
                  <ImagePlus className="w-4 h-4 text-gray-500" />
                )}
                <span className="truncate text-gray-600">
                  {uploadingNewImg ? 'Uploading...' : newFood.imageUrl ? 'Uploaded' : 'Upload'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageUpload(file, 'new');
                  }}
                />
              </label>
            </div>
            <button
              onClick={() => createFoodMut.mutate()}
              disabled={!newFood.name || uploadingNewImg}
              className="py-2 px-4 rounded-xl bg-[#EA580C] text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" /> Add Dish
            </button>

            <div className="col-span-full pt-3 border-t border-gray-100 grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-gray-700">Variations (Optional)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewFood((prev) => ({
                        ...prev,
                        variations: [...prev.variations, { name: '', finalPriceRupees: prev.sellingPriceMajor }],
                      }))
                    }
                    className="text-[11px] font-semibold text-[#EA580C] hover:underline"
                  >
                    + Add Variation
                  </button>
                </div>
                <div className="space-y-1.5">
                  {newFood.variations.map((v, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <input
                        value={v.name}
                        onChange={(e) => {
                          const next = [...newFood.variations];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setNewFood({ ...newFood, variations: next });
                        }}
                        placeholder="e.g. Regular / Large / Family"
                        className="flex-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={v.finalPriceRupees}
                        onChange={(e) => {
                          const next = [...newFood.variations];
                          next[idx] = { ...next[idx], finalPriceRupees: Number(e.target.value) };
                          setNewFood({ ...newFood, variations: next });
                        }}
                        placeholder="Final ₹"
                        className="w-24 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setNewFood({
                            ...newFood,
                            variations: newFood.variations.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-xs text-red-500 px-1.5"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-gray-700 block mb-1.5">Add-ons (Optional)</span>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {addons.map((a) => {
                    const checked = newFood.addonIds.includes(a._id);
                    return (
                      <label
                        key={a._id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                          checked ? 'bg-orange-50 border-[#EA580C] text-[#EA580C] font-semibold' : 'border-gray-200 text-gray-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={checked}
                          onChange={() =>
                            setNewFood((prev) => ({
                              ...prev,
                              addonIds: checked
                                ? prev.addonIds.filter((id) => id !== a._id)
                                : [...prev.addonIds, a._id],
                            }))
                          }
                        />
                        <span>{a.name} (+{formatCurrency(a.priceMinor)})</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase">
                <tr>
                  <th className="p-3.5">Dish</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5">Dietary</th>
                  <th className="p-3.5">Price</th>
                  <th className="p-3.5">Availability</th>
                  <th className="p-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {foods.map((f) => (
                  <tr key={f._id}>
                    <td className="p-3.5 font-semibold">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={resolveImgSrc(f.images?.[0])}
                          alt={f.name}
                          className="w-9 h-9 rounded-lg object-cover bg-gray-100 shrink-0"
                        />
                        <span>{f.name}</span>
                      </div>
                    </td>
                    <td className="p-3.5">
                      {typeof f.categoryId === 'object' ? f.categoryId.name : ''}
                    </td>
                    <td className="p-3.5 capitalize">{f.dietaryType}</td>
                    <td className="p-3.5 font-bold">{formatCurrency(f.sellingPriceMinor)}</td>
                    <td className="p-3.5">
                      <button
                        onClick={() =>
                          toggleAvailMut.mutate({ id: f._id, isAvailable: !f.isAvailable })
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          f.isAvailable
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {f.isAvailable ? 'Available' : 'Unavailable'}
                      </button>
                    </td>
                    <td className="p-3.5 flex items-center gap-2">
                      <button
                        onClick={async () => {
                          setEditingFood(f);
                          setEditName(f.name);
                          setEditDesc(f.description);
                          setEditOriginalPriceMajor(Math.round((f.originalPriceMinor || f.sellingPriceMinor) / 100));
                          setEditPriceMajor(Math.round(f.sellingPriceMinor / 100));
                          setEditPrepTime(f.prepTimeMinutes || 20);
                          setEditImageUrl(f.images?.[0] || '');
                          setEditVariations([]);
                          setEditAddonIds([]);
                          try {
                            const detail = (await api.get(`/foods/${f._id}`)).data.data;
                            const baseMajor = Math.round(f.sellingPriceMinor / 100);
                            setEditVariations(
                              (detail.variations || []).map((v: { name: string; priceDeltaMinor: number }) => ({
                                name: v.name,
                                finalPriceRupees: baseMajor + Math.round((v.priceDeltaMinor || 0) / 100),
                              }))
                            );
                            setEditAddonIds(
                              (detail.food?.addonIds || []).map((a: { _id: string } | string) =>
                                typeof a === 'string' ? a : a._id
                              )
                            );
                          } catch {
                            // ignore
                          }
                        }}
                        className="text-gray-500 hover:text-[#EA580C]"
                        title="Edit Dish"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Archive ${f.name}?`)) deleteFoodMut.mutate(f._id);
                        }}
                        className="text-gray-400 hover:text-red-600"
                        title="Archive Dish"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'categories' ? (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="text-xs font-semibold block mb-1">Category Name</label>
              <input
                value={newCatName}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewCatName(val);
                  setNewCatSlug(
                    val
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/(^-|-$)/g, '')
                  );
                }}
                placeholder="e.g. South Indian"
                className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Slug</label>
              <input
                value={newCatSlug}
                onChange={(e) => setNewCatSlug(e.target.value)}
                placeholder="e.g. south-indian"
                className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Display Order</label>
              <input
                type="number"
                min={0}
                value={newCatOrder}
                onChange={(e) => setNewCatOrder(Number(e.target.value))}
                placeholder="1"
                className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Category Image</label>
              <label className="flex items-center justify-center gap-1.5 w-full rounded-xl border border-dashed border-gray-300 hover:border-[#EA580C] p-2.5 text-xs cursor-pointer bg-gray-50">
                <ImagePlus className="w-4 h-4 text-gray-500" />
                <span className="truncate text-gray-600">
                  {uploadingCatImg ? 'Uploading...' : newCatImage ? 'Uploaded' : 'Upload'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const fd = new FormData();
                    fd.append('image', file);
                    setUploadingCatImg(true);
                    try {
                      const res = await api.post('/foods/upload-image', fd, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                      });
                      setNewCatImage(res.data.data.url);
                      dispatch(addToast({ type: 'success', message: 'Category image uploaded to Cloudinary' }));
                    } catch {
                      dispatch(addToast({ type: 'error', message: 'Upload failed' }));
                    } finally {
                      setUploadingCatImg(false);
                    }
                  }}
                />
              </label>
            </div>
            <button
              onClick={() => createCatMut.mutate()}
              disabled={!newCatName.trim() || createCatMut.isPending || uploadingCatImg}
              className="px-5 py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold disabled:opacity-50"
            >
              Add Category
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {categories.map((c) => (
              <div
                key={c._id}
                className="bg-white rounded-2xl p-4 border border-gray-200 flex items-center justify-between"
              >
                <div>
                  <h3 className="font-bold text-sm">
                    {c.name}{' '}
                    <span className="text-[11px] font-normal text-gray-400">
                      (#{c.displayOrder ?? 0})
                    </span>
                  </h3>
                  <p className="text-xs text-gray-400">/{c.slug}</p>
                </div>
                <button
                  onClick={() => deleteCatMut.mutate(c._id)}
                  className="text-gray-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="text-xs font-semibold block mb-1">Add-on Name</label>
              <input
                value={newAddonName}
                onChange={(e) => setNewAddonName(e.target.value)}
                placeholder="e.g. Extra Chicken"
                className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Additional Price (₹)</label>
              <input
                type="number"
                min={0}
                value={newAddonPriceRupees}
                onChange={(e) => setNewAddonPriceRupees(Number(e.target.value))}
                placeholder="60"
                className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
              />
            </div>
            <button
              onClick={() => createAddonMut.mutate()}
              disabled={!newAddonName.trim() || createAddonMut.isPending}
              className="px-5 py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold disabled:opacity-50"
            >
              Add Add-on
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {addons.map((a) => (
              <div
                key={a._id}
                className="bg-white rounded-2xl p-4 border border-gray-200 flex items-center justify-between"
              >
                <div>
                  <h3 className="font-bold text-sm">{a.name}</h3>
                  <p className="text-xs text-[#EA580C] font-semibold">+{formatCurrency(a.priceMinor)}</p>
                </div>
                <button
                  onClick={() => deleteAddonMut.mutate(a._id)}
                  className="text-gray-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <ModalPortal isOpen={Boolean(editingFood)} onClose={() => setEditingFood(null)}>
        <div className="bg-white rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4">
          <h3 className="font-bold text-lg">Edit Dish</h3>
          <div className="flex items-center gap-3">
            <img
              src={resolveImgSrc(editImageUrl)}
              alt={editName}
              className="w-20 h-20 rounded-xl object-cover border border-gray-200 bg-gray-50 shrink-0"
            />
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-semibold block">Dish Image</label>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 hover:border-[#EA580C] text-xs font-semibold cursor-pointer bg-gray-50">
                <ImagePlus className="w-4 h-4 text-[#EA580C]" />
                <span>{uploadingEditImg ? 'Uploading...' : 'Change Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageUpload(file, 'edit');
                  }}
                />
              </label>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Name</label>
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Description</label>
            <textarea
              rows={2}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-xl border p-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="text-xs font-semibold block mb-1">Original (₹)</label>
              <input
                type="number"
                min={0}
                value={editOriginalPriceMajor}
                onChange={(e) => setEditOriginalPriceMajor(Number(e.target.value))}
                className="w-full rounded-xl border p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Selling (₹)</label>
              <input
                type="number"
                min={0}
                value={editPriceMajor}
                onChange={(e) => setEditPriceMajor(Number(e.target.value))}
                className="w-full rounded-xl border p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Prep (min)</label>
              <input
                type="number"
                min={1}
                value={editPrepTime}
                onChange={(e) => setEditPrepTime(Number(e.target.value))}
                className="w-full rounded-xl border p-2.5 text-sm"
              />
            </div>
          </div>
          <div className="space-y-2 pt-2 border-t border-gray-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Variations</span>
              <button
                type="button"
                onClick={() =>
                  setEditVariations((prev) => [
                    ...prev,
                    { name: '', finalPriceRupees: editPriceMajor },
                  ])
                }
                className="text-[11px] font-semibold text-[#EA580C] hover:underline"
              >
                + Add Variation
              </button>
            </div>
            {editVariations.map((v, idx) => (
              <div key={idx} className="flex gap-2 items-center">
                <input
                  value={v.name}
                  onChange={(e) => {
                    const next = [...editVariations];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setEditVariations(next);
                  }}
                  placeholder="Regular / Large / Family"
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={v.finalPriceRupees}
                  onChange={(e) => {
                    const next = [...editVariations];
                    next[idx] = { ...next[idx], finalPriceRupees: Number(e.target.value) };
                    setEditVariations(next);
                  }}
                  className="w-24 rounded-lg border px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setEditVariations(editVariations.filter((_, i) => i !== idx))}
                  className="text-xs text-red-500 px-1"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div className="space-y-1.5 pt-2 border-t border-gray-100">
            <span className="text-xs font-semibold block">Add-ons</span>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {addons.map((a) => {
                const checked = editAddonIds.includes(a._id);
                return (
                  <label
                    key={a._id}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
                      checked ? 'bg-orange-50 border-[#EA580C] text-[#EA580C] font-semibold' : 'border-gray-200 text-gray-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="hidden"
                      checked={checked}
                      onChange={() =>
                        setEditAddonIds((prev) =>
                          checked ? prev.filter((id) => id !== a._id) : [...prev, a._id]
                        )
                      }
                    />
                    <span>{a.name} (+{formatCurrency(a.priceMinor)})</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => setEditingFood(null)}
              className="px-4 py-2 rounded-xl border text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={() => updateFoodMut.mutate()}
              className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
            >
              Save Changes
            </button>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
}
