import mongoose, { Document, Schema } from 'mongoose';

export const ORDER_STATUSES = [
  'Order Placed',
  'Order Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Out for Delivery',
  'Delivered',
  'Rejected',
  'Cancelled',
  'Refund Initiated',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface IOrderItemSnapshot {
  foodItemId: mongoose.Types.ObjectId;
  name: string;
  image?: string;
  variationId?: mongoose.Types.ObjectId;
  variationName?: string;
  addons: {
    addonId: mongoose.Types.ObjectId;
    name: string;
    priceMinor: number;
  }[];
  spiceLevel?: string;
  quantity: number;
  unitPriceMinor: number;
  totalPriceMinor: number;
  specialInstructions?: string;
}

export interface IOrder extends Document {
  orderNumber: string;
  idempotencyKey?: string;
  customerId?: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  orderType: 'delivery' | 'takeaway' | 'dine-in';
  tableId?: mongoose.Types.ObjectId;
  dineInSessionId?: mongoose.Types.ObjectId;
  items: IOrderItemSnapshot[];
  customerInfo: {
    name: string;
    phone: string;
    email?: string;
  };
  deliveryAddress?: {
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
    latitude?: number;
    longitude?: number;
  };
  deliveryInstructions?: string;
  preferredPickupTime?: Date;
  couponCode?: string;
  loyaltyPointsRedeemed: number;
  loyaltyDiscountMinor: number;
  subtotalMinor: number;
  discountMinor: number;
  taxMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  totalMinor: number;
  paymentMethod: 'cod' | 'razorpay' | 'upi' | 'card';
  paymentStatus:
    | 'Pending'
    | 'Paid'
    | 'Failed'
    | 'Refund Pending'
    | 'Refunded'
    | 'Partially Refunded';
  status: OrderStatus;
  estimatedPrepMinutes: number;
  estimatedDeliveryTime?: Date;
  assignedChefId?: mongoose.Types.ObjectId;
  assignedDeliveryPartnerId?: mongoose.Types.ObjectId;
  deliveryOtp?: string;
  inventoryReserved: boolean;
  inventoryDeducted: boolean;
  cancellationReason?: string;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSnapshotSchema = new Schema<IOrderItemSnapshot>(
  {
    foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true },
    name: { type: String, required: true },
    image: { type: String },
    variationId: { type: Schema.Types.ObjectId, ref: 'FoodVariation' },
    variationName: { type: String },
    addons: [
      {
        addonId: { type: Schema.Types.ObjectId, ref: 'Addon' },
        name: { type: String, required: true },
        priceMinor: { type: Number, required: true, min: 0 },
      },
    ],
    spiceLevel: { type: String },
    quantity: { type: Number, required: true, min: 1 },
    unitPriceMinor: { type: Number, required: true, min: 0 },
    totalPriceMinor: { type: Number, required: true, min: 0 },
    specialInstructions: { type: String },
  },
  { _id: true }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    idempotencyKey: { type: String, sparse: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    orderType: {
      type: String,
      enum: ['delivery', 'takeaway', 'dine-in'],
      required: true,
      index: true,
    },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table' },
    dineInSessionId: { type: Schema.Types.ObjectId, ref: 'DineInSession' },
    items: { type: [orderItemSnapshotSchema], required: true },
    customerInfo: {
      name: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String },
    },
    deliveryAddress: {
      line1: { type: String },
      line2: { type: String },
      landmark: { type: String },
      city: { type: String },
      state: { type: String },
      postalCode: { type: String },
      latitude: { type: Number },
      longitude: { type: Number },
    },
    deliveryInstructions: { type: String },
    preferredPickupTime: { type: Date },
    couponCode: { type: String },
    loyaltyPointsRedeemed: { type: Number, default: 0, min: 0 },
    loyaltyDiscountMinor: { type: Number, default: 0, min: 0 },
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountMinor: { type: Number, default: 0, min: 0 },
    taxMinor: { type: Number, default: 0, min: 0 },
    packagingChargeMinor: { type: Number, default: 0, min: 0 },
    deliveryChargeMinor: { type: Number, default: 0, min: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['cod', 'razorpay', 'upi', 'card'],
      default: 'cod',
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refund Pending', 'Refunded', 'Partially Refunded'],
      default: 'Pending',
      index: true,
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'Order Placed',
      index: true,
    },
    estimatedPrepMinutes: { type: Number, default: 25 },
    estimatedDeliveryTime: { type: Date },
    assignedChefId: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedDeliveryPartnerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    deliveryOtp: { type: String },
    inventoryReserved: { type: Boolean, default: false },
    inventoryDeducted: { type: Boolean, default: false },
    cancellationReason: { type: String },
    rejectionReason: { type: String },
  },
  { timestamps: true, collection: 'orders' }
);

orderSchema.index({ branchId: 1, createdAt: -1 });
orderSchema.index({ customerId: 1, createdAt: -1 });

export const OrderModel = mongoose.model<IOrder>('Order', orderSchema);
