import mongoose, { Document, Schema } from 'mongoose';

export interface IFoodVariation extends Document {
  foodItemId: mongoose.Types.ObjectId;
  name: string;
  priceDeltaMinor: number;
  servingSize?: string;
  isDefault: boolean;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const foodVariationSchema = new Schema<IFoodVariation>(
  {
    foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true, index: true },
    name: { type: String, required: true, trim: true },
    priceDeltaMinor: { type: Number, default: 0 },
    servingSize: { type: String },
    isDefault: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'foodVariations' }
);

export const FoodVariationModel = mongoose.model<IFoodVariation>(
  'FoodVariation',
  foodVariationSchema
);
