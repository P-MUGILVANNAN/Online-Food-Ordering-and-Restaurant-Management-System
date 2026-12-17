import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthPayload } from '../middleware/auth.middleware';

let ioInstance: Server | null = null;

export function initSocketServer(httpServer: HttpServer): Server {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  ioInstance.use((socket: Socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(); // Allow guest tracking rooms by orderNumber/sessionToken if needed
    }
    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthPayload;
      socket.data.user = decoded;
    } catch {
      // Ignore expired token for public listeners
    }
    next();
  });

  ioInstance.on('connection', (socket) => {
    const user = socket.data.user as AuthPayload | undefined;
    if (user) {
      socket.join(`user:${user.userId}`);
      if (user.branchId) {
        socket.join(`branch:${user.branchId}`);
        if (['kitchen_staff', 'branch_admin', 'super_admin'].includes(user.role)) {
          socket.join(`kitchen:${user.branchId}`);
        }
        if (user.role === 'delivery_partner') {
          socket.join(`delivery:${user.userId}`);
        }
      }
      if (user.role === 'super_admin') {
        socket.join('super_admin');
      }
    }

    socket.on('join:order', (orderId: string) => {
      if (typeof orderId === 'string' && orderId.length > 0) {
        socket.join(`order:${orderId}`);
      }
    });

    socket.on('leave:order', (orderId: string) => {
      if (typeof orderId === 'string') {
        socket.leave(`order:${orderId}`);
      }
    });

    socket.on('join:branch', (branchId: string) => {
      if (typeof branchId === 'string' && branchId.length > 0) {
        socket.join(`branch:${branchId}`);
        socket.join(`kitchen:${branchId}`);
      }
    });
  });

  return ioInstance;
}

export function getIO(): Server | null {
  return ioInstance;
}

export function emitOrderUpdate(
  order: { _id: unknown; branchId: unknown; customerId?: unknown; assignedDeliveryPartnerId?: unknown },
  eventName: string,
  payload: unknown
) {
  if (!ioInstance) return;
  const orderId = String(order._id);
  const branchId = String(order.branchId);
  ioInstance.to(`order:${orderId}`).emit(eventName, payload);
  ioInstance.to(`branch:${branchId}`).emit(eventName, payload);
  ioInstance.to(`kitchen:${branchId}`).emit(eventName, payload);
  ioInstance.to('super_admin').emit(eventName, payload);
  if (order.customerId) {
    ioInstance.to(`user:${String(order.customerId)}`).emit(eventName, payload);
  }
  if (order.assignedDeliveryPartnerId) {
    ioInstance.to(`user:${String(order.assignedDeliveryPartnerId)}`).emit(eventName, payload);
  }
}
