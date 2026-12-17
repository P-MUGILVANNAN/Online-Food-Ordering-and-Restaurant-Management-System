import mongoose, { Document, Schema } from 'mongoose';

export interface ISettings extends Document {
  restaurantName: string;
  logoUrl?: string;
  contactEmail: string;
  contactPhone: string;
  currency: string;
  currencySymbol: string;
  taxRatePercent: number;
  taxRegistrationNumber?: string;
  defaultDeliveryChargeMinor: number;
  defaultPackagingChargeMinor: number;
  defaultMinOrderMinor: number;
  loyaltyPointsPerHundredMinor: number;
  loyaltyRedeemValueMinorPerPoint: number;
  cancellationWindowMinutes: number;
  cancellationPolicy: string;
  refundPolicy: string;
  autoAcceptOrders: boolean;
  isTemporarilyClosed: boolean;
  enabledPaymentMethods: ('cod' | 'razorpay' | 'upi' | 'card')[];
  openingHoursText: string;
  updatedAt: Date;
}

const settingsSchema = new Schema<ISettings>(
  {
    restaurantName: { type: String, default: 'SpiceCraft Kitchen' },
    logoUrl: { type: String },
    contactEmail: { type: String, default: 'hello@spicecraft.local' },
    contactPhone: { type: String, default: '+91 98765 43210' },
    currency: { type: String, default: 'INR' },
    currencySymbol: { type: String, default: '₹' },
    taxRatePercent: { type: Number, default: 5 },
    taxRegistrationNumber: { type: String, default: '29AABCS1234F1Z5' },
    defaultDeliveryChargeMinor: { type: Number, default: 4000 },
    defaultPackagingChargeMinor: { type: Number, default: 2000 },
    defaultMinOrderMinor: { type: Number, default: 14900 },
    loyaltyPointsPerHundredMinor: { type: Number, default: 1 },
    loyaltyRedeemValueMinorPerPoint: { type: Number, default: 100 },
    cancellationWindowMinutes: { type: Number, default: 5 },
    cancellationPolicy: {
      type: String,
      default: 'Orders can be cancelled free of charge before food preparation begins.',
    },
    refundPolicy: {
      type: String,
      default: 'Eligible refunds are processed to the original payment method within 5-7 business days.',
    },
    autoAcceptOrders: { type: Boolean, default: false },
    isTemporarilyClosed: { type: Boolean, default: false },
    enabledPaymentMethods: {
      type: [String],
      enum: ['cod', 'razorpay', 'upi', 'card'],
      default: ['cod', 'razorpay', 'upi', 'card'],
    },
    openingHoursText: { type: String, default: 'Mon - Sun: 09:00 AM - 11:00 PM' },
  },
  { timestamps: true, collection: 'settings' }
);

export const SettingsModel = mongoose.model<ISettings>('Settings', settingsSchema);
