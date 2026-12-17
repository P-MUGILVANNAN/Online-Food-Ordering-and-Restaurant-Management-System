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
import { ArrowRight, ClipboardList, Navigation } from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { formatCurrency, formatDateTime, getStatusColor } from '../../utils/format';
import { DashboardSkeleton } from '../../components/common/Skeletons';

const PIE_COLORS = ['#EA580C', '#F59E0B', '#16A34A', '#3B82F6', '#EF4444'];

export function DeliveryDashboardPage() {
  const queryClient = useQueryClient();

  const { data: statsData, isLoading: loadingStats } = useQuery({
    queryKey: ['delivery-stats'],
    queryFn: async () => (await api.get('/deliveries/stats')).data.data,
    refetchInterval: 30000,
  });

  const { data: deliveriesRes } = useQuery({
    queryKey: ['my-deliveries', 'dashboard'],
    queryFn: async () => (await api.get('/deliveries?limit=20')).data.data,
    refetchInterval: 20000,
  });

  useEffect(() => {
    const socket = getSocket();
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-stats'] });
      queryClient.invalidateQueries({ queryKey: ['my-deliveries'] });
    };
    socket.on('order:updated', refresh);
    socket.on('notification:new', refresh);
    return () => {
      socket.off('order:updated', refresh);
      socket.off('notification:new', refresh);
    };
  }, [queryClient]);

  if (loadingStats) {
    return <DashboardSkeleton />;
  }

  const kpis = statsData?.kpis || {};
  const charts = statsData?.charts || {};
  const deliveries = deliveriesRes || [];

  const kpiCards = [
    { label: "Today's Assigned", value: kpis.todayAssigned ?? 0 },
    { label: 'Pending Pickups', value: kpis.pendingPickups ?? 0, accent: 'text-amber-600' },
    { label: 'Active Deliveries', value: kpis.activeDeliveries ?? 0, accent: 'text-[#EA580C]' },
    { label: 'Completed', value: kpis.completedDeliveries ?? 0, accent: 'text-[#16A34A]' },
    { label: 'Failed', value: kpis.failedDeliveries ?? 0, accent: 'text-red-600' },
    { label: 'Avg Delivery Time', value: `${kpis.avgDeliveryMinutes ?? 0} mins` },
  ];

  const pendingPickupList = deliveries
    .filter((d: { status: string }) => ['Assigned', 'Accepted'].includes(d.status))
    .slice(0, 4);
  const recentCompleted = deliveries
    .filter((d: { status: string }) => d.status === 'Delivered')
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1F2937]">
            Delivery Partner Dashboard
          </h1>
          <p className="text-xs text-gray-500">
            Your assigned delivery metrics, daily & weekly performance, and active summary
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/delivery/assigned-orders"
            className="px-3.5 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <ClipboardList className="w-3.5 h-3.5" /> Assigned ({kpis.pendingPickups ?? 0})
          </Link>
          <Link
            to="/delivery/active-deliveries"
            className="px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-xs font-semibold flex items-center gap-1.5 hover:border-[#EA580C]"
          >
            <Navigation className="w-3.5 h-3.5 text-[#EA580C]" /> Active ({kpis.activeDeliveries ?? 0})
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

      {/* Pending Pickups & Recent Completed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">Pending Pickup Orders</h2>
            <Link
              to="/delivery/assigned-orders"
              className="text-xs font-semibold text-[#EA580C] flex items-center gap-1 hover:underline"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {pendingPickupList.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No pending pickups right now.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {pendingPickupList.map((d: { _id: string; status: string; orderId?: { orderNumber: string; deliveryAddress?: { line1: string } } }) => (
                <div key={d._id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-[#EA580C]">{d.orderId?.orderNumber}</span>
                    <span className="text-gray-500 ml-2">{d.orderId?.deliveryAddress?.line1}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusColor(
                      d.status
                    )}`}
                  >
                    {d.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">Recent Completed Deliveries</h2>
            <Link
              to="/delivery/completed-deliveries"
              className="text-xs font-semibold text-[#EA580C] flex items-center gap-1 hover:underline"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {recentCompleted.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No completed deliveries yet.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentCompleted.map((d: { _id: string; deliveredAt?: string; orderId?: { orderNumber: string; totalMinor: number } }) => (
                <div key={d._id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold">{d.orderId?.orderNumber}</span>
                    <span className="text-gray-400 ml-2">
                      {d.deliveredAt ? formatDateTime(d.deliveredAt) : ''}
                    </span>
                  </div>
                  <span className="font-bold text-[#16A34A]">
                    {formatCurrency(d.orderId?.totalMinor || 0)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Charts (ONLY on Dashboard) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Daily Delivery Activity (7 Days)</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.dailyPerformance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="delivered" name="Delivered" fill="#16A34A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="total" name="Assigned" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Weekly Performance (4 Weeks)</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.weeklyPerformance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="delivered" name="Delivered" fill="#EA580C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Delivery Status Distribution</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.statusDistribution || []}
                  dataKey="count"
                  nameKey="_id"
                  cx="50%"
                  cy="50%"
                  outerRadius={70}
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
      </div>
    </div>
  );
}
