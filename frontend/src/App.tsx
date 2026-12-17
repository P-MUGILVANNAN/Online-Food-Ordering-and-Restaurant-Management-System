import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAppDispatch } from './store';
import { logout } from './store/authSlice';
import { CustomerLayout } from './components/layouts/CustomerLayout';
import { AdminLayout } from './components/layouts/AdminLayout';
import { KitchenLayout } from './components/layouts/KitchenLayout';
import { DeliveryLayout } from './components/layouts/DeliveryLayout';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { ToastContainer } from './components/common/ToastContainer';
import { ErrorBoundary } from './components/common/ErrorBoundary';

const HomePage = lazy(() =>
  import('./pages/customer/HomePage').then((m) => ({ default: m.HomePage }))
);
const MenuPage = lazy(() =>
  import('./pages/customer/MenuPage').then((m) => ({ default: m.MenuPage }))
);
const FoodDetailPage = lazy(() =>
  import('./pages/customer/FoodDetailPage').then((m) => ({ default: m.FoodDetailPage }))
);
const CartPage = lazy(() =>
  import('./pages/customer/CartPage').then((m) => ({ default: m.CartPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/customer/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const PaymentGatewayPage = lazy(() =>
  import('./pages/customer/PaymentGatewayPage').then((m) => ({ default: m.PaymentGatewayPage }))
);
const OrdersPage = lazy(() =>
  import('./pages/customer/OrdersPage').then((m) => ({ default: m.OrdersPage }))
);
const OrderTrackingPage = lazy(() =>
  import('./pages/customer/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage }))
);
const ReservationsPage = lazy(() =>
  import('./pages/customer/ReservationsPage').then((m) => ({ default: m.ReservationsPage }))
);
const DineInQrPage = lazy(() =>
  import('./pages/customer/DineInQrPage').then((m) => ({ default: m.DineInQrPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/customer/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/customer/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const LoginPage = lazy(() =>
  import('./pages/customer/AuthPages').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/customer/AuthPages').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/customer/AuthPages').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/customer/AuthPages').then((m) => ({ default: m.ResetPasswordPage }))
);

// Admin Pages
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminMenuPage = lazy(() =>
  import('./pages/admin/AdminMenuPage').then((m) => ({ default: m.AdminMenuPage }))
);
const AdminInventoryPage = lazy(() =>
  import('./pages/admin/AdminInventoryPage').then((m) => ({ default: m.AdminInventoryPage }))
);
const AdminTablesPage = lazy(() =>
  import('./pages/admin/AdminTablesPage').then((m) => ({ default: m.AdminTablesPage }))
);
const AdminEmployeesPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminEmployeesPage }))
);
const AdminCustomersPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminCustomersPage }))
);
const AdminOffersPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminOffersPage }))
);
const AdminFinancePage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminFinancePage }))
);
const AdminBranchesPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminBranchesPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminSettingsPage }))
);

// Kitchen & Delivery
const StaffProfilePage = lazy(() =>
  import('./pages/shared/StaffProfilePage').then((m) => ({ default: m.StaffProfilePage }))
);
const KitchenDashboardPage = lazy(() =>
  import('./pages/kitchen/KitchenDashboardPage').then((m) => ({ default: m.KitchenDashboardPage }))
);
const KitchenIncomingOrdersPage = lazy(() =>
  import('./pages/kitchen/KitchenIncomingOrdersPage').then((m) => ({
    default: m.KitchenIncomingOrdersPage,
  }))
);
const KitchenPreparingOrdersPage = lazy(() =>
  import('./pages/kitchen/KitchenPreparingOrdersPage').then((m) => ({
    default: m.KitchenPreparingOrdersPage,
  }))
);
const KitchenReadyOrdersPage = lazy(() =>
  import('./pages/kitchen/KitchenReadyOrdersPage').then((m) => ({
    default: m.KitchenReadyOrdersPage,
  }))
);
const KitchenOrderHistoryPage = lazy(() =>
  import('./pages/kitchen/KitchenOrderHistoryPage').then((m) => ({
    default: m.KitchenOrderHistoryPage,
  }))
);
const DeliveryDashboardPage = lazy(() =>
  import('./pages/delivery/DeliveryDashboardPage').then((m) => ({
    default: m.DeliveryDashboardPage,
  }))
);
const DeliveryAssignedOrdersPage = lazy(() =>
  import('./pages/delivery/DeliveryAssignedOrdersPage').then((m) => ({
    default: m.DeliveryAssignedOrdersPage,
  }))
);
const DeliveryActiveDeliveriesPage = lazy(() =>
  import('./pages/delivery/DeliveryActiveDeliveriesPage').then((m) => ({
    default: m.DeliveryActiveDeliveriesPage,
  }))
);
const DeliveryCompletedDeliveriesPage = lazy(() =>
  import('./pages/delivery/DeliveryCompletedDeliveriesPage').then((m) => ({
    default: m.DeliveryCompletedDeliveriesPage,
  }))
);
const DeliveryHistoryPage = lazy(() =>
  import('./pages/delivery/DeliveryHistoryPage').then((m) => ({
    default: m.DeliveryHistoryPage,
  }))
);

