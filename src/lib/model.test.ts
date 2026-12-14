import { expect, test } from "vitest"
import { makeSeries, mergeBackup, normalizeCategory, normalizeTx, parseBackup, parseMoney, sums } from "./model"

test("valores em reais viram centavos inteiros", () => {
  expect(parseMoney("1.234,56")).toBe(123456)
  expect(parseMoney("R$ 12")).toBe(1200)
  expect(parseMoney("0,1")).toBe(10)
  expect(parseMoney("19.90")).toBe(1990)
  expect(parseMoney("1.234")).toBe(123400)
  expect(parseMoney("abc")).toBeNaN()
  expect(parseMoney("-5")).toBeNaN()
  expect(parseMoney("")).toBeNaN()
})

test("parcelas somam exatamente o total; série mensal respeita meses curtos", () => {
  const base = { desc: "Notebook", amount: 229900, type: "d" as const, date: "2026-01-31", cat: null, paid: true }
  const p = makeSeries(base, "p", 6)
  expect(p.reduce((a, t) => a + t.amount, 0)).toBe(229900)
  expect(p.map((t) => t.date).slice(0, 3)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"])
  expect(p.map((t) => `${t.instN}/${t.instTotal}`)[5]).toBe("6/6")
  expect(p.filter((t) => t.paid)).toHaveLength(1)
  expect(new Set(p.map((t) => t.grp)).size).toBe(1)
  expect(makeSeries(base, "1", 99)).toHaveLength(1)
  expect(makeSeries(base, "m", 9999)).toHaveLength(120)
})

test("dado malformado não passa (cache, banco ou backup)", () => {
  expect(normalizeTx({ id: "<script>", desc: "x", amount: 100, date: "2026-01-01" })).toBeNull()
  expect(normalizeTx({ id: "a", desc: "x", amount: 1.5, date: "2026-01-01" })).toBeNull()
  expect(normalizeTx({ id: "a", desc: "x", amount: "100", date: "2026-01-01" })).toBeNull()
  expect(normalizeTx({ id: "a", desc: "x", amount: 100, date: "2026-02-31" })).toBeNull()
  expect(normalizeTx({ id: "a", desc: "x", amount: 100, date: "2026-02-01", instN: 3, instTotal: 2 })).toMatchObject({ instN: null, instTotal: null })
  expect(normalizeCategory({ id: "c", name: "X", color: "url(https://evil)", icon: "<svg>" })).toMatchObject({ color: "#64748b", icon: "other" })
})

test("backup antigo (reais em float, inst '2/6') é convertido", () => {
  const b = parseBackup({
    v: 2,
    cats: [{ id: "c1", name: "Mercado", type: "d", color: "#0e9f6e", budget: 900.5 }, "lixo"],
    tx: [
      { id: "t1", desc: "Feira", val: 186.4, cat: "c1", date: "2026-10-03", type: "d", paid: true },
      { id: "t2", desc: "Notebook", val: 383.17, cat: "sumiu", date: "2026-10-20", type: "d", grp: "g1", inst: "2/6" },
      { id: "t3", desc: "quebrado", val: "abc", date: "2026-10-20" },
    ],
  })
  expect(b.categories).toEqual([{ id: "c1", name: "Mercado", type: "d", color: "#0e9f6e", icon: "cart", budget: 90050 }])
  expect(b.transactions.map((t) => [t.id, t.amount, t.cat, t.instN])).toEqual([["t1", 18640, "c1", null], ["t2", 38317, null, 2]])
})

test("importar reaproveita categoria com mesmo nome e pula lançamentos já existentes", () => {
  const cur = [{ id: "nova", name: "mercado", type: "d" as const, color: "#000000", icon: "cart", budget: 0 }]
  const b = parseBackup({ cats: [{ id: "c1", name: "Mercado", type: "d" }], tx: [{ id: "t1", desc: "x", val: 1, cat: "c1", date: "2026-01-01" }, { id: "t2", desc: "y", val: 1, cat: "c1", date: "2026-01-01" }] })
  const m = mergeBackup(cur, b, new Set(["t2"]))
  expect(m.categories).toEqual([])
  expect(m.transactions.map((t) => [t.id, t.cat])).toEqual([["t1", "nova"]])
})

test("resumo do mês separa pago e a pagar", () => {
  const t = (id: string, amount: number, type: "d" | "r", paid: boolean, date = "2026-12-05") => normalizeTx({ id, desc: id, amount, type, paid, date })!
  const s = sums([t("a", 1000, "r", true), t("b", 300, "d", true), t("c", 200, "d", false), t("d", 999, "d", false, "2027-01-01")], "2026-12")
  expect(s).toMatchObject({ r: 1000, d: 500, dp: 300, ap: 200, saldo: 500 })
})
