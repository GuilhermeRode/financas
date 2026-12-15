import { useState } from "react"
import { supabase } from "../lib/supabase"
import { Logo } from "./ui"

/**
 * Login sem senha: o Supabase manda um código de 6 dígitos por e-mail (modelo "Magic Link" com {{ .Token }}, SMTP via Resend).
 * Código em vez de link: funciona em qualquer navegador e no app instalado no iPhone.
 */
export function Login({ initialMsg = null }: { initialMsg?: string | null }) {
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(initialMsg)

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: location.origin + location.pathname },
    })
    setBusy(false)
    if (error) setMsg(error.status === 429 ? "Muitos pedidos de código seguidos. Espere alguns minutos e use o código do último e-mail." : "Não foi possível enviar o e-mail. Confira o endereço.")
    else setSent(true)
  }

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" })
    setBusy(false)
    if (error) setMsg("Código inválido ou expirado.")
  }

  return (
    <main className="login">
      <div className="box">
        <div className="logo" style={{ padding: 0 }}>
          <Logo />
          Cofrin
        </div>
        {!sent ? (
          <form onSubmit={send} className="box">
            <h1>Entrar</h1>
            <p>Enviaremos um código de 6 dígitos para o seu e-mail. Não precisa de senha.</p>
            <input className="inp" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" aria-label="E-mail" />
            <button className="btn pri" disabled={busy}>{busy ? "Enviando…" : "Enviar código"}</button>
          </form>
        ) : (
          <form onSubmit={verify} className="box">
            <h1>Confira seu e-mail</h1>
            <p>
              Enviamos um código para <b>{email}</b>. Digite-o abaixo (vale por 1 hora; use o do e-mail mais recente).
            </p>
            <input
              className="inp code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              pattern="\d{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="Código"
              aria-label="Código"
            />
            <button className="btn pri" disabled={busy}>{busy ? "Verificando…" : "Entrar"}</button>
            <button type="button" className="lnk" onClick={() => setSent(false)}>Usar outro e-mail</button>
          </form>
        )}
        {msg && <p role="alert" className="err">{msg}</p>}
      </div>
    </main>
  )
}
