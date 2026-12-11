import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ??
  'https://ohveifgjlxbjhyjnwpdz.supabase.co'
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9odmVpZmdqbHhiamh5am53cGR6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MzkzNjAsImV4cCI6MjExMjUxNTM2MH0._j84B5GbT-avkRbeAF07ttfU3T6WyUT3cWRnLVIa4yY'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
