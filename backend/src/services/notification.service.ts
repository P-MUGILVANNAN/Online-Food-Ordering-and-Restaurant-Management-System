import mongoose from 'mongoose';
import { NotificationModel, UserModel } from '../models';
import { env } from '../config/env';
import { getIO } from '../sockets';
import { sendEmail } from './email.service';

export async function createNotification(params: {
  userId: string | mongoose.Types.ObjectId;
  branchId?: string | mongoose.Types.ObjectId;
  type: string;
  title: string;
  message: string;
  link?: string;
  metadata?: Record<string, unknown>;
  emailTo?: string;
}) {
  const notification = await NotificationModel.create({
    userId: params.userId,
    branchId: params.branchId,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link,
    metadata: params.metadata,
  });

  const io = getIO();
  if (io) {
    io.to(`user:${String(params.userId)}`).emit('notification:new', notification);
  }

  let recipientEmail = params.emailTo;
  if (!recipientEmail && env.NODE_ENV !== 'test' && env.SMTP_HOST) {
    const user = await UserModel.findById(params.userId).select('email').lean();
    recipientEmail = user?.email;
  }

  if (recipientEmail) {
    await sendEmail({
      to: recipientEmail,
      subject: params.title,
      html: `<div style="font-family:sans-serif;padding:16px;">
        <h2 style="color:#EA580C;">${params.title}</h2>
        <p>${params.message}</p>
      </div>`,
    });
  }

  return notification;
}
