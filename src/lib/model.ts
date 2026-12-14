export type Kind = "d" | "r" // despesa | receita
export type Category = { id: string; name: string; type: Kind; color: string; icon: string; budget: number /* centavos */ }
export type Tx = {
  id: string
  desc: string
  amount: number // centavos, > 0
  type: Kind
  date: string // yyyy-MM-dd
  paid: boolean
  cat: string | null
  grp: string | null // série (fixa mensal ou parcelada)
  instN: number | null
  instTotal: number | null
}

// Limites iguais aos CHECKs do banco (supabase/schema.sql).
export const LIMITS = { desc: 80, catName: 40, maxCents: 100_000_000_000, maxRepeat: 120 }

export const PAL = ["#0e9f6e", "#2f6fde", "#16a3b8", "#e5484d", "#8a5cd6", "#f59e0b", "#db2777", "#64748b", "#ea580c", "#65a30d"]
export const PICK = ["home", "cart", "food", "car", "fun", "edu", "subs", "bag", "health", "gift", "plane", "pet", "wallet", "laptop", "trend", "other"]

export const newId = () => crypto.randomUUID()

// ---------- datas ----------
export const pad = (n: number) => String(n).padStart(2, "0")
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => iso(new Date())
const mk = (y: number, m: number) => {
  const d = new Date(y, m, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
export const addM = (k: string, n: number) => {
  const [y, m] = k.split("-").map(Number)
  return mk(y, m - 1 + n)
}
/** Dia `day` do mês `k`, limitado ao último dia (31 → 28/02). */
export const dayIn = (k: string, day: number) => {
  const [y, m] = k.split("-").map(Number)
  return `${k}-${pad(Math.min(day, new Date(y, m, 0).getDate()))}`
}
export const addDays = (d: string, n: number) => {
  const x = new Date(d + "T12:00")
  x.setDate(x.getDate() + n)
  return iso(x)
}
export const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"]
export const monthName = (k: string) => MES[+k.slice(5, 7) - 1]
export const mLabel = (k: string) => {
  const s = monthName(k)
  return s[0].toUpperCase() + s.slice(1) + " " + k.slice(0, 4)
}
export const mShort = (k: string) => monthName(k).slice(0, 3)
export function dLabel(d: string, now = today()) {
  if (d === now) return "Hoje"
  if (d === addDays(now, -1)) return "Ontem"
  if (d === addDays(now, 1)) return "Amanhã"
  const x = new Date(d + "T12:00")
  return `${SEM[x.getDay()]}, ${x.getDate()} ${mShort(d)}`
}
export const dm = (d: string) => d.slice(8) + "/" + d.slice(5, 7)

// ---------- dinheiro ----------
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
export const money = (cents: number) => BRL.format(cents / 100)
/** "1.234,56" | "1234.56" | "R$ 12" → centavos; NaN se inválido. */
export function parseMoney(input: string): number {
  let s = String(input ?? "").trim().replace(/[R$\s]/g, "")
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".")
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "") // 1.234 = mil duzentos e trinta e quatro
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN
  return Math.round(parseFloat(s) * 100)
}
export const centsToInput = (c: number) => (c / 100).toFixed(2).replace(".", ",")

// ---------- séries ----------
export type Repeat = "1" | "m" | "p" // única | fixa mensal | parcelada
/** Cria os lançamentos de uma série. Parcelado: a soma das parcelas fecha exatamente no total. */
export function makeSeries(
  base: { desc: string; amount: number; type: Kind; date: string; cat: string | null; paid: boolean },
  rep: Repeat,
  count: number,
): Tx[] {
  const n = rep === "1" ? 1 : Math.min(LIMITS.maxRepeat, Math.max(2, Math.floor(count) || 2))
  const grp = n > 1 ? newId() : null
  const each = rep === "p" ? Math.floor(base.amount / n) : base.amount
  const day = +base.date.slice(8)
  return Array.from({ length: n }, (_, i) => ({
    id: newId(),
    desc: base.desc,
    amount: rep === "p" && i === n - 1 ? base.amount - each * (n - 1) : each,
    type: base.type,
    cat: base.cat,
    date: i ? dayIn(addM(base.date.slice(0, 7), i), day) : base.date,
    paid: i ? false : base.paid,
    grp,
    instN: rep === "p" ? i + 1 : null,
    instTotal: rep === "p" ? n : null,
  }))
}

