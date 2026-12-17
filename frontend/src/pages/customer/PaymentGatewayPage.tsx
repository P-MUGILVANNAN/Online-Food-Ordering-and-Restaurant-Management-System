import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import { Order } from '../../types';
import { formatCurrency } from '../../utils/format';
import { useAppDispatch } from '../../store';
import { addToast } from '../../store/toastSlice';

export function PaymentGatewayPage() {
  const { orderId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();

  const state = (location.state || {}) as {
    order?: Order;
    gatewayOrder?: { gatewayOrderId: string; amountMinor: number; mode: string };
  };

  // Fetch order from backend if state is missing (e.g. after page refresh)
  const { data: fetchedOrderData } = useQuery({
    queryKey: ['order', orderId],
    enabled: Boolean(orderId) && !state.order,
    queryFn: async () => (await api.get(`/orders/${orderId}`)).data.data,
  });

  const order: Order | undefined = state.order || fetchedOrderData?.order;
  const resolvedOrderId = order?._id || orderId || '';

  const [status, setStatus] = useState<'pending' | 'success' | 'failed'>('pending');
  const [processing, setProcessing] = useState(false);

  const handleSimulateSuccess = async () => {
    if (!resolvedOrderId) return;
    setProcessing(true);
    try {
      let gwOrderId = state.gatewayOrder?.gatewayOrderId;
      if (!gwOrderId) {
        const gwRes = await api.post('/payments/create-order', { orderId: resolvedOrderId });
        gwOrderId = gwRes.data.data.gatewayOrderId;
      }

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

      await queryClient.invalidateQueries({ queryKey: ['order', resolvedOrderId] });
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      setStatus('success');
      dispatch(addToast({ type: 'success', message: 'Payment verified!' }));
    } catch {
      setStatus('failed');
      dispatch(addToast({ type: 'error', message: 'Payment verification failed' }));
    } finally {
      setProcessing(false);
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
            <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">
              Razorpay Test Mode Simulation — no real money is charged. Signature is verified
              cryptographically on the backend.
            </p>
            <div className="flex flex-col gap-3 pt-2">
              <button
                disabled={processing}
                onClick={handleSimulateSuccess}
                className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white font-bold text-sm"
              >
                {processing ? 'Verifying...' : 'Complete Test Payment'}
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
