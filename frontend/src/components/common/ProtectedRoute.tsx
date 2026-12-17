import { Navigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '../../store';
import { UserRole } from '../../types';

interface Props {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export function getRoleHomePath(role?: UserRole): string {
  switch (role) {
    case 'super_admin':
    case 'branch_admin':
      return '/admin';
    case 'kitchen_staff':
      return '/kitchen/dashboard';
    case 'delivery_partner':
      return '/delivery/dashboard';
    default:
      return '/';
  }
}

export function ProtectedRoute({ children, allowedRoles }: Props) {
  const { isAuthenticated, user } = useAppSelector((s) => s.auth);
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return <>{children}</>;
}
