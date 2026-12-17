import { Outlet } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  ChefHat,
  ClipboardList,
  DollarSign,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  Tag,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useAppSelector } from '../../store';
import { CrmNavItem, CrmShell } from './CrmShell';

const NAV_ITEMS: Array<CrmNavItem & { superOnly?: boolean }> = [
  { path: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { path: '/admin/menu', label: 'Menu & Categories', icon: UtensilsCrossed },
  { path: '/admin/inventory', label: 'Inventory & Suppliers', icon: Package },
  { path: '/admin/tables', label: 'Tables & Reservations', icon: ClipboardList },
  { path: '/admin/employees', label: 'Employees & HR', icon: Users },
  { path: '/admin/customers', label: 'Customers', icon: Users },
  { path: '/admin/offers', label: 'Coupons & Offers', icon: Tag },
  { path: '/admin/finance', label: 'Finance & Reports', icon: DollarSign },
  { path: '/admin/branches', label: 'Branches', icon: Building2, superOnly: true },
  { path: '/admin/settings', label: 'Settings', icon: Settings, superOnly: true },
];

export function AdminLayout() {
  const { user } = useAppSelector((s) => s.auth);
  const filteredNav = NAV_ITEMS.filter((i) => !i.superOnly || user?.role === 'super_admin');

  return (
    <CrmShell
      brandTitle="SpiceCraft CRM"
      portalSubtitle={user?.role === 'super_admin' ? 'Super Admin CRM' : 'Branch Admin CRM'}
      navItems={filteredNav}
      secondaryLinks={[
        { path: '/kitchen', label: 'Open KDS View', icon: ChefHat },
        { path: '/', label: 'Customer Storefront', icon: BarChart3 },
      ]}
      profilePath="/admin/profile"
      notificationsPath="/admin/notifications"
    >
      <Outlet />
    </CrmShell>
  );
}
