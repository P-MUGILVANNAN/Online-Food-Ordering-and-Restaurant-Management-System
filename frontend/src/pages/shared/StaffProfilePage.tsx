import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Calendar, KeyRound, Mail, Phone, Shield, Truck, User as UserIcon } from 'lucide-react';
import { api } from '../../services/api';
import { useAppDispatch } from '../../store';
import { updateUser } from '../../store/authSlice';
import { addToast } from '../../store/toastSlice';

export function StaffProfilePage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['auth-me'],
    queryFn: async () => (await api.get('/auth/me')).data.data,
  });

  const user = data?.user;
  const employee = data?.employee;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
    }
  }, [user]);

  const updateMut = useMutation({
    mutationFn: async () => api.put('/profile', { name, phone }),
    onSuccess: (res) => {
      dispatch(updateUser(res.data.data.user));
      queryClient.invalidateQueries({ queryKey: ['auth-me'] });
      dispatch(addToast({ type: 'success', message: 'Profile updated successfully' }));
    },
    onError: () => dispatch(addToast({ type: 'error', message: 'Failed to update profile' })),
  });

  const pwdMut = useMutation({
    mutationFn: async () => api.post('/auth/change-password', { currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      dispatch(addToast({ type: 'success', message: 'Password changed successfully' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Password change failed' })
      );
    },
  });

  if (isLoading) {
    return <div className="p-8 text-center text-sm text-gray-500">Loading staff profile...</div>;
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1F2937]">My Staff Profile</h1>
        <p className="text-xs text-gray-500">
          View your employment details and update permitted contact information
        </p>
      </div>

      {/* Staff Identity Card */}
      <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-5">
        <div className="w-16 h-16 rounded-2xl bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0 border border-orange-100">
          <UserIcon className="w-8 h-8" />
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-bold text-[#1F2937]">{user?.name}</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-orange-50 text-[#EA580C] text-[11px] font-bold uppercase">
              {employee?.designation || user?.role?.replace('_', ' ')}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                user?.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
              }`}
            >
              {employee?.status || (user?.isActive ? 'Active' : 'Inactive')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-xs text-gray-600">
            <div className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Employee ID: <strong>{employee?.employeeCode || 'N/A'}</strong></span>
            </div>
            <div className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>
                Branch: <strong>{employee?.branchId?.name || user?.branchId?.name || 'All Branches'}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>{user?.email}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>{user?.phone}</span>
            </div>
            {employee?.joiningDate && (
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Joined: {new Date(employee.joiningDate).toLocaleDateString()}</span>
              </div>
            )}
            {employee?.vehicleNumber && (
              <div className="flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>
                  Vehicle: <strong>{employee.vehicleNumber}</strong> •{' '}
                  {employee.isAvailableForDelivery ? 'Online' : 'Offline'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Permitted Fields */}
      <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
        <h3 className="font-bold text-sm text-[#1F2937]">Update Contact Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-gray-600 block mb-1">Full Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600 block mb-1">Mobile Number</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-gray-200 p-2.5 text-sm"
            />
          </div>
        </div>
        <button
          onClick={() => updateMut.mutate()}
          disabled={updateMut.isPending}
          className="px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold"
        >
          Save Profile Changes
        </button>
      </div>

      {/* Change Password */}
      <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
        <h3 className="font-bold text-sm text-[#1F2937] flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#EA580C]" /> Change Password
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current Password"
            className="rounded-xl border border-gray-200 p-2.5 text-sm"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password (min 6 chars)"
            className="rounded-xl border border-gray-200 p-2.5 text-sm"
          />
        </div>
        <button
          onClick={() => pwdMut.mutate()}
          disabled={pwdMut.isPending || !currentPassword || newPassword.length < 6}
          className="px-5 py-2.5 rounded-xl bg-[#1F2937] text-white text-xs font-semibold disabled:opacity-50"
        >
          Update Password
        </button>
      </div>
    </div>
  );
}
