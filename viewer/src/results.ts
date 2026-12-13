export type Usage = { seconds?: number; tokens?: number; cost?: number }
export type Trial = Usage & {
  task: string
  model: string
  date: string
  trial: number
  file: string
}

declare global {
  interface Window { RESULTS?: Trial[] }
}

// One run is all trials of one model on one prompt on one date.
export type Run = {
  id: string
  task: string
  model: string
  date: string
  trials: Trial[]
  mean: Usage
}

export type Pivot = "task" | "model"

// One sheet of the page: a task with its runs, or a model with its runs.
export type Sheet = {
  name: string
  runs: Run[]
  columns: number
}

const fields = ["seconds", "tokens", "cost"] as const

export function meanUsage(trials: Trial[]) {
  const mean: Usage = {}
  for (const field of fields) {
    const values = trials.map(t => t[field]).filter((n): n is number => Number.isFinite(n))
    if (values.length) mean[field] = values.reduce((a, b) => a + b, 0) / values.length
  }
  return mean
}

export function groupRuns(rows: Trial[]) {
  const runs = new Map<string, Run>()
  for (const row of rows) {
    const { task, model, date } = row
    const id = JSON.stringify([date, task, model])
    if (!runs.has(id)) runs.set(id, { id, task, model, date, trials: [], mean: {} })
    runs.get(id)!.trials.push(row)
  }
  for (const run of runs.values()) {
    run.trials.sort((a, b) => a.trial - b.trial)
    run.mean = meanUsage(run.trials)
  }
  return [...runs.values()]
}

export const taskGroup = (task: string) => task.split("/")[0]
export const taskPart = (task: string) => task.includes("/") ? task.slice(task.indexOf("/") + 1) : ""

// Position of the first and last line of each name in results.js.
function positions(runs: Run[], key: (run: Run) => string) {
  const seen = new Map<string, { first: number; last: number; date: string }>()
  runs.forEach((run, i) => {
    const name = key(run)
    const entry = seen.get(name) ?? { first: i, last: i, date: "" }
    entry.last = i
    if ((run.date || "") > entry.date) entry.date = run.date || ""
    seen.set(name, entry)
  })
  return seen
}

const newest = (a: string, b: string) => (b || "").localeCompare(a || "")

export function buildSheets(runs: Run[]) {
  const tasks = positions(runs, run => run.task)
  const groups = positions(runs, run => taskGroup(run.task))
  const models = positions(runs, run => run.model)

  // The task you ran last comes first. Subdivisions of one task stay together.
  const taskOrder = [...tasks.keys()].sort((a, b) => {
    const ga = groups.get(taskGroup(a))!, gb = groups.get(taskGroup(b))!
    if (ga !== gb) return newest(ga.date, gb.date) || gb.last - ga.last
    const ta = tasks.get(a)!, tb = tasks.get(b)!
    return newest(ta.date, tb.date) || tb.last - ta.last
  })
  // Models keep the order in which they first appear in results.js.
  const modelOrder = [...models.keys()]

  const sheet = (name: string, list: Run[]): Sheet => ({
    name, runs: list, columns: Math.max(3, ...list.map(run => run.trials.length)),
  })
  const byModel = (a: Run, b: Run) => modelOrder.indexOf(a.model) - modelOrder.indexOf(b.model)
  const byTask = (a: Run, b: Run) => taskOrder.indexOf(a.task) - taskOrder.indexOf(b.task)
  const byDate = (a: Run, b: Run) => newest(a.date, b.date)

  return {
    // A task shows its newest runs first, so you scroll back in time.
    task: taskOrder.map(task =>
      sheet(task, runs.filter(run => run.task === task).sort((a, b) => byDate(a, b) || byModel(a, b)))),
    // A model keeps the runs of one task together, the newest first.
    model: modelOrder.map(model =>
      sheet(model, runs.filter(run => run.model === model).sort((a, b) => byTask(a, b) || byDate(a, b)))),
  } satisfies Record<Pivot, Sheet[]>
}

export function duration(seconds: number) {
  const s = Math.round(seconds)
  if (s < 60) return `${s}s`
  const pad = (n: number) => String(n).padStart(2, "0")
  if (s < 3600) return `${Math.floor(s / 60)}m ${pad(s % 60)}s`
  return `${Math.floor(s / 3600)}h ${pad(Math.floor(s % 3600 / 60))}m`
}

export function tokenCount(tokens: number) {
  const n = Math.round(tokens)
  if (n < 1000) return String(n)
  if (n < 999_500) return `${Math.round(n / 1000)}k`
  return `${(n / 1_000_000).toFixed(2)}M`
}

export function money(amount: number) {
  return `$${amount.toFixed(2)}`
}

export function stats({ seconds, tokens, cost }: Usage) {
  return [
    seconds != null && { label: "time", value: duration(seconds) },
    tokens != null && { label: "tokens", value: tokenCount(tokens) },
    cost != null && { label: "cost", value: money(cost) },
  ].filter(item => item !== false)
}

const thisYear = new Date().getFullYear()
const short = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })
const long = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" })

export function day(date: string, full = false) {
  const stamp = new Date(`${date}T00:00:00`)
  if (Number.isNaN(+stamp)) return date
  return (full || stamp.getFullYear() !== thisYear ? long : short).format(stamp)
}

export function mediaType(file: string) {
  if (/^data:image\/|\.(svg|png|jpe?g|webp|avif|gif)([?#].*)?$/i.test(file)) return "image"
  if (/\.html?([?#].*)?$/i.test(file) && !/^[a-z][\w+.-]*:/i.test(file.trim())) return "page"
}

// Results use repository-root paths, while this page lives in viewer/.
export function source(file: string) {
  return /^([a-z][\w+.-]*:|\/)/i.test(file.trim()) ? file : `../${file}`
}

export function promptLink(task: string) {
  return `../tasks/${task.split("/").map(encodeURIComponent).join("/")}/prompt.md`
}
