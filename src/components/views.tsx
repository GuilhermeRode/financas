import { useMemo } from "react"
import {
  addDays, addM, byCat, byDateDesc, catOf, dLabel, dm, inMonth, isLate, mLabel, monthName, mShort, PAL, spentIn, sums, today,
  type Category, type Tx,
} from "../lib/model"
import { Ci, Icon } from "./ui"

export type Tab = "home" | "tx" | "plan" | "cats"
export type Filters = { q: string; fc: string; ft: "" | "d" | "r" | "p" }
export type ViewProps = {
  cats: Category[]
  txs: Tx[]
  month: string
  M: (cents: number) => string
  hide: boolean
  onEdit: (id: string) => void
  onPay: (t: Tx) => void
  go: (t: Tab) => void
}

const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(0) : "0")

export function TxRow({ t, cats, M, onEdit, onPay, date, pay }: { t: Tx; cats: Category[]; M: ViewProps["M"]; onEdit: ViewProps["onEdit"]; onPay?: ViewProps["onPay"]; date?: boolean; pay?: 1 | 2 }) {
  const c = catOf(cats, t.cat)
  const late = isLate(t)
  return (
    <div className="row" style={{ padding: 0 }}>
      <button className="row" onClick={() => onEdit(t.id)}>
        <Ci c={c} />
        <span className="rt">
          <b>{t.desc}</b>
          <small>
            {date && dLabel(t.date) + " · "}
            {c.name}
            {t.instN ? ` · ${t.instN}/${t.instTotal}` : t.grp ? " · Fixa" : ""}
            {late ? <span className="pill late">Atrasada</span> : !t.paid && <span className="pill pend">{t.type === "r" ? "A receber" : "A pagar"}</span>}
          </small>
        </span>
        <span className={"rv " + t.type}>{(t.type === "r" ? "+ " : "− ") + M(t.amount)}</span>
      </button>
      {pay && onPay && !t.paid && (
        <button className={"pay" + (pay === 2 ? " opt" : "")} onClick={() => onPay(t)}>
          {t.type === "r" ? "Recebi" : "Pagar"}
        </button>
      )}
    </div>
  )
}

