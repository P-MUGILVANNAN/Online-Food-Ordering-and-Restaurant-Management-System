import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, Search } from 'lucide-react';
import { api } from '../../services/api';
import { Order } from '../../types';
import { formatDateTime } from '../../utils/format';
import { OrderDetailsModal } from '../../components/common/OrderDetailsModal';

export function DeliveryCompletedDeliveriesPage() {
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const { data: res, isLoading } = useQuery({
    queryKey: ['deliveries', 'completed', search, startDate, endDate, sort, page],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('statusGroup', 'completed');
      if (search) params.set('search', search);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', '15');
      return (await api.get(`/deliveries?${params.toString()}`)).data;
    },
  });

  const deliveries = res?.data || [];
  const meta = res?.meta || { page: 1, totalPages: 1 };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F2937]">Completed Deliveries</h1>
        <p className="text-xs text-gray-500">
          Successfully delivered orders with pickup, completion, and duration details
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order # or customer..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-gray-200"
          />
        </div>
        <input
          type="date"
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-gray-200 px-3 py-2 text-xs"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => {
            setEndDate(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-gray-200 px-3 py-2 text-xs"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-xl border border-gray-200 px-3 py-2 text-xs"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b text-gray-500 uppercase">
            <tr>
              <th className="p-3.5">Order #</th>
              <th className="p-3.5">Customer</th>
              <th className="p-3.5">Delivery Area</th>
              <th className="p-3.5">Pickup Time</th>
              <th className="p-3.5">Delivered Time</th>
              <th className="p-3.5">Duration</th>
              <th className="p-3.5">Payment</th>
              <th className="p-3.5">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-gray-400">
                  Loading completed deliveries...
                </td>
              </tr>
            ) : deliveries.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-gray-400">
                  No completed deliveries found.
                </td>
              </tr>
            ) : (
              deliveries.map((d: {
                _id: string;
                assignedAt: string;
                pickedUpAt?: string;
                deliveredAt?: string;
                orderId: Order;
              }) => {
                const startMs = new Date(d.pickedUpAt || d.assignedAt).getTime();
                const endMs = d.deliveredAt ? new Date(d.deliveredAt).getTime() : startMs;
                const mins = Math.max(1, Math.round((endMs - startMs) / 60000));
                return (
                  <tr key={d._id} className="hover:bg-gray-50">
                    <td className="p-3.5 font-bold">{d.orderId?.orderNumber}</td>
                    <td className="p-3.5">{d.orderId?.customerInfo?.name}</td>
                    <td className="p-3.5">
                      {d.orderId?.deliveryAddress?.city || d.orderId?.deliveryAddress?.line1 || '—'}
                    </td>
                    <td className="p-3.5 text-gray-500">
                      {d.pickedUpAt ? formatDateTime(d.pickedUpAt) : formatDateTime(d.assignedAt)}
                    </td>
                    <td className="p-3.5 text-gray-500">
                      {d.deliveredAt ? formatDateTime(d.deliveredAt) : '—'}
                    </td>
                    <td className="p-3.5 font-semibold">{mins} mins</td>
                    <td className="p-3.5 uppercase">{d.orderId?.paymentMethod}</td>
                    <td className="p-3.5">
                      <button
                        onClick={() => setSelectedOrder(d.orderId)}
                        className="px-2.5 py-1 rounded-lg border border-gray-200 hover:border-[#EA580C] flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3.5 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs font-medium">
            Page {meta.page} of {meta.totalPages}
          </span>
          <button
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3.5 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      <OrderDetailsModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />
    </div>
  );
}
