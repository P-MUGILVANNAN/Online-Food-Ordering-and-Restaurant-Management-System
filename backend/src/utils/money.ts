/**
 * Monetary values are stored in integer minor units (e.g., paise / cents)
 * to prevent floating-point rounding errors.
 */
export function toMinorUnits(majorAmount: number): number {
  return Math.round(majorAmount * 100);
}

export function fromMinorUnits(minorAmount: number): number {
  return Number((minorAmount / 100).toFixed(2));
}

export function calculatePercentage(minorAmount: number, percent: number): number {
  return Math.round((minorAmount * percent) / 100);
}
