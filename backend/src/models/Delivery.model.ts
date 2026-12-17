import mongoose, { Document, Schema } from 'mongoose';

export interface IDelivery extends Document {
  orderId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  deliveryPartnerId: mongoose.Types.ObjectId;
  status:
    | 'Assigned'
    | 'Accepted'
    | 'Picked Up'
    | 'Out for Delivery'
    | 'Delivered'
    | 'Failed';
  otpCode: string;
  otpVerified: boolean;
  assignedAt: Date;
  acceptedAt?: Date;
  pickedUpAt?: Date;
  deliveredAt?: Date;
  failureReason?: string;
  partnerNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const deliverySchema = new Schema<IDelivery>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['Assigned', 'Accepted', 'Picked Up', 'Out for Delivery', 'Delivered', 'Failed'],
      default: 'Assigned',
      index: true,
    },
    otpCode: { type: String, required: true },
    otpVerified: { type: Boolean, default: false },
    assignedAt: { type: Date, default: Date.now },
    acceptedAt: { type: Date },
    pickedUpAt: { type: Date },
    deliveredAt: { type: Date },
    failureReason: { type: String },
    partnerNotes: { type: String },
  },
  { timestamps: true, collection: 'deliveries' }
);

export const DeliveryModel = mongoose.model<IDelivery>('Delivery', deliverySchema);
