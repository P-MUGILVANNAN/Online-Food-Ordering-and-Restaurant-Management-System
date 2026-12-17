import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import { Order } from '../../types';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch, useAppSelector } from '../../store';
import { setCartItemCount } from '../../store/cartSlice';
import { addToast } from '../../store/toastSlice';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PaymentGatewayPage() {
  const { orderId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { user } = useAppSelector((s) => s.auth);

  const state = (location.state || {}) as {
    order?: Order;
    paymentMethod?: 'razorpay' | 'upi' | 'card';
    gatewayOrder?: {
      gatewayOrderId: string;
      amountMinor: number;
      currency?: string;
      mode: string;
      keyId?: string;
      upiQrDataUrl?: string;
      upiId?: string;
    };
  };

  // Fetch order from backend if state is missing (e.g. after page refresh)
  const { data: fetchedOrderData } = useQuery({
    queryKey: ['order', orderId],
    enabled: Boolean(orderId) && !state.order,
    queryFn: async () => (await api.get(`/orders/${orderId}`)).data.data,
  });

  const order: Order | undefined = state.order || fetchedOrderData?.order;
  const resolvedOrderId = order?._id || orderId || '';
  const activeMethod = state.paymentMethod || (order?.paymentMethod as 'razorpay' | 'upi' | 'card' | undefined) || 'razorpay';

  const [status, setStatus] = useState<'pending' | 'success' | 'failed'>('pending');
  const [processing, setProcessing] = useState(false);
  const [cardForm, setCardForm] = useState({
    name: '',
    number: '',
    expiry: '',
    cvv: '',
  });

  const handlePayNow = async () => {
    if (!resolvedOrderId) return;
    setProcessing(true);
    try {
      let gw = state.gatewayOrder;
      if (!gw?.gatewayOrderId) {
        const gwRes = await api.post('/payments/create-order', { orderId: resolvedOrderId });
        gw = gwRes.data.data;
      }

      if (!gw) throw new Error('Unable to initialize payment order');

      if (gw.mode === 'razorpay_test' && gw.keyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          dispatch(addToast({ type: 'error', message: 'Failed to load Razorpay Checkout SDK' }));
          setProcessing(false);
          return;
        }

        const rzp = new window.Razorpay({
          key: gw.keyId,
          amount: gw.amountMinor,
          currency: gw.currency || 'INR',
          name: 'SpiceCraft Kitchen',
          description: `Payment for ${order?.orderNumber || resolvedOrderId}`,
          order_id: gw.gatewayOrderId,
          prefill: {
            name: user?.name || '',
            email: user?.email || '',
            contact: user?.phone || '',
          },
          theme: { color: '#EA580C' },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              await api.post('/payments/verify', {
                orderId: resolvedOrderId,
                gatewayOrderId: response.razorpay_order_id,
                gatewayPaymentId: response.razorpay_payment_id,
                gatewaySignature: response.razorpay_signature,
              });
              dispatch(setCartItemCount(0));
              await queryClient.invalidateQueries({ queryKey: ['cart'] });
              await queryClient.invalidateQueries({ queryKey: ['order', resolvedOrderId] });
              await queryClient.invalidateQueries({ queryKey: ['orders'] });
              setStatus('success');
              dispatch(addToast({ type: 'success', message: 'Payment verified!' }));
            } catch {
              setStatus('failed');
              dispatch(addToast({ type: 'error', message: 'Payment signature verification failed' }));
            } finally {
              setProcessing(false);
            }
          },
          modal: {
            ondismiss: () => {
              setProcessing(false);
            },
          },
        });

        rzp.on('payment.failed', () => {
          setStatus('failed');
          setProcessing(false);
          dispatch(addToast({ type: 'error', message: 'Razorpay payment failed' }));
        });

        rzp.open();
        return;
      }

      // Simulated test-mode fallback when Razorpay keys are not configured
      const gwOrderId = gw.gatewayOrderId;
      const payId = `pay_test_${Date.now()}`;
      let sigHex = '';
      if (window.crypto?.subtle) {
        const encoder = new TextEncoder();
        const key = await window.crypto.subtle.importKey(
          'raw',
          encoder.encode('local_test_secret'),
          { name: 'HMAC', hash: 'SHA-256' },
          false,
          ['sign']
        );
        const sigBuffer = await window.crypto.subtle.sign(
          'HMAC',
          key,
          encoder.encode(`${gwOrderId}|${payId}`)
        );
        sigHex = Array.from(new Uint8Array(sigBuffer))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      }

      await api.post('/payments/verify', {
        orderId: resolvedOrderId,
        gatewayOrderId: gwOrderId,
        gatewayPaymentId: payId,
        gatewaySignature: sigHex,
      });

      dispatch(setCartItemCount(0));
      await queryClient.invalidateQueries({ queryKey: ['cart'] });
      await queryClient.invalidateQueries({ queryKey: ['order', resolvedOrderId] });
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      setStatus('success');
      dispatch(addToast({ type: 'success', message: 'Payment verified!' }));
    } catch {
      setStatus('failed');
      dispatch(addToast({ type: 'error', message: 'Payment verification failed' }));
    } finally {
      if (state.gatewayOrder?.mode !== 'razorpay_test') {
        setProcessing(false);
      }
    }
  };

  return (
    <div className="max-w-xl mx-auto px-3 sm:px-4 md:px-6 py-12">
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-card border border-orange-100 text-center space-y-5">
        {status === 'pending' && (
          <>
            <ShieldCheck className="w-14 h-14 text-[#EA580C] mx-auto" />
            <h1 className="font-display text-2xl font-bold text-[#1F2937]">
              Test Mode Payment Gateway
            </h1>
            <p className="text-sm text-gray-500">
              Order: <strong>{order?.orderNumber || resolvedOrderId}</strong>
            </p>
            <div className="text-3xl font-extrabold text-[#1F2937]">
              {formatCurrency(order?.totalMinor || state.gatewayOrder?.amountMinor || 0)}
            </div>

            {activeMethod === 'upi' && state.gatewayOrder?.upiQrDataUrl && (
              <div className="bg-orange-50/70 border border-orange-200 rounded-2xl p-4 space-y-2">
                <p className="text-xs font-bold text-[#1F2937]">Scan UPI QR to Pay</p>
                <img
                  src={state.gatewayOrder.upiQrDataUrl}
                  alt="UPI Payment QR"
                  className="w-44 h-44 mx-auto rounded-xl bg-white p-2 border border-orange-100"
                />
                <p className="text-xs text-gray-600">
                  UPI ID: <code className="font-mono font-bold text-[#EA580C]">{state.gatewayOrder.upiId || 'spicecraft@okicici'}</code>
                </p>
              </div>
            )}

            {activeMethod === 'card' && (
              <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 text-left space-y-2.5">
                <p className="text-xs font-bold text-[#1F2937]">Card Details (Test Mode — Not Stored)</p>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Cardholder Name</label>
                  <input
                    value={cardForm.name}
                    onChange={(e) => setCardForm({ ...cardForm, name: e.target.value })}
                    placeholder="Aarav Mehta"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Card Number</label>
                  <input
                    value={cardForm.number}
                    onChange={(e) => setCardForm({ ...cardForm, number: e.target.value })}
                    placeholder="4111 1111 1111 1111"
                    maxLength={19}
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-gray-600 block mb-1">Expiry (MM/YY)</label>
                    <input
                      value={cardForm.expiry}
                      onChange={(e) => setCardForm({ ...cardForm, expiry: e.target.value })}
                      placeholder="12/28"
                      maxLength={5}
                      className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-gray-600 block mb-1">CVV</label>
                    <input
                      type="password"
                      value={cardForm.cvv}
                      onChange={(e) => setCardForm({ ...cardForm, cvv: e.target.value })}
                      placeholder="123"
                      maxLength={4}
                      className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">
              Razorpay Test Mode Simulation — no real money is charged. Signature is verified
              cryptographically on the backend.
            </p>
            <div className="flex flex-col gap-3 pt-2">
              <button
                disabled={processing}
                onClick={handlePayNow}
                className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white font-bold text-sm"
              >
                {processing
                  ? 'Processing...'
                  : state.gatewayOrder?.mode === 'razorpay_test'
                    ? 'Pay with Razorpay'
                    : 'Complete Test Payment'}
              </button>
              <button
                disabled={processing}
                onClick={() => setStatus('failed')}
                className="w-full py-3 rounded-xl border border-red-200 text-red-600 font-semibold text-sm hover:bg-red-50"
              >
                Simulate Payment Failure
              </button>
            </div>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle2 className="w-16 h-16 text-[#16A34A] mx-auto" />
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">
              Order Confirmed & Paid!
            </h2>
            <p className="text-sm text-gray-500">
              Order <strong>{order?.orderNumber || resolvedOrderId}</strong> has been sent to the
              restaurant kitchen.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={() => navigate(`/orders/${resolvedOrderId}`)}
                className="flex-1 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-sm"
              >
                Track Order →
              </button>
              <button
                onClick={() => navigate('/orders')}
                className="flex-1 py-3 rounded-xl border border-gray-200 font-semibold text-sm hover:border-[#EA580C]"
              >
                View Order History
              </button>
            </div>
          </>
        )}

        {status === 'failed' && (
          <>
            <XCircle className="w-16 h-16 text-red-500 mx-auto" />
            <h2 className="font-display text-2xl font-bold text-[#1F2937]">Payment Failed</h2>
            <p className="text-sm text-gray-500">
              Your payment could not be completed. You can retry safely without creating a
              duplicate order.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setStatus('pending')}
                className="flex-1 py-3 rounded-xl bg-[#EA580C] text-white font-bold text-sm"
              >
                Retry Payment
              </button>
              <button
                onClick={() => navigate(`/orders/${resolvedOrderId}`)}
                className="flex-1 py-3 rounded-xl border border-gray-200 font-semibold text-sm"
              >
                Track Order
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
