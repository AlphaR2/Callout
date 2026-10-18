/** a share price (0 to 1, as text) in cents: "0.52" is "52¢" */
export const cents = (price: string | null) =>
  price == null || Number.isNaN(Number(price)) ? '–' : `${Math.round(Number(price) * 100)}¢`;
/** dollars as text with two decimals and a sign-free "$": "12" is "$12.00" */
export const dollars = (v: string | number | null) =>
  v == null || Number.isNaN(Number(v))
    ? '–'
    : `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
