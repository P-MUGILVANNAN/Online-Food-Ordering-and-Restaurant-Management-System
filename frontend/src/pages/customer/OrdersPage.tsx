import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, RefreshCw, Search } from 'lucide-react';
import { api } from '../../services/api';
import { Order } from '../../types';
import { formatCurrency, formatDateTime, getStatusColor } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function OrdersPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data: orders = [], isLoading } = useQuery<Order[]>({
    queryKey: ['orders', statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search) params.set('search', search);
      return (await api.get(`/orders?${params.toString()}`)).data.data;
    },
  });

  const reorderMut = useMutation({
    mutationFn: async (orderId: string) => api.post(`/orders/${orderId}/reorder`),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      const unavailable = res.data.data?.unavailable || [];
      dispatch(
        addToast({
          type: 'success',
          message:
            unavailable.length > 0
              ? `Items added. Unavailable: ${unavailable.join(', ')}`
              : 'Items added to cart!',
        })
      );
      navigate('/cart');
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
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <h1 className="font-display text-3xl font-bold text-[#1F2937]">My Orders</h1>
        <div className="flex gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order #..."
              className="pl-9 pr-3 py-2 text-sm rounded-xl bg-white border border-orange-100"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-xl bg-white border border-orange-100"
          >
            <option value="">All Statuses</option>
            <option value="Order Placed">Order Placed</option>
            <option value="Preparing">Preparing</option>
            <option value="Out for Delivery">Out for Delivery</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12">Loading orders...</div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-orange-100">
          <p className="text-gray-500">No orders found.</p>
          <Link to="/menu" className="text-[#EA580C] font-semibold text-sm mt-2 inline-block">
            Order your first meal →
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order._id}
              className="bg-white rounded-2xl p-5 shadow-soft border border-orange-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <Link
                    to={`/orders/${order._id}`}
                    className="font-bold text-base text-[#1F2937] hover:text-[#EA580C]"
                  >
                    {order.orderNumber}
                  </Link>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusColor(
                      order.status
                    )}`}
                  >
                    {order.status}
                  </span>
                  <span className="text-xs uppercase font-semibold text-gray-400">
                    {order.orderType}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {formatDateTime(order.createdAt)} •{' '}
                  {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                </p>
                <p className="text-sm font-bold text-[#EA580C] mt-1.5">
                  {formatCurrency(order.totalMinor)} • {order.paymentStatus}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => downloadInvoice(order._id, order.orderNumber)}
                  className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold hover:border-[#EA580C] flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Invoice
                </button>
                <button
                  onClick={() => reorderMut.mutate(order._id)}
                  className="px-3 py-2 rounded-xl border border-orange-200 text-[#EA580C] text-xs font-semibold hover:bg-orange-50 flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Reorder
                </button>
                <Link
                  to={`/orders/${order._id}`}
                  className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#C2410C]"
                >
                  Track
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
