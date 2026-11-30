export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key || isPlaceholder(url) || isPlaceholder(key)) return null;

  try {
    const parsedUrl = new URL(url);
    if (!["http:", "https:"].includes(parsedUrl.protocol) || !parsedUrl.hostname) return null;
  } catch {
    return null;
  }

  return { url, key };
}

export function isSupabaseConfigured() {
  return getSupabaseConfig() !== null;
}

function isPlaceholder(value: string) {
  return /your[_ -]?(?:supabase|project)|replace[_ -]?me|placeholder/i.test(value);
}
