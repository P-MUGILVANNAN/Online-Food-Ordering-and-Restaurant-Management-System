import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bike, CheckCircle2, Eye, ShoppingBag, Utensils } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { Order } from '../../types';
import { formatDateTime } from '../../utils/format';
import { OrderDetailsModal } from '../../components/common/OrderDetailsModal';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function KitchenReadyOrdersPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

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

  // Only permitted for takeaway / dine-in completion; delivery orders must be completed by delivery partner OTP
  const completeNonDeliveryMut = useMutation({
    mutationFn: async (id: string) => api.patch(`/orders/${id}/status`, { status: 'Delivered' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-stats'] });
      dispatch(addToast({ type: 'success', message: 'Order handoff completed' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(addToast({ type: 'error', message: err.response?.data?.message || 'Action failed' }));
    },
  });

  const readyOrders = orders.filter((o) => o.status === 'Ready for Pickup');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F2937]">Ready Orders</h1>
        <p className="text-xs text-gray-500">
          Orders completed by the kitchen awaiting delivery partner pickup, customer collection, or
          table serving
        </p>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-sm text-gray-500">Loading ready orders...</div>
      ) : readyOrders.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-200 text-gray-500 text-sm">
          No orders currently awaiting pickup or serving.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {readyOrders.map((order) => (
            <div
              key={order._id}
              className="bg-white rounded-2xl p-5 border border-purple-200 shadow-sm flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-base text-[#EA580C]">
                    {order.orderNumber}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800">
                    Ready for Pickup
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                  {order.orderType === 'delivery' && <Bike className="w-4 h-4 text-[#EA580C]" />}
                  {order.orderType === 'takeaway' && <ShoppingBag className="w-4 h-4 text-[#EA580C]" />}
                  {order.orderType === 'dine-in' && <Utensils className="w-4 h-4 text-[#EA580C]" />}
                  <span className="uppercase">
                    {order.orderType}
                    {order.tableId ? ` • Table ${order.tableId.tableNumber}` : ''}
                  </span>
                </div>

                <p className="text-[11px] text-gray-500">
                  Ready Since: {formatDateTime(order.updatedAt)}
                </p>

                {order.orderType === 'delivery' && (
                  <p className="text-xs text-gray-600 bg-gray-50 p-2 rounded-xl">
                    Delivery Partner:{' '}
                    <strong>
                      {order.assignedDeliveryPartnerId?.name || 'Awaiting Partner Assignment'}
                    </strong>
                  </p>
                )}

                <div className="space-y-1 border-t border-gray-100 pt-2.5 text-xs">
                  {order.items.map((i, idx) => (
                    <div key={idx}>
                      <span className="font-bold text-[#EA580C]">{i.quantity}×</span> {i.name}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex gap-2 items-center">
                <button
                  onClick={() => setSelectedOrder(order)}
                  className="p-2.5 rounded-xl border border-gray-200 hover:border-[#EA580C]"
                  title="View Order Details"
                >
                  <Eye className="w-4 h-4" />
                </button>
                {order.orderType === 'delivery' ? (
                  <div className="flex-1 text-center py-2 px-3 rounded-xl bg-amber-50 text-amber-800 text-[11px] font-semibold">
                    Awaiting Rider Pickup
                  </div>
                ) : (
                  <button
                    onClick={() => completeNonDeliveryMut.mutate(order._id)}
                    className="flex-1 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {order.orderType === 'takeaway' ? 'Collected' : 'Served'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <OrderDetailsModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />
    </div>
  );
}
