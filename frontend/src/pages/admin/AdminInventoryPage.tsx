import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { ModalPortal } from '../../components/common/ModalPortal';
import { RecipeCalculatorTab } from '../../components/admin/RecipeCalculatorTab';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';

export function AdminInventoryPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((s) => s.auth);
  const defaultBranchId =
    typeof user?.branchId === 'string' ? user.branchId : user?.branchId?._id || '';
  const [tab, setTab] = useState<'stock' | 'recipes' | 'suppliers' | 'purchases'>('stock');
  const [showAddStock, setShowAddStock] = useState(false);
  const [showAddPo, setShowAddPo] = useState(false);
  const [supForm, setSupForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
  });
  const [poForm, setPoForm] = useState({
    branchId: defaultBranchId,
    supplierId: '',
    items: [{ ingredientId: '', quantity: 10, unitPriceRupees: 100 }],
    notes: '',
  });
  const [ingMode, setIngMode] = useState<'existing' | 'new'>('new');
  const [stockForm, setStockForm] = useState({
    branchId: defaultBranchId,
    ingredientId: '',
    name: '',
    sku: '',
    category: 'Grains & Staples',
    unit: 'grams' as 'grams' | 'kg' | 'ml' | 'liters' | 'pieces' | 'packets',
    initialStock: 10000,
    minStockLevel: 2000,
    purchasePriceRupees: 100,
    batchNumber: 'BATCH-001',
    supplierId: '',
    expiryDate: '',
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['admin-branches-inv'],
    queryFn: async () => (await api.get('/branches')).data.data,
  });

  const { data: ingredients = [] } = useQuery({
    queryKey: ['admin-ingredients'],
    queryFn: async () => (await api.get('/ingredients')).data.data,
  });

  const { data: inventory = [] } = useQuery({
    queryKey: ['admin-inventory'],
    queryFn: async () => (await api.get('/inventory')).data.data,
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: async () => (await api.get('/suppliers')).data.data,
  });

  const { data: purchases = [] } = useQuery({
    queryKey: ['admin-purchases'],
    queryFn: async () => (await api.get('/purchases')).data.data,
  });

  const createSupplierMut = useMutation({
    mutationFn: async () => api.post('/suppliers', supForm),
    onSuccess: () => {
      setSupForm({ name: '', contactPerson: '', phone: '', email: '', address: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] });
      dispatch(addToast({ type: 'success', message: 'Supplier created' }));
    },
  });

  const createPoMut = useMutation({
    mutationFn: async () =>
      api.post('/purchases', {
        branchId: poForm.branchId || defaultBranchId || branches[0]?._id,
        supplierId: poForm.supplierId || suppliers[0]?._id,
        items: poForm.items.map((it) => ({
          ingredientId: it.ingredientId || ingredients[0]?._id,
          quantity: Number(it.quantity),
          unitPriceMinor: Math.round(Number(it.unitPriceRupees) * 100),
        })),
        notes: poForm.notes,
      }),
    onSuccess: () => {
      setShowAddPo(false);
      queryClient.invalidateQueries({ queryKey: ['admin-purchases'] });
      dispatch(addToast({ type: 'success', message: 'Purchase order created' }));
    },
  });

  const approvePoMut = useMutation({
    mutationFn: async (poId: string) => api.patch(`/purchases/${poId}/approve`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-purchases'] });
      dispatch(addToast({ type: 'success', message: 'Purchase order approved' }));
    },
  });

  const recordPaymentMut = useMutation({
    mutationFn: async ({ poId, amountMinor }: { poId: string; amountMinor: number }) =>
      api.post(`/purchases/${poId}/payment`, { amountMinor }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-purchases'] });
      dispatch(addToast({ type: 'success', message: 'Supplier payment recorded' }));
    },
  });

  const adjustMut = useMutation({
    mutationFn: async (payload: {
      branchId: string;
      ingredientId: string;
      type: 'stock_in' | 'wastage';
      quantity: number;
    }) => api.post('/inventory/adjust', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      dispatch(addToast({ type: 'success', message: 'Stock adjusted' }));
    },
  });

  const receivePoMut = useMutation({
    mutationFn: async (poId: string) => api.post(`/purchases/${poId}/receive`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-purchases'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      dispatch(addToast({ type: 'success', message: 'Purchase order received & stock updated' }));
    },
  });

  const addStockMut = useMutation({
    mutationFn: async () => {
      let targetIngredientId = stockForm.ingredientId;
      if (ingMode === 'new') {
        const sku =
          stockForm.sku.trim() ||
          `ING-${stockForm.name.trim().slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-3)}`;
        const created = await api.post('/ingredients', {
          name: stockForm.name.trim(),
          sku,
          category: stockForm.category.trim() || 'General',
          unit: stockForm.unit,
          defaultMinStock: Number(stockForm.minStockLevel) || 1000,
          costPerUnitMinor: Math.round(Number(stockForm.purchasePriceRupees || 0) * 100),
        });
        targetIngredientId = created.data.data._id;
      }
      return api.post('/inventory/adjust', {
        branchId: stockForm.branchId || defaultBranchId || branches[0]?._id,
        ingredientId: targetIngredientId,
        type: 'stock_in',
        quantity: Number(stockForm.initialStock) || 1,
        minStockLevel: Number(stockForm.minStockLevel) || 0,
        batchNumber: stockForm.batchNumber.trim() || undefined,
        supplierId: stockForm.supplierId || undefined,
        expiryDate: stockForm.expiryDate || undefined,
        reason: 'Initial stock / Restock',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-ingredients'] });
      setShowAddStock(false);
      setStockForm((prev) => ({ ...prev, name: '', sku: '', ingredientId: '' }));
      dispatch(addToast({ type: 'success', message: 'Ingredient & branch stock saved' }));
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save ingredient stock';
      dispatch(addToast({ type: 'error', message: msg }));
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Inventory, Suppliers & Purchases</h1>
        <div className="flex flex-wrap gap-2 items-center">
          <button
            onClick={() => setShowAddStock(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#c2410c]"
          >
            <Plus className="w-4 h-4" /> Add Ingredient / Stock
          </button>
          {(['stock', 'recipes', 'suppliers', 'purchases'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize ${
                tab === t ? 'bg-[#EA580C] text-white' : 'bg-white border border-gray-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'stock' && (
        inventory.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-gray-700">
              No ingredient stock records found for this branch yet.
            </p>
            <p className="text-xs text-gray-500">
              New branches start with an empty inventory. Click &ldquo;Add Ingredient / Stock&rdquo; to add ingredients and initial stock.
            </p>
            <button
              onClick={() => setShowAddStock(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Add Ingredient / Stock
            </button>
          </div>
        ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Ingredient</th>
                <th className="p-3.5">Branch</th>
                <th className="p-3.5">Available</th>
                <th className="p-3.5">Reserved</th>
                <th className="p-3.5">Min Level</th>
                <th className="p-3.5">Batch / Expiry</th>
                <th className="p-3.5">Quick Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {inventory.map((inv: {
                _id: string;
                branchId: { _id: string; name: string };
                ingredientId: { _id: string; name: string; unit: string; sku: string };
                currentStock: number;
                reservedStock: number;
                minStockLevel: number;
                batchNumber?: string;
                expiryDate?: string;
              }) => {
                const isLow = inv.currentStock - inv.reservedStock <= inv.minStockLevel;
                return (
                  <tr key={inv._id} className={isLow ? 'bg-red-50/50' : ''}>
                    <td className="p-3.5 font-semibold">
                      {inv.ingredientId?.name}{' '}
                      <span className="text-gray-400">({inv.ingredientId?.sku})</span>
                    </td>
                    <td className="p-3.5">{inv.branchId?.name}</td>
                    <td className={`p-3.5 font-bold ${isLow ? 'text-red-600' : 'text-emerald-700'}`}>
                      {inv.currentStock} {inv.ingredientId?.unit}
                    </td>
                    <td className="p-3.5">{inv.reservedStock}</td>
                    <td className="p-3.5">{inv.minStockLevel}</td>
                    <td className="p-3.5 text-gray-500">
                      {inv.batchNumber || '-'}
                      {inv.expiryDate ? ` • ${new Date(inv.expiryDate).toLocaleDateString('en-IN')}` : ''}
                    </td>
                    <td className="p-3.5 flex gap-2">
                      <button
                        onClick={() =>
                          adjustMut.mutate({
                            branchId: inv.branchId._id,
                            ingredientId: inv.ingredientId._id,
                            type: 'stock_in',
                            quantity: 1000,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold"
                      >
                        +1000 In
                      </button>
                      <button
                        onClick={() =>
                          adjustMut.mutate({
                            branchId: inv.branchId._id,
                            ingredientId: inv.ingredientId._id,
                            type: 'wastage',
                            quantity: 100,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-semibold"
                      >
                        -100 Wastage
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )
      )}

      <ModalPortal isOpen={showAddStock} onClose={() => setShowAddStock(false)}>
        <div className="bg-white rounded-3xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-lg">Add Ingredient & Stock</h3>
            <div className="flex gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setIngMode('new')}
                className={`px-2.5 py-1 rounded-lg font-semibold ${ingMode === 'new' ? 'bg-[#EA580C] text-white' : 'bg-gray-100'}`}
              >
                New Ingredient
              </button>
              <button
                type="button"
                onClick={() => setIngMode('existing')}
                className={`px-2.5 py-1 rounded-lg font-semibold ${ingMode === 'existing' ? 'bg-[#EA580C] text-white' : 'bg-gray-100'}`}
              >
                Existing
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {ingMode === 'new' ? (
              <>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Ingredient Name</label>
                  <input
                    value={stockForm.name}
                    onChange={(e) => setStockForm({ ...stockForm, name: e.target.value })}
                    placeholder="Basmati Rice"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Unit</label>
                  <select
                    value={stockForm.unit}
                    onChange={(e) => setStockForm({ ...stockForm, unit: e.target.value as typeof stockForm.unit })}
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                  >
                    <option value="grams">Gram</option>
                    <option value="kg">KG</option>
                    <option value="ml">ML</option>
                    <option value="liters">Liter</option>
                    <option value="pieces">Pieces</option>
                    <option value="packets">Packets</option>
                  </select>
                </div>
              </>
            ) : (
              <div className="col-span-2">
                <label className="text-[11px] font-semibold text-gray-600 block mb-1">Select Ingredient</label>
                <select
                  value={stockForm.ingredientId || ingredients[0]?._id || ''}
                  onChange={(e) => setStockForm({ ...stockForm, ingredientId: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                >
                  <option value="">Choose ingredient...</option>
                  {ingredients.map((ing: { _id: string; name: string; unit: string }) => (
                    <option key={ing._id} value={ing._id}>
                      {ing.name} ({ing.unit})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Initial Stock</label>
              <input
                type="number"
                min={1}
                value={stockForm.initialStock}
                onChange={(e) => setStockForm({ ...stockForm, initialStock: Number(e.target.value) })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Minimum Stock</label>
              <input
                type="number"
                min={0}
                value={stockForm.minStockLevel}
                onChange={(e) => setStockForm({ ...stockForm, minStockLevel: Number(e.target.value) })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Purchase Price (₹/kg or L)</label>
              <input
                type="number"
                min={0}
                value={stockForm.purchasePriceRupees}
                onChange={(e) => setStockForm({ ...stockForm, purchasePriceRupees: Number(e.target.value) })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Batch Number</label>
              <input
                value={stockForm.batchNumber}
                onChange={(e) => setStockForm({ ...stockForm, batchNumber: e.target.value })}
                placeholder="BATCH-001"
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Supplier</label>
              <select
                value={stockForm.supplierId}
                onChange={(e) => setStockForm({ ...stockForm, supplierId: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              >
                <option value="">Select Supplier (Optional)</option>
                {suppliers.map((s: { _id: string; name: string }) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Expiry Date</label>
              <input
                type="date"
                value={stockForm.expiryDate}
                onChange={(e) => setStockForm({ ...stockForm, expiryDate: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            {!defaultBranchId && (
              <div className="col-span-2">
                <label className="text-[11px] font-semibold text-gray-600 block mb-1">Branch</label>
                <select
                  value={stockForm.branchId || branches[0]?._id || ''}
                  onChange={(e) => setStockForm({ ...stockForm, branchId: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                >
                  {branches.map((b: { _id: string; name: string }) => (
                    <option key={b._id} value={b._id}>{b.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setShowAddStock(false)}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={() => addStockMut.mutate()}
              disabled={(ingMode === 'new' ? !stockForm.name.trim() : !(stockForm.ingredientId || ingredients[0]?._id)) || addStockMut.isPending}
              className="flex-1 py-2.5 rounded-xl bg-[#EA580C] text-white text-sm font-semibold disabled:opacity-50"
            >
              Save Ingredient Stock
            </button>
          </div>
        </div>
      </ModalPortal>

      {tab === 'recipes' && (
        <RecipeCalculatorTab
          branches={branches}
          ingredients={ingredients}
          defaultBranchId={defaultBranchId}
        />
      )}

      {tab === 'suppliers' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Supplier Name</label>
              <input value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} placeholder="Karnataka Fresh Foods" className="w-full rounded-xl border p-2 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Contact Person</label>
              <input value={supForm.contactPerson} onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })} placeholder="Rajesh Kumar" className="w-full rounded-xl border p-2 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Mobile</label>
              <input value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} placeholder="9000000010" className="w-full rounded-xl border p-2 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Email</label>
              <input value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} placeholder="supplier@example.com" className="w-full rounded-xl border p-2 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Address</label>
              <input value={supForm.address} onChange={(e) => setSupForm({ ...supForm, address: e.target.value })} placeholder="Yeshwanthpur, Bengaluru" className="w-full rounded-xl border p-2 text-xs" />
            </div>
            <button
              onClick={() => createSupplierMut.mutate()}
              disabled={!supForm.name || !supForm.contactPerson || !supForm.phone || !supForm.address}
              className="rounded-xl bg-[#EA580C] text-white text-xs font-semibold py-2 disabled:opacity-50"
            >
              Add Supplier
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suppliers.map((s: { _id: string; name: string; contactPerson: string; phone: string; email?: string; address: string }) => (
              <div key={s._id} className="bg-white rounded-2xl p-5 border border-gray-200">
                <h3 className="font-bold text-sm">{s.name}</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Contact: {s.contactPerson} • {s.phone} {s.email ? `• ${s.email}` : ''}
                </p>
                <p className="text-xs text-gray-400 mt-1">{s.address}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'purchases' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => setShowAddPo(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Create Purchase Order
            </button>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b text-gray-500 uppercase">
                <tr>
                  <th className="p-3.5">PO #</th>
                  <th className="p-3.5">Supplier</th>
                  <th className="p-3.5">Total</th>
                  <th className="p-3.5">Paid / Outstanding</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {purchases.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-gray-400">
                      No purchase orders yet.
                    </td>
                  </tr>
                ) : (
                  purchases.map((po: { _id: string; poNumber: string; supplierId?: { name: string }; totalAmountMinor: number; paidAmountMinor?: number; status: string }) => {
                    const paidMinor = po.paidAmountMinor || 0;
                    const outstandingMinor = Math.max(0, po.totalAmountMinor - paidMinor);
                    return (
                      <tr key={po._id}>
                        <td className="p-3.5 font-bold">{po.poNumber}</td>
                        <td className="p-3.5">{po.supplierId?.name}</td>
                        <td className="p-3.5 font-semibold">{formatCurrency(po.totalAmountMinor)}</td>
                        <td className="p-3.5">
                          <span className="text-emerald-700 font-semibold">{formatCurrency(paidMinor)}</span>
                          {' / '}
                          <span className={outstandingMinor > 0 ? 'text-red-600 font-semibold' : 'text-gray-400'}>
                            {formatCurrency(outstandingMinor)} due
                          </span>
                        </td>
                        <td className="p-3.5">{po.status}</td>
                        <td className="p-3.5 flex flex-wrap gap-1.5">
                          {po.status === 'Pending Approval' && (
                            <button
                              onClick={() => approvePoMut.mutate(po._id)}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold"
                            >
                              Approve
                            </button>
                          )}
                          {po.status !== 'Received' && (
                            <button
                              onClick={() => receivePoMut.mutate(po._id)}
                              className="px-2.5 py-1 rounded-lg bg-[#16A34A] text-white font-semibold"
                            >
                              Verify & Receive
                            </button>
                          )}
                          {outstandingMinor > 0 && (
                            <button
                              onClick={() => {
                                const val = window.prompt(
                                  `Enter payment in ₹ (max ${(outstandingMinor / 100).toFixed(2)}):`,
                                  String(outstandingMinor / 100)
                                );
                                if (val && Number(val) > 0) {
                                  recordPaymentMut.mutate({
                                    poId: po._id,
                                    amountMinor: Math.round(Number(val) * 100),
                                  });
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold"
                            >
                              Record Payment
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalPortal isOpen={showAddPo} onClose={() => setShowAddPo(false)}>
        <div className="bg-white rounded-3xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-3">
          <h3 className="font-bold text-lg">Create Purchase Order</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Supplier</label>
              <select
                value={poForm.supplierId || suppliers[0]?._id || ''}
                onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              >
                {suppliers.map((s: { _id: string; name: string }) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
            {!defaultBranchId && (
              <div>
                <label className="text-[11px] font-semibold text-gray-600 block mb-1">Branch</label>
                <select
                  value={poForm.branchId || branches[0]?._id || ''}
                  onChange={(e) => setPoForm({ ...poForm, branchId: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                >
                  {branches.map((b: { _id: string; name: string }) => (
                    <option key={b._id} value={b._id}>{b.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Order Items</span>
              <button
                type="button"
                onClick={() =>
                  setPoForm((prev) => ({
                    ...prev,
                    items: [...prev.items, { ingredientId: ingredients[0]?._id || '', quantity: 5, unitPriceRupees: 40 }],
                  }))
                }
                className="text-[11px] font-semibold text-[#EA580C]"
              >
                + Add Item
              </button>
            </div>
            <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold text-gray-500 uppercase px-1">
              <span className="col-span-5">Ingredient</span>
              <span className="col-span-2">Qty</span>
              <span className="col-span-3">Price (₹/unit)</span>
              <span className="col-span-2 text-right">Total</span>
            </div>
            {poForm.items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={it.ingredientId || ingredients[0]?._id || ''}
                  onChange={(e) => {
                    const next = [...poForm.items];
                    next[idx] = { ...next[idx], ingredientId: e.target.value };
                    setPoForm({ ...poForm, items: next });
                  }}
                  className="col-span-5 rounded-xl border border-gray-200 p-2 text-xs"
                >
                  {ingredients.map((ing: { _id: string; name: string; unit: string }) => (
                    <option key={ing._id} value={ing._id}>{ing.name} ({ing.unit})</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={it.quantity}
                  onChange={(e) => {
                    const next = [...poForm.items];
                    next[idx] = { ...next[idx], quantity: Number(e.target.value) };
                    setPoForm({ ...poForm, items: next });
                  }}
                  placeholder="Qty"
                  className="col-span-2 rounded-xl border border-gray-200 p-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={it.unitPriceRupees}
                  onChange={(e) => {
                    const next = [...poForm.items];
                    next[idx] = { ...next[idx], unitPriceRupees: Number(e.target.value) };
                    setPoForm({ ...poForm, items: next });
                  }}
                  placeholder="₹"
                  className="col-span-3 rounded-xl border border-gray-200 p-2 text-xs"
                />
                <div className="col-span-2 flex items-center justify-end gap-1 text-xs font-semibold text-gray-700">
                  <span>{formatCurrency(Math.round(it.quantity * it.unitPriceRupees * 100))}</span>
                  {poForm.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPoForm({ ...poForm, items: poForm.items.filter((_, i) => i !== idx) })
                      }
                      className="text-red-500 text-xs ml-1"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
            <div className="flex justify-between items-center pt-2 border-t border-gray-100 text-xs font-bold">
              <span>Grand Total</span>
              <span className="text-[#EA580C] text-sm">
                {formatCurrency(
                  poForm.items.reduce(
                    (sum, it) => sum + Math.round(it.quantity * it.unitPriceRupees * 100),
                    0
                  )
                )}
              </span>
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button onClick={() => setShowAddPo(false)} className="flex-1 py-2.5 rounded-xl border text-sm font-semibold">Cancel</button>
            <button onClick={() => createPoMut.mutate()} className="flex-1 py-2.5 rounded-xl bg-[#EA580C] text-white text-sm font-semibold">Create PO</button>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
}