// ---------- início ----------
export function Home({ cats, txs, month: k, M, hide, onEdit, onPay, go, onHide }: ViewProps & { onHide: () => void }) {
  const now = today()
  const s = sums(txs, k)
  const prev = sums(txs, addM(k, -1))
  const nx = sums(txs, addM(k, 1))
  const bc = byCat(s.l, cats)
  const used = s.r ? (s.d / s.r) * 100 : 0
  const tb = cats.filter((c) => c.type === "d").reduce((a, c) => a + c.budget, 0)
  const isCur = k === now.slice(0, 7)
  const [y, mm] = k.split("-").map(Number)
  const left = isCur ? new Date(y, mm, 0).getDate() - new Date().getDate() : null
  const late = txs.filter((t) => isLate(t, now))

  const ins: [string, string, React.ReactNode][] = []
  if (prev.d > 0) {
    const p = ((s.d - prev.d) / prev.d) * 100
    const pm = monthName(addM(k, -1))
    ins.push(p <= 0 ? ["trend", PAL[0], <>Suas despesas estão <b>{Math.abs(p).toFixed(0)}% menores</b> que em {pm}.</>] : ["alert", PAL[3], <>Suas despesas estão <b>{p.toFixed(0)}% maiores</b> que em {pm}.</>])
  }
  if (bc[0]) ins.push([bc[0].c.icon, bc[0].c.color, <><b>{bc[0].c.name}</b> é onde mais sai dinheiro: {M(bc[0].v)} ({pct(bc[0].v, s.d)}% das despesas).</>])
  if (late.length) ins.push(["alert", PAL[3], <>Você tem <b>{late.length} conta{late.length > 1 ? "s" : ""} atrasada{late.length > 1 ? "s" : ""}</b>, somando {M(late.reduce((a, t) => a + t.amount, 0))}.</>])
  if (s.ap > 0) ins.push(["cal", PAL[5], <>Ainda faltam <b>{M(s.ap)}</b> em contas neste mês{left != null ? ` e restam ${left} dia${left === 1 ? "" : "s"}` : ""}.</>])
  if (tb > 0) {
    const over = cats.filter((c) => c.type === "d" && c.budget > 0 && spentIn(s.l, c.id) > c.budget)
    ins.push(over.length ? ["alert", PAL[3], <>Orçamento estourado em <b>{over.map((c) => c.name).join(", ")}</b>.</>] : ["chk", PAL[0], <>Todas as categorias dentro do orçamento ({pct(s.d, tb)}% do total planejado).</>])
  }
  if (nx.d || nx.r) ins.push(["spark", PAL[4], <>Para {monthName(addM(k, 1))} já há {M(nx.d)} em despesas lançadas — saldo previsto de <b>{M(nx.saldo)}</b>.</>])

  const C = 2 * Math.PI * 70
  let off = 0
  const arcs = bc.map((o) => {
    const len = s.d ? (o.v / s.d) * C : 0
    const g = bc.length > 1 ? Math.min(3, len / 2) : 0
    const a = <circle key={o.c.id || "none"} cx="85" cy="85" r="70" fill="none" stroke={o.c.color} strokeWidth="20" strokeDasharray={`${Math.max(len - g, 0)} ${C}`} strokeDashoffset={-off} />
    off += len
    return a
  })
  const due = txs.filter((t) => t.type === "d" && !t.paid && t.date <= addDays(now, 30)).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 6)
  const last = txs.filter((t) => t.date <= now).sort(byDateDesc).slice(0, 6)

  return (
    <div className="hgrid">
      <div className="col">
        <section className="hero">
          <div className="hl">
            Saldo previsto do mês
            <button className="eye" onClick={onHide} aria-label={hide ? "Mostrar valores" : "Ocultar valores"}>
              <Icon n={hide ? "eyeoff" : "eye"} />
            </button>
          </div>
          <div className="hv">{M(s.saldo)}</div>
          <div className="hrow">
            <div className="hs"><span className="ar up"><Icon n="up" /></span><div><small>Receitas</small><b>{M(s.r)}</b></div></div>
            <div className="hs"><span className="ar dn"><Icon n="dn" /></span><div><small>Despesas</small><b>{M(s.d)}</b></div></div>
          </div>
          <div className="hbar"><div className={used > 100 ? "o" : ""} style={{ width: Math.min(used, 100) + "%" }} /></div>
          <div className="hnote">{s.r ? `As despesas usam ${used.toFixed(0)}% das receitas do mês · ${M(s.dp)} já pagos` : "Nenhuma receita lançada neste mês"}</div>
        </section>
        <section className="card">
          <div className="ch"><h3>Resumo do mês</h3></div>
          {ins.length ? (
            <ul className="ins">
              {ins.map(([i, c, h], n) => (
                <li key={n}><Ci icon={i} color={c} /><span>{h}</span></li>
              ))}
            </ul>
          ) : (
            <p className="empty">Adicione lançamentos para ver o resumo.</p>
          )}
        </section>
        <section className="card">
          <div className="ch"><h3>Últimas transações</h3><button className="link" onClick={() => go("tx")}>Ver todas</button></div>
          <div className="rows">
            {last.length ? last.map((t) => <TxRow key={t.id} t={t} cats={cats} M={M} onEdit={onEdit} date />) : <p className="empty">Nenhuma transação ainda.</p>}
          </div>
        </section>
      </div>
      <div className="col">
        <section className="card">
          <div className="ch"><h3>Gastos por categoria</h3></div>
          {bc.length ? (
            <div className="dn">
              <div className="dw">
                <svg viewBox="0 0 170 170" role="img" aria-label="Gráfico de gastos por categoria">
                  <circle cx="85" cy="85" r="70" fill="none" stroke="var(--soft)" strokeWidth="20" />
                  {arcs}
                </svg>
                <div className="dc"><small>Total</small><b>{M(s.d)}</b></div>
              </div>
              <div className="leg">
                {bc.slice(0, 6).map((o) => (
                  <div className="row" key={o.c.id || "none"}>
                    <Ci c={o.c} />
                    <span className="rt"><b>{o.c.name}</b><small>{pct(o.v, s.d)}%</small></span>
                    <span className="rv">{M(o.v)}</span>
                  </div>
                ))}
                {bc.length > 6 && <small style={{ color: "var(--mut)", paddingLeft: 4 }}>+ {bc.length - 6} categorias</small>}
              </div>
            </div>
          ) : (
            <p className="empty">Sem despesas neste mês.</p>
          )}
        </section>
        <section className="card">
          <div className="ch"><h3>Contas a pagar</h3><span className="pill">{due.length} nos próximos 30 dias</span></div>
          <div className="rows">
            {due.length ? due.map((t) => <TxRow key={t.id} t={t} cats={cats} M={M} onEdit={onEdit} onPay={onPay} date pay={1} />) : <p className="empty">Tudo em dia por aqui.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}

// ---------- transações ----------
export function filterTxs(txs: Tx[], month: string, f: Filters) {
  const q = f.q.trim().toLowerCase()
  return inMonth(txs, month)
    .filter((t) => (!q || t.desc.toLowerCase().includes(q)) && (!f.fc || t.cat === f.fc) && (!f.ft || (f.ft === "p" ? !t.paid : t.type === f.ft)))
    .sort(byDateDesc)
}

export function TxPage({ cats, txs, month, M, onEdit, onPay, f, setF, onCsv }: ViewProps & { f: Filters; setF: (f: Filters) => void; onCsv: () => void }) {
  const s = sums(txs, month)
  const l = useMemo(() => filterTxs(txs, month, f), [txs, month, f])
  const groups = useMemo(() => {
    const g = new Map<string, Tx[]>()
    for (const t of l) g.set(t.date, [...(g.get(t.date) ?? []), t])
    return [...g]
  }, [l])
  const opts: [Filters["ft"], string][] = [["", "Todas"], ["d", "Despesas"], ["r", "Receitas"], ["p", "A pagar"]]
  return (
    <>
      <div className="sum3">
        <div className="card"><small>Receitas</small><b style={{ color: "var(--pos)" }}>{M(s.r)}</b></div>
        <div className="card"><small>Despesas</small><b style={{ color: "var(--neg)" }}>{M(s.d)}</b></div>
        <div className="card"><small>Balanço</small><b>{M(s.saldo)}</b></div>
      </div>
      <div className="tools">
        <label className="search">
          <Icon n="search" />
          <input type="search" placeholder="Buscar transação" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} aria-label="Buscar" />
        </label>
        <div className="chips">
          {opts.map(([v, lbl]) => (
            <button key={v} className="chip" aria-pressed={f.ft === v} onClick={() => setF({ ...f, ft: v })}>{lbl}</button>
          ))}
          <select className="sel" aria-label="Categoria" value={f.fc} onChange={(e) => setF({ ...f, fc: e.target.value })}>
            <option value="">Categorias</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="chip" onClick={onCsv}>Copiar CSV</button>
        </div>
      </div>
      <section className="card" style={{ padding: "8px 14px 14px" }}>
        {groups.length ? (
          groups.map(([d, ts]) => {
            const net = ts.reduce((a, t) => a + (t.type === "r" ? t.amount : -t.amount), 0)
            return (
              <div key={d}>
                <div className="day"><span>{dLabel(d)}</span><span>{(net >= 0 ? "+ " : "− ") + M(Math.abs(net))}</span></div>
                <div className="rows">{ts.map((t) => <TxRow key={t.id} t={t} cats={cats} M={M} onEdit={onEdit} onPay={onPay} pay={2} />)}</div>
              </div>
            )
          })
        ) : (
          <p className="empty">Nenhuma transação em {mLabel(month)}{f.q || f.fc || f.ft ? " com esses filtros" : ""}.</p>
        )}
      </section>
    </>
  )
}

