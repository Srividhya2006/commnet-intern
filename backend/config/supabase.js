const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey || supabaseUrl === 'https://your-project-id.supabase.co') {
  throw new Error('Supabase credentials are required. Set SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env.');
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);
console.log('Supabase client initialized');

module.exports = supabase;
