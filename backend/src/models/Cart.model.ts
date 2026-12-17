import mongoose, { Document, Schema } from 'mongoose';

export interface ICartItem {
  _id?: mongoose.Types.ObjectId;
  foodItemId: mongoose.Types.ObjectId;
  variationId?: mongoose.Types.ObjectId;
  addonIds: mongoose.Types.ObjectId[];
  spiceLevel?: 'mild' | 'medium' | 'hot' | 'extra-hot';
  quantity: number;
  specialInstructions?: string;
  customizationSignature: string;
}

export interface ICart extends Document {
  userId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  items: ICartItem[];
  couponCode?: string;
  updatedAt: Date;
  createdAt: Date;
}

const cartItemSchema = new Schema<ICartItem>(
  {
    foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true },
    variationId: { type: Schema.Types.ObjectId, ref: 'FoodVariation' },
    addonIds: [{ type: Schema.Types.ObjectId, ref: 'Addon' }],
    spiceLevel: { type: String, enum: ['mild', 'medium', 'hot', 'extra-hot'] },
    quantity: { type: Number, required: true, min: 1, max: 50 },
    specialInstructions: { type: String, maxlength: 300 },
    customizationSignature: { type: String, required: true },
  },
  { _id: true }
);

const cartSchema = new Schema<ICart>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    items: { type: [cartItemSchema], default: [] },
    couponCode: { type: String, uppercase: true, trim: true },
  },
  { timestamps: true, collection: 'carts' }
);

export const CartModel = mongoose.model<ICart>('Cart', cartSchema);
