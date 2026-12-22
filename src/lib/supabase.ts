import { createClient } from '@supabase/supabase-js'
import { workspaceFetch } from './workspaceFetch'
import { clearPasswordRecovery, rememberPasswordRecovery } from './passwordRecovery'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && anonKey ? createClient(url, anonKey,
  url === 'https://cusstwxaugsfixmrwcve.supabase.co' ? {global:{fetch:workspaceFetch(url)}} : {}
) : null

// The auth client can finish the email callback before React subscribes.
supabase?.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) rememberPasswordRecovery(session.user.id)
  if (event === 'SIGNED_OUT') clearPasswordRecovery()
})
