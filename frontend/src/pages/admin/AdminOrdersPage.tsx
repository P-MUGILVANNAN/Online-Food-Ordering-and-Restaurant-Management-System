import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Kanban, List, Printer } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { Order } from '../../types';
import { formatCurrency, formatDateTime, getStatusColor } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

const KANBAN_COLS = ['Order Placed', 'Order Confirmed', 'Preparing', 'Ready for Pickup', 'Out for Delivery'];

export function AdminOrdersPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [view, setView] = useState<'list' | 'kanban'>('list');
  const [statusFilter, setStatusFilter] = useState('');

  const { data: orders = [], isLoading } = useQuery<Order[]>({
    queryKey: ['admin-orders', statusFilter],
    queryFn: async () =>
      (await api.get(`/orders?limit=50${statusFilter ? `&status=${statusFilter}` : ''}`)).data
        .data,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['admin-delivery-partners'],
    queryFn: async () => (await api.get('/employees?designation=Delivery Partner')).data.data,
  });

  useEffect(() => {
    const socket = getSocket();
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      dispatch(addToast({ type: 'success', message: 'Order status updated' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Status update failed' })
      );
    },
  });

  const assignPartnerMut = useMutation({
    mutationFn: async ({ orderId, deliveryPartnerId }: { orderId: string; deliveryPartnerId: string }) =>
      api.post('/deliveries/assign', { orderId, deliveryPartnerId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      dispatch(addToast({ type: 'success', message: 'Delivery partner assigned' }));
    },
  });

  const refundMut = useMutation({
    mutationFn: async (orderId: string) =>
      api.post('/refunds', { orderId, reason: 'Admin initiated refund' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      dispatch(addToast({ type: 'success', message: 'Refund processed' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(addToast({ type: 'error', message: err.response?.data?.message || 'Refund failed' }));
    },
  });

  const downloadInvoice = async (orderId: string, orderNumber: string) => {
    const res = await api.get(`/invoices/${orderId}/pdf`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `invoice-${orderNumber}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold">Order Management</h1>
        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="">All Statuses</option>
            {KANBAN_COLS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <div className="flex rounded-xl border border-gray-200 bg-white p-1">
            <button
              onClick={() => setView('list')}
              className={`p-1.5 rounded-lg ${view === 'list' ? 'bg-[#EA580C] text-white' : 'text-gray-500'}`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setView('kanban')}
              className={`p-1.5 rounded-lg ${view === 'kanban' ? 'bg-[#EA580C] text-white' : 'text-gray-500'}`}
              title="Kanban View"
            >
              <Kanban className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12">Loading orders...</div>
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {KANBAN_COLS.map((col) => {
            const colOrders = orders.filter((o) => o.status === col);
            return (
              <div key={col} className="bg-gray-100/80 rounded-2xl p-3 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-gray-700">{col}</span>
                  <span className="text-xs font-bold bg-white px-2 py-0.5 rounded-full">
                    {colOrders.length}
                  </span>
                </div>
                {colOrders.map((o) => (
                  <div key={o._id} className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 space-y-2">
                    <div className="flex justify-between text-xs font-bold">
                      <span>{o.orderNumber}</span>
                      <span className="text-[#EA580C]">{formatCurrency(o.totalMinor)}</span>
                    </div>
                    <p className="text-[11px] text-gray-500">
                      {o.customerInfo.name} • {o.orderType}
                    </p>
                    <p className="text-[11px] text-gray-600 line-clamp-2">
                      {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </p>
                    {col === 'Order Placed' && (
                      <div className="flex gap-1.5 pt-1">
                        <button
                          onClick={() => statusMut.mutate({ id: o._id, status: 'Order Confirmed' })}
                          className="flex-1 py-1 rounded-lg bg-[#16A34A] text-white text-[11px] font-semibold"
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => statusMut.mutate({ id: o._id, status: 'Rejected' })}
                          className="py-1 px-2 rounded-lg bg-red-50 text-red-600 text-[11px] font-semibold"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase">
              <tr>
                <th className="p-3.5">Order</th>
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Items</th>
                <th className="p-3.5">Total</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Delivery Partner</th>
                <th className="p-3.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.map((o) => (
                <tr key={o._id} className="hover:bg-gray-50/70">
                  <td className="p-3.5">
                    <div className="font-bold">{o.orderNumber}</div>
                    <div className="text-[11px] text-gray-400">{formatDateTime(o.createdAt)}</div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold">{o.customerInfo.name}</div>
                    <div className="text-[11px] text-gray-500 uppercase">{o.orderType}</div>
                  </td>
                  <td className="p-3.5 max-w-xs truncate">
                    {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                  </td>
                  <td className="p-3.5 font-bold">
                    {formatCurrency(o.totalMinor)}
                    <div className="text-[10px] font-normal text-gray-500">
                      {o.paymentMethod.toUpperCase()} • {o.paymentStatus}
                    </div>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusColor(
                        o.status
                      )}`}
                    >
                      {o.status}
                    </span>
                  </td>
                  <td className="p-3.5">
                    {o.orderType === 'delivery' ? (
                      <select
                        value={o.assignedDeliveryPartnerId?._id || ''}
                        onChange={(e) =>
                          e.target.value &&
                          assignPartnerMut.mutate({ orderId: o._id, deliveryPartnerId: e.target.value })
                        }
                        className="rounded-lg border border-gray-200 p-1.5 text-[11px]"
                      >
                        <option value="">Assign Rider</option>
                        {employees.map((emp: { userId?: { _id: string; name: string } }) =>
                          emp.userId?._id ? (
                            <option key={emp.userId._id} value={emp.userId._id}>
                              {emp.userId.name}
                            </option>
                          ) : null
                        )}
                      </select>
                    ) : (
                      <span className="text-[11px] text-gray-400 italic">Not Applicable ({o.orderType})</span>
                    )}
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-1.5">
                      {o.status === 'Order Placed' && (
                        <button
                          onClick={() => statusMut.mutate({ id: o._id, status: 'Order Confirmed' })}
                          className="px-2.5 py-1 rounded-lg bg-[#16A34A] text-white font-semibold"
                        >
                          Confirm
                        </button>
                      )}
                      {o.status === 'Order Confirmed' && (
                        <button
                          onClick={() => statusMut.mutate({ id: o._id, status: 'Preparing' })}
                          className="px-2.5 py-1 rounded-lg bg-[#EA580C] text-white font-semibold"
                        >
                          Prepare
                        </button>
                      )}
                      {o.status === 'Preparing' && (
                        <button
                          onClick={() => statusMut.mutate({ id: o._id, status: 'Ready for Pickup' })}
                          className="px-2.5 py-1 rounded-lg bg-purple-600 text-white font-semibold"
                        >
                          Ready
                        </button>
                      )}
                      {o.status === 'Ready for Pickup' && (
                        <button
                          onClick={() =>
                            statusMut.mutate({
                              id: o._id,
                              status: o.orderType === 'delivery' ? 'Out for Delivery' : 'Delivered',
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold"
                        >
                          {o.orderType === 'delivery' ? 'Out for Delivery' : 'Complete'}
                        </button>
                      )}
                      {o.paymentStatus === 'Paid' && (
                        <button
                          onClick={() => refundMut.mutate(o._id)}
                          className="px-2 py-1 rounded-lg border border-red-200 text-red-600 font-semibold"
                        >
                          Refund
                        </button>
                      )}
                      <button
                        onClick={() => downloadInvoice(o._id, o.orderNumber)}
                        className="p-1.5 rounded-lg border border-gray-200 hover:border-[#EA580C]"
                        title="Download Invoice"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => window.print()}
                        className="p-1.5 rounded-lg border border-gray-200 hover:border-[#EA580C]"
                        title="Print KOT"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
