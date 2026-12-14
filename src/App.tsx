import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { catOf, mergeBackup, mLabel, money, parseBackup, today, type Backup, type Category, type Tx } from "./lib/model"
import { clearLocal, useFinance, type SyncStatus } from "./lib/store"
import { supabase } from "./lib/supabase"
import { blankCategory, CatSheet, TxSheet } from "./components/sheets"
import { Icon, Logo } from "./components/ui"
import { Cats, filterTxs, Home, Plan, TxPage, type Filters, type Tab } from "./components/views"

const TT: Record<Tab, string> = { home: "Início", tx: "Transações", plan: "Planejamento", cats: "Categorias" }
const NAV: [Tab, string, string][] = [["home", "home", "Início"], ["tx", "list", "Transações"], ["plan", "target", "Planejamento"], ["cats", "grid", "Categorias"]]
const SYNC: Record<SyncStatus, [string, string]> = {
  loading: ["spin", "Conectando…"],
  saving: ["spin", "Salvando…"],
  synced: ["ok", "Sincronizado na sua conta"],
  offline: ["warn", "Sem conexão · salvo neste aparelho"],
  error: ["warn", "Falha ao sincronizar · tentando de novo"],
}
const LEGACY_KEY = "fin-state" // versão 1 (index.html único) guardava tudo aqui

function readLegacy(): Backup | null {
  try {
    const raw = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "null")
    if (!raw || raw.sample) return null // dados de exemplo não valem importação
    const b = parseBackup(raw)
    return b.transactions.length ? b : null
  } catch {
    return null
  }
}

type UiState = { tab: Tab; month: string; f: Filters }
function readUi(): UiState {
  const base: UiState = { tab: "home", month: today().slice(0, 7), f: { q: "", fc: "", ft: "" } }
  try {
    const s = JSON.parse(sessionStorage.getItem("cofrin-ui") ?? "{}")
    return {
      tab: s.tab in TT ? s.tab : base.tab,
      month: /^\d{4}-\d{2}$/.test(s.month) ? s.month : base.month,
      f: { q: typeof s.f?.q === "string" ? s.f.q : "", fc: typeof s.f?.fc === "string" ? s.f.fc : "", ft: ["", "d", "r", "p"].includes(s.f?.ft) ? s.f.ft : "" },
    }
  } catch {
    return base
  }
}

type Modal = { kind: "tx"; id: string | null } | { kind: "cat"; key: string } | null

