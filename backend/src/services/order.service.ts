import { DeliveryModel, EmployeeModel, IOrder, OrderModel, OrderStatus, UserModel } from '../models';
import { createNotification } from './notification.service';
import { emitOrderUpdate } from '../sockets';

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

export async function autoAssignAvailableDeliveryPartner(order: IOrder): Promise<boolean> {
  if (order.orderType !== 'delivery' || order.assignedDeliveryPartnerId) {
    return false;
  }

  const availablePartnerEmp = await EmployeeModel.findOne({
    branchId: order.branchId,
    designation: 'Delivery Partner',
    isAvailableForDelivery: true,
    status: 'Active',
    isDeleted: false,
  }).sort({ updatedAt: 1 });

  if (!availablePartnerEmp) return false;

  const partnerUser = await UserModel.findOne({
    _id: availablePartnerEmp.userId,
    role: 'delivery_partner',
    isActive: true,
  });

  if (!partnerUser) return false;

  const otpCode = order.deliveryOtp || generateOtpCode();
  order.assignedDeliveryPartnerId = partnerUser._id as never;
  order.deliveryOtp = otpCode;
  await order.save();

  await DeliveryModel.findOneAndUpdate(
    { orderId: order._id },
    {
      orderId: order._id,
      branchId: order.branchId,
      deliveryPartnerId: partnerUser._id,
      status: 'Assigned',
      otpCode,
      assignedAt: new Date(),
    },
    { new: true, upsert: true }
  );

  await createNotification({
    userId: partnerUser._id as never,
    branchId: order.branchId,
    type: 'DELIVERY_ASSIGNED',
    title: `New Delivery Assigned: ${order.orderNumber}`,
    message: `Deliver to ${order.customerInfo.name} (${order.deliveryAddress?.line1 || ''})`,
    link: '/delivery',
  });

  emitOrderUpdate(order, 'order:updated', order);
  return true;
}

export async function assignPendingDeliveriesToPartner(
  partnerUserId: string,
  branchId: unknown
): Promise<number> {
  if (!branchId) return 0;

  const pendingOrders = await OrderModel.find({
    branchId,
    orderType: 'delivery',
    $or: [{ assignedDeliveryPartnerId: { $exists: false } }, { assignedDeliveryPartnerId: null }],
    status: { $in: ['Order Placed', 'Order Confirmed', 'Preparing', 'Ready for Pickup'] },
    $nor: [{ paymentMethod: { $ne: 'cod' }, paymentStatus: { $in: ['Pending', 'Failed'] } }],
  }).sort({ createdAt: 1 });

  let assignedCount = 0;
  for (const order of pendingOrders) {
    const otpCode = order.deliveryOtp || generateOtpCode();
    order.assignedDeliveryPartnerId = partnerUserId as never;
    order.deliveryOtp = otpCode;
    await order.save();

    await DeliveryModel.findOneAndUpdate(
      { orderId: order._id },
      {
        orderId: order._id,
        branchId: order.branchId,
        deliveryPartnerId: partnerUserId,
        status: 'Assigned',
        otpCode,
        assignedAt: new Date(),
      },
      { new: true, upsert: true }
    );

    await createNotification({
      userId: partnerUserId,
      branchId: order.branchId,
      type: 'DELIVERY_ASSIGNED',
      title: `New Delivery Assigned: ${order.orderNumber}`,
      message: `Deliver to ${order.customerInfo.name} (${order.deliveryAddress?.line1 || ''})`,
      link: '/delivery',
    });

    emitOrderUpdate(order, 'order:updated', order);
    assignedCount += 1;
  }

  return assignedCount;
}
