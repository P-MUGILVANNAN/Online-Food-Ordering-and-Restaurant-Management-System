import { OrderStatus } from '../models';

const DELIVERY_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  'Order Placed': ['Order Confirmed', 'Rejected', 'Cancelled'],
  'Order Confirmed': ['Preparing', 'Cancelled'],
  Preparing: ['Ready for Pickup', 'Cancelled'],
  'Ready for Pickup': ['Out for Delivery', 'Cancelled'],
  'Out for Delivery': ['Delivered', 'Cancelled'],
  Delivered: ['Refund Initiated'],
  Rejected: ['Refund Initiated'],
  Cancelled: ['Refund Initiated'],
  'Refund Initiated': [],
};

const TAKEAWAY_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  'Order Placed': ['Order Confirmed', 'Rejected', 'Cancelled'],
  'Order Confirmed': ['Preparing', 'Cancelled'],
  Preparing: ['Ready for Pickup', 'Cancelled'],
  'Ready for Pickup': ['Delivered', 'Cancelled'],
  'Out for Delivery': [],
  Delivered: ['Refund Initiated'],
  Rejected: ['Refund Initiated'],
  Cancelled: ['Refund Initiated'],
  'Refund Initiated': [],
};

const DINEIN_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  'Order Placed': ['Order Confirmed', 'Rejected', 'Cancelled'],
  'Order Confirmed': ['Preparing', 'Cancelled'],
  Preparing: ['Ready for Pickup', 'Cancelled'],
  'Ready for Pickup': ['Delivered', 'Cancelled'],
  'Out for Delivery': [],
  Delivered: ['Refund Initiated'],
  Rejected: ['Refund Initiated'],
  Cancelled: ['Refund Initiated'],
  'Refund Initiated': [],
};

export function isValidOrderTransition(
  orderType: 'delivery' | 'takeaway' | 'dine-in',
  fromStatus: OrderStatus,
  toStatus: OrderStatus
): boolean {
  const table =
    orderType === 'delivery'
      ? DELIVERY_TRANSITIONS
      : orderType === 'takeaway'
        ? TAKEAWAY_TRANSITIONS
        : DINEIN_TRANSITIONS;

  return table[fromStatus]?.includes(toStatus) ?? false;
}

export function generateOrderNumber(): string {
  const now = new Date();
  const datePart = `${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const randomPart = Math.floor(100000 + Math.random() * 900000);
  return `ORD-${datePart}-${randomPart}`;
}

export function generateOtpCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}
