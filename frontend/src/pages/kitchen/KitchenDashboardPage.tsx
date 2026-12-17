import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, Clock, Flame } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { Order } from '../../types';
import { formatDateTime, getStatusColor } from '../../utils/format';
import { DashboardSkeleton } from '../../components/common/Skeletons';

const PIE_COLORS = ['#EA580C', '#F59E0B', '#16A34A', '#3B82F6', '#8B5CF6', '#EF4444'];

export function KitchenDashboardPage() {
  const queryClient = useQueryClient();

  const { data: statsData, isLoading: loadingStats } = useQuery({
    queryKey: ['kitchen-stats'],
    queryFn: async () => (await api.get('/kitchen/stats')).data.data,
    refetchInterval: 30000,
  });

  const { data: queue = [] } = useQuery<Order[]>({
    queryKey: ['kitchen-orders'],
    queryFn: async () => (await api.get('/kitchen/orders')).data.data,
    refetchInterval: 30000,
  });

  useEffect(() => {
    const socket = getSocket();
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['kitchen-stats'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
    };
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    return () => {
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
    };
  }, [queryClient]);

  if (loadingStats) {
    return <DashboardSkeleton />;
  }

  const kpis = statsData?.kpis || {};
  const charts = statsData?.charts || {};
  const recentCompleted: Order[] = statsData?.recentCompleted || [];

  const kpiCards = [
    { label: "Today's Orders", value: kpis.todayOrders ?? 0 },
    { label: 'New Orders', value: kpis.newOrders ?? 0, accent: 'text-amber-600' },
    { label: 'Preparing Orders', value: kpis.preparingOrders ?? 0, accent: 'text-[#EA580C]' },
    { label: 'Ready Orders', value: kpis.readyOrders ?? 0, accent: 'text-purple-600' },
    { label: 'Completed Orders', value: kpis.completedOrders ?? 0, accent: 'text-[#16A34A]' },
    { label: 'Avg Prep Time', value: `${kpis.avgPrepMinutes ?? 0} mins` },
  ];

  const incomingPreview = queue
    .filter((o) => ['Order Placed', 'Order Confirmed'].includes(o.status))
    .slice(0, 4);

  const priorityOrders = queue.filter((o) => {
    const elapsed = (Date.now() - new Date(o.createdAt).getTime()) / 60000;
    return elapsed >= 20;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1F2937]">Kitchen Dashboard</h1>
          <p className="text-xs text-gray-500">
            Today’s live branch kitchen performance, queue summary, and hourly activity
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/kitchen/incoming-orders"
            className="px-3.5 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5" /> Incoming ({kpis.newOrders ?? 0})
          </Link>
          <Link
            to="/kitchen/preparing-orders"
            className="px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-xs font-semibold flex items-center gap-1.5 hover:border-[#EA580C]"
          >
            <Flame className="w-3.5 h-3.5 text-[#EA580C]" /> Preparing ({kpis.preparingOrders ?? 0})
          </Link>
          <Link
            to="/kitchen/ready-orders"
            className="px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-xs font-semibold flex items-center gap-1.5 hover:border-[#16A34A]"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" /> Ready ({kpis.readyOrders ?? 0})
          </Link>
        </div>
      </div>

      {/* KPI Cards (ONLY on Dashboard) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {kpiCards.map((k) => (
          <div key={k.label} className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm">
            <p className="text-xs text-gray-500 font-medium">{k.label}</p>
            <p className={`font-display text-2xl font-bold mt-1 ${k.accent || 'text-[#1F2937]'}`}>
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* Live Summary & Priority Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-[#1F2937]">Recent Incoming Orders</h2>
            <Link
              to="/kitchen/incoming-orders"
              className="text-xs font-semibold text-[#EA580C] flex items-center gap-1 hover:underline"
            >
              Manage <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {incomingPreview.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No pending incoming orders.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {incomingPreview.map((o) => (
                <div key={o._id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-[#EA580C]">{o.orderNumber}</span>
                    <span className="text-gray-500 ml-2">
                      {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusColor(
                      o.status
                    )}`}
                  >
                    {o.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-[#1F2937] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-red-500" /> Priority & Delayed Queue (20m+)
            </h2>
            <Link
              to="/kitchen/preparing-orders"
              className="text-xs font-semibold text-[#EA580C] flex items-center gap-1 hover:underline"
            >
              Open Queue <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {priorityOrders.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">
              All active orders are within target prep time.
            </p>
          ) : (
            <div className="space-y-2">
              {priorityOrders.slice(0, 4).map((o) => (
                <div
                  key={o._id}
                  className="p-2.5 rounded-xl bg-red-50 border border-red-100 flex items-center justify-between text-xs"
                >
                  <span className="font-bold text-red-800">
                    {o.orderNumber} ({o.orderType})
                  </span>
                  <span className="text-red-700 font-semibold">{o.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Charts (ONLY on Dashboard) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Order Status Distribution (All Branch Orders)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.statusDistribution || []}
                  dataKey="count"
                  nameKey="_id"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                >
                  {(charts.statusDistribution || []).map((_: unknown, idx: number) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Hourly Order Activity (Last 24 Hours)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.hourlyActivity || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="orders" name="Orders Received" fill="#EA580C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Completed Orders */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <span className="font-bold text-sm">Recent Ready / Completed Orders</span>
          <Link to="/kitchen/order-history" className="text-xs font-semibold text-[#EA580C]">
            Full History →
          </Link>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b text-gray-500 uppercase">
            <tr>
              <th className="p-3">Order #</th>
              <th className="p-3">Type</th>
              <th className="p-3">Items</th>
              <th className="p-3">Status</th>
              <th className="p-3">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {recentCompleted.map((o) => (
              <tr key={o._id}>
                <td className="p-3 font-bold">{o.orderNumber}</td>
                <td className="p-3 uppercase">{o.orderType}</td>
                <td className="p-3 max-w-xs truncate">
                  {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                </td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusColor(
                      o.status
                    )}`}
                  >
                    {o.status}
                  </span>
                </td>
                <td className="p-3 text-gray-500">{formatDateTime(o.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
