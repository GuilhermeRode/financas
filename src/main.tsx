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
  const [linkError, setLinkError] = useState<string | null>(null)
  useEffect(() => {
    if (!configured) return
    // link do e-mail: o Supabase devolve ?code= (troca no client) ou ?error_description= / #error_description=
    const url = new URLSearchParams(location.search + "&" + location.hash.slice(1))
    const hadLink = url.has("code") || url.has("error_description")
    supabase.auth.getSession().then(({ data, error }) => {
      setSession(data.session)
      if (hadLink && !data.session) {
        setLinkError(
          "Esse link não funcionou (" + (error?.message || url.get("error_description") || "expirado") + "). " +
            "Use sempre o e-mail mais recente e abra o link neste mesmo navegador em que você pediu.",
        )
        history.replaceState(null, "", location.pathname)
      }
    })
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
  return session ? <App key={session.user.id} uid={session.user.id} email={session.user.email ?? ""} /> : <Login initialMsg={linkError} />
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
    <Toaster position={matchMedia("(max-width: 860px)").matches ? "top-center" : "bottom-center"} closeButton />
  </StrictMode>,
)

if ("serviceWorker" in navigator && location.protocol === "https:")
  addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}))
navigator.storage?.persist?.().catch(() => {})
