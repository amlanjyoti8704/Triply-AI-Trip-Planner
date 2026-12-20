
import { createClient } from "@supabase/supabase-js";

// Creates the Supabase client used by the frontend for authentication.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
