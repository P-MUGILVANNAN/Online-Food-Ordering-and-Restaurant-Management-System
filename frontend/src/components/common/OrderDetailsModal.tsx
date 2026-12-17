import { X } from 'lucide-react';
import { Order } from '../../types';
import { formatCurrency, formatDateTime, getStatusColor } from '../../utils/format';
import { ModalPortal } from './ModalPortal';

interface OrderDetailsModalProps {
  order: Order | null;
  onClose: () => void;
}

export function OrderDetailsModal({ order, onClose }: OrderDetailsModalProps) {
  if (!order) return null;

  return (
    <ModalPortal isOpen={Boolean(order)} onClose={onClose}>
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
        <div className="sticky top-0 bg-white px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-[#1F2937]">
              Order {order.orderNumber}
            </h3>
            <p className="text-xs text-gray-500">
              {formatDateTime(order.createdAt)} • {order.orderType.toUpperCase()}
              {order.tableId ? ` • Table ${order.tableId.tableNumber}` : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-gray-100"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${getStatusColor(
                order.status
              )}`}
            >
              {order.status}
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
              Payment: {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
            </span>
          </div>

          <div className="bg-gray-50 rounded-2xl p-4 space-y-1 text-xs">
            <p className="font-bold text-[#1F2937]">Customer</p>
            <p>
              {order.customerInfo.name} • {order.customerInfo.phone}
            </p>
            {order.deliveryAddress?.line1 && (
              <p className="text-gray-600">
                Address: {order.deliveryAddress.line1}, {order.deliveryAddress.city}{' '}
                {order.deliveryAddress.postalCode}
              </p>
            )}
          </div>

          <div>
            <h4 className="font-bold text-xs uppercase tracking-wider text-gray-400 mb-2">
              Ordered Items
            </h4>
            <div className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
              {order.items.map((item, idx) => (
                <div key={idx} className="p-3 flex justify-between gap-3">
                  <div>
                    <p className="font-semibold text-xs sm:text-sm">
                      {item.quantity} × {item.name}
                      {item.variationName && (
                        <span className="text-gray-400 font-normal"> ({item.variationName})</span>
                      )}
                    </p>
                    {item.addons?.length > 0 && (
                      <p className="text-[11px] text-gray-500">
                        Add-ons: {item.addons.map((a) => a.name).join(', ')}
                      </p>
                    )}
                    {item.spiceLevel && (
                      <p className="text-[11px] text-amber-700">Spice: {item.spiceLevel}</p>
                    )}
                    {item.specialInstructions && (
                      <p className="text-[11px] text-red-700 mt-0.5">
                        Note: {item.specialInstructions}
                      </p>
                    )}
                  </div>
                  <span className="font-semibold text-xs sm:text-sm shrink-0">
                    {formatCurrency(item.totalPriceMinor)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t pt-3 space-y-1 text-xs">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotalMinor)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Taxes</span>
              <span>{formatCurrency(order.taxMinor)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm text-[#1F2937] pt-1">
              <span>Total</span>
              <span className="text-[#EA580C]">{formatCurrency(order.totalMinor)}</span>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
