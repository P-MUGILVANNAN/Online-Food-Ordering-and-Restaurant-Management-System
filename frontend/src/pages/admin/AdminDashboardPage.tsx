import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { api } from '../../services/api';
import { Branch } from '../../types';
import { formatCurrency } from '../../utils/format';
import { DashboardSkeleton } from '../../components/common/Skeletons';
import { useAppSelector } from '../../store';

const PIE_COLORS = ['#EA580C', '#F59E0B', '#16A34A', '#3B82F6', '#8B5CF6', '#EF4444'];

export function AdminDashboardPage() {
  const { user } = useAppSelector((s) => s.auth);
  const userKey = user?.id || user?._id || 'anon';
  const [branchId, setBranchId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches', userKey],
    queryFn: async () => (await api.get('/branches')).data.data,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard', userKey, branchId, startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (branchId) params.set('branchId', branchId);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const qs = params.toString();
      return (await api.get(`/analytics/dashboard${qs ? `?${qs}` : ''}`)).data.data;
    },
  });

  const { data: forecast } = useQuery({
    queryKey: ['admin-forecast', userKey, branchId],
    queryFn: async () =>
      (await api.get(`/analytics/forecast${branchId ? `?branchId=${branchId}` : ''}`)).data.data,
  });

  const { data: alerts } = useQuery({
    queryKey: ['admin-inv-alerts', userKey, branchId],
    queryFn: async () =>
      (await api.get(`/analytics/inventory-alerts${branchId ? `?branchId=${branchId}` : ''}`)).data
        .data,
  });

  if (isLoading) return <DashboardSkeleton />;

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};

  const kpiCards = [
    { label: 'Total Revenue', value: formatCurrency(kpis.totalRevenueMinor || 0), accent: 'text-[#EA580C]' },
    { label: "Today's Revenue", value: formatCurrency(kpis.todayRevenueMinor || 0), accent: 'text-[#16A34A]' },
    { label: 'Total Orders', value: kpis.totalOrders || 0 },
    { label: "Today's Orders", value: kpis.todayOrders || 0 },
    { label: 'Pending Orders', value: kpis.pendingOrders || 0, accent: 'text-amber-600' },
    { label: 'Preparing Orders', value: kpis.preparingOrders || 0 },
    { label: 'Completed Orders', value: kpis.completedOrders || 0, accent: 'text-emerald-600' },
    { label: 'Cancelled Orders', value: kpis.cancelledOrders || 0, accent: 'text-red-600' },
    { label: 'Total Customers', value: kpis.totalCustomers || 0 },
    { label: 'Available Dishes', value: kpis.availableFoods || 0 },
    { label: 'Low-Stock Items', value: kpis.lowStockIngredients || 0, accent: 'text-red-600' },
    { label: "Today's Reservations", value: kpis.todayReservations || 0 },
  ];

  const revenueChartData = (charts.dailyRevenue || []).map(
    (d: { _id: string; revenueMinor: number; orders: number }) => ({
      date: d._id.slice(5),
      revenue: Math.round(d.revenueMinor / 100),
      orders: d.orders,
    })
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1F2937]">Analytics Dashboard</h1>
          <p className="text-xs text-gray-500">Real-time metrics computed from live database records</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold"
            aria-label="Start date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold"
            aria-label="End date"
          />
          {user?.role === 'super_admin' && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold"
            >
              <option value="">All Branches (Consolidated)</option>
              {branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {kpiCards.map((k) => (
          <div key={k.label} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500 font-medium">{k.label}</p>
            <p className={`font-display text-2xl font-bold mt-1 ${k.accent || 'text-[#1F2937]'}`}>
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Daily Revenue Trend (₹)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#EA580C"
                  fill="#FFEDD5"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Best-Selling Dishes (Units)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.topSellingFoods || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="quantity" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Order Status Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.statusDistribution || []}
                  dataKey="count"
                  nameKey="_id"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label
                >
                  {(charts.statusDistribution || []).map((_: unknown, idx: number) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <h3 className="font-bold text-sm mb-4">Branch-Wise Revenue (₹)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(charts.branchRevenue || []).map(
                  (b: { branchName: string; revenueMinor: number }) => ({
                    name: b.branchName,
                    revenue: Math.round(b.revenueMinor / 100),
                  })
                )}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#16A34A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Intelligent Forecasting & Smart Inventory Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#EA580C]" /> Demand Forecast (Estimate)
            </h3>
            <span className="text-[11px] bg-orange-50 text-[#EA580C] px-2 py-0.5 rounded-full font-semibold">
              {forecast?.method}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-xl bg-gray-50">
              <p className="text-xs text-gray-500">Est. Next Day Orders</p>
              <p className="font-bold text-xl">{forecast?.estimatedNextDayOrders || 0}</p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50">
              <p className="text-xs text-gray-500">Est. Weekly Orders</p>
              <p className="font-bold text-xl">{forecast?.estimatedWeeklyOrders || 0}</p>
            </div>
          </div>
          <div className="text-xs text-gray-600">
            <strong>Peak Hours:</strong>{' '}
            {(forecast?.peakOrderingHours || [])
              .map((p: { hour: string; historicalOrderCount: number }) => `${p.hour} (${p.historicalOrderCount})`)
              .join(', ') || 'Insufficient data'}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm space-y-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" /> Smart Inventory Alerts
          </h3>
          <div className="max-h-44 overflow-y-auto space-y-2 text-xs">
            {(alerts?.lowStockAlerts || []).slice(0, 6).map((a: {
              inventoryId: string;
              ingredient?: { name: string; unit: string };
              availableStock: number;
              minStockLevel: number;
            }) => (
              <div
                key={a.inventoryId}
                className="p-2.5 rounded-xl bg-red-50 text-red-800 flex justify-between"
              >
                <span>
                  Low Stock: <strong>{a.ingredient?.name}</strong>
                </span>
                <span>
                  {a.availableStock} / {a.minStockLevel} {a.ingredient?.unit}
                </span>
              </div>
            ))}
            {(alerts?.expiryAlerts || []).slice(0, 4).map((e: {
              inventoryId: string;
              ingredient?: { name: string };
              expiryDate: string;
            }) => (
              <div
                key={`exp-${e.inventoryId}`}
                className="p-2.5 rounded-xl bg-amber-50 text-amber-800 flex justify-between"
              >
                <span>
                  Expiring Soon: <strong>{e.ingredient?.name}</strong>
                </span>
                <span>{new Date(e.expiryDate).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
