import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Calculator, CheckCircle2, Edit3, Minus, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

interface RecipeCalcItem {
  ingredientId: string;
  ingredientName: string;
  sku: string;
  unit: string;
  perServingQty: number;
  totalRequiredQty: number;
  displayPerServing: { value: number; unit: string; label: string };
  displayTotalRequired: { value: number; unit: string; label: string };
  availableStock: number;
  displayAvailableStock: { value: number; unit: string; label: string };
  remainingStock: number;
  displayRemainingStock: { value: number; unit: string; label: string };
  minStockLevel: number;
  isExpired: boolean;
  status: 'Sufficient' | 'Low Stock' | 'Insufficient';
}

interface RecipeCalcResponse {
  recipeConfigured: boolean;
  isCombo: boolean;
  comboItems: Array<{ foodItemId?: { _id: string; name: string }; quantity: number }>;
  servings: number;
  hasInsufficientStock: boolean;
  items: RecipeCalcItem[];
}

interface Props {
  branches: Array<{ _id: string; name: string }>;
  ingredients: Array<{ _id: string; name: string; unit: string }>;
  defaultBranchId: string;
}

const QUICK_SERVINGS = [1, 5, 10, 25, 50, 100];

export function RecipeCalculatorTab({ branches, ingredients, defaultBranchId }: Props) {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();

  const [foodSearch, setFoodSearch] = useState('');
  const [selectedFoodId, setSelectedFoodId] = useState('');
  const [selectedVariationId, setSelectedVariationId] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState(defaultBranchId);
  const [servings, setServings] = useState(1);
  const [editingBase, setEditingBase] = useState(false);
  const [recipeRows, setRecipeRows] = useState<
    Array<{ ingredientId: string; quantity: number; unit: string }>
  >([]);

  const { data: foods = [] } = useQuery<
    Array<{ _id: string; name: string; categoryId?: { name: string }; dietaryType: string; comboItems?: unknown[] }>
  >({
    queryKey: ['admin-foods-for-recipes'],
    queryFn: async () => (await api.get('/foods?includeUnavailable=true&limit=100')).data.data,
  });

  const { data: allRecipes = [] } = useQuery<
    Array<{
      _id: string;
      foodItemId?: { _id: string; name: string };
      variationId?: { _id: string; name: string };
      ingredients: Array<{ ingredientId?: { _id: string; name: string; unit: string }; quantity: number; unit?: string }>;
    }>
  >({
    queryKey: ['admin-recipes'],
    queryFn: async () => (await api.get('/recipes')).data.data,
  });

  const filteredFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    if (!q) return foods;
    return foods.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.categoryId?.name || '').toLowerCase().includes(q)
    );
  }, [foods, foodSearch]);

  const activeFoodId = selectedFoodId || filteredFoods[0]?._id || foods[0]?._id || '';
  const activeBranchId = selectedBranchId || defaultBranchId || branches[0]?._id || '';

  useEffect(() => {
    setSelectedVariationId('');
    setEditingBase(false);
  }, [activeFoodId]);

  const { data: foodDetail } = useQuery({
    queryKey: ['recipe-food-detail', activeFoodId],
    enabled: Boolean(activeFoodId),
    queryFn: async () => (await api.get(`/foods/${activeFoodId}`)).data.data,
  });

  const variations: Array<{ _id: string; name: string }> = foodDetail?.variations || [];

  const { data: calcData, isFetching: calcLoading } = useQuery<RecipeCalcResponse>({
    queryKey: ['recipe-calculate', activeFoodId, selectedVariationId, servings, activeBranchId],
    enabled: Boolean(activeFoodId),
    queryFn: async () => {
      const params = new URLSearchParams({
        foodItemId: activeFoodId,
        servings: String(Math.max(1, servings)),
      });
      if (selectedVariationId) params.set('variationId', selectedVariationId);
      if (activeBranchId) params.set('branchId', activeBranchId);
      return (await api.get(`/recipes/calculate?${params.toString()}`)).data.data;
    },
  });

  const currentSavedRecipe = useMemo(() => {
    if (!activeFoodId) return undefined;
    if (selectedVariationId) {
      const exact = allRecipes.find(
        (r) => r.foodItemId?._id === activeFoodId && r.variationId?._id === selectedVariationId
      );
      if (exact) return exact;
    }
    return allRecipes.find((r) => r.foodItemId?._id === activeFoodId && !r.variationId);
  }, [allRecipes, activeFoodId, selectedVariationId]);

  const openRecipeEditor = () => {
    if (currentSavedRecipe && currentSavedRecipe.ingredients.length > 0) {
      setRecipeRows(
        currentSavedRecipe.ingredients.map((i) => ({
          ingredientId: i.ingredientId?._id || ingredients[0]?._id || '',
          quantity: i.quantity,
          unit: i.unit || i.ingredientId?.unit || 'grams',
        }))
      );
    } else if (calcData?.recipeConfigured && calcData.items.length > 0) {
      setRecipeRows(
        calcData.items.map((i) => ({
          ingredientId: i.ingredientId,
          quantity: i.perServingQty,
          unit: i.unit,
        }))
      );
    } else {
      setRecipeRows([
        {
          ingredientId: ingredients[0]?._id || '',
          quantity: 100,
          unit: ingredients[0]?.unit || 'grams',
        },
      ]);
    }
    setEditingBase(true);
  };

  const saveRecipeMut = useMutation({
    mutationFn: async () =>
      api.post('/recipes', {
        foodItemId: activeFoodId,
        ...(selectedVariationId ? { variationId: selectedVariationId } : {}),
        ingredients: recipeRows
          .filter((r) => r.ingredientId && r.quantity > 0)
          .map((r) => ({
            ingredientId: r.ingredientId,
            quantity: Number(r.quantity),
            unit: r.unit,
          })),
      }),
    onSuccess: () => {
      setEditingBase(false);
      queryClient.invalidateQueries({ queryKey: ['admin-recipes'] });
      queryClient.invalidateQueries({ queryKey: ['recipe-calculate'] });
      dispatch(addToast({ type: 'success', message: 'Base recipe saved to database' }));
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save recipe';
      dispatch(addToast({ type: 'error', message: msg }));
    },
  });

  const deleteRecipeMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/recipes/${id}`),
    onSuccess: () => {
      setEditingBase(false);
      queryClient.invalidateQueries({ queryKey: ['admin-recipes'] });
      queryClient.invalidateQueries({ queryKey: ['recipe-calculate'] });
      dispatch(addToast({ type: 'info', message: 'Recipe deleted' }));
    },
  });

  const processBatchMut = useMutation({
    mutationFn: async () => {
      if (!calcData || calcData.hasInsufficientStock || calcData.items.length === 0) return;
      for (const item of calcData.items) {
        await api.post('/inventory/adjust', {
          branchId: activeBranchId,
          ingredientId: item.ingredientId,
          type: 'stock_out',
          quantity: item.totalRequiredQty,
          reason: `Batch production (${servings}x servings)`,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recipe-calculate'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      dispatch(addToast({ type: 'success', message: `Deducted batch stock for ${servings} serving(s)` }));
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to process batch stock deduction';
      dispatch(addToast({ type: 'error', message: msg }));
    },
  });

  return (
    <div className="space-y-6">
      {/* Controls Card */}
      <div className="bg-white rounded-2xl p-5 border border-gray-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-base">Automatic Recipe Quantity Calculator</h2>
              <p className="text-xs text-gray-500">
                Preview exact ingredient requirements and branch stock availability without deducting inventory.
              </p>
            </div>
          </div>
          {activeFoodId && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openRecipeEditor}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 hover:border-[#EA580C] text-xs font-semibold"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#EA580C]" />
                {currentSavedRecipe ? 'Edit Base Recipe' : 'Configure Recipe'}
              </button>
              {currentSavedRecipe && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('Delete this base recipe?')) {
                      deleteRecipeMut.mutate(currentSavedRecipe._id);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">
              Search Food Item
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
              <input
                value={foodSearch}
                onChange={(e) => setFoodSearch(e.target.value)}
                placeholder="Search biryani, pizza, combo..."
                className="w-full rounded-xl border border-gray-200 pl-8 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">
              Select Food / Beverage / Combo
            </label>
            <select
              value={activeFoodId}
              onChange={(e) => setSelectedFoodId(e.target.value)}
              className="w-full rounded-xl border border-gray-200 p-2 text-xs"
            >
              {filteredFoods.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.name} {f.categoryId?.name ? `(${f.categoryId.name})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">
              Portion / Variation
            </label>
            <select
              value={selectedVariationId}
              onChange={(e) => setSelectedVariationId(e.target.value)}
              className="w-full rounded-xl border border-gray-200 p-2 text-xs"
            >
              <option value="">Base / Default Recipe</option>
              {variations.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          {!defaultBranchId ? (
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">
                Branch Inventory
              </label>
              <select
                value={activeBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="w-full rounded-xl border border-gray-200 p-2 text-xs"
              >
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">
                Number of Servings
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setServings((s) => Math.max(1, s - 1))}
                  className="p-2 rounded-xl border border-gray-200 hover:border-[#EA580C]"
                  aria-label="Decrease servings"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={servings}
                  onChange={(e) => setServings(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  className="w-full rounded-xl border border-gray-200 p-2 text-xs text-center font-bold"
                />
                <button
                  type="button"
                  onClick={() => setServings((s) => Math.min(10000, s + 1))}
                  className="p-2 rounded-xl border border-gray-200 hover:border-[#EA580C]"
                  aria-label="Increase servings"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Servings bar + Quick presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
          {!defaultBranchId && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-gray-600">Servings:</span>
              <button
                type="button"
                onClick={() => setServings((s) => Math.max(1, s - 1))}
                className="p-1.5 rounded-lg border border-gray-200 hover:border-[#EA580C]"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={10000}
                value={servings}
                onChange={(e) => setServings(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                className="w-20 rounded-lg border border-gray-200 p-1.5 text-xs text-center font-bold"
              />
              <button
                type="button"
                onClick={() => setServings((s) => Math.min(10000, s + 1))}
                className="p-1.5 rounded-lg border border-gray-200 hover:border-[#EA580C]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-gray-500 mr-1">Quick Servings:</span>
            {QUICK_SERVINGS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setServings(q)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
                  servings === q
                    ? 'bg-[#EA580C] text-white border-[#EA580C]'
                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-[#EA580C]'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
          {calcData?.recipeConfigured && (
            <button
              type="button"
              disabled={calcData.hasInsufficientStock || processBatchMut.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Deduct required ingredients for ${servings} serving(s) from branch inventory?`
                  )
                ) {
                  processBatchMut.mutate();
                }
              }}
              className="px-4 py-1.5 rounded-xl bg-[#16A34A] text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
              title={
                calcData.hasInsufficientStock
                  ? 'Insufficient stock in this branch'
                  : 'Deduct batch ingredients from branch inventory'
              }
            >
              {calcData.hasInsufficientStock
                ? 'Insufficient Stock'
                : processBatchMut.isPending
                  ? 'Processing...'
                  : 'Process & Deduct Batch'}
            </button>
          )}
        </div>
      </div>

      {/* Base Recipe Editor (kept separate from servings multiplier) */}
      {editingBase && (
        <div className="bg-white rounded-2xl p-5 border-2 border-[#EA580C]/30 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm">
                Configure Base Recipe (Per 1 Serving)
              </h3>
              <p className="text-xs text-gray-500">
                Saved base quantities are independent of the serving calculator above.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setRecipeRows((prev) => [
                  ...prev,
                  {
                    ingredientId: ingredients[0]?._id || '',
                    quantity: 50,
                    unit: ingredients[0]?.unit || 'grams',
                  },
                ])
              }
              className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold hover:border-[#EA580C]"
            >
              + Add Ingredient
            </button>
          </div>

          <div className="space-y-2">
            {recipeRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={row.ingredientId}
                  onChange={(e) => {
                    const next = [...recipeRows];
                    const ing = ingredients.find((i) => i._id === e.target.value);
                    next[idx] = {
                      ...next[idx],
                      ingredientId: e.target.value,
                      unit: ing?.unit || next[idx].unit,
                    };
                    setRecipeRows(next);
                  }}
                  className="col-span-5 rounded-xl border border-gray-200 p-2 text-xs"
                >
                  {ingredients.map((ing) => (
                    <option key={ing._id} value={ing._id}>
                      {ing.name} ({ing.unit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={row.quantity}
                  onChange={(e) => {
                    const next = [...recipeRows];
                    next[idx] = { ...next[idx], quantity: Number(e.target.value) };
                    setRecipeRows(next);
                  }}
                  className="col-span-3 rounded-xl border border-gray-200 p-2 text-xs"
                />
                <select
                  value={row.unit}
                  onChange={(e) => {
                    const next = [...recipeRows];
                    next[idx] = { ...next[idx], unit: e.target.value };
                    setRecipeRows(next);
                  }}
                  className="col-span-3 rounded-xl border border-gray-200 p-2 text-xs"
                >
                  {['grams', 'kg', 'ml', 'liters', 'pieces', 'packets'].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setRecipeRows(recipeRows.filter((_, i) => i !== idx))}
                  className="col-span-1 text-red-500 text-xs font-bold"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setEditingBase(false)}
              className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => saveRecipeMut.mutate()}
              disabled={saveRecipeMut.isPending || recipeRows.length === 0}
              className="px-5 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold disabled:opacity-50"
            >
              Save Base Recipe
            </button>
          </div>
        </div>
      )}

      {/* Calculation Results */}
      {calcData && !calcData.recipeConfigured ? (
        <div className="bg-white rounded-2xl border border-amber-200 p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
          <h3 className="font-bold text-base text-gray-800">Recipe Not Configured</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            This food item does not have a saved base recipe yet. Configure its ingredients and per-serving quantities to enable automatic calculation and stock deduction.
          </p>
          <button
            type="button"
            onClick={openRecipeEditor}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Configure Recipe
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {calcData?.isCombo && calcData.comboItems.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900">
              <span className="font-bold">Combo Meal Aggregation:</span> Combined ingredients from{' '}
              {calcData.comboItems
                .map((ci) => `${ci.quantity}× ${ci.foodItemId?.name || 'Item'}`)
                .join(' + ')}
              .
            </div>
          )}

          {calcData?.hasInsufficientStock && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 flex items-center gap-2.5 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>
                <b>Insufficient Stock Warning:</b> One or more ingredients exceed available branch inventory for <b>{servings}</b> serving(s).
              </span>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b text-gray-500 uppercase">
                <tr>
                  <th className="p-3.5">Ingredient</th>
                  <th className="p-3.5">Per Serving</th>
                  <th className="p-3.5">Total Required ({servings}×)</th>
                  <th className="p-3.5">Available Stock</th>
                  <th className="p-3.5">Remaining Stock</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {calcLoading && !calcData ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-gray-400">
                      Calculating requirements...
                    </td>
                  </tr>
                ) : (
                  (calcData?.items || []).map((item) => (
                    <tr
                      key={item.ingredientId}
                      className={item.status === 'Insufficient' ? 'bg-red-50/40' : ''}
                    >
                      <td className="p-3.5 font-semibold">
                        {item.ingredientName}{' '}
                        {item.sku && <span className="text-gray-400 font-normal">({item.sku})</span>}
                      </td>
                      <td className="p-3.5">{item.displayPerServing.label}</td>
                      <td className="p-3.5 font-bold text-[#EA580C]">
                        {item.displayTotalRequired.label}
                      </td>
                      <td className="p-3.5">{item.displayAvailableStock.label}</td>
                      <td
                        className={`p-3.5 font-semibold ${
                          item.remainingStock < 0 ? 'text-red-600' : 'text-gray-700'
                        }`}
                      >
                        {item.remainingStock < 0
                          ? `-${Math.abs(item.remainingStock)} ${item.unit}`
                          : item.displayRemainingStock.label}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            item.status === 'Sufficient'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.status === 'Low Stock'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {item.status === 'Sufficient' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {item.isExpired ? 'Expired Batch' : item.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
