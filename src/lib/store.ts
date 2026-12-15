import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { supabase } from "./supabase"
import { defaultCategories, normalizeCategory, normalizeTx, type Category, type Tx } from "./model"

export type SyncStatus = "loading" | "synced" | "saving" | "offline" | "error"
type Table = "categories" | "transactions"
/** Alteração pendente de envio. row = null significa excluir. */
type Op = { t: Table; id: string; row: Record<string, unknown> | null }
type Data = { cats: Category[]; txs: Tx[] }

const cacheKey = (uid: string) => `cofrin:${uid}:cache`
const outboxKey = (uid: string) => `cofrin:${uid}:outbox`

// ---------- conversão app <-> banco ----------
const txToRow = (t: Tx, uid: string) => ({
  user_id: uid,
  id: t.id,
  description: t.desc,
  amount_cents: t.amount,
  type: t.type,
  date: t.date,
  paid: t.paid,
  category_id: t.cat,
  grp: t.grp,
  inst_n: t.instN,
  inst_total: t.instTotal,
})
const rowToTx = (r: Record<string, any>) =>
  normalizeTx({ ...r, desc: r.description, amount: Number(r.amount_cents), cat: r.category_id, instN: r.inst_n, instTotal: r.inst_total })
const catToRow = (c: Category, uid: string, position: number) => ({
  user_id: uid,
  id: c.id,
  name: c.name,
  type: c.type,
  color: c.color,
  icon: c.icon,
  budget_cents: c.budget,
  position,
})
const rowToCat = (r: Record<string, any>) => normalizeCategory({ ...r, budget: Number(r.budget_cents) })

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
function readCache(uid: string): Data {
  const c = readJson<Partial<Data>>(cacheKey(uid), {})
  return {
    cats: (Array.isArray(c.cats) ? c.cats : []).map(normalizeCategory).filter((x): x is Category => !!x),
    txs: (Array.isArray(c.txs) ? c.txs : []).map(normalizeTx).filter((x): x is Tx => !!x),
  }
}
export function clearLocal(uid: string) {
  localStorage.removeItem(cacheKey(uid))
  localStorage.removeItem(outboxKey(uid))
}

