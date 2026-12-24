/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** 'standalone': the single-file share build (npm run build:standalone). */
  readonly VITE_EDITION?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