// ---------- planejamento ----------
const short = (cents: number, hide: boolean) => {
  const v = cents / 100
  return hide ? "•••" : v >= 1000 ? (v / 1000).toFixed(1).replace(".", ",") + " mil" : String(Math.round(v))
}

export function Plan({ cats, txs, month: k, M, hide, onEdit, go }: ViewProps) {
  const now = today()
  const s = sums(txs, k)
  const dc = cats
    .filter((c) => c.type === "d")
    .map((c) => ({ c, v: spentIn(s.l, c.id) }))
    .filter((o) => o.c.budget > 0 || o.v > 0)
    .sort((a, b) => +(b.c.budget > 0) - +(a.c.budget > 0) || b.v - a.v)
  const tb = dc.reduce((a, o) => a + o.c.budget, 0)
  const tv = dc.filter((o) => o.c.budget > 0).reduce((a, o) => a + o.v, 0)
  const fd = [0, 1, 2, 3, 4, 5].map((i) => {
    const m = addM(k, i)
    return { k: m, ...sums(txs, m) }
  })
  const mx = Math.max(1, ...fd.map((o) => Math.max(o.r, o.d)))
  const groups = new Map<string, Tx[]>()
  for (const t of txs) if (t.grp && t.date > now) groups.set(t.grp, [...(groups.get(t.grp) ?? []), t])
  const fut = [...groups.values()].map((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1))).sort((a, b) => (a[0].date < b[0].date ? -1 : 1))

  return (
    <div className="hgrid">
      <div className="col">
        <section className="card">
          <div className="ch"><h3>Orçamento de {mLabel(k)}</h3><button className="link" onClick={() => go("cats")}>Editar limites</button></div>
          {tb > 0 && (
            <>
              <div className="bs" style={{ fontSize: 14 }}>
                <span>{M(tv)} de {M(tb)}</span>
                <span className={tv > tb ? "o" : ""}>{tv > tb ? "Excedeu " + M(tv - tb) : "Disponível " + M(tb - tv)}</span>
              </div>
              <div className="bar" style={{ height: 12, marginBottom: 12 }}>
                <div style={{ width: Math.min((tv / tb) * 100, 100) + "%", background: tv > tb ? "var(--neg)" : "var(--brand)" }} />
              </div>
            </>
          )}
          {dc.length ? (
            dc.map((o) => {
              const b = o.c.budget
              const p = b ? (o.v / b) * 100 : 0
              const ov = b > 0 && o.v > b
              return (
                <div className="bud" key={o.c.id}>
                  <div className="bh">
                    <Ci c={o.c} />
                    <span className="rt"><b>{o.c.name}</b><small>{M(o.v)}{b ? " de " + M(b) : " · sem limite"}</small></span>
                    <span className="rv">{b ? p.toFixed(0) + "%" : ""}</span>
                  </div>
                  {b > 0 && (
                    <>
                      <div className="bar"><div style={{ width: Math.min(p, 100) + "%", background: ov ? "var(--neg)" : o.c.color }} /></div>
                      <div className="bs"><span /><span className={ov ? "o" : ""}>{ov ? "Excedeu " + M(o.v - b) : "Restam " + M(b - o.v)}</span></div>
                    </>
                  )}
                </div>
              )
            })
          ) : (
            <p className="empty">Defina limites em Categorias.</p>
          )}
        </section>
      </div>
      <div className="col">
        <section className="card">
          <div className="ch"><h3>Próximos 6 meses</h3></div>
          <div className="fc">
            {fd.map((o) => (
              <div key={o.k} className={"fcol" + (o.k === k ? " cur" : "")}>
                <em style={{ color: o.saldo < 0 ? "var(--neg)" : "var(--pos)" }}>{(o.saldo < 0 ? "−" : "+") + short(Math.abs(o.saldo), hide)}</em>
                <div className="fb">
                  <div className="a" style={{ height: (o.r / mx) * 100 + "%" }} title={"Receitas " + M(o.r)} />
                  <div className="b" style={{ height: (o.d / mx) * 100 + "%" }} title={"Despesas " + M(o.d)} />
                </div>
                <small>{mShort(o.k)}</small>
              </div>
            ))}
          </div>
          <div className="fleg">
            <span><i style={{ background: "var(--brand)" }} />Receitas</span>
            <span><i style={{ background: "var(--neg)" }} />Despesas</span>
            <span>Número = saldo</span>
          </div>
        </section>
        <section className="card">
          <div className="ch"><h3>Compromissos futuros</h3><span className="pill">{fut.length}</span></div>
          <div className="rows">
            {fut.length ? (
              fut.map((a) => {
                const t = a[0]
                const tot = a.reduce((x, y) => x + y.amount, 0)
                return (
                  <button key={t.grp} className="row" onClick={() => onEdit(t.id)}>
                    <Ci c={catOf(cats, t.cat)} />
                    <span className="rt">
                      <b>{t.desc}</b>
                      <small>{t.instN ? `Parcelado · faltam ${a.length} parcelas` : `Fixa mensal · ${a.length} meses lançados`} · próxima {dm(t.date)}</small>
                    </span>
                    <span className={"rv " + t.type}>{M(t.amount)}<small>{M(tot)} no total</small></span>
                  </button>
                )
              })
            ) : (
              <p className="empty">Nenhuma conta fixa ou parcelada pela frente.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

// ---------- categorias ----------
export function Cats({ cats, txs, month, M, onCat, onBackup, onRestore }: ViewProps & { onCat: (key: string) => void; onBackup: () => void; onRestore: (f: File) => void }) {
  const l = inMonth(txs, month)
  const card = (c: Category) => (
    <button key={c.id} className="card cc" onClick={() => onCat(c.id)}>
      <Ci c={c} />
      <span className="rt">
        <b>{c.name}</b>
        <small>{M(l.reduce((a, t) => a + (t.cat === c.id ? t.amount : 0), 0))} em {mShort(month)}{c.type === "d" && c.budget ? " · limite " + M(c.budget) : ""}</small>
      </span>
    </button>
  )
  return (
    <>
      <div className="sect" style={{ marginTop: 0 }}>Despesas</div>
      <div className="cgridv">
        {cats.filter((c) => c.type === "d").map(card)}
        <button className="card cc add" onClick={() => onCat("new:d")}>+ Nova categoria</button>
      </div>
      <div className="sect">Receitas</div>
      <div className="cgridv">
        {cats.filter((c) => c.type === "r").map(card)}
        <button className="card cc add" onClick={() => onCat("new:r")}>+ Nova categoria</button>
      </div>
      <div className="sect">Backup</div>
      <section className="card">
        <p style={{ margin: "0 0 12px", color: "var(--mut)", fontSize: 14 }}>
          Seus dados ficam salvos na sua conta. O backup é uma cópia extra em arquivo; restaurar acrescenta o que estiver faltando (inclusive backups da versão antiga).
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn pri" onClick={onBackup}>Baixar backup</button>
          <label className="btn" style={{ cursor: "pointer" }}>
            Restaurar backup
            <input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onRestore(f) }} />
          </label>
        </div>
      </section>
    </>
  )
}
