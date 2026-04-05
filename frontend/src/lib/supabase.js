import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)
// import { createClient } from '@supabase/supabase-js'

// export const supabase = createClient(
//   "https://nezylxkaavemtvzsfkqs.supabase.co",
//   "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5lenlseGthYXZlbXR2enNma3FzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUyOTE3NDksImV4cCI6MjA5MDg2Nzc0OX0.Y-p8zfU5RvcaGJUGNmflS96XAt9cg6kxTNDo-Lvnb5E"
// )