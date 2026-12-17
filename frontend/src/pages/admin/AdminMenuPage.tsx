import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { ModalPortal } from '../../components/common/ModalPortal';
import { api } from '../../services/api';
import { Category, FoodItem } from '../../types';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function AdminMenuPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'foods' | 'categories'>('foods');
  const [newCatName, setNewCatName] = useState('');
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [editPriceMajor, setEditPriceMajor] = useState(0);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [newFood, setNewFood] = useState({
    name: '',
    description: '',
    categoryId: '',
    sellingPriceMajor: 249,
    dietaryType: 'veg',
    prepTimeMinutes: 20,
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['admin-categories'],
    queryFn: async () => (await api.get('/categories?includeInactive=true')).data.data,
  });

  const { data: foods = [] } = useQuery<FoodItem[]>({
    queryKey: ['admin-foods'],
    queryFn: async () => (await api.get('/foods?includeUnavailable=true&limit=60')).data.data,
  });

  const createCatMut = useMutation({
    mutationFn: async () => api.post('/categories', { name: newCatName }),
    onSuccess: () => {
      setNewCatName('');
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      dispatch(addToast({ type: 'success', message: 'Category created' }));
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
        originalPriceMinor: Math.round(newFood.sellingPriceMajor * 100) + 3000,
        sellingPriceMinor: Math.round(newFood.sellingPriceMajor * 100),
        dietaryType: newFood.dietaryType,
        prepTimeMinutes: newFood.prepTimeMinutes,
        images: ['https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600'],
      }),
    onSuccess: () => {
      setNewFood({ ...newFood, name: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-foods'] });
      dispatch(addToast({ type: 'success', message: 'Food item added' }));
    },
  });

  const toggleAvailMut = useMutation({
    mutationFn: async ({ id, isAvailable }: { id: string; isAvailable: boolean }) =>
      api.put(`/foods/${id}`, { isAvailable }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-foods'] }),
  });

  const updateFoodMut = useMutation({
    mutationFn: async () =>
      api.put(`/foods/${editingFood!._id}`, {
        name: editName,
        description: editDesc,
        sellingPriceMinor: Math.round(editPriceMajor * 100),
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
        </div>
      </div>

      {tab === 'foods' ? (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="text-xs font-semibold block mb-1">Dish Name</label>
              <input
                value={newFood.name}
                onChange={(e) => setNewFood({ ...newFood, name: e.target.value })}
                placeholder="e.g. Paneer Lababdar"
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
              <label className="text-xs font-semibold block mb-1">Price (₹)</label>
              <input
                type="number"
                value={newFood.sellingPriceMajor}
                onChange={(e) => setNewFood({ ...newFood, sellingPriceMajor: Number(e.target.value) })}
                className="w-full rounded-xl border border-gray-200 p-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Dietary</label>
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
            <button
              onClick={() => createFoodMut.mutate()}
              disabled={!newFood.name}
              className="py-2 px-4 rounded-xl bg-[#EA580C] text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" /> Add Dish
            </button>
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
                    <td className="p-3.5 font-semibold">{f.name}</td>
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
                        onClick={() => {
                          setEditingFood(f);
                          setEditName(f.name);
                          setEditDesc(f.description);
                          setEditPriceMajor(f.sellingPriceMinor / 100);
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
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-gray-200 flex gap-3">
            <input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name..."
              className="flex-1 rounded-xl border border-gray-200 p-2.5 text-sm"
            />
            <button
              onClick={() => createCatMut.mutate()}
              disabled={!newCatName.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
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
                  <h3 className="font-bold text-sm">{c.name}</h3>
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
      )}
      <ModalPortal isOpen={Boolean(editingFood)} onClose={() => setEditingFood(null)}>
        <div className="bg-white rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4">
          <h3 className="font-bold text-lg">Edit Dish</h3>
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
          <div>
            <label className="text-xs font-semibold block mb-1">Selling Price (₹)</label>
            <input
              type="number"
              value={editPriceMajor}
              onChange={(e) => setEditPriceMajor(Number(e.target.value))}
              className="w-full rounded-xl border p-2.5 text-sm"
            />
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
