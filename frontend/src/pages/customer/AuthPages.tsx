import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UtensilsCrossed } from 'lucide-react';
import { api } from '../../services/api';
import { reconnectSocket } from '../../services/socket';
import { useAppDispatch } from '../../store';
import { setCredentials } from '../../store/authSlice';
import { addToast } from '../../store/toastSlice';
import { getRoleHomePath } from '../../components/common/ProtectedRoute';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function LoginPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', values);
      const { user, accessToken, refreshToken } = data.data;
      dispatch(setCredentials({ user, accessToken, refreshToken }));
      reconnectSocket();
      dispatch(addToast({ type: 'success', message: `Welcome back, ${user.name}!` }));
      navigate(getRoleHomePath(user.role));
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Login failed';
      dispatch(addToast({ type: 'error', message: msg }));
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (email: string) => {
    setValue('email', email);
    setValue('password', 'Password@123');
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-card border border-orange-100">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#EA580C] text-white flex items-center justify-center mx-auto mb-3">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#1F2937]">Sign In</h1>
          <p className="text-xs text-gray-500 mt-1">Access your SpiceCraft Kitchen account</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Email</label>
            <input
              type="email"
              {...register('email')}
              className="w-full rounded-xl border border-gray-200 p-3 text-sm focus:outline-none focus:border-[#EA580C]"
              placeholder="you@example.com"
            />
            {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Password</label>
            <input
              type="password"
              {...register('password')}
              className="w-full rounded-xl border border-gray-200 p-3 text-sm focus:outline-none focus:border-[#EA580C]"
              placeholder="••••••••"
            />
            {errors.password && (
              <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>
            )}
          </div>

          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-xs font-semibold text-[#EA580C]">
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-sm transition"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-gray-100">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
            Quick Fill Demo Accounts (Dev Only)
          </p>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => fillDemo('customer1@example.com')}
              className="p-2 rounded-lg bg-orange-50 text-[#EA580C] font-semibold hover:bg-orange-100"
            >
              Customer
            </button>
            <button
              type="button"
              onClick={() => fillDemo('superadmin@spicecraft.com')}
              className="p-2 rounded-lg bg-orange-50 text-[#EA580C] font-semibold hover:bg-orange-100"
            >
              Super Admin
            </button>
            <button
              type="button"
              onClick={() => fillDemo('manager1@spicecraft.com')}
              className="p-2 rounded-lg bg-orange-50 text-[#EA580C] font-semibold hover:bg-orange-100"
            >
              Branch Admin
            </button>
            <button
              type="button"
              onClick={() => fillDemo('kitchen1@spicecraft.com')}
              className="p-2 rounded-lg bg-orange-50 text-[#EA580C] font-semibold hover:bg-orange-100"
            >
              Kitchen Staff
            </button>
            <button
              type="button"
              onClick={() => fillDemo('delivery1@spicecraft.com')}
              className="col-span-2 p-2 rounded-lg bg-orange-50 text-[#EA580C] font-semibold hover:bg-orange-100"
            >
              Delivery Partner
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-gray-500 mt-6">
          New to SpiceCraft?{' '}
          <Link to="/register" className="font-semibold text-[#EA580C]">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Valid email is required'),
  phone: z.string().min(10, 'Valid mobile number is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export function RegisterPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', values);
      const { user, accessToken, refreshToken } = data.data;
      dispatch(setCredentials({ user, accessToken, refreshToken }));
      reconnectSocket();
      dispatch(addToast({ type: 'success', message: 'Account created! Welcome to SpiceCraft!' }));
      navigate('/');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Registration failed';
      dispatch(addToast({ type: 'error', message: msg }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-card border border-orange-100">
        <h1 className="font-display text-2xl font-bold text-center text-[#1F2937] mb-2">
          Create Customer Account
        </h1>
        <p className="text-xs text-gray-500 text-center mb-6">
          Order food, reserve tables, and earn loyalty points
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              {...register('name')}
              className="w-full rounded-xl border border-gray-200 p-3 text-sm"
              placeholder="Aarav Sharma"
            />
            {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email</label>
            <input
              type="email"
              {...register('email')}
              className="w-full rounded-xl border border-gray-200 p-3 text-sm"
              placeholder="aarav@example.com"
            />
            {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Mobile Number</label>
            <input
              {...register('phone')}
              className="w-full rounded-xl border border-gray-200 p-3 text-sm"
              placeholder="9876543210"
            />
            {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Password</label>
            <input
              type="password"
              {...register('password')}
              className="w-full rounded-xl border border-gray-200 p-3 text-sm"
              placeholder="Min 6 characters"
            />
            {errors.password && (
              <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-sm"
          >
            {loading ? 'Creating account...' : 'Register'}
          </button>
        </form>

        <p className="text-center text-xs text-gray-500 mt-6">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#EA580C]">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const dispatch = useAppDispatch();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/auth/forgot-password', { email });
    setSent(true);
    dispatch(addToast({ type: 'success', message: 'Reset instructions sent if email exists' }));
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-card border border-orange-100">
        <h1 className="font-display text-2xl font-bold mb-2">Forgot Password</h1>
        <p className="text-xs text-gray-500 mb-6">
          Enter your registered email to receive a password reset token.
        </p>
        {sent ? (
          <div className="space-y-4">
            <p className="text-sm text-emerald-700 bg-emerald-50 p-4 rounded-xl">
              Check your inbox (or dev server console) for your reset token.
            </p>
            <Link
              to="/reset-password"
              className="block text-center py-3 rounded-xl bg-[#EA580C] text-white font-bold text-sm"
            >
              Enter Reset Token →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-gray-200 p-3 text-sm"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#EA580C] text-white font-bold text-sm"
            >
              Send Reset Token
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      dispatch(addToast({ type: 'success', message: 'Password reset! Please sign in.' }));
      navigate('/login');
    } catch {
      dispatch(addToast({ type: 'error', message: 'Invalid or expired token' }));
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-card border border-orange-100">
        <h1 className="font-display text-2xl font-bold mb-4">Reset Password</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Reset Token"
            className="w-full rounded-xl border border-gray-200 p-3 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password"
            className="w-full rounded-xl border border-gray-200 p-3 text-sm"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#EA580C] text-white font-bold text-sm"
          >
            Reset Password
          </button>
        </form>
      </div>
    </div>
  );
}
