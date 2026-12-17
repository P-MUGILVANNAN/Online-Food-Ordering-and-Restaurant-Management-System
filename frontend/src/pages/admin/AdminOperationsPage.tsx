import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function AdminEmployeesPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('Chef');
  const [branchId, setBranchId] = useState('');

  const { data: branches = [] } = useQuery({
    queryKey: ['admin-branches-select'],
    queryFn: async () => (await api.get('/branches')).data.data,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['admin-employees'],
    queryFn: async () => (await api.get('/employees')).data.data,
  });

  const createEmpMut = useMutation({
    mutationFn: async () =>
      api.post('/employees', {
        name,
        email,
        phone,
        designation,
        branchId: branchId || branches[0]?._id,
      }),
    onSuccess: () => {
      setName('');
      setEmail('');
      setPhone('');
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
      dispatch(addToast({ type: 'success', message: 'Employee registered' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(addToast({ type: 'error', message: err.response?.data?.message || 'Failed to add employee' }));
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">Employee & HR Management</h1>
      <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="rounded-xl border p-2 text-xs" />
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="rounded-xl border p-2 text-xs" />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="rounded-xl border p-2 text-xs" />
        <select value={designation} onChange={(e) => setDesignation(e.target.value)} className="rounded-xl border p-2 text-xs">
          {['Restaurant Manager', 'Chef', 'Kitchen Assistant', 'Waiter', 'Cashier', 'Delivery Partner'].map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select value={branchId || branches[0]?._id || ''} onChange={(e) => setBranchId(e.target.value)} className="rounded-xl border p-2 text-xs">
          {branches.map((b: { _id: string; name: string }) => (
            <option key={b._id} value={b._id}>{b.name}</option>
          ))}
        </select>
        <button
          onClick={() => createEmpMut.mutate()}
          disabled={!name || !email || !phone}
          className="rounded-xl bg-[#EA580C] text-white text-xs font-semibold py-2 disabled:opacity-50"
        >
          Add Employee
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b text-gray-500 uppercase">
            <tr>
              <th className="p-3.5">Code</th>
              <th className="p-3.5">Name</th>
              <th className="p-3.5">Designation</th>
              <th className="p-3.5">Branch</th>
              <th className="p-3.5">Salary</th>
              <th className="p-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {employees.map((e: {
              _id: string;
              employeeCode: string;
              userId?: { name: string; email: string; phone: string };
              designation: string;
              branchId?: { name: string };
              salaryMinor: number;
              status: string;
            }) => (
              <tr key={e._id}>
                <td className="p-3.5 font-bold">{e.employeeCode}</td>
                <td className="p-3.5">
                  <div className="font-semibold">{e.userId?.name}</div>
                  <div className="text-[11px] text-gray-400">{e.userId?.email}</div>
                </td>
                <td className="p-3.5">{e.designation}</td>
                <td className="p-3.5">{e.branchId?.name}</td>
                <td className="p-3.5 font-semibold">{formatCurrency(e.salaryMinor)}</td>
                <td className="p-3.5">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                    {e.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminCustomersPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { data: customers = [] } = useQuery({
    queryKey: ['admin-customers'],
    queryFn: async () => (await api.get('/customers')).data.data,
  });

  const toggleStatusMut = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/users/${id}/status`, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      dispatch(addToast({ type: 'success', message: 'Customer status updated' }));
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">Customer Management</h1>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b text-gray-500 uppercase">
            <tr>
              <th className="p-3.5">Customer</th>
              <th className="p-3.5">Phone</th>
              <th className="p-3.5">Loyalty Points</th>
              <th className="p-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {customers.map((c: {
              _id: string;
              name: string;
              email: string;
              phone: string;
              isActive: boolean;
              profile?: { loyaltyPoints: number };
            }) => (
              <tr key={c._id}>
                <td className="p-3.5">
                  <div className="font-semibold">{c.name}</div>
                  <div className="text-[11px] text-gray-400">{c.email}</div>
                </td>
                <td className="p-3.5">{c.phone}</td>
                <td className="p-3.5 font-bold text-[#EA580C]">
                  {c.profile?.loyaltyPoints || 0} pts
                </td>
                <td className="p-3.5">
                  <button
                    onClick={() => toggleStatusMut.mutate({ id: c._id, isActive: !c.isActive })}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      c.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {c.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminOffersPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountValue, setDiscountValue] = useState(15);

  const { data: coupons = [] } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: async () => (await api.get('/coupons')).data.data,
  });

  const createMut = useMutation({
    mutationFn: async () =>
      api.post('/coupons', {
        code,
        title,
        discountType: 'percentage',
        discountValue,
        maxDiscountMinor: 15000,
        minOrderMinor: 19900,
        startDate: new Date().toISOString(),
        expiryDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      }),
    onSuccess: () => {
      setCode('');
      setTitle('');
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      dispatch(addToast({ type: 'success', message: 'Coupon created' }));
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/coupons/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      dispatch(addToast({ type: 'info', message: 'Coupon deleted' }));
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Offers & Coupons</h1>
      <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Coupon Code (e.g. FEST20)"
          className="rounded-xl border p-2 text-xs"
        />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Offer Title"
          className="rounded-xl border p-2 text-xs"
        />
        <input
          type="number"
          value={discountValue}
          onChange={(e) => setDiscountValue(Number(e.target.value))}
          placeholder="Discount %"
          className="rounded-xl border p-2 text-xs"
        />
        <button
          onClick={() => createMut.mutate()}
          disabled={!code || !title}
          className="rounded-xl bg-[#EA580C] text-white text-xs font-semibold py-2"
        >
          Create Coupon
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {coupons.map((c: { _id: string; code: string; title: string; discountType: string; discountValue: number; usedCount: number }) => (
          <div key={c._id} className="bg-white rounded-2xl p-4 border border-gray-200 flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <code className="font-mono font-bold text-sm text-[#EA580C]">{c.code}</code>
                <span className="text-xs text-gray-400">Used {c.usedCount}x</span>
              </div>
              <p className="text-xs font-semibold mt-1">{c.title}</p>
            </div>
            <button
              onClick={() => {
                if (window.confirm(`Delete coupon ${c.code}?`)) deleteMut.mutate(c._id);
              }}
              className="text-gray-400 hover:text-red-600"
              title="Delete Coupon"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminFinancePage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('ingredients');
  const [amountMajor, setAmountMajor] = useState(500);

  const { data: branches = [] } = useQuery({
    queryKey: ['admin-branches-exp'],
    queryFn: async () => (await api.get('/branches')).data.data,
  });

  const { data: report } = useQuery({
    queryKey: ['admin-finance-report'],
    queryFn: async () => (await api.get('/reports/financial')).data.data,
  });

  const { data: expenses = [] } = useQuery({
    queryKey: ['admin-expenses'],
    queryFn: async () => (await api.get('/expenses')).data.data,
  });

  const addExpenseMut = useMutation({
    mutationFn: async () =>
      api.post('/expenses', {
        branchId: branches[0]?._id,
        category,
        title,
        amountMinor: Math.round(amountMajor * 100),
        expenseDate: new Date().toISOString(),
      }),
    onSuccess: () => {
      setTitle('');
      queryClient.invalidateQueries({ queryKey: ['admin-expenses'] });
      queryClient.invalidateQueries({ queryKey: ['admin-finance-report'] });
      dispatch(addToast({ type: 'success', message: 'Expense recorded' }));
    },
  });

  const exportCsv = async () => {
    const res = await api.get('/reports/export-csv', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'orders-report.csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Financial Reports & Expenses</h1>
        <button
          onClick={exportCsv}
          className="px-4 py-2 rounded-xl bg-[#1F2937] text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" /> Export Orders CSV
        </button>
      </div>

      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-gray-200">
            <p className="text-xs text-gray-500">Gross Revenue</p>
            <p className="font-bold text-xl text-[#EA580C]">
              {formatCurrency(report.grossRevenueMinor)}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-gray-200">
            <p className="text-xs text-gray-500">Total Expenses</p>
            <p className="font-bold text-xl text-red-600">
              {formatCurrency(report.totalExpensesMinor)}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-gray-200">
            <p className="text-xs text-gray-500">Est. Gross Profit</p>
            <p className="font-bold text-xl text-emerald-700">
              {formatCurrency(report.estimatedGrossProfitMinor)}
            </p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-gray-200">
            <p className="text-xs text-gray-500">Est. Net Profit</p>
            <p className="font-bold text-xl text-emerald-700">
              {formatCurrency(report.estimatedNetProfitMinor)}
            </p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Expense Title" className="rounded-xl border p-2 text-xs" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border p-2 text-xs">
          {['ingredients', 'salary', 'electricity', 'rent', 'maintenance', 'delivery', 'marketing', 'other'].map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <input type="number" value={amountMajor} onChange={(e) => setAmountMajor(Number(e.target.value))} placeholder="Amount (₹)" className="rounded-xl border p-2 text-xs" />
        <button
          onClick={() => addExpenseMut.mutate()}
          disabled={!title || amountMajor <= 0}
          className="rounded-xl bg-[#EA580C] text-white text-xs font-semibold py-2 disabled:opacity-50"
        >
          Record Expense
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b text-gray-500 uppercase">
            <tr>
              <th className="p-3.5">Title</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Branch</th>
              <th className="p-3.5">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {expenses.map((ex: { _id: string; title: string; category: string; branchId?: { name: string }; amountMinor: number }) => (
              <tr key={ex._id}>
                <td className="p-3.5 font-semibold">{ex.title}</td>
                <td className="p-3.5 capitalize">{ex.category}</td>
                <td className="p-3.5">{ex.branchId?.name}</td>
                <td className="p-3.5 font-bold">{formatCurrency(ex.amountMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminBranchesPage() {
  const { data: branches = [] } = useQuery({
    queryKey: ['admin-branches'],
    queryFn: async () => (await api.get('/branches?includeInactive=true')).data.data,
  });

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">Restaurant Branches</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {branches.map((b: { _id: string; name: string; code: string; phone: string; email: string; address: { line1: string; city: string }; openingTime: string; closingTime: string }) => (
          <div key={b._id} className="bg-white rounded-2xl p-5 border border-gray-200 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">{b.name}</h3>
              <span className="px-2 py-0.5 rounded-full bg-orange-50 text-[#EA580C] text-xs font-bold">
                {b.code}
              </span>
            </div>
            <p className="text-xs text-gray-600">
              {b.address.line1}, {b.address.city}
            </p>
            <p className="text-xs text-gray-500">
              {b.phone} • {b.email} • Hours: {b.openingTime} - {b.closingTime}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminSettingsPage() {
  const dispatch = useAppDispatch();
  const { data: settings } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });

  const [restaurantName, setRestaurantName] = useState('');
  const [taxRatePercent, setTaxRatePercent] = useState(5);

  const saveMut = useMutation({
    mutationFn: async () =>
      api.put('/settings', {
        restaurantName: restaurantName || settings?.restaurantName,
        taxRatePercent,
      }),
    onSuccess: () => dispatch(addToast({ type: 'success', message: 'Settings saved' })),
  });

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-display text-2xl font-bold">Restaurant Settings</h1>
      <div className="bg-white rounded-2xl p-6 border border-gray-200 space-y-4">
        <div>
          <label className="text-xs font-semibold block mb-1">Restaurant Name</label>
          <input
            defaultValue={settings?.restaurantName}
            onChange={(e) => setRestaurantName(e.target.value)}
            className="w-full rounded-xl border p-2.5 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold block mb-1">Tax Rate (%)</label>
          <input
            type="number"
            defaultValue={settings?.taxRatePercent ?? 5}
            onChange={(e) => setTaxRatePercent(Number(e.target.value))}
            className="w-full rounded-xl border p-2.5 text-sm"
          />
        </div>
        <button
          onClick={() => saveMut.mutate()}
          className="px-5 py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
        >
          Save Configuration
        </button>
      </div>
    </div>
  );
}