async function fetchAll(table: Table, order: string) {
  const rows: Record<string, unknown>[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select("*").order(order).order("id").range(from, from + 999)
    if (error) throw error
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

// Erro sem código = rede/servidor fora do ar (tenta de novo depois).
// Erro com código = o banco recusou (RLS, CHECK, FK): tentar de novo não adianta.
const isPermanent = (e: { code?: string } | null) => !!e?.code

/**
 * Dados financeiros do usuário logado.
 * A tela trabalha sobre o estado local (resposta imediata e funciona offline);
 * cada alteração entra numa fila salva no aparelho e é enviada ao Supabase.
 * ponytail: conflito entre aparelhos é "última gravação vence" por lançamento; suficiente para uso pessoal.
 */
export function useFinance(uid: string) {
  const [data, setData] = useState<Data>(() => readCache(uid))
  const [status, setStatus] = useState<SyncStatus>("loading")
  const outbox = useRef<Record<string, Op>>(readJson(outboxKey(uid), {}))
  const flushing = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const dataRef = useRef(data)
  dataRef.current = data
  const lastLoad = useRef(0)
  const warnedCache = useRef(false)

  useEffect(() => {
    try {
      localStorage.setItem(cacheKey(uid), JSON.stringify(data))
    } catch {
      if (!warnedCache.current) {
        warnedCache.current = true
        toast.error("Sem espaço para a cópia offline neste aparelho. Os dados continuam salvos na sua conta.")
      }
    }
  }, [data, uid])

  const saveOutbox = useCallback(() => {
    try {
      localStorage.setItem(outboxKey(uid), JSON.stringify(outbox.current))
    } catch {
      /* a fila também está em memória; só se perde se fechar o app sem internet */
    }
  }, [uid])

  const send = useCallback(
    async (table: Table, ops: Op[], del: boolean): Promise<void> => {
      const { error } = del
        ? await supabase.from(table).delete().eq("user_id", uid).in("id", ops.map((o) => o.id))
        : await supabase.from(table).upsert(ops.map((o) => o.row!), { onConflict: "user_id,id" })
      if (error && !isPermanent(error)) throw error
      if (error && ops.length > 1) {
        for (const o of ops) await send(table, [o], del) // isola qual item o banco recusou
        return
      }
      if (error) toast.error(`O servidor recusou uma alteração (${error.message}).`)
      for (const o of ops) if (outbox.current[`${table}:${o.id}`] === o) delete outbox.current[`${table}:${o.id}`]
      saveOutbox()
    },
    [uid, saveOutbox],
  )

  const flush = useCallback(async () => {
    if (flushing.current) return
    flushing.current = true
    try {
      for (let ops = Object.values(outbox.current); ops.length; ops = Object.values(outbox.current)) {
        setStatus("saving")
        const pick = (t: Table, del: boolean) => ops.filter((o) => o.t === t && !o.row === del)
        // ordem importa por causa da chave estrangeira: categoria existe antes do lançamento
        // e o lançamento sai antes da categoria.
        const steps: [Table, boolean][] = [["categories", false], ["transactions", false], ["transactions", true], ["categories", true]]
        for (const [t, del] of steps) {
          const list = pick(t, del)
          if (list.length) await send(t, list, del)
        }
      }
      setStatus("synced")
    } catch {
      setStatus(navigator.onLine ? "error" : "offline")
    } finally {
      flushing.current = false
    }
  }, [send])

  const queue = useCallback(
    (ops: Op[]) => {
      for (const o of ops) outbox.current[`${o.t}:${o.id}`] = o
      saveOutbox()
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, 300)
    },
    [flush, saveOutbox],
  )

  const load = useCallback(async () => {
    lastLoad.current = Date.now()
    const pendingAtStart = { ...outbox.current }
    try {
      const [txRows, catRows] = await Promise.all([fetchAll("transactions", "date"), fetchAll("categories", "position")])
      let txs = txRows.map(rowToTx).filter((t): t is Tx => !!t)
      let cats = catRows.map(rowToCat).filter((c): c is Category => !!c)
      // o que ainda não subiu vale mais que o que veio do servidor
      for (const o of Object.values({ ...pendingAtStart, ...outbox.current })) {
        if (o.t === "transactions") {
          txs = txs.filter((t) => t.id !== o.id)
          const t = o.row && rowToTx(o.row)
          if (t) txs.push(t)
        } else {
          const i = cats.findIndex((c) => c.id === o.id)
          const c = o.row && rowToCat(o.row)
          if (c && i >= 0) cats[i] = c
          else if (c) cats.push(c)
          else if (i >= 0) cats.splice(i, 1)
        }
      }
      if (!cats.length) {
        cats = defaultCategories()
        queue(cats.map((c, i) => ({ t: "categories", id: c.id, row: catToRow(c, uid, i) })))
      }
      setData({ cats, txs })
      await flush()
    } catch {
      setStatus(navigator.onLine ? "error" : "offline")
    }
  }, [uid, flush, queue])

  useEffect(() => {
    load()
    const online = () => load()
    const visible = () => document.visibilityState === "visible" && Date.now() - lastLoad.current > 30_000 && load()
    // se algo ficou na fila (servidor fora do ar), tenta de novo a cada 30 s
    const retry = setInterval(() => Object.keys(outbox.current).length && flush(), 30_000)
    addEventListener("online", online)
    document.addEventListener("visibilitychange", visible)
    return () => {
      removeEventListener("online", online)
      document.removeEventListener("visibilitychange", visible)
      clearTimeout(timer.current)
      clearInterval(retry)
    }
  }, [load, flush])

  const saveTxs = useCallback(
    (ts: Tx[]) => {
      const valid = ts.map(normalizeTx).filter((t): t is Tx => !!t)
      if (!valid.length) return
      const byId = new Map(valid.map((t) => [t.id, t]))
      setData((d) => ({
        ...d,
        txs: [...d.txs.map((t) => byId.get(t.id) ?? t), ...valid.filter((t) => !d.txs.some((x) => x.id === t.id))],
      }))
      queue(valid.map((t) => ({ t: "transactions", id: t.id, row: txToRow(t, uid) })))
    },
    [uid, queue],
  )

  const deleteTxs = useCallback(
    (ids: string[]) => {
      const set = new Set(ids)
      setData((d) => ({ ...d, txs: d.txs.filter((t) => !set.has(t.id)) }))
      queue(ids.map((id) => ({ t: "transactions", id, row: null })))
    },
    [queue],
  )

  /** Salva categorias novas/alteradas, mantendo a ordem atual. */
  const saveCats = useCallback(
    (cs: Category[]) => {
      const valid = cs.map(normalizeCategory).filter((c): c is Category => !!c)
      const byId = new Map(valid.map((c) => [c.id, c]))
      const next = [...dataRef.current.cats.map((c) => byId.get(c.id) ?? c), ...valid.filter((c) => !dataRef.current.cats.some((x) => x.id === c.id))]
      setData((d) => ({ ...d, cats: next }))
      queue(next.flatMap((c, i): Op[] => (byId.has(c.id) ? [{ t: "categories", id: c.id, row: catToRow(c, uid, i) }] : [])))
    },
    [uid, queue],
  )

  const deleteCat = useCallback(
    (id: string) => {
      setData((d) => ({ ...d, cats: d.cats.filter((c) => c.id !== id) }))
      queue([{ t: "categories", id, row: null }])
    },
    [queue],
  )

  const pending = useCallback(() => Object.keys(outbox.current).length, [])

  return { cats: data.cats, txs: data.txs, status, saveTxs, deleteTxs, saveCats, deleteCat, pending }
}
