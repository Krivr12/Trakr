/// <reference types="vite/client" />

// Only public browser-safe variables may carry the VITE_ prefix.
// Never add DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY here.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_BOOTSTRAP_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}