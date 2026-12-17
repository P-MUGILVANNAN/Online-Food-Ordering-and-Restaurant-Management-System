import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  LucideIcon,
  Menu,
  User as UserIcon,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAppDispatch, useAppSelector } from '../../store';
import { logout } from '../../store/authSlice';

export interface CrmNavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
}

interface CrmShellProps {
  brandTitle: string;
  portalSubtitle: string;
  navItems: CrmNavItem[];
  secondaryLinks?: CrmNavItem[];
  profilePath: string;
  notificationsPath: string;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

export function CrmShell({
  brandTitle,
  portalSubtitle,
  navItems,
  secondaryLinks = [],
  profilePath,
  notificationsPath,
  headerExtra,
  children,
}: CrmShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((s) => s.auth);

  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications', user?.id || user?._id],
    enabled: Boolean(user),
    queryFn: async () => (await api.get('/notifications')).data.data,
    refetchInterval: 30000,
  });

  const markReadMut = useMutation({
    mutationFn: async (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    queryClient.clear();
    dispatch(logout());
    navigate('/login');
  };

  const activeItem = navItems.find((i) => i.path === location.pathname);
  const currentBreadcrumb = activeItem?.label || 'Overview';

  const renderNavLinks = (collapsed: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = location.pathname === item.path;
        return (
          <Link
            key={item.path}
            to={item.path}
            onClick={onNavigate}
            className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
              active
                ? 'bg-[#EA580C] text-white shadow-sm'
                : 'text-gray-300 hover:bg-gray-800 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </div>
            {!collapsed && item.badge && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/15 text-[10px]">
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}

      {secondaryLinks.length > 0 && (
        <div className="pt-4 mt-4 border-t border-gray-800 space-y-1">
          {secondaryLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={onNavigate}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-amber-300 hover:bg-gray-800"
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </div>
      )}
    </nav>
  );

  const notifications = notifData?.notifications || [];
  const unreadCount = notifData?.unreadCount || 0;

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex bg-gray-50 text-[#1F2937] overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-full bg-[#1F2937] text-white transition-all duration-200 ${
          desktopCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-gray-800">
          {!desktopCollapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#EA580C] flex items-center justify-center shrink-0">
                <UtensilsCrossed className="w-4 h-4 text-white" />
              </div>
              <span className="font-display font-bold text-base text-[#F59E0B] truncate">
                {brandTitle}
              </span>
            </div>
          )}
          <button
            onClick={() => setDesktopCollapsed((v) => !v)}
            className="p-2 rounded-lg hover:bg-gray-800 shrink-0"
            aria-label="Toggle sidebar"
          >
            {desktopCollapsed ? <Menu className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </button>
        </div>

        {renderNavLinks(desktopCollapsed)}

        <div className="p-3 border-t border-gray-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-400 hover:bg-gray-800"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!desktopCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#1F2937] text-white flex flex-col h-full shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-gray-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#EA580C] flex items-center justify-center">
                  <UtensilsCrossed className="w-4 h-4 text-white" />
                </div>
                <span className="font-display font-bold text-base text-[#F59E0B]">
                  {brandTitle}
                </span>
              </div>
              <button
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-lg hover:bg-gray-800"
                aria-label="Close navigation drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks(false, () => setMobileDrawerOpen(false))}
            <div className="p-3 border-t border-gray-800">
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-400 hover:bg-gray-800"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-screen lg:overflow-y-auto">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-gray-200 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-gray-200 hover:border-[#EA580C]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-gray-400">
                <span className="hidden sm:inline truncate">{portalSubtitle}</span>
                <ChevronRight className="hidden sm:inline w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold text-[#1F2937] truncate">{currentBreadcrumb}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {headerExtra}

            {/* Notification Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-xl border border-gray-200 hover:border-[#EA580C] bg-white"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4 text-[#1F2937]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#EA580C] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white rounded-2xl shadow-xl border border-gray-200 z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                    <span className="font-bold text-xs">Notifications</span>
                    <Link
                      to={notificationsPath}
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] font-semibold text-[#EA580C] hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-gray-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-gray-400 text-center">No notifications</p>
                    ) : (
                      notifications.slice(0, 5).map((n: { _id: string; title: string; message: string; isRead: boolean; link?: string }) => (
                        <button
                          key={n._id}
                          onClick={() => {
                            if (!n.isRead) markReadMut.mutate(n._id);
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`w-full text-left p-3 text-xs hover:bg-gray-50 ${
                            !n.isRead ? 'bg-orange-50/50' : ''
                          }`}
                        >
                          <div className="font-semibold text-[#1F2937]">{n.title}</div>
                          <div className="text-gray-500 line-clamp-2 mt-0.5">{n.message}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-gray-200 hover:border-[#EA580C] bg-white"
              >
                <div className="w-7 h-7 rounded-lg bg-orange-50 text-[#EA580C] flex items-center justify-center">
                  <UserIcon className="w-4 h-4" />
                </div>
                <div className="hidden md:block text-left">
                  <div className="text-xs font-bold leading-tight max-w-[110px] truncate">
                    {user?.name}
                  </div>
                  <div className="text-[10px] uppercase font-semibold text-[#EA580C]">
                    {user?.role?.replace('_', ' ')}
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-gray-200 z-50 py-1.5 text-xs">
                  <Link
                    to={profilePath}
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-4 py-2.5 hover:bg-gray-50 font-semibold"
                  >
                    <UserIcon className="w-4 h-4 text-gray-500" /> My Profile
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-red-50 text-red-600 font-semibold"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-3 sm:p-5 lg:p-6 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}