// ---------- validação: tudo que vem de fora (cache, banco, backup) passa por aqui ----------
const ID_RE = /^[\w-]{1,64}$/
const COLOR_RE = /^#[0-9a-f]{6}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (v: unknown): v is string => typeof v === "string" && DATE_RE.test(v) && iso(new Date(v + "T12:00")) === v
const isId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v)
const cents = (v: unknown, min: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= LIMITS.maxCents ? v : null
const GUESS: Record<string, string> = {
  moradia: "home", casa: "home", aluguel: "home", mercado: "cart", supermercado: "cart", transporte: "car", carro: "car",
  lazer: "fun", educação: "edu", educacao: "edu", assinaturas: "subs", compras: "bag", saúde: "health", saude: "health",
  salário: "wallet", salario: "wallet", freelas: "laptop", freela: "laptop", alimentação: "food", restaurante: "food",
  presentes: "gift", viagem: "plane", pets: "pet", investimentos: "trend",
}

export function normalizeCategory(raw: unknown): Category | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  if (!isId(r.id)) return null
  const name = (typeof r.name === "string" ? r.name : "").trim().slice(0, LIMITS.catName)
  if (!name) return null
  const type: Kind = r.type === "r" ? "r" : "d"
  const icon = typeof r.icon === "string" && PICK.includes(r.icon) ? r.icon : GUESS[name.toLowerCase()] ?? (type === "r" ? "wallet" : "other")
  return {
    id: r.id,
    name,
    type,
    color: typeof r.color === "string" && COLOR_RE.test(r.color) ? r.color : PAL[7],
    icon,
    budget: type === "d" ? (cents(r.budget, 0) ?? 0) : 0,
  }
}

export function normalizeTx(raw: unknown): Tx | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const amount = cents(r.amount, 1)
  const desc = (typeof r.desc === "string" ? r.desc : "").replace(/\s+/g, " ").trim().slice(0, LIMITS.desc)
  if (!isId(r.id) || !amount || !isDate(r.date) || !desc) return null
  const grp = isId(r.grp) ? r.grp : null
  const tot = typeof r.instTotal === "number" && Number.isInteger(r.instTotal) && r.instTotal >= 2 && r.instTotal <= LIMITS.maxRepeat ? r.instTotal : null
  const n = tot && grp && typeof r.instN === "number" && Number.isInteger(r.instN) && r.instN >= 1 && r.instN <= tot ? r.instN : null
  return {
    id: r.id,
    desc,
    amount,
    type: r.type === "r" ? "r" : "d",
    date: r.date,
    paid: r.paid === true,
    cat: isId(r.cat) ? r.cat : null,
    grp,
    instN: n,
    instTotal: n ? tot : null,
  }
}

/** Formato antigo (index.html v1, salvo no localStorage "fin-state"): valores em reais (float) e "inst":"2/6". */
function fromLegacyTx(raw: unknown): Tx | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const m = typeof r.inst === "string" ? /^(\d+)\/(\d+)$/.exec(r.inst) : null
  return normalizeTx({
    ...r,
    amount: typeof r.val === "number" ? Math.round(r.val * 100) : null,
    instN: m ? +m[1] : null,
    instTotal: m ? +m[2] : null,
  })
}
const fromLegacyCat = (raw: unknown) =>
  normalizeCategory(raw && typeof raw === "object" ? { ...raw, budget: Math.round(Number((raw as { budget?: unknown }).budget) * 100) || 0 } : raw)

