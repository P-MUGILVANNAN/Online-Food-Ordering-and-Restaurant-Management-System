import { Outlet } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  Clock,
  Flame,
  History,
  LayoutDashboard,
  User as UserIcon,
} from 'lucide-react';
import { CrmNavItem, CrmShell } from './CrmShell';

const KITCHEN_NAV: CrmNavItem[] = [
  { path: '/kitchen/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/kitchen/incoming-orders', label: 'Incoming Orders', icon: Clock },
  { path: '/kitchen/preparing-orders', label: 'Preparing Orders', icon: Flame },
  { path: '/kitchen/ready-orders', label: 'Ready Orders', icon: CheckCircle2 },
  { path: '/kitchen/order-history', label: 'Order History', icon: History },
  { path: '/kitchen/notifications', label: 'Notifications', icon: Bell },
  { path: '/kitchen/profile', label: 'My Profile', icon: UserIcon },
];

export function KitchenLayout() {
  return (
    <CrmShell
      brandTitle="SpiceCraft KDS"
      portalSubtitle="Kitchen Operations"
      navItems={KITCHEN_NAV}
      profilePath="/kitchen/profile"
      notificationsPath="/kitchen/notifications"
    >
      <Outlet />
    </CrmShell>
  );
}
