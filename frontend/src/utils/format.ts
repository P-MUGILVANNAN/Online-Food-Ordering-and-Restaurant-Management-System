export function formatCurrency(minorAmount: number, symbol = '₹'): string {
  const major = (minorAmount || 0) / 100;
  return `${symbol}${major.toLocaleString('en-IN', {
    minimumFractionDigits: major % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(dateStr: string | Date): string {
  return new Date(dateStr).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function getStatusColor(status: string): string {
  switch (status) {
    case 'Order Placed':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'Order Confirmed':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'Preparing':
      return 'bg-orange-100 text-orange-800 border-orange-200';
    case 'Ready for Pickup':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'Out for Delivery':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    case 'Delivered':
    case 'Paid':
    case 'Confirmed':
    case 'Available':
    case 'Received':
    case 'Approved':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'Cancelled':
    case 'Rejected':
    case 'Failed':
      return 'bg-red-100 text-red-800 border-red-200';
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200';
  }
}
