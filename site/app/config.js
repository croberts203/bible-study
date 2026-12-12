// Fill these in to turn on cloud sync (sign-in with an emailed link).
// Both values are on your Supabase project's Settings → API page.
// The anon/publishable key is meant to be public; the table is protected by
// row-level security (see supabase/schema.sql). Leave blank to keep all
// notes and highlights in this browser only.
export const CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: "",
  appName: "Bible Sources",
  // Optional: URL of your own AI proxy (e.g. the Supabase edge function in supabase/functions/ask).
  // When set, everyone can use Ask without their own key, billed to your Anthropic account.
  aiProxyUrl: "https://rkxzfzzjzrnkiyopbdke.supabase.co/functions/v1/ask",
};
