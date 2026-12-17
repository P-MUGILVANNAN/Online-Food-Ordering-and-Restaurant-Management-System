import mongoose from 'mongoose';
import { env } from './env';

export async function connectDatabase(uri?: string): Promise<typeof mongoose> {
  const targetUri = uri || env.MONGODB_URI;
  mongoose.set('strictQuery', true);
  return mongoose.connect(targetUri);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