export function App() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    const onExpired = () => dispatch(logout());
    window.addEventListener('rms:auth-expired', onExpired);
    return () => window.removeEventListener('rms:auth-expired', onExpired);
  }, [dispatch]);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastContainer />
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#FFF7ED] text-sm font-semibold text-[#EA580C]">
              Loading SpiceCraft Kitchen...
            </div>
          }
        >
          <Routes>
            {/* Customer Website */}
            <Route element={<CustomerLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/menu" element={<MenuPage />} />
              <Route path="/food/:id" element={<FoodDetailPage />} />
              <Route path="/reservations" element={<ReservationsPage />} />
              <Route path="/dine-in/:branchCode/:tableNumber" element={<DineInQrPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/cart"
                element={
                  <ProtectedRoute>
                    <CartPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/checkout"
                element={
                  <ProtectedRoute>
                    <CheckoutPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/payment-gateway/:orderId"
                element={
                  <ProtectedRoute>
                    <PaymentGatewayPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders"
                element={
                  <ProtectedRoute>
                    <OrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders/:id"
                element={
                  <ProtectedRoute>
                    <OrderTrackingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Admin Dashboard */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'branch_admin']}>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<AdminDashboardPage />} />
              <Route path="orders" element={<AdminOrdersPage />} />
              <Route path="menu" element={<AdminMenuPage />} />
              <Route path="inventory" element={<AdminInventoryPage />} />
              <Route path="tables" element={<AdminTablesPage />} />
              <Route path="employees" element={<AdminEmployeesPage />} />
              <Route path="customers" element={<AdminCustomersPage />} />
              <Route path="offers" element={<AdminOffersPage />} />
              <Route path="finance" element={<AdminFinancePage />} />
              <Route path="branches" element={<AdminBranchesPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="notifications" element={<NotificationsPage />} />
            </Route>

            {/* Kitchen Staff CRM */}
            <Route
              path="/kitchen"
              element={
                <ProtectedRoute allowedRoles={['super_admin', 'branch_admin', 'kitchen_staff']}>
                  <KitchenLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/kitchen/dashboard" replace />} />
              <Route path="dashboard" element={<KitchenDashboardPage />} />
              <Route path="incoming-orders" element={<KitchenIncomingOrdersPage />} />
              <Route path="preparing-orders" element={<KitchenPreparingOrdersPage />} />
              <Route path="ready-orders" element={<KitchenReadyOrdersPage />} />
              <Route path="order-history" element={<KitchenOrderHistoryPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="profile" element={<StaffProfilePage />} />
            </Route>

            {/* Delivery Partner CRM */}
            <Route
              path="/delivery"
              element={
                <ProtectedRoute allowedRoles={['delivery_partner', 'super_admin', 'branch_admin']}>
                  <DeliveryLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/delivery/dashboard" replace />} />
              <Route path="dashboard" element={<DeliveryDashboardPage />} />
              <Route path="assigned-orders" element={<DeliveryAssignedOrdersPage />} />
              <Route path="active-deliveries" element={<DeliveryActiveDeliveriesPage />} />
              <Route path="completed-deliveries" element={<DeliveryCompletedDeliveriesPage />} />
              <Route path="history" element={<DeliveryHistoryPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="profile" element={<StaffProfilePage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
