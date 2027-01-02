const convertMmToCmDimensions = (dims: string | null | undefined): string => {
  if (!dims) return "";
  const clean = dims.replace(/^\(|\)$/g, "").trim();
  if (!clean) return "";

  const lowerClean = clean.toLowerCase();
  const hasCm = lowerClean.includes("cm");
  const hasDecimals = clean.split(/[xX*]/).some(part => part.includes("."));

  if (hasCm || hasDecimals) {
    const cleanNoCm = clean.replace(/cm/gi, "").trim();
    return `(${cleanNoCm}cm)`;
  }

  const parts = clean.split(/[xX*]/);
  const convertedParts = parts.map(part => {
    const trimmed = part.trim();
    const num = parseFloat(trimmed);
    if (!isNaN(num)) {
      return (num / 10).toString().replace(/\.0$/, "");
    }
    return trimmed;
  });

  return `(${convertedParts.join("x")}cm)`;
};

export function invoiceDescription(item: {description?: string | null; productName?: string | null; dimensions?: string | null; designCode?: string | null}) {
  let desc = item.productName || item.description || "—";
  if (item.designCode && !desc.includes(item.designCode)) desc += " (" + item.designCode + ")";
  const sizeStr = convertMmToCmDimensions(item.dimensions);
  if (!sizeStr || desc.includes(sizeStr)) return desc;

  const code = item.designCode;
  if (code) {
    const escCode = code.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
    const codeRegex = new RegExp(`\\s*\\(${escCode}\\)`);
    if (codeRegex.test(desc)) {
      return desc.replace(codeRegex, ` ${sizeStr} (${code})`);
    }
  }

  const genericCodeRegex = /\s*(\([A-Za-z0-9-]+\))$/;
  if (genericCodeRegex.test(desc)) {
    return desc.replace(genericCodeRegex, ` ${sizeStr} $1`);
  }

  return `${desc} ${sizeStr}`;
}