export type Backup = { categories: Category[]; transactions: Tx[] }
/** Lê backup novo ({categories, transactions}) ou antigo ({cats, tx}). Itens inválidos são descartados. */
export function parseBackup(json: unknown): Backup {
  const o = (json && typeof json === "object" ? json : {}) as Record<string, unknown>
  const arr = (v: unknown) => (Array.isArray(v) ? v : [])
  const legacy = Array.isArray(o.cats) || Array.isArray(o.tx)
  const categories = legacy ? arr(o.cats).map(fromLegacyCat) : arr(o.categories).map(normalizeCategory)
  const transactions = legacy ? arr(o.tx).map(fromLegacyTx) : arr(o.transactions).map(normalizeTx)
  const cats = categories.filter((c): c is Category => !!c)
  const ids = new Set(cats.map((c) => c.id))
  return {
    categories: cats,
    transactions: transactions.filter((t): t is Tx => !!t).map((t) => (t.cat && !ids.has(t.cat) ? { ...t, cat: null } : t)),
  }
}

/**
 * Junta um backup aos dados atuais: categoria com mesmo nome e tipo é reaproveitada
 * (evita "Mercado" duplicado), e os lançamentos passam a apontar para ela.
 */
export function mergeBackup(current: Category[], b: Backup, knownTx: Set<string> = new Set()): Backup {
  const key = (c: Category) => c.type + ":" + c.name.toLowerCase()
  const byKey = new Map(current.map((c) => [key(c), c.id]))
  const remap = new Map<string, string>()
  const categories: Category[] = []
  for (const c of b.categories) {
    const hit = current.some((x) => x.id === c.id) ? c.id : byKey.get(key(c))
    if (hit) remap.set(c.id, hit)
    else categories.push(c)
  }
  const transactions = b.transactions
    .filter((t) => !knownTx.has(t.id))
    .map((t) => (t.cat && remap.has(t.cat) ? { ...t, cat: remap.get(t.cat)! } : t))
  return { categories, transactions }
}

export function defaultCategories(): Category[] {
  const c = (name: string, type: Kind, color: string, budget: number, icon: string): Category => ({ id: newId(), name, type, color, budget, icon })
  return [
    c("Moradia", "d", PAL[1], 0, "home"), c("Mercado", "d", PAL[0], 0, "cart"), c("Transporte", "d", PAL[5], 0, "car"),
    c("Lazer", "d", PAL[6], 0, "fun"), c("Educação", "d", PAL[4], 0, "edu"), c("Assinaturas", "d", PAL[7], 0, "subs"),
    c("Compras", "d", PAL[8], 0, "bag"), c("Saúde", "d", PAL[3], 0, "health"),
    c("Salário", "r", PAL[0], 0, "wallet"), c("Freelas", "r", PAL[2], 0, "laptop"),
  ]
}

// ---------- contas do mês ----------
export const inMonth = (txs: Tx[], k: string) => txs.filter((t) => t.date.slice(0, 7) === k)
export function sums(txs: Tx[], k: string) {
  let r = 0, d = 0, dp = 0
  const l = inMonth(txs, k)
  for (const t of l) {
    if (t.type === "r") r += t.amount
    else {
      d += t.amount
      if (t.paid) dp += t.amount
    }
  }
  return { r, d, dp, ap: d - dp, saldo: r - d, l }
}
export const NOCAT: Category = { id: "", name: "Sem categoria", color: "#64748b", type: "d", budget: 0, icon: "other" }
export const catOf = (cats: Category[], id: string | null) => cats.find((c) => c.id === id) ?? NOCAT
export function byCat(l: Tx[], cats: Category[]) {
  const m = new Map<Category, number>()
  for (const t of l) {
    if (t.type !== "d") continue
    const c = catOf(cats, t.cat)
    m.set(c, (m.get(c) ?? 0) + t.amount)
  }
  return [...m].map(([c, v]) => ({ c, v })).sort((a, b) => b.v - a.v)
}
export const spentIn = (l: Tx[], catId: string) => l.reduce((a, t) => a + (t.type === "d" && t.cat === catId ? t.amount : 0), 0)
export const isLate = (t: Tx, now = today()) => t.type === "d" && !t.paid && t.date < now
export const byDateDesc = (a: Tx, b: Tx) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)
