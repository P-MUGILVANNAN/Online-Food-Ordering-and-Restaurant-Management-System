import mongoose, { Document, Schema } from 'mongoose';

export interface IReservation extends Document {
  reservationCode: string;
  customerId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  timeSlot: string; // e.g. "19:00"
  durationMinutes: number;
  guests: number;
  specialRequests?: string;
  status: 'Pending' | 'Confirmed' | 'Checked In' | 'Completed' | 'Cancelled' | 'No Show';
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const reservationSchema = new Schema<IReservation>(
  {
    reservationCode: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: true, index: true },
    date: { type: String, required: true, index: true },
    timeSlot: { type: String, required: true },
    durationMinutes: { type: Number, default: 90 },
    guests: { type: Number, required: true, min: 1 },
    specialRequests: { type: String, maxlength: 500 },
    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Checked In', 'Completed', 'Cancelled', 'No Show'],
      default: 'Confirmed',
      index: true,
    },
    cancellationReason: { type: String },
  },
  { timestamps: true, collection: 'reservations' }
);

reservationSchema.index({ tableId: 1, date: 1, timeSlot: 1 });

export const ReservationModel = mongoose.model<IReservation>('Reservation', reservationSchema);