export default function App({ uid, email }: { uid: string; email: string }) {
  const { cats, txs, status, saveTxs, deleteTxs, saveCats, deleteCat, pending } = useFinance(uid)
  const [ui, setUi] = useState(readUi)
  const [hide, setHide] = useState(() => localStorage.getItem("cofrin-hide") === "1")
  const [modal, setModal] = useState<Modal>(null)
  const [legacy, setLegacy] = useState(readLegacy)
  useEffect(() => sessionStorage.setItem("cofrin-ui", JSON.stringify(ui)), [ui])

  const M = useCallback((c: number) => (hide ? "R$ •••••" : money(c)), [hide])
  const go = (tab: Tab) => {
    setUi((u) => ({ ...u, tab }))
    scrollTo(0, 0)
  }
  const shift = (n: number) =>
    setUi((u) => {
      const [y, m] = u.month.split("-").map(Number)
      const d = new Date(y, m - 1 + n, 1)
      return { ...u, month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` }
    })
  const toggleHide = () => {
    localStorage.setItem("cofrin-hide", hide ? "0" : "1")
    setHide(!hide)
  }
  const close = useCallback(() => setModal(null), [])

  const pay = (t: Tx) => {
    saveTxs([{ ...t, paid: true }])
    toast.success(t.type === "r" ? "Marcado como recebido" : "Conta paga ✓", { action: { label: "Desfazer", onClick: () => saveTxs([t]) } })
  }
  const removeTxs = (ids: string[]) => {
    const gone = txs.filter((t) => ids.includes(t.id))
    deleteTxs(ids)
    close()
    toast(`${gone.length} transação(ões) excluída(s)`, { action: { label: "Desfazer", onClick: () => saveTxs(gone) } })
  }

  const importBackup = (b: Backup) => {
    const m = mergeBackup(cats, b, new Set(txs.map((t) => t.id)))
    if (m.categories.length) saveCats(m.categories)
    if (m.transactions.length) saveTxs(m.transactions)
    return m
  }
  const importLegacy = () => {
    if (!legacy) return
    const m = importBackup(legacy)
    localStorage.removeItem(LEGACY_KEY)
    setLegacy(null)
    toast.success(`${m.transactions.length} transação(ões) importadas para a sua conta`)
  }
  const restore = async (file: File) => {
    try {
      if (file.size > 10_000_000) throw new Error("grande demais")
      const b = parseBackup(JSON.parse(await file.text()))
      if (!b.categories.length && !b.transactions.length) throw new Error("vazio")
      const m = importBackup(b)
      toast.success(`Backup restaurado: ${m.transactions.length} transação(ões) novas`)
    } catch {
      toast.error("Arquivo de backup inválido")
    }
  }
  const backup = () => {
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 3, categories: cats, transactions: txs }, null, 1)], { type: "application/json" }))
    a.download = `cofrin-backup-${today()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast.success("Backup baixado")
  }
  const csv = () => {
    // "=" "+" "-" "@" no início viram fórmula no Excel: prefixa com ' (CSV injection)
    const cell = (x: string) => '"' + (/^[=+\-@\t\r]/.test(x) ? "'" + x : x).replace(/"/g, '""') + '"'
    const rows = [["data", "descricao", "tipo", "categoria", "valor", "pago"]].concat(
      filterTxs(txs, ui.month, ui.f).map((t) => [
        t.date,
        t.desc + (t.instN ? ` ${t.instN}/${t.instTotal}` : ""),
        t.type === "r" ? "receita" : "despesa",
        catOf(cats, t.cat).name,
        (t.amount / 100).toFixed(2).replace(".", ","),
        t.paid ? "sim" : "nao",
      ]),
    )
    const txt = rows.map((r, i) => r.map((x) => (i ? cell(x) : x)).join(";")).join("\n")
    navigator.clipboard?.writeText(txt).then(
      () => toast.success("CSV copiado — cole no Excel ou Planilhas"),
      () => toast.error("Não foi possível copiar"),
    ) ?? toast.error("Não foi possível copiar")
  }

  const signOut = async () => {
    if (pending()) return toast.error("Há alterações ainda não enviadas. Conecte-se à internet antes de sair.")
    await supabase.auth.signOut()
    clearLocal(uid)
    sessionStorage.removeItem("cofrin-ui")
  }

  const props = { cats, txs, month: ui.month, M, hide, onEdit: (id: string) => setModal({ kind: "tx", id }), onPay: pay, go }
  const [dot, label] = SYNC[status]
  const editTx = modal?.kind === "tx" && modal.id ? txs.find((t) => t.id === modal.id) ?? null : null
  const catKey = modal?.kind === "cat" ? modal.key : null
  const editCat: Category | null = catKey ? (catKey.startsWith("new:") ? blankCategory(catKey.slice(4) as "d" | "r", cats.length) : cats.find((c) => c.id === catKey) ?? null) : null

  return (
    <>
      <div className="app">
        <aside className="side" aria-label="Menu">
          <div className="logo"><Logo />Cofrin</div>
          {NAV.map(([k, i, l]) => (
            <button key={k} className="nav" aria-current={ui.tab === k ? "page" : undefined} onClick={() => go(k)}>
              <Icon n={i} />{l}
            </button>
          ))}
          <button className="btn pri new" onClick={() => setModal({ kind: "tx", id: null })}><Icon n="plus" />Novo lançamento</button>
          <div className="who" title={email}>
            {email}
            <button onClick={signOut}>Sair</button>
          </div>
        </aside>
        <main className="main">
          <div className="top">
            <h1>{TT[ui.tab]}</h1>
            <div className="mon">
              <button onClick={() => shift(-1)} aria-label="Mês anterior"><Icon n="prev" /></button>
              <span>{mLabel(ui.month)}</span>
              <button onClick={() => shift(1)} aria-label="Próximo mês"><Icon n="next" /></button>
            </div>
            <button className="btn pri" onClick={() => setModal({ kind: "tx", id: null })}><Icon n="plus" />Novo</button>
            <span className="sync" role="status">
              <i className={"dot " + dot} />{label}
              <button className="out" onClick={signOut}>Sair</button>
            </span>
          </div>
          {legacy && (
            <div className="sample">
              <Icon n="spark" />
              <span style={{ flex: 1 }}>Encontramos {legacy.transactions.length} transação(ões) da versão anterior salvas só neste aparelho. Quer levá-las para a sua conta?</span>
              <button onClick={importLegacy}>Importar</button>
              <button onClick={() => setLegacy(null)}>Agora não</button>
            </div>
          )}
          {ui.tab === "home" && <Home {...props} onHide={toggleHide} />}
          {ui.tab === "tx" && <TxPage {...props} f={ui.f} setF={(f) => setUi((u) => ({ ...u, f }))} onCsv={csv} />}
          {ui.tab === "plan" && <Plan {...props} />}
          {ui.tab === "cats" && <Cats {...props} onCat={(key) => setModal({ kind: "cat", key })} onBackup={backup} onRestore={restore} />}
        </main>
      </div>
      <nav className="bnav" aria-label="Navegação">
        {NAV.slice(0, 2).map(([k, i, l]) => (
          <button key={k} aria-current={ui.tab === k ? "page" : undefined} onClick={() => go(k)}><Icon n={i} />{l}</button>
        ))}
        <button className="fab" aria-label="Novo lançamento" onClick={() => setModal({ kind: "tx", id: null })}><Icon n="plus" /></button>
        {NAV.slice(2).map(([k, i, l]) => (
          <button key={k} aria-current={ui.tab === k ? "page" : undefined} onClick={() => go(k)}><Icon n={i} />{k === "plan" ? "Planejar" : l}</button>
        ))}
      </nav>
      {modal?.kind === "tx" && (modal.id === null || editTx) && (
        <TxSheet
          key={modal.id ?? "new"}
          t={editTx}
          cats={cats}
          txs={txs}
          month={ui.month}
          onClose={close}
          onSave={(ts, msg) => { saveTxs(ts); close(); toast.success(msg) }}
          onDelete={removeTxs}
        />
      )}
      {editCat && catKey && (
        <CatSheet
          key={catKey}
          c={editCat}
          isNew={catKey.startsWith("new:")}
          used={txs.filter((t) => t.cat === editCat.id).length}
          onClose={close}
          onSave={(c, msg) => { saveCats([c]); close(); toast.success(msg) }}
          onDelete={() => { deleteCat(editCat.id); close(); toast("Categoria excluída") }}
        />
      )}
    </>
  )
}
