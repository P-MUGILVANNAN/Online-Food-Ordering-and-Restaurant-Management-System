import mongoose, { Document, Schema } from 'mongoose';

export interface IReview extends Document {
  customerId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  foodItemId?: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  rating: number;
  restaurantRating?: number;
  comment: string;
  images: string[];
  adminReply?: string;
  repliedBy?: mongoose.Types.ObjectId;
  repliedAt?: Date;
  status: 'published' | 'flagged' | 'hidden';
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    restaurantRating: { type: Number, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, maxlength: 1000 },
    images: { type: [String], default: [] },
    adminReply: { type: String, maxlength: 500 },
    repliedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    repliedAt: { type: Date },
    status: { type: String, enum: ['published', 'flagged', 'hidden'], default: 'published' },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'reviews' }
);

export const ReviewModel = mongoose.model<IReview>('Review', reviewSchema);
