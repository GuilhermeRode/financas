import { useEffect, useRef, useState } from "react"
import {
  addDays, centsToInput, LIMITS, makeSeries, money, newId, PAL, parseMoney, PICK, today,
  type Category, type Kind, type Repeat, type Tx,
} from "../lib/model"
import { Ci, Icon } from "./ui"

function Sheet({ title, onClose, onSubmit, children }: { title: string; onClose: () => void; onSubmit: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    addEventListener("keydown", k)
    return () => removeEventListener("keydown", k)
  }, [onClose])
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet" noValidate role="dialog" aria-modal="true" aria-label={title} onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
        <div className="shh">
          <h3>{title}</h3>
          <button type="button" className="x" onClick={onClose} aria-label="Fechar"><Icon n="x" /></button>
        </div>
        {children}
      </form>
    </div>
  )
}

function Seg<T extends string>({ value, onChange, opts, label }: { value: T; onChange: (v: T) => void; opts: [T, string][]; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label} style={{ "--n": opts.length } as React.CSSProperties}>
      {opts.map(([v, l]) => (
        <label key={v}>
          <input type="radio" checked={value === v} onChange={() => onChange(v)} />
          {l}
        </label>
      ))}
    </div>
  )
}

// ---------- lançamento ----------
export function TxSheet({ t, cats, txs, month, onSave, onDelete, onClose }: {
  t: Tx | null
  cats: Category[]
  txs: Tx[]
  month: string
  onSave: (ts: Tx[], msg: string) => void
  onDelete: (ids: string[]) => void
  onClose: () => void
}) {
  const now = today()
  const [type, setType] = useState<Kind>(t?.type ?? "d")
  const [val, setVal] = useState(t ? centsToInput(t.amount) : "")
  const [desc, setDesc] = useState(t?.desc ?? "")
  const [cat, setCat] = useState<string | null>(t?.cat ?? null)
  const [date, setDate] = useState(t?.date ?? (month === now.slice(0, 7) ? now : month + "-01"))
  const [paid, setPaid] = useState(t ? t.paid : true)
  const [all, setAll] = useState(false)
  const [rep, setRep] = useState<Repeat>("1")
  const [n, setN] = useState(12)
  const [err, setErr] = useState("")
  const [confirm, setConfirm] = useState(false)
  const valRef = useRef<HTMLInputElement>(null)
  useEffect(() => valRef.current?.focus(), [])

  const options = cats.filter((c) => c.type === type)
  const sel = options.some((c) => c.id === cat) ? cat : (options[0]?.id ?? null)
  const cents = parseMoney(val)
  const count = Math.min(LIMITS.maxRepeat, Math.max(2, n || 2))
  const hint = rep === "p" && cents > 0 ? `${count}x de ${money(Math.floor(cents / count))} — uma por mês, a partir da data escolhida`
    : rep === "m" && cents > 0 ? `${count} lançamentos de ${money(cents)}, um por mês` : ""

  const submit = () => {
    const d = desc.replace(/\s+/g, " ").trim()
    const e = !(cents > 0) ? "Informe um valor maior que zero."
      : cents > LIMITS.maxCents ? "Valor alto demais."
      : !d ? "Escreva uma descrição."
      : !sel ? "Escolha uma categoria."
      : !/^\d{4}-\d{2}-\d{2}$/.test(date) ? "Escolha uma data." : ""
    if (e) return setErr(e)
    if (t) {
      const next = { ...t, desc: d, amount: cents, date, cat: sel, type, paid }
      const rest = all && t.grp ? txs.filter((x) => x.grp === t.grp && x.date > t.date).map((x) => ({ ...x, desc: d, cat: sel, type, amount: cents })) : []
      onSave([next, ...rest], "Transação atualizada")
    } else {
      const ts = makeSeries({ desc: d, amount: cents, type, date, cat: sel, paid }, rep, count)
      onSave(ts, ts.length > 1 ? `${ts.length} lançamentos criados` : "Transação adicionada")
    }
  }

  return (
    <Sheet title={t ? "Editar transação" : "Nova transação"} onClose={onClose} onSubmit={submit}>
      <Seg label="Tipo" value={type} onChange={setType} opts={[["d", "Despesa"], ["r", "Receita"]]} />
      <div className={"amt " + type}>
        <span>R$</span>
        <input ref={valRef} inputMode="decimal" placeholder="0,00" aria-label="Valor" value={val} maxLength={18} onChange={(e) => setVal(e.target.value)} />
      </div>
      <label className="fld">
        <span>Descrição</span>
        <input className="inp" maxLength={LIMITS.desc} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ex.: Conta de luz" />
      </label>
      <div className="fld">
        <span className="lbl">Categoria</span>
        <div className="cpick" role="radiogroup" aria-label="Categoria">
          {options.length ? options.map((c) => (
            <label key={c.id}>
              <input type="radio" name="cat" checked={sel === c.id} onChange={() => setCat(c.id)} />
              <Ci c={c} />
              {c.name}
            </label>
          )) : <p className="hint">Crie uma categoria em Categorias.</p>}
        </div>
      </div>
      <div className="fld">
        <span className="lbl">Data</span>
        <div className="dates">
          <button type="button" className="chip" onClick={() => setDate(now)}>Hoje</button>
          <button type="button" className="chip" onClick={() => setDate(addDays(now, -1))}>Ontem</button>
          <input className="inp" type="date" aria-label="Data" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <label className="tgl">
        <span>{type === "r" ? "Já foi recebido" : "Já foi pago"}</span>
        <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
      </label>
      {t ? (
        t.grp && (
          <label className="tgl">
            <span>Aplicar também às próximas da série</span>
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          </label>
        )
      ) : (
        <>
          <div className="fld">
            <span className="lbl">Repetição</span>
            <Seg label="Repetição" value={rep} onChange={setRep} opts={[["1", "Única"], ["m", "Fixa mensal"], ["p", "Parcelada"]]} />
          </div>
          {rep !== "1" && (
            <div className="fld">
              <span className="lbl">{rep === "p" ? "Número de parcelas" : "Por quantos meses"}</span>
              <div className="stp">
                <button type="button" aria-label="Menos" onClick={() => setN(Math.max(2, count - 1))}>−</button>
                <input className="inp" type="number" min={2} max={LIMITS.maxRepeat} value={n} aria-label="Quantidade" onChange={(e) => setN(parseInt(e.target.value) || 0)} />
                <button type="button" aria-label="Mais" onClick={() => setN(Math.min(LIMITS.maxRepeat, count + 1))}>+</button>
              </div>
            </div>
          )}
        </>
      )}
      {hint && <p className="hint">{hint}</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="acts">
        {t && !confirm && <button type="button" className="btn dan" onClick={() => setConfirm(true)}>Excluir</button>}
        {t && confirm ? (
          <>
            <button type="button" className="btn" onClick={() => setConfirm(false)}>Cancelar</button>
            {t.grp && (
              <button type="button" className="btn dan" onClick={() => onDelete(txs.filter((x) => x.grp === t.grp && x.date >= t.date).map((x) => x.id))}>
                Esta e próximas
              </button>
            )}
            <button type="button" className="btn pri" style={{ background: "var(--neg)", borderColor: "var(--neg)" }} onClick={() => onDelete([t.id])}>
              {t.grp ? "Só esta" : "Confirmar exclusão"}
            </button>
          </>
        ) : (
          <button className="btn pri">Salvar</button>
        )}
      </div>
    </Sheet>
  )
}

// ---------- categoria ----------
export function CatSheet({ c, isNew, used, onSave, onDelete, onClose }: {
  c: Category
  isNew: boolean
  used: number
  onSave: (c: Category, msg: string) => void
  onDelete: () => void
  onClose: () => void
}) {
  const [name, setName] = useState(c.name)
  const [type, setType] = useState<Kind>(c.type)
  const [icon, setIcon] = useState(c.icon)
  const [color, setColor] = useState(c.color)
  const [budget, setBudget] = useState(c.budget ? centsToInput(c.budget) : "")
  const [err, setErr] = useState("")
  const nameRef = useRef<HTMLInputElement>(null)
  useEffect(() => nameRef.current?.focus(), [])

  const submit = () => {
    const nm = name.trim()
    const b = budget.trim() ? parseMoney(budget) : 0
    if (!nm) return setErr("Dê um nome à categoria.")
    if (!(b >= 0) || b > LIMITS.maxCents) return setErr("Limite inválido.")
    if (!isNew && used && type !== c.type) return setErr(`Esta categoria tem ${used} transação(ões); não dá para trocar o tipo.`)
    onSave({ id: isNew ? newId() : c.id, name: nm, type, icon, color, budget: type === "d" ? b : 0 }, isNew ? "Categoria criada" : "Categoria atualizada")
  }

  return (
    <Sheet title={isNew ? "Nova categoria" : "Editar categoria"} onClose={onClose} onSubmit={submit}>
      <label className="fld">
        <span>Nome</span>
        <input ref={nameRef} className="inp" maxLength={LIMITS.catName} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Alimentação" />
      </label>
      <Seg label="Tipo" value={type} onChange={setType} opts={[["d", "Despesa"], ["r", "Receita"]]} />
      <div className="fld">
        <span className="lbl">Ícone</span>
        <div className="icons">
          {PICK.map((i) => (
            <label key={i}>
              <input type="radio" name="icon" checked={icon === i} onChange={() => setIcon(i)} aria-label={i} />
              <span><Icon n={i} /></span>
            </label>
          ))}
        </div>
      </div>
      <div className="fld">
        <span className="lbl">Cor</span>
        <div className="colors">
          {PAL.map((p) => (
            <label key={p}>
              <input type="radio" name="color" checked={color === p} onChange={() => setColor(p)} aria-label={"Cor " + p} />
              <span style={{ background: p }} />
            </label>
          ))}
        </div>
      </div>
      {type === "d" && (
        <label className="fld">
          <span>Limite mensal (opcional)</span>
          <input className="inp" inputMode="decimal" placeholder="Ex.: 800,00" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="acts">
        {!isNew && (
          <button type="button" className="btn dan" onClick={() => (used ? setErr(`Esta categoria tem ${used} transação(ões). Mude-as de categoria antes de excluir.`) : onDelete())}>
            Excluir
          </button>
        )}
        <button className="btn pri">Salvar</button>
      </div>
    </Sheet>
  )
}

export const blankCategory = (type: Kind, n: number): Category => ({ id: "", name: "", type, color: PAL[n % PAL.length], budget: 0, icon: "other" })
