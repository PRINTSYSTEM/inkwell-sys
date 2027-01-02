// datetime-local represents the business clock, independent of the workstation zone.
export function invoiceTimeInput(now = new Date()) {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 16);
}

export function invoiceTimestamp(input: string) {
  return input + (input.length === 16 ? ":00" : "") + "+07:00";
}

export function invoiceLineAmount(
  item: {
    fixedLineTotal?: number | null;
    fixedLineQuantity?: number | null;
    invoicedQty?: number | null;
    unitPrice?: number | null;
  },
  count: number
) {
  const { fixedLineTotal, fixedLineQuantity, invoicedQty } = item;
  if (!fixedLineTotal || !fixedLineQuantity) return (item.unitPrice ?? 0) * count;
  const at = (n: number) =>
    Math.round((Math.round(fixedLineTotal * 100) * n) / fixedLineQuantity);
  const previous = invoicedQty ?? 0;
  return (at(previous + count) - at(previous)) / 100;
}
