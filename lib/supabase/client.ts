import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./config";

export { isSupabaseConfigured } from "./config";

export function createClient() {
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error("Cloud accounts are not configured for this deployment.");
  }

  return createBrowserClient(config.url, config.key);
}
