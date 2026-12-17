import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Edit2, Plus, Trash2 } from 'lucide-react';
import { ModalPortal } from '../../components/common/ModalPortal';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToast } from '../../store/toastSlice';

export function AdminEmployeesPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('Demo@12345');
  const [designation, setDesignation] = useState('Chef');
  const [branchId, setBranchId] = useState('');
  const [joiningDate, setJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [salaryRupees, setSalaryRupees] = useState(25000);
  const [shiftStart, setShiftStart] = useState('10:00');
  const [shiftEnd, setShiftEnd] = useState('19:00');
  const [status, setStatus] = useState<'Active' | 'On Leave' | 'Inactive'>('Active');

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
        password,
        designation,
        branchId: branchId || branches[0]?._id,
        joiningDate,
        salaryMinor: Math.round(Number(salaryRupees || 0) * 100),
        shiftStart,
        shiftEnd,
        status,
      }),
    onSuccess: () => {
      setName('');
      setEmail('');
      setPhone('');
      setPassword('Demo@12345');
      setSalaryRupees(25000);
      setShiftStart('10:00');
      setShiftEnd('19:00');
      setStatus('Active');
      setShowAddModal(false);
      queryClient.invalidateQueries({ queryKey: ['admin-employees'] });
      dispatch(addToast({ type: 'success', message: 'Employee registered' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(addToast({ type: 'error', message: err.response?.data?.message || 'Failed to add employee' }));
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Employee & HR Management</h1>
        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#c2410c]"
        >
          <Plus className="w-4 h-4" /> Add Employee
        </button>
      </div>

      <ModalPortal isOpen={showAddModal} onClose={() => setShowAddModal(false)}>
        <div className="bg-white rounded-3xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-3">
          <h3 className="font-bold text-lg">Add Employee</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Employee Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ravi" className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Mobile</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9000000003" className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="kitchen1@example.com" className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Demo@12345" className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Designation</label>
              <select value={designation} onChange={(e) => setDesignation(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm">
                {['Restaurant Manager', 'Chef', 'Kitchen Assistant', 'Waiter', 'Cashier', 'Delivery Partner'].map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Branch</label>
              <select value={branchId || branches[0]?._id || ''} onChange={(e) => setBranchId(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm">
                {branches.map((b: { _id: string; name: string }) => (
                  <option key={b._id} value={b._id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Joining Date</label>
              <input type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Monthly Salary (₹)</label>
              <input type="number" min={0} value={salaryRupees} onChange={(e) => setSalaryRupees(Number(e.target.value))} placeholder="25000" className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Shift Start</label>
              <input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Shift End</label>
              <input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
            </div>
            <div className="col-span-2">
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as 'Active' | 'On Leave' | 'Inactive')} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm">
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setShowAddModal(false)}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={() => createEmpMut.mutate()}
              disabled={!name || !email || !phone || password.length < 6 || createEmpMut.isPending}
              className="flex-1 py-2.5 rounded-xl bg-[#EA580C] text-white text-sm font-semibold disabled:opacity-50"
            >
              Add Employee
            </button>
          </div>
        </div>
      </ModalPortal>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 border-b text-gray-500 uppercase">
            <tr>
              <th className="p-3.5">Code</th>
              <th className="p-3.5">Name</th>
              <th className="p-3.5">Designation</th>
              <th className="p-3.5">Branch</th>
              <th className="p-3.5">Shift</th>
              <th className="p-3.5">Joined</th>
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
              shiftStart?: string;
              shiftEnd?: string;
              joiningDate?: string;
              salaryMinor: number;
              status: string;
            }) => (
              <tr key={e._id}>
                <td className="p-3.5 font-bold">{e.employeeCode}</td>
                <td className="p-3.5">
                  <div className="font-semibold">{e.userId?.name}</div>
                  <div className="text-[11px] text-gray-400">{e.userId?.email} • {e.userId?.phone}</div>
                </td>
                <td className="p-3.5">{e.designation}</td>
                <td className="p-3.5">{e.branchId?.name}</td>
                <td className="p-3.5 text-gray-600">{e.shiftStart || '09:00'} - {e.shiftEnd || '18:00'}</td>
                <td className="p-3.5 text-gray-600">{e.joiningDate ? new Date(e.joiningDate).toLocaleDateString('en-IN') : '-'}</td>
                <td className="p-3.5 font-semibold">{formatCurrency(e.salaryMinor)}</td>
                <td className="p-3.5">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${e.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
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
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState(10);
  const [minOrderRupees, setMinOrderRupees] = useState(300);
  const [maxDiscountRupees, setMaxDiscountRupees] = useState(100);
  const [expiryDate, setExpiryDate] = useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [usageLimit, setUsageLimit] = useState(100);
  const [isFirstOrderOnly, setIsFirstOrderOnly] = useState(false);
  const [applicableCategoryId, setApplicableCategoryId] = useState('');

  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerCoupon, setBannerCoupon] = useState('');
  const [bannerLink, setBannerLink] = useState('/menu?category=biryani');
  const [bannerOrder, setBannerOrder] = useState(1);
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);

  const { data: categories = [] } = useQuery({
    queryKey: ['admin-categories-offers'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: coupons = [] } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: async () => (await api.get('/coupons')).data.data,
  });

  const { data: promotions = [] } = useQuery({
    queryKey: ['admin-promotions'],
    queryFn: async () => (await api.get('/promotions?includeInactive=true')).data.data,
  });

  const createMut = useMutation({
    mutationFn: async () =>
      api.post('/coupons', {
        code: code.toUpperCase(),
        title: title || `${code.toUpperCase()} Offer`,
        discountType,
        discountValue:
          discountType === 'fixed' ? Math.round(Number(discountValue) * 100) : Number(discountValue),
        maxDiscountMinor: Math.round(Number(maxDiscountRupees || 0) * 100),
        minOrderMinor: Math.round(Number(minOrderRupees || 0) * 100),
        startDate: new Date(Date.now() - 86400000).toISOString(),
        expiryDate: new Date(`${expiryDate}T23:59:59`).toISOString(),
        usageLimit: Number(usageLimit) || 100,
        isFirstOrderOnly,
        ...(applicableCategoryId ? { applicableCategoryId } : {}),
      }),
    onSuccess: () => {
      setCode('');
      setTitle('');
      setIsFirstOrderOnly(false);
      setApplicableCategoryId('');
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

  const createPromoMut = useMutation({
    mutationFn: async () =>
      api.post('/promotions', {
        title: bannerTitle,
        subtitle: bannerSubtitle,
        couponCode: bannerCoupon.toUpperCase() || undefined,
        targetLink: bannerLink || '/menu',
        displayOrder: Number(bannerOrder) || 1,
        imageUrl: bannerImageUrl || 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=1200',
        isActive: true,
      }),
    onSuccess: () => {
      setBannerTitle('');
      setBannerSubtitle('');
      setBannerCoupon('');
      setBannerImageUrl('');
      queryClient.invalidateQueries({ queryKey: ['admin-promotions'] });
      dispatch(addToast({ type: 'success', message: 'Promotional banner created' }));
    },
  });

  const deletePromoMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/promotions/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-promotions'] });
      dispatch(addToast({ type: 'info', message: 'Banner deleted' }));
    },
  });

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-bold">Offers & Coupons</h1>
        <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Coupon Code</label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SAVE10"
              className="w-full rounded-xl border p-2 text-xs uppercase"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Offer Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="10% Off Orders"
              className="w-full rounded-xl border p-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Type</label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
              className="w-full rounded-xl border p-2 text-xs"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed (₹)</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">
              Discount ({discountType === 'percentage' ? '%' : '₹'})
            </label>
            <input
              type="number"
              value={discountValue}
              onChange={(e) => setDiscountValue(Number(e.target.value))}
              className="w-full rounded-xl border p-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Min Order (₹)</label>
            <input
              type="number"
              value={minOrderRupees}
              onChange={(e) => setMinOrderRupees(Number(e.target.value))}
              className="w-full rounded-xl border p-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Max Discount (₹)</label>
            <input
              type="number"
              value={maxDiscountRupees}
              onChange={(e) => setMaxDiscountRupees(Number(e.target.value))}
              className="w-full rounded-xl border p-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Expiry Date</label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full rounded-xl border p-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Category (Optional)</label>
            <select
              value={applicableCategoryId}
              onChange={(e) => setApplicableCategoryId(e.target.value)}
              className="w-full rounded-xl border p-2 text-xs"
            >
              <option value="">All Categories</option>
              {categories.map((cat: { _id: string; name: string }) => (
                <option key={cat._id} value={cat._id}>{cat.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Usage Limit</label>
            <input
              type="number"
              min={1}
              value={usageLimit}
              onChange={(e) => setUsageLimit(Number(e.target.value))}
              className="w-full rounded-xl border p-2 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 py-2">
            <input
              type="checkbox"
              checked={isFirstOrderOnly}
              onChange={(e) => setIsFirstOrderOnly(e.target.checked)}
            />
            First-Order Only
          </label>
          <button
            onClick={() => createMut.mutate()}
            disabled={!code}
            className="lg:col-span-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold py-2.5 disabled:opacity-50"
          >
            Create Coupon
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {coupons.map((c: { _id: string; code: string; title: string; discountType: string; discountValue: number; minOrderMinor: number; expiryDate: string; usedCount: number; isFirstOrderOnly?: boolean }) => (
            <div key={c._id} className="bg-white rounded-2xl p-4 border border-gray-200 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <code className="font-mono font-bold text-sm text-[#EA580C]">{c.code}</code>
                  <span className="text-xs text-gray-400">Used {c.usedCount}x</span>
                </div>
                <p className="text-xs font-semibold mt-1">{c.title}</p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Min {formatCurrency(c.minOrderMinor)} • Exp {new Date(c.expiryDate).toLocaleDateString('en-IN')}
                  {c.isFirstOrderOnly ? ' • First Order' : ''}
                </p>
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

      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold">Promotional Banners</h2>
        <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Banner Title</label>
            <input value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} placeholder="Weekend Biryani Festival" className="w-full rounded-xl border p-2 text-xs" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Subtitle</label>
            <input value={bannerSubtitle} onChange={(e) => setBannerSubtitle(e.target.value)} placeholder="Enjoy 20% off biryani" className="w-full rounded-xl border p-2 text-xs" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Coupon Code</label>
            <input value={bannerCoupon} onChange={(e) => setBannerCoupon(e.target.value.toUpperCase())} placeholder="BIRYANI20" className="w-full rounded-xl border p-2 text-xs uppercase" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Target Page Link</label>
            <input value={bannerLink} onChange={(e) => setBannerLink(e.target.value)} placeholder="/menu?category=biryani" className="w-full rounded-xl border p-2 text-xs" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Display Order</label>
            <input type="number" min={1} value={bannerOrder} onChange={(e) => setBannerOrder(Number(e.target.value))} placeholder="1" className="w-full rounded-xl border p-2 text-xs" />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-600 block mb-1">Banner Image</label>
            <label className="flex items-center justify-center w-full rounded-xl border border-dashed border-gray-300 hover:border-[#EA580C] p-2 text-xs cursor-pointer bg-gray-50">
              <span className="truncate text-gray-600">
                {uploadingBannerImg ? 'Uploading...' : bannerImageUrl ? 'Uploaded' : 'Upload Image'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const fd = new FormData();
                  fd.append('image', file);
                  setUploadingBannerImg(true);
                  try {
                    const res = await api.post('/foods/upload-image', fd, {
                      headers: { 'Content-Type': 'multipart/form-data' },
                    });
                    setBannerImageUrl(res.data.data.url);
                    dispatch(addToast({ type: 'success', message: 'Banner uploaded to Cloudinary' }));
                  } catch {
                    dispatch(addToast({ type: 'error', message: 'Upload failed' }));
                  } finally {
                    setUploadingBannerImg(false);
                  }
                }}
              />
            </label>
          </div>
          <button
            onClick={() => createPromoMut.mutate()}
            disabled={!bannerTitle || uploadingBannerImg}
            className="rounded-xl bg-[#EA580C] text-white text-xs font-semibold py-2 disabled:opacity-50"
          >
            Add Banner
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {promotions.map((p: { _id: string; title: string; subtitle?: string; couponCode?: string; targetLink?: string; displayOrder: number }) => (
            <div key={p._id} className="bg-white rounded-2xl p-4 border border-gray-200 flex items-start justify-between">
              <div>
                <h3 className="font-bold text-sm">{p.title} <span className="text-xs text-gray-400">(#{p.displayOrder})</span></h3>
                <p className="text-xs text-gray-500">{p.subtitle}</p>
                <p className="text-[11px] text-[#EA580C] font-semibold mt-1">
                  {p.couponCode ? `Code: ${p.couponCode} • ` : ''}{p.targetLink}
                </p>
              </div>
              <button onClick={() => deletePromoMut.mutate(p._id)} className="text-gray-400 hover:text-red-600">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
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

      <div className="bg-white rounded-2xl p-4 border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label className="text-[11px] font-semibold text-gray-600 block mb-1">Expense Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Fresh Vegetables" className="w-full rounded-xl border p-2 text-xs" />
        </div>
        <div>
          <label className="text-[11px] font-semibold text-gray-600 block mb-1">Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border p-2 text-xs">
            {['ingredients', 'salary', 'electricity', 'rent', 'maintenance', 'delivery', 'marketing', 'other'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-semibold text-gray-600 block mb-1">Amount (₹)</label>
          <input type="number" value={amountMajor} onChange={(e) => setAmountMajor(Number(e.target.value))} placeholder="500" className="w-full rounded-xl border p-2 text-xs" />
        </div>
        <button
          onClick={() => addExpenseMut.mutate()}
          disabled={!title || amountMajor <= 0}
          className="rounded-xl bg-[#EA580C] text-white text-xs font-semibold py-2.5 disabled:opacity-50"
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
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((s) => s.auth);
  const isSuperAdmin = user?.role === 'super_admin';

  const emptyForm = {
    name: '',
    code: '',
    phone: '',
    email: '',
    line1: '',
    city: '',
    state: 'Karnataka',
    postalCode: '560038',
    openingTime: '10:00',
    closingTime: '22:30',
    deliveryArea: '',
    deliveryChargeRupees: 40,
    minOrderRupees: 100,
    managerId: '',
    managerName: '',
    isActive: true,
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const { data: branches = [] } = useQuery({
    queryKey: ['admin-branches'],
    queryFn: async () => (await api.get('/branches?includeInactive=true')).data.data,
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['admin-employees-for-branch'],
    enabled: isSuperAdmin,
    queryFn: async () => (await api.get('/employees')).data.data,
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        code: form.code.toUpperCase(),
        phone: form.phone,
        email: form.email,
        address: {
          line1: form.line1,
          city: form.city,
          state: form.state,
          postalCode: form.postalCode,
          country: 'India',
        },
        openingTime: form.openingTime,
        closingTime: form.closingTime,
        deliveryServiceAreas: form.deliveryArea
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        deliveryChargeMinor: Math.round(Number(form.deliveryChargeRupees || 0) * 100),
        minOrderAmountMinor: Math.round(Number(form.minOrderRupees || 0) * 100),
        managerId: form.managerId || undefined,
        managerName: form.managerName.trim() || undefined,
        isActive: form.isActive,
      };
      if (editingId) {
        return api.put(`/branches/${editingId}`, payload);
      }
      return api.post('/branches', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-branches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-branches-select'] });
      setModalOpen(false);
      setEditingId(null);
      setForm(emptyForm);
      dispatch(addToast({ type: 'success', message: editingId ? 'Branch updated' : 'Branch created' }));
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save branch';
      dispatch(addToast({ type: 'error', message: msg }));
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/branches/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-branches'] });
      dispatch(addToast({ type: 'success', message: 'Branch archived' }));
    },
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (b: {
    _id: string;
    name: string;
    code: string;
    phone: string;
    email: string;
    address: { line1: string; city: string; state?: string; postalCode?: string };
    openingTime: string;
    closingTime: string;
    deliveryServiceAreas?: string[];
    deliveryChargeMinor?: number;
    minOrderAmountMinor?: number;
    managerId?: { _id: string; name: string } | string;
    managerName?: string;
    isActive?: boolean;
  }) => {
    setEditingId(b._id);
    const mgrId = typeof b.managerId === 'object' ? b.managerId?._id || '' : b.managerId || '';
    const mgrName =
      b.managerName || (typeof b.managerId === 'object' ? b.managerId?.name || '' : '');
    setForm({
      name: b.name,
      code: b.code,
      phone: b.phone,
      email: b.email,
      line1: b.address?.line1 || '',
      city: b.address?.city || '',
      state: b.address?.state || 'Karnataka',
      postalCode: b.address?.postalCode || '560038',
      openingTime: b.openingTime || '10:00',
      closingTime: b.closingTime || '22:30',
      deliveryArea: (b.deliveryServiceAreas || []).join(', '),
      deliveryChargeRupees: (b.deliveryChargeMinor ?? 4000) / 100,
      minOrderRupees: (b.minOrderAmountMinor ?? 10000) / 100,
      managerId: mgrId,
      managerName: mgrName,
      isActive: b.isActive ?? true,
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Restaurant Branches</h1>
        {isSuperAdmin && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#c2410c]"
          >
            <Plus className="w-4 h-4" /> Add Branch
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {branches.map((b: {
          _id: string;
          name: string;
          code: string;
          phone: string;
          email: string;
          address: { line1: string; city: string; state?: string; postalCode?: string };
          openingTime: string;
          closingTime: string;
          deliveryServiceAreas?: string[];
          deliveryChargeMinor?: number;
          minOrderAmountMinor?: number;
          managerId?: { _id: string; name: string } | string;
          managerName?: string;
          isActive?: boolean;
        }) => {
          const displayManager =
            b.managerName || (typeof b.managerId === 'object' ? b.managerId?.name : '');
          return (
            <div key={b._id} className="bg-white rounded-2xl p-5 border border-gray-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="font-bold text-base truncate">{b.name}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      b.isActive !== false
                        ? 'bg-emerald-50 text-[#16A34A]'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {b.isActive !== false ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-orange-50 text-[#EA580C] text-xs font-bold">
                    {b.code}
                  </span>
                  {isSuperAdmin && (
                    <>
                      <button
                        onClick={() => openEdit(b)}
                        className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200"
                        title="Edit Branch"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteMut.mutate(b._id)}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                        title="Archive Branch"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <p className="text-xs text-gray-600">
                {b.address.line1}, {b.address.city}
              </p>
              <p className="text-xs text-gray-500">
                {b.phone} • {b.email} • Hours: {b.openingTime} - {b.closingTime}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 pt-1 border-t border-gray-100">
                <span>Delivery: <b>{formatCurrency(b.deliveryChargeMinor ?? 4000)}</b></span>
                <span>Min Order: <b>{formatCurrency(b.minOrderAmountMinor ?? 10000)}</b></span>
                {displayManager && <span>Manager: <b>{displayManager}</b></span>}
                {b.deliveryServiceAreas && b.deliveryServiceAreas.length > 0 && (
                  <span className="w-full text-gray-500">
                    Areas: {b.deliveryServiceAreas.join(', ')}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ModalPortal isOpen={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="bg-white rounded-3xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-3">
          <h3 className="font-bold text-lg">{editingId ? 'Edit Branch' : 'Create New Branch'}</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Branch Name</label>
              <input
                type="text"
                placeholder="SpiceCraft Kitchen – Jayanagar"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Branch Code</label>
              <input
                type="text"
                placeholder="BLR-JYN-003"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm uppercase"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Contact Number</label>
              <input
                type="text"
                placeholder="9845012345"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Email</label>
              <input
                type="email"
                placeholder="jayanagar@spicecraft.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Address</label>
              <input
                type="text"
                placeholder="4th Block, Jayanagar"
                value={form.line1}
                onChange={(e) => setForm({ ...form, line1: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">City</label>
              <input
                type="text"
                placeholder="Bengaluru"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">State</label>
              <input
                type="text"
                placeholder="Karnataka"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Postal Code</label>
              <input
                type="text"
                placeholder="560011"
                value={form.postalCode}
                onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Opening Time</label>
              <input
                type="time"
                value={form.openingTime}
                onChange={(e) => setForm({ ...form, openingTime: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Closing Time</label>
              <input
                type="time"
                value={form.closingTime}
                onChange={(e) => setForm({ ...form, closingTime: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">
                Delivery Area (comma separated)
              </label>
              <input
                type="text"
                placeholder="Jayanagar, JP Nagar, BTM Layout"
                value={form.deliveryArea}
                onChange={(e) => setForm({ ...form, deliveryArea: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Delivery Charge (₹)</label>
              <input
                type="number"
                min={0}
                value={form.deliveryChargeRupees}
                onChange={(e) => setForm({ ...form, deliveryChargeRupees: Number(e.target.value) })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Minimum Order (₹)</label>
              <input
                type="number"
                min={0}
                value={form.minOrderRupees}
                onChange={(e) => setForm({ ...form, minOrderRupees: Number(e.target.value) })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Branch Manager</label>
              <input
                type="text"
                list="branch-manager-options"
                placeholder="Arun Kumar"
                value={form.managerName}
                onChange={(e) => {
                  const val = e.target.value;
                  const matched = employees.find(
                    (emp: { userId?: { _id: string; name: string } }) => emp.userId?.name === val
                  );
                  setForm({
                    ...form,
                    managerName: val,
                    managerId: matched?.userId?._id || '',
                  });
                }}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
              <datalist id="branch-manager-options">
                {employees.map((emp: { _id: string; userId?: { _id: string; name: string } }) =>
                  emp.userId?.name ? (
                    <option key={emp._id} value={emp.userId.name} />
                  ) : null
                )}
              </datalist>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600 block mb-1">Status</label>
              <select
                value={form.isActive ? 'active' : 'inactive'}
                onChange={(e) => setForm({ ...form, isActive: e.target.value === 'active' })}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setModalOpen(false)}
              className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={() => saveMut.mutate()}
              disabled={!form.name || !form.code || !form.line1 || !form.city || saveMut.isPending}
              className="flex-1 py-2.5 rounded-xl bg-[#EA580C] text-white text-sm font-semibold disabled:opacity-50"
            >
              {editingId ? 'Save Changes' : 'Create Branch'}
            </button>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
}

export function AdminSettingsPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { data: settings } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await api.get('/settings')).data.data,
  });

  const [form, setForm] = useState({
    restaurantName: 'SpiceCraft Kitchen',
    currency: 'INR',
    taxRatePercent: 5,
    deliveryChargeRupees: 40,
    packagingChargeRupees: 20,
    minOrderRupees: 100,
    loyaltyPointsPerHundredMinor: 1,
    enabledPaymentMethods: ['cod', 'razorpay'] as string[],
    autoAcceptOrders: true,
    isTemporarilyClosed: false,
    cancellationPolicy: 'Orders can be cancelled free of charge before food preparation begins.',
  });

  useEffect(() => {
    if (settings) {
      setForm({
        restaurantName: settings.restaurantName || 'SpiceCraft Kitchen',
        currency: settings.currency || 'INR',
        taxRatePercent: settings.taxRatePercent ?? 5,
        deliveryChargeRupees: (settings.defaultDeliveryChargeMinor ?? 4000) / 100,
        packagingChargeRupees: (settings.defaultPackagingChargeMinor ?? 2000) / 100,
        minOrderRupees: (settings.defaultMinOrderMinor ?? 10000) / 100,
        loyaltyPointsPerHundredMinor: settings.loyaltyPointsPerHundredMinor ?? 1,
        enabledPaymentMethods: settings.enabledPaymentMethods || ['cod', 'razorpay'],
        autoAcceptOrders: Boolean(settings.autoAcceptOrders),
        isTemporarilyClosed: Boolean(settings.isTemporarilyClosed),
        cancellationPolicy:
          settings.cancellationPolicy ||
          'Orders can be cancelled free of charge before food preparation begins.',
      });
    }
  }, [settings]);

  const saveMut = useMutation({
    mutationFn: async () =>
      api.put('/settings', {
        restaurantName: form.restaurantName,
        currency: form.currency,
        taxRatePercent: Number(form.taxRatePercent),
        defaultDeliveryChargeMinor: Math.round(Number(form.deliveryChargeRupees) * 100),
        defaultPackagingChargeMinor: Math.round(Number(form.packagingChargeRupees) * 100),
        defaultMinOrderMinor: Math.round(Number(form.minOrderRupees) * 100),
        loyaltyPointsPerHundredMinor: Number(form.loyaltyPointsPerHundredMinor),
        enabledPaymentMethods: form.enabledPaymentMethods,
        autoAcceptOrders: form.autoAcceptOrders,
        isTemporarilyClosed: form.isTemporarilyClosed,
        cancellationPolicy: form.cancellationPolicy,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      dispatch(addToast({ type: 'success', message: 'Settings saved to database' }));
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save settings';
      dispatch(addToast({ type: 'error', message: msg }));
    },
  });

  const togglePaymentMethod = (method: string) => {
    setForm((prev) => {
      const exists = prev.enabledPaymentMethods.includes(method);
      return {
        ...prev,
        enabledPaymentMethods: exists
          ? prev.enabledPaymentMethods.filter((m) => m !== method)
          : [...prev.enabledPaymentMethods, method],
      };
    });
  };

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-display text-2xl font-bold">Restaurant Settings</h1>
      <div className="bg-white rounded-2xl p-6 border border-gray-200 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold block mb-1">Restaurant Name</label>
            <input
              value={form.restaurantName}
              onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
              className="w-full rounded-xl border p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Currency</label>
            <select
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="w-full rounded-xl border p-2.5 text-sm"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Tax Rate (%)</label>
            <input
              type="number"
              min={0}
              max={50}
              value={form.taxRatePercent}
              onChange={(e) => setForm({ ...form, taxRatePercent: Number(e.target.value) })}
              className="w-full rounded-xl border p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Delivery Charge (₹)</label>
            <input
              type="number"
              min={0}
              value={form.deliveryChargeRupees}
              onChange={(e) => setForm({ ...form, deliveryChargeRupees: Number(e.target.value) })}
              className="w-full rounded-xl border p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Packaging Charge (₹)</label>
            <input
              type="number"
              min={0}
              value={form.packagingChargeRupees}
              onChange={(e) => setForm({ ...form, packagingChargeRupees: Number(e.target.value) })}
              className="w-full rounded-xl border p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Minimum Order (₹)</label>
            <input
              type="number"
              min={0}
              value={form.minOrderRupees}
              onChange={(e) => setForm({ ...form, minOrderRupees: Number(e.target.value) })}
              className="w-full rounded-xl border p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Loyalty Earning (pts per ₹100)</label>
            <input
              type="number"
              min={0}
              value={form.loyaltyPointsPerHundredMinor}
              onChange={(e) =>
                setForm({ ...form, loyaltyPointsPerHundredMinor: Number(e.target.value) })
              }
              className="w-full rounded-xl border p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Order Acceptance</label>
            <select
              value={form.autoAcceptOrders ? 'enabled' : 'disabled'}
              onChange={(e) => setForm({ ...form, autoAcceptOrders: e.target.value === 'enabled' })}
              className="w-full rounded-xl border p-2.5 text-sm"
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled (Manual)</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Temporary Closure</label>
            <select
              value={form.isTemporarilyClosed ? 'closed' : 'open'}
              onChange={(e) => setForm({ ...form, isTemporarilyClosed: e.target.value === 'closed' })}
              className="w-full rounded-xl border p-2.5 text-sm"
            >
              <option value="open">Disabled (Open for Orders)</option>
              <option value="closed">Enabled (Temporarily Closed)</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">Payment Methods</label>
            <div className="flex flex-wrap gap-2 pt-1.5">
              {[
                { id: 'cod', label: 'COD' },
                { id: 'razorpay', label: 'Razorpay Test' },
                { id: 'upi', label: 'UPI' },
                { id: 'card', label: 'Card' },
              ].map((pm) => {
                const active = form.enabledPaymentMethods.includes(pm.id);
                return (
                  <label
                    key={pm.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                      active
                        ? 'bg-orange-50 border-[#EA580C] text-[#EA580C] font-semibold'
                        : 'border-gray-200 text-gray-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="hidden"
                      checked={active}
                      onChange={() => togglePaymentMethod(pm.id)}
                    />
                    {pm.label}
                  </label>
                );
              })}
            </div>
          </div>
        </div>
        <div>
          <label className="text-xs font-semibold block mb-1">Cancellation Policy</label>
          <textarea
            rows={2}
            value={form.cancellationPolicy}
            onChange={(e) => setForm({ ...form, cancellationPolicy: e.target.value })}
            className="w-full rounded-xl border p-2.5 text-sm"
          />
        </div>
        <button
          onClick={() => saveMut.mutate()}
          disabled={saveMut.isPending}
          className="px-5 py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold disabled:opacity-50"
        >
          {saveMut.isPending ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>
    </div>
  );
}
