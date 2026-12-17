import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, Eye } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { Order } from '../../types';
import { formatDateTime } from '../../utils/format';
import { OrderDetailsModal } from '../../components/common/OrderDetailsModal';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function KitchenPreparingOrdersPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const { data: orders = [], isLoading } = useQuery<Order[]>({
    queryKey: ['kitchen-orders'],
    queryFn: async () => (await api.get('/kitchen/orders')).data.data,
    refetchInterval: 20000,
  });

  useEffect(() => {
    const socket = getSocket();
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
    socket.on('order:updated', refresh);
    return () => {
      socket.off('order:updated', refresh);
    };
  }, [queryClient]);

  const markReadyMut = useMutation({
    mutationFn: async (id: string) =>
      api.patch(`/orders/${id}/status`, { status: 'Ready for Pickup' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-stats'] });
      dispatch(addToast({ type: 'success', message: 'Order marked ready — moved to Ready Orders' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Could not update order' })
      );
    },
  });

  const preparing = orders.filter((o) => o.status === 'Preparing');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F2937]">Preparing Orders</h1>
        <p className="text-xs text-gray-500">
          Track live preparation timers, check off prepared dishes, and mark orders ready for pickup
        </p>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-sm text-gray-500">Loading preparing orders...</div>
      ) : preparing.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-200 text-gray-500 text-sm">
          No orders currently in preparation.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {preparing.map((order) => {
            const startMs = new Date(order.updatedAt || order.createdAt).getTime();
            const elapsedMins = Math.max(0, Math.floor((now - startMs) / 60000));
            const isDelayed = elapsedMins > order.estimatedPrepMinutes;
            return (
              <div
                key={order._id}
                className={`bg-white rounded-2xl p-5 border shadow-sm flex flex-col justify-between space-y-4 ${
                  isDelayed ? 'border-red-300 ring-1 ring-red-100' : 'border-orange-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-base text-[#EA580C]">
                      {order.orderNumber}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${
                        isDelayed ? 'bg-red-100 text-red-700' : 'bg-orange-50 text-[#EA580C]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" /> {elapsedMins}m / {order.estimatedPrepMinutes}m
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-gray-100 text-gray-700">
                      {order.orderType}
                      {order.tableId ? ` • ${order.tableId.tableNumber}` : ''}
                    </span>
                    {isDelayed && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Delayed
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-gray-500">
                    Started: {formatDateTime(order.updatedAt || order.createdAt)}
                  </p>

                  {/* Interactive Food Item Checklist */}
                  <div className="space-y-2 border-t border-gray-100 pt-3">
                    {order.items.map((item, idx) => {
                      const key = `${order._id}-${idx}`;
                      const done = Boolean(checkedItems[key]);
                      return (
                        <label
                          key={key}
                          className={`flex items-start gap-2.5 p-2 rounded-xl border cursor-pointer text-xs ${
                            done ? 'bg-emerald-50 border-emerald-200 line-through text-gray-500' : 'border-gray-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() => setCheckedItems((p) => ({ ...p, [key]: !done }))}
                            className="mt-0.5 accent-[#16A34A]"
                          />
                          <div className="flex-1">
                            <span className="font-bold text-[#EA580C]">{item.quantity}×</span>{' '}
                            <span className="font-semibold">{item.name}</span>
                            {item.variationName && ` (${item.variationName})`}
                            {item.specialInstructions && (
                              <div className="text-[11px] text-red-700 mt-0.5 no-underline">
                                Note: {item.specialInstructions}
                              </div>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 flex gap-2">
                  <button
                    onClick={() => setSelectedOrder(order)}
                    className="p-2.5 rounded-xl border border-gray-200 hover:border-[#EA580C]"
                    title="View Order Details"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => markReadyMut.mutate(order._id)}
                    disabled={markReadyMut.isPending}
                    className="flex-1 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Mark as Ready
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <OrderDetailsModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />
    </div>
  );
}
