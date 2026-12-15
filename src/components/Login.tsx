import { useState } from "react"
import { supabase } from "../lib/supabase"
import { Logo } from "./ui"

/**
 * Login com e-mail e senha. Não há cadastro pelo app: a conta é criada no painel do Supabase
 * (Authentication → Users → Add user) e o cadastro público fica desligado.
 */
export function Login() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error)
      setMsg(error.status === 429 ? "Muitas tentativas. Espere alguns minutos e tente de novo." : "E-mail ou senha incorretos.")
  }

  return (
    <main className="login">
      <div className="box">
        <div className="logo" style={{ padding: 0 }}>
          <Logo />
          Cofrin
        </div>
        <form onSubmit={submit} className="box">
          <h1>Entrar</h1>
          <input className="inp" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" aria-label="E-mail" />
          <input className="inp" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Senha" aria-label="Senha" />
          <button className="btn pri" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
        </form>
        {msg && <p role="alert" className="err">{msg}</p>}
      </div>
    </main>
  )
}
