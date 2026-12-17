import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock, Eye, MapPin, Store } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { Order } from '../../types';
import { formatCurrency, formatDateTime, getStatusColor } from '../../utils/format';
import { OrderDetailsModal } from '../../components/common/OrderDetailsModal';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function DeliveryAssignedOrdersPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const { data: res, isLoading } = useQuery({
    queryKey: ['deliveries', 'assigned'],
    queryFn: async () => (await api.get('/deliveries?statusGroup=assigned')).data.data,
    refetchInterval: 15000,
  });

  useEffect(() => {
    const socket = getSocket();
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['deliveries'] });
    socket.on('order:updated', refresh);
    socket.on('notification:new', refresh);
    return () => {
      socket.off('order:updated', refresh);
      socket.off('notification:new', refresh);
    };
  }, [queryClient]);

  const updateMut = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/deliveries/${id}/status`, { status }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      queryClient.invalidateQueries({ queryKey: ['delivery-stats'] });
      dispatch(
        addToast({
          type: 'success',
          message:
            vars.status === 'Out for Delivery'
              ? 'Pickup confirmed — moved to Active Deliveries'
              : 'Assignment accepted',
        })
      );
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(addToast({ type: 'error', message: err.response?.data?.message || 'Action failed' }));
    },
  });

  const deliveries = res || [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F2937]">Assigned Orders</h1>
        <p className="text-xs text-gray-500">
          Accept assignments and confirm pickup once kitchen preparation is completed
        </p>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-sm text-gray-500">Loading assigned orders...</div>
      ) : deliveries.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-200 text-gray-500 text-sm">
          No orders currently awaiting acceptance or pickup.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {deliveries.map((d: {
            _id: string;
            status: string;
            assignedAt: string;
            branchId?: { name: string; address?: { line1: string; city: string }; phone?: string };
            orderId: Order;
          }) => {
            const isKitchenReady = d.orderId?.status === 'Ready for Pickup';
            return (
              <div
                key={d._id}
                className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-base text-[#EA580C]">
                      {d.orderId?.orderNumber}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStatusColor(
                        d.status
                      )}`}
                    >
                      {d.status}
                    </span>
                  </div>

                  <div className="text-[11px] text-gray-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#EA580C]" />
                    <span>Assigned: {formatDateTime(d.assignedAt)}</span>
                  </div>

                  <div className="bg-gray-50 rounded-xl p-3 text-xs space-y-1">
                    <div className="font-semibold text-[#1F2937] flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#EA580C]" />
                      {d.branchId?.name || 'Restaurant Branch'}
                    </div>
                    {d.branchId?.address?.line1 && (
                      <p className="text-gray-500">
                        Pickup: {d.branchId.address.line1}, {d.branchId.address.city}
                      </p>
                    )}
                    <p className="text-[11px] font-semibold">
                      Kitchen Status:{' '}
                      <span className={isKitchenReady ? 'text-[#16A34A]' : 'text-amber-600'}>
                        {d.orderId?.status}
                      </span>
                    </p>
                  </div>

                  <div className="text-xs text-gray-600 space-y-1">
                    <p className="flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
                      <span>
                        Deliver to: {d.orderId?.deliveryAddress?.line1},{' '}
                        {d.orderId?.deliveryAddress?.city}{' '}
                        {d.orderId?.deliveryAddress?.postalCode}
                      </span>
                    </p>
                    {d.orderId?.deliveryInstructions && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-lg">
                        Instructions: {d.orderId.deliveryInstructions}
                      </p>
                    )}
                    <p className="font-bold text-sm text-[#1F2937] pt-1">
                      {formatCurrency(d.orderId?.totalMinor || 0)} •{' '}
                      {d.orderId?.paymentMethod?.toUpperCase()} ({d.orderId?.paymentStatus})
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 flex gap-2">
                  <button
                    onClick={() => setSelectedOrder(d.orderId)}
                    className="p-2.5 rounded-xl border border-gray-200 hover:border-[#EA580C]"
                    title="View Order Details"
                  >
                    <Eye className="w-4 h-4" />
                  </button>

                  {d.status === 'Assigned' ? (
                    <button
                      onClick={() => updateMut.mutate({ id: d._id, status: 'Accepted' })}
                      className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
                    >
                      Accept Assignment
                    </button>
                  ) : (
                    <button
                      disabled={!isKitchenReady || updateMut.isPending}
                      onClick={() => updateMut.mutate({ id: d._id, status: 'Out for Delivery' })}
                      className="flex-1 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-gray-200 disabled:text-gray-500 text-white font-bold text-xs"
                    >
                      {isKitchenReady ? 'Confirm Pickup' : 'Awaiting Kitchen Ready'}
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
