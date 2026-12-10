export function num(value: string | number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isNaN(n) ? 0 : n;
}

/** Round to 2 decimal places the same way POS totals are stored. */
export function money(value: string | number | null | undefined): number {
  return Math.round((num(value) + Number.EPSILON) * 100) / 100;
}

export function rs(value: string | number | null | undefined): string {
  return `Rs ${money(value).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** POS screen amounts: the number only, without a currency label. */
export function amount(value: string | number | null | undefined): string {
  const n = money(value);
  const whole = n % 1 === 0;
  return n.toLocaleString("en-PK", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
}
