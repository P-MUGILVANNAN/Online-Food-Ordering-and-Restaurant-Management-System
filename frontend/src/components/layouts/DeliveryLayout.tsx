import { Outlet } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  History,
  LayoutDashboard,
  Navigation,
  User as UserIcon,
} from 'lucide-react';
import { api } from '../../services/api';
import { CrmNavItem, CrmShell } from './CrmShell';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

const DELIVERY_NAV: CrmNavItem[] = [
  { path: '/delivery/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/delivery/assigned-orders', label: 'Assigned Orders', icon: ClipboardList },
  { path: '/delivery/active-deliveries', label: 'Active Deliveries', icon: Navigation },
  { path: '/delivery/completed-deliveries', label: 'Completed Deliveries', icon: CheckCircle2 },
  { path: '/delivery/history', label: 'Delivery History', icon: History },
  { path: '/delivery/notifications', label: 'Notifications', icon: Bell },
  { path: '/delivery/profile', label: 'My Profile', icon: UserIcon },
];

export function DeliveryLayout() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();

  const { data: stats } = useQuery({
    queryKey: ['delivery-stats'],
    queryFn: async () => (await api.get('/deliveries/stats')).data.data,
  });

  const availMut = useMutation({
    mutationFn: async (nextVal: boolean) =>
      api.patch('/deliveries/availability', { isAvailableForDelivery: nextVal }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['delivery-stats'] });
      queryClient.invalidateQueries({ queryKey: ['auth-me'] });
      dispatch(
        addToast({
          type: 'info',
          message: res.data.data.isAvailableForDelivery
            ? 'You are now Online for deliveries'
            : 'You are now Offline',
        })
      );
    },
  });

  const isOnline = stats?.isAvailableForDelivery ?? true;

  return (
    <CrmShell
      brandTitle="SpiceCraft Rider"
      portalSubtitle="Delivery Partner CRM"
      navItems={DELIVERY_NAV}
      profilePath="/delivery/profile"
      notificationsPath="/delivery/notifications"
      headerExtra={
        <button
          onClick={() => availMut.mutate(!isOnline)}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            isOnline
              ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
              : 'bg-gray-100 text-gray-600 border-gray-200'
          }`}
        >
          {isOnline ? '● Online' : '○ Offline'}
        </button>
      }
    >
      <Outlet />
    </CrmShell>
  );
}
