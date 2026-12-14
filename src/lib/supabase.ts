import { createClient } from "@supabase/supabase-js"

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = !!(url && key)

// PKCE: o link do e-mail volta com ?code= (não mistura com o #dia/#semana das visões).
export const supabase = configured
  ? createClient(url!, key!, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : (null as unknown as ReturnType<typeof createClient>)
