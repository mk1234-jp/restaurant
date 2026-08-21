/* ============================================================
   Restaurant Reservation System — CONFIG FILE
   Paste your real keys here before going live. This is the
   only file you should need to edit.
   ============================================================ */
const CONFIG = {
  // Supabase → Project Settings → API
  SUPABASE_URL: "PASTE_YOUR_SUPABASE_PROJECT_URL_HERE",
  SUPABASE_ANON_KEY: "PASTE_YOUR_SUPABASE_ANON_PUBLIC_KEY_HERE",

  // Flutterwave → Settings → API Keys (PUBLIC key only, never the secret key)
  FLUTTERWAVE_PUBLIC_KEY: "FLWPUBK_TEST-367f65d86aeb48c89874f8bc022a49eb-X",

  // WhatsApp alerts are sent via a Supabase Edge Function calling YCloud —
  // never call YCloud directly from this front-end file with a secret key.
  YCLOUD_NOTE: "Send WhatsApp messages via a Supabase Edge Function, not from this file.",

  DEFAULT_BUSINESS_NAME: "Your Restaurant",
  DEFAULT_CURRENCY: "K",
};
