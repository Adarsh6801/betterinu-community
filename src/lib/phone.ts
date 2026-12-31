/** Turns a typed phone number into international form, or null if it cannot be one. Numbers without a country code are Indian. */
export function normalizePhone(value: string): string | null {
  let digits = value.trim().replace(/[\s().-]/g, "").replace(/^00/, "+");
  if (/^0?[6-9]\d{9}$/.test(digits)) digits = `+91${digits.slice(-10)}`;
  else if (/^91[6-9]\d{9}$/.test(digits)) digits = `+${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}
