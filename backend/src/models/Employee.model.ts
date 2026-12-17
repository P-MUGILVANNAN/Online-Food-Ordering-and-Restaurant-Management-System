import mongoose, { Document, Schema } from 'mongoose';

export interface IEmployee extends Document {
  userId: mongoose.Types.ObjectId;
  employeeCode: string;
  branchId: mongoose.Types.ObjectId;
  designation:
    | 'Restaurant Manager'
    | 'Chef'
    | 'Kitchen Assistant'
    | 'Waiter'
    | 'Cashier'
    | 'Delivery Partner';
  joiningDate: Date;
  salaryMinor: number;
  shiftStart?: string;
  shiftEnd?: string;
  status: 'Active' | 'On Leave' | 'Inactive' | 'Terminated';
  isAvailableForDelivery: boolean;
  vehicleNumber?: string;
  emergencyContact?: string;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const employeeSchema = new Schema<IEmployee>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    employeeCode: { type: String, required: true, unique: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    designation: {
      type: String,
      enum: [
        'Restaurant Manager',
        'Chef',
        'Kitchen Assistant',
        'Waiter',
        'Cashier',
        'Delivery Partner',
      ],
      required: true,
    },
    joiningDate: { type: Date, default: Date.now },
    salaryMinor: { type: Number, default: 0, min: 0 },
    shiftStart: { type: String, default: '09:00' },
    shiftEnd: { type: String, default: '18:00' },
    status: { type: String, enum: ['Active', 'On Leave', 'Inactive', 'Terminated'], default: 'Active' },
    isAvailableForDelivery: { type: Boolean, default: true },
    vehicleNumber: { type: String },
    emergencyContact: { type: String },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'employees' }
);

export const EmployeeModel = mongoose.model<IEmployee>('Employee', employeeSchema);
