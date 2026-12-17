import mongoose, { Document, Schema } from 'mongoose';

export interface IFavourite extends Document {
  userId: mongoose.Types.ObjectId;
  foodItemId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const favouriteSchema = new Schema<IFavourite>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true, index: true },
  },
  { timestamps: true, collection: 'favourites' }
);

favouriteSchema.index({ userId: 1, foodItemId: 1 }, { unique: true });

export const FavouriteModel = mongoose.model<IFavourite>('Favourite', favouriteSchema);
