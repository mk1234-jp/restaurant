/* ============================================================
   Restaurant Reservation System — Supabase client setup
   ============================================================ */
let supabaseClient = null;

function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;
  if (
    !CONFIG.SUPABASE_URL || CONFIG.SUPABASE_URL.includes("PASTE_YOUR") ||
    !CONFIG.SUPABASE_ANON_KEY || CONFIG.SUPABASE_ANON_KEY.includes("PASTE_YOUR")
  ) {
    console.warn("Supabase keys are not set yet — edit config.js with your real project URL and anon key.");
    return null;
  }
  supabaseClient = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  return supabaseClient;
}
