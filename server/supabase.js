
const { createClient } = require("@supabase/supabase-js");

// Creates a Supabase client that the Express backend uses to verify user access tokens.
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

module.exports = supabase;
