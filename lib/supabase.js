import { createClient } from '@supabase/supabase-js';

let supabase;

export function getSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (typeof window === 'undefined' || !url || !anonKey) {
    return null;
  }

  if (!supabase) {
    supabase = createClient(url, anonKey);
  }

  return supabase;
}
