import crypto from 'crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env';

let razorpayClient: Razorpay | null = null;
if (env.NODE_ENV !== 'test' && env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
  razorpayClient = new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET,
  });
}

export async function createGatewayOrder(params: {
  amountMinor: number;
  currency?: string;
  receipt: string;
}) {
  if (razorpayClient) {
    const order = await razorpayClient.orders.create({
      amount: params.amountMinor,
      currency: params.currency || 'INR',
      receipt: params.receipt,
    });
    return {
      gatewayOrderId: order.id,
      amountMinor: Number(order.amount),
      currency: order.currency,
      mode: 'razorpay_test' as const,
      keyId: env.RAZORPAY_KEY_ID,
    };
  }

  // Local test-mode fallback when Razorpay credentials are not configured
  const simulatedId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
  return {
    gatewayOrderId: simulatedId,
    amountMinor: params.amountMinor,
    currency: params.currency || 'INR',
    mode: 'simulated_test' as const,
    keyId: 'rzp_test_local_demo',
  };
}

export function verifyRazorpaySignature(params: {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature: string;
}): boolean {
  const secret = env.RAZORPAY_KEY_SECRET || 'local_test_secret';
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.gatewayOrderId}|${params.gatewayPaymentId}`)
    .digest('hex');

  return expected === params.gatewaySignature;
}

export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return expected === signature;
}
