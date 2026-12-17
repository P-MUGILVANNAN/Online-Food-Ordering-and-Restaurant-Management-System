import { useEffect, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  LocateFixed,
  LogOut,
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  User as UserIcon,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAppDispatch, useAppSelector } from '../../store';
import { logout } from '../../store/authSlice';
import { setCartItemCount, setDeliveryLocation, setSelectedBranch } from '../../store/cartSlice';
import { addToast } from '../../store/toastSlice';
import { Branch } from '../../types';
import { SupportChatbot } from '../customer/SupportChatbot';

export function CustomerLayout() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { isAuthenticated, user } = useAppSelector((s) => s.auth);
  const { selectedBranchId, deliveryLocationLabel, itemCount } = useAppSelector((s) => s.cart);
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: async () => (await api.get('/branches')).data.data,
  });

  const { data: cartData } = useQuery({
    queryKey: ['cart', isAuthenticated],
    enabled: isAuthenticated,
    queryFn: async () => (await api.get('/cart')).data.data,
  });

  const { data: notifData } = useQuery({
    queryKey: ['notifications', isAuthenticated],
    enabled: isAuthenticated,
    queryFn: async () => (await api.get('/notifications')).data.data,
  });

  useEffect(() => {
    if (branches.length > 0 && !selectedBranchId) {
      dispatch(setSelectedBranch(branches[0]._id));
    }
  }, [branches, selectedBranchId, dispatch]);

  useEffect(() => {
    if (cartData?.items) {
      const count = cartData.items.reduce(
        (sum: number, i: { quantity: number }) => sum + i.quantity,
        0
      );
      dispatch(setCartItemCount(count));
    } else if (!isAuthenticated) {
      dispatch(setCartItemCount(0));
    }
  }, [cartData, isAuthenticated, dispatch]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/menu${searchTerm.trim() ? `?search=${encodeURIComponent(searchTerm.trim())}` : ''}`);
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      dispatch(addToast({ type: 'error', message: 'Geolocation is not supported by your browser' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const label = `GPS (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`;
        dispatch(setDeliveryLocation(label));
        dispatch(addToast({ type: 'success', message: 'Delivery location updated via GPS' }));
      },
      () => {
        dispatch(addToast({ type: 'error', message: 'Unable to fetch GPS location. Select a branch manually.' }));
      }
    );
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    dispatch(logout());
    dispatch(addToast({ type: 'info', message: 'Signed out' }));
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF7ED]">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-40 glass-surface border-b border-orange-100 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 h-16 flex items-center justify-between gap-3">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#EA580C] text-white flex items-center justify-center shadow-sm">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div className="hidden sm:block">
              <span className="font-display font-bold text-lg text-[#1F2937] tracking-tight">
                SpiceCraft
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-widest text-[#EA580C] -mt-1">
                Kitchen
              </span>
            </div>
          </Link>

          {/* Branch & Location selector */}
          <div className="hidden lg:flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-orange-100">
            <MapPin className="w-4 h-4 text-[#EA580C] shrink-0" />
            <select
              value={selectedBranchId}
              onChange={(e) => dispatch(setSelectedBranch(e.target.value))}
              className="text-xs font-semibold text-[#1F2937] bg-transparent focus:outline-none cursor-pointer"
              aria-label="Select restaurant branch"
            >
              {branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name} ({b.address.city})
                </option>
              ))}
            </select>
            <button
              onClick={handleDetectLocation}
              title={`Current: ${deliveryLocationLabel}`}
              className="text-gray-400 hover:text-[#EA580C] pl-1 border-l border-gray-200"
            >
              <LocateFixed className="w-4 h-4" />
            </button>
          </div>

          {/* Search */}
          <form onSubmit={handleSearch} className="flex-1 max-w-md hidden md:flex relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search biryani, pizza, dosa, desserts..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl bg-white border border-orange-100 focus:outline-none focus:border-[#EA580C]"
            />
          </form>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-5 text-sm font-semibold text-[#1F2937]">
            <Link to="/menu" className="hover:text-[#EA580C] transition">
              Menu
            </Link>
            <Link to="/reservations" className="hover:text-[#EA580C] transition flex items-center gap-1">
              <CalendarDays className="w-4 h-4" />
              Reserve
            </Link>
            {isAuthenticated && (
              <Link to="/orders" className="hover:text-[#EA580C] transition">
                Orders
              </Link>
            )}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-2.5">
            {isAuthenticated && (
              <Link
                to="/notifications"
                className="relative p-2 rounded-xl bg-white border border-orange-100 hover:border-[#EA580C] transition"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5 text-[#1F2937]" />
                {(notifData?.unreadCount || 0) > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#EA580C] text-white text-[10px] font-bold flex items-center justify-center">
                    {notifData.unreadCount}
                  </span>
                )}
              </Link>
            )}

            <Link
              to="/cart"
              className="relative flex items-center gap-2 px-3 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-semibold text-sm transition shadow-sm"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Cart</span>
              {itemCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] rounded-full bg-white text-[#EA580C] font-bold">
                  {itemCount}
                </span>
              )}
            </Link>

            {isAuthenticated && user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to={
                    user.role === 'super_admin' || user.role === 'branch_admin'
                      ? '/admin'
                      : user.role === 'kitchen_staff'
                        ? '/kitchen'
                        : user.role === 'delivery_partner'
                          ? '/delivery'
                          : '/profile'
                  }
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-orange-100 text-xs font-semibold hover:border-[#EA580C]"
                >
                  <UserIcon className="w-4 h-4 text-[#EA580C]" />
                  <span className="hidden sm:inline max-w-[90px] truncate">{user.name}</span>
                  <ChevronDown className="w-3 h-3 text-gray-400" />
                </Link>
                <button
                  onClick={handleLogout}
                  className="p-2 rounded-xl bg-white border border-orange-100 text-gray-500 hover:text-red-600"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="px-4 py-2 rounded-xl bg-white border border-orange-200 text-sm font-semibold text-[#1F2937] hover:border-[#EA580C] transition"
              >
                Sign In
              </Link>
            )}

            <button
              className="md:hidden p-2 rounded-xl bg-white border border-orange-100"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-orange-100 px-4 py-3 space-y-2">
            <form onSubmit={handleSearch} className="relative mb-2">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search dishes..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-orange-100"
              />
            </form>
            <Link
              to="/menu"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-semibold"
            >
              Explore Menu
            </Link>
            <Link
              to="/reservations"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2 text-sm font-semibold"
            >
              Reserve a Table
            </Link>
            {isAuthenticated && (
              <Link
                to="/orders"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-sm font-semibold"
              >
                My Orders
              </Link>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Floating Cart on Mobile */}
      {itemCount > 0 && (
        <div className="md:hidden fixed bottom-3 left-4 right-4 z-30">
          <Link
            to="/cart"
            className="flex items-center justify-between px-5 py-3.5 rounded-2xl bg-[#EA580C] text-white shadow-xl font-semibold text-sm"
          >
            <span>{itemCount} item(s) in cart</span>
            <span>View Cart →</span>
          </Link>
        </div>
      )}

      <SupportChatbot />

      {/* Footer */}
      <footer className="bg-[#1F2937] text-gray-300 mt-16">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 xl:px-10 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-[#EA580C] text-white flex items-center justify-center">
                <UtensilsCrossed className="w-4 h-4" />
              </div>
              <span className="font-display font-bold text-lg text-white">SpiceCraft Kitchen</span>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">
              Authentic regional & contemporary cuisine crafted fresh to order. Dine-in via QR,
              takeaway, or hot doorstep delivery.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-white text-sm mb-3">Quick Links</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/menu" className="hover:text-white">Full Menu</Link></li>
              <li><Link to="/reservations" className="hover:text-white">Table Reservations</Link></li>
              <li><Link to="/orders" className="hover:text-white">Track Order</Link></li>
              <li><Link to="/profile" className="hover:text-white">Loyalty & Profile</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-white text-sm mb-3">Our Branches</h4>
            <ul className="space-y-2 text-xs text-gray-400">
              {branches.map((b) => (
                <li key={b._id}>
                  <strong className="text-gray-200">{b.name}</strong> — {b.address.line1},{' '}
                  {b.address.city} ({b.openingTime} - {b.closingTime})
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-white text-sm mb-3">Contact</h4>
            <p className="text-xs text-gray-400">Email: hello@spicecraft.local</p>
            <p className="text-xs text-gray-400 mt-1">Support: +91 98765 43210</p>
            <p className="text-xs text-gray-400 mt-1">Open Daily: 09:00 AM – 11:00 PM</p>
          </div>
        </div>
        <div className="border-t border-gray-800 py-4 text-center text-xs text-gray-500">
          © {new Date().getFullYear()} SpiceCraft Kitchen. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
