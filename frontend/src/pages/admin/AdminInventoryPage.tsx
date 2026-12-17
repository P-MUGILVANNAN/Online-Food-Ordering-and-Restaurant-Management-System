import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function AdminInventoryPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'stock' | 'suppliers' | 'purchases'>('stock');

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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Inventory, Suppliers & Purchases</h1>
        <div className="flex gap-2">
          {(['stock', 'suppliers', 'purchases'] as const).map((t) => (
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
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Ingredient</th>
                <th className="p-3.5">Branch</th>
                <th className="p-3.5">Available</th>
                <th className="p-3.5">Reserved</th>
                <th className="p-3.5">Min Level</th>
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
      )}

      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {suppliers.map((s: { _id: string; name: string; contactPerson: string; phone: string; address: string }) => (
            <div key={s._id} className="bg-white rounded-2xl p-5 border border-gray-200">
              <h3 className="font-bold text-sm">{s.name}</h3>
              <p className="text-xs text-gray-500 mt-1">
                Contact: {s.contactPerson} • {s.phone}
              </p>
              <p className="text-xs text-gray-400 mt-1">{s.address}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'purchases' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">PO #</th>
                <th className="p-3.5">Supplier</th>
                <th className="p-3.5">Total</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-gray-400">
                    No purchase orders yet.
                  </td>
                </tr>
              ) : (
                purchases.map((po: { _id: string; poNumber: string; supplierId?: { name: string }; totalAmountMinor: number; status: string }) => (
                  <tr key={po._id}>
                    <td className="p-3.5 font-bold">{po.poNumber}</td>
                    <td className="p-3.5">{po.supplierId?.name}</td>
                    <td className="p-3.5 font-semibold">{formatCurrency(po.totalAmountMinor)}</td>
                    <td className="p-3.5">{po.status}</td>
                    <td className="p-3.5">
                      {po.status !== 'Received' && (
                        <button
                          onClick={() => receivePoMut.mutate(po._id)}
                          className="px-3 py-1 rounded-lg bg-[#16A34A] text-white font-semibold"
                        >
                          Verify & Receive
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
