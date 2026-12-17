import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Award, KeyRound, MapPin, Trash2, User as UserIcon } from 'lucide-react';
import { api } from '../../services/api';
import { useAppDispatch, useAppSelector } from '../../store';
import { logout, updateUser } from '../../store/authSlice';
import { addToast } from '../../store/toastSlice';

export function ProfilePage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((s) => s.auth);

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const { data: loyalty } = useQuery({
    queryKey: ['loyalty'],
    queryFn: async () => (await api.get('/loyalty')).data.data,
  });

  const { data: addresses = [] } = useQuery({
    queryKey: ['addresses'],
    queryFn: async () => (await api.get('/addresses')).data.data,
  });

  const updateProfileMut = useMutation({
    mutationFn: async () => api.put('/profile', { name, phone }),
    onSuccess: (res) => {
      dispatch(updateUser(res.data.data.user));
      dispatch(addToast({ type: 'success', message: 'Profile updated!' }));
    },
  });

  const changePwdMut = useMutation({
    mutationFn: async () => api.post('/auth/change-password', { currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      dispatch(addToast({ type: 'success', message: 'Password changed!' }));
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      dispatch(
        addToast({ type: 'error', message: err.response?.data?.message || 'Password change failed' })
      );
    },
  });

  const deleteAddressMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/addresses/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['addresses'] }),
  });

  const deleteAccountMut = useMutation({
    mutationFn: async () => api.delete('/auth/account'),
    onSuccess: () => {
      dispatch(logout());
      dispatch(addToast({ type: 'info', message: 'Account deleted' }));
    },
  });

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-6 sm:py-8 space-y-6">
      <h1 className="font-display text-3xl font-bold text-[#1F2937]">My Profile & Loyalty</h1>

      {/* Loyalty Banner */}
      <div className="bg-gradient-to-r from-[#EA580C] to-[#F59E0B] text-white rounded-3xl p-6 flex items-center justify-between shadow-card">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-orange-100">
            SpiceCraft Rewards
          </p>
          <h2 className="font-display text-3xl font-extrabold mt-1">
            {loyalty?.points || 0} Points
          </h2>
          <p className="text-xs text-orange-100 mt-1">
            Redeemable at checkout (1 point = ₹1 discount)
          </p>
        </div>
        <Award className="w-12 h-12 opacity-90" />
      </div>

      {/* Personal Info */}
      <div className="bg-white rounded-3xl p-6 shadow-soft border border-orange-100 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <UserIcon className="w-4 h-4 text-[#EA580C]" /> Personal Information
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="rounded-xl border border-gray-200 p-2.5 text-sm"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone"
            className="rounded-xl border border-gray-200 p-2.5 text-sm"
          />
        </div>
        <button
          onClick={() => updateProfileMut.mutate()}
          className="px-5 py-2.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
        >
          Save Changes
        </button>
      </div>

      {/* Saved Addresses */}
      <div className="bg-white rounded-3xl p-6 shadow-soft border border-orange-100 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#EA580C]" /> Saved Addresses
        </h2>
        {addresses.length === 0 ? (
          <p className="text-sm text-gray-500">No saved addresses yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {addresses.map((a: { _id: string; label: string; line1: string; city: string; postalCode: string }) => (
              <div
                key={a._id}
                className="p-3.5 rounded-xl border border-gray-200 flex items-start justify-between"
              >
                <div>
                  <span className="text-xs font-bold text-[#EA580C]">{a.label}</span>
                  <p className="text-xs text-gray-700 mt-1">{a.line1}</p>
                  <p className="text-xs text-gray-500">
                    {a.city} - {a.postalCode}
                  </p>
                </div>
                <button
                  onClick={() => deleteAddressMut.mutate(a._id)}
                  className="text-gray-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Change Password & Danger Zone */}
      <div className="bg-white rounded-3xl p-6 shadow-soft border border-orange-100 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#EA580C]" /> Security
        </h2>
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
            placeholder="New Password"
            className="rounded-xl border border-gray-200 p-2.5 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button
            onClick={() => changePwdMut.mutate()}
            className="px-5 py-2.5 rounded-xl bg-[#1F2937] text-white text-xs font-semibold"
          >
            Update Password
          </button>
          <button
            onClick={() => {
              if (window.confirm('Are you sure you want to delete your account?')) {
                deleteAccountMut.mutate();
              }
            }}
            className="text-xs font-semibold text-red-600 hover:underline"
          >
            Delete Account
          </button>
        </div>
      </div>
    </div>
  );
}
