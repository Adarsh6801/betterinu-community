function required(name: string, value: string | undefined) {
  if (!value) throw new Error(`${name} is missing. Copy .env.example to .env.local and fill it in.`);
  return value;
}

export const siteName = process.env.NEXT_PUBLIC_SITE_NAME || "Session Site";
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const siteTimeZone = process.env.NEXT_PUBLIC_SITE_TIMEZONE || "UTC";

export const supabaseUrl = () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabaseKey = () =>
  required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
export const supabaseSecretKey = () => required("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY);

export const sessionImageUrl = (path: string) => `${supabaseUrl()}/storage/v1/object/public/session-images/${path}`;
