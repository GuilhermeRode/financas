import { StrictMode, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { Toaster } from "sonner"
import type { Session } from "@supabase/supabase-js"
import "./index.css"
import App from "./App"
import { Login } from "./components/Login"
import { configured, supabase } from "./lib/supabase"

function Root() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    if (!configured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      // tira o ?code= do link mágico da barra de endereço
      if (s && location.search) history.replaceState(null, "", location.pathname + location.hash)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configured)
    return (
      <p style={{ padding: 24 }}>
        Supabase não configurado: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja .env.example).
      </p>
    )
  if (session === undefined) return null
  return session ? <App key={session.user.id} uid={session.user.id} email={session.user.email ?? ""} /> : <Login />
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
    <Toaster position={matchMedia("(max-width: 860px)").matches ? "top-center" : "bottom-center"} closeButton />
  </StrictMode>,
)

if ("serviceWorker" in navigator && location.protocol === "https:")
  addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}))
// em desenvolvimento um SW antigo serviria código velho do cache: remove
else if (import.meta.env.DEV) navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()))
navigator.storage?.persist?.().catch(() => {})
