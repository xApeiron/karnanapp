export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateInvoiceBreakdown(
  enteredAmount: number,
  vatRate: number,
  irpfRate: number,
  pricesIncludeVat: boolean
): {
  baseAmount: number;
  vatAmount: number;
  irpfAmount: number;
  totalAmount: number;
} {
  const safeAmount = Number.isFinite(enteredAmount) ? enteredAmount : 0;
  const safeVat = Number.isFinite(vatRate) ? vatRate : 0;
  const safeIrpf = Number.isFinite(irpfRate) ? irpfRate : 0;

  if (pricesIncludeVat) {
    // Total = Base * (1 + vat/100 - irpf/100)
    const factor = 1 + safeVat / 100 - safeIrpf / 100;
    const baseAmount = roundCurrency(factor !== 0 ? safeAmount / factor : safeAmount);
    const vatAmount = roundCurrency(baseAmount * (safeVat / 100));
    const irpfAmount = roundCurrency(baseAmount * (safeIrpf / 100));
    const totalAmount = roundCurrency(safeAmount);
    // Adjust rounding penny on baseAmount if needed so base + vat - irpf === total
    const diff = roundCurrency(totalAmount - (baseAmount + vatAmount - irpfAmount));
    return {
      baseAmount: roundCurrency(baseAmount + diff),
      vatAmount,
      irpfAmount,
      totalAmount,
    };
  }

  const baseAmount = roundCurrency(safeAmount);
  const vatAmount = roundCurrency(baseAmount * (safeVat / 100));
  const irpfAmount = roundCurrency(baseAmount * (safeIrpf / 100));
  const totalAmount = roundCurrency(baseAmount + vatAmount - irpfAmount);
  return { baseAmount, vatAmount, irpfAmount, totalAmount };
}

export function calculateAge(birthDate: string, referenceDate = new Date()): number | null {
  if (!birthDate) return null;
  const parts = birthDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [year, month, day] = parts;
  let age = referenceDate.getFullYear() - year;
  const m = referenceDate.getMonth() + 1 - month;
  if (m < 0 || (m === 0 && referenceDate.getDate() < day)) {
    age--;
  }
  return age;
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

export function formatDateEs(dateStr: string): string {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntilDate(dateStr: string): number {
  const today = new Date(`${todayIsoDate()}T00:00:00`);
  const target = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}
