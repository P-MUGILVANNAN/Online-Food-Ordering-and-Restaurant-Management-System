import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, Eye, Flame, Search } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { Order } from '../../types';
import { formatDateTime, getStatusColor } from '../../utils/format';
import { OrderDetailsModal } from '../../components/common/OrderDetailsModal';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function KitchenIncomingOrdersPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [orderType, setOrderType] = useState('');
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>('oldest');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const { data: orders = [], isLoading } = useQuery<Order[]>({
    queryKey: ['kitchen-orders'],
    queryFn: async () => (await api.get('/kitchen/orders')).data.data,
    refetchInterval: 20000,
  });

  useEffect(() => {
    const socket = getSocket();
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    return () => {
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
    };
  }, [queryClient]);

  const statusMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/orders/${id}/status`, { status }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-stats'] });
      dispatch(
        addToast({
          type: 'success',
          message:
            vars.status === 'Preparing'
              ? 'Preparation started — moved to Preparing Orders'
              : 'Order accepted',
        })
      );
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Action failed' })
      );
    },
  });

  const incoming = orders
    .filter((o) => ['Order Placed', 'Order Confirmed'].includes(o.status))
    .filter((o) => !search.trim() || o.orderNumber.toLowerCase().includes(search.toLowerCase()))
    .filter((o) => !orderType || o.orderType === orderType)
    .filter((o) => {
      if (!priorityOnly) return true;
      const elapsed = (Date.now() - new Date(o.createdAt).getTime()) / 60000;
      return elapsed >= 15;
    })
    .sort((a, b) =>
      sortOrder === 'oldest'
        ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F2937]">Incoming Orders</h1>
        <p className="text-xs text-gray-500">
          Accept incoming orders and start preparation to move them to the Preparing queue
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-gray-200"
          />
        </div>
        <select
          value={orderType}
          onChange={(e) => setOrderType(e.target.value)}
          className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Order Types</option>
          <option value="delivery">Delivery</option>
          <option value="takeaway">Takeaway</option>
          <option value="dine-in">Dine-In</option>
        </select>
        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'oldest' | 'newest')}
          className="rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold"
        >
          <option value="oldest">Oldest Received First</option>
          <option value="newest">Newest Received First</option>
        </select>
        <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={priorityOnly}
            onChange={(e) => setPriorityOnly(e.target.checked)}
            className="accent-[#EA580C]"
          />
          Priority Only (15m+)
        </label>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-sm text-gray-500">Loading incoming orders...</div>
      ) : incoming.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-200 text-gray-500 text-sm">
          No incoming orders awaiting preparation.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {incoming.map((order) => {
            const elapsedMins = Math.max(
              0,
              Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000)
            );
            const isPriority = elapsedMins >= 15;
            return (
              <div
                key={order._id}
                className={`bg-white rounded-2xl p-5 border shadow-sm flex flex-col justify-between space-y-4 ${
                  isPriority ? 'border-red-300' : 'border-gray-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-base text-[#EA580C]">
                      {order.orderNumber}
                    </span>
                    <span className="text-[11px] font-semibold text-gray-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#EA580C]" /> {elapsedMins}m ago
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusColor(
                        order.status
                      )}`}
                    >
                      {order.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-gray-100 text-gray-700">
                      {order.orderType}
                      {order.tableId ? ` • ${order.tableId.tableNumber}` : ''}
                    </span>
                    {isPriority && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700 flex items-center gap-1">
                        <Flame className="w-3 h-3" /> Priority
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] text-gray-500">
                    Received: {formatDateTime(order.createdAt)} • Est. Prep:{' '}
                    <strong>{order.estimatedPrepMinutes} mins</strong>
                  </div>

                  <div className="space-y-2 border-t border-gray-100 pt-2.5">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="text-xs">
                        <div className="font-semibold">
                          <span className="text-[#EA580C] font-bold">{item.quantity}×</span>{' '}
                          {item.name}
                          {item.variationName && (
                            <span className="text-gray-400"> ({item.variationName})</span>
                          )}
                        </div>
                        {item.addons?.length > 0 && (
                          <div className="text-[11px] text-gray-500">
                            + {item.addons.map((a) => a.name).join(', ')}
                          </div>
                        )}
                        {item.specialInstructions && (
                          <div className="text-[11px] text-red-700 bg-red-50 px-2 py-1 rounded mt-1">
                            Note: {item.specialInstructions}
                          </div>
                        )}
                      </div>
                    ))}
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
                  {order.status === 'Order Placed' ? (
                    <button
                      onClick={() =>
                        statusMut.mutate({ id: order._id, status: 'Order Confirmed' })
                      }
                      className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
                    >
                      Accept Order
                    </button>
                  ) : (
                    <button
                      onClick={() => statusMut.mutate({ id: order._id, status: 'Preparing' })}
                      className="flex-1 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs"
                    >
                      Start Preparation
                    </button>
                  )}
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
