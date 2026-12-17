export const USER_ROLES = [
  'customer',
  'super_admin',
  'branch_admin',
  'kitchen_staff',
  'delivery_partner',
  'waiter',
  'cashier',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ADMIN_ROLES: UserRole[] = ['super_admin', 'branch_admin'];
export const KITCHEN_ROLES: UserRole[] = ['super_admin', 'branch_admin', 'kitchen_staff'];
export const STAFF_ROLES: UserRole[] = [
  'super_admin',
  'branch_admin',
  'kitchen_staff',
  'delivery_partner',
  'waiter',
  'cashier',
];
