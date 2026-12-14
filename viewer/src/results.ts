export type Usage = { seconds?: number; tokens?: number; cost?: number }
export type Trial = Usage & {
  task: string
  model: string
  date: string
  trial: number
  file: string
  effort?: string
}

declare global {
  interface Window {
    RESULTS?: Trial[]
    MODELS?: Record<string, { name?: string; icon?: string }>
    TASKS?: Record<string, { prompt?: string; refs?: string[] }>
  }
}

export type Run = { task: string; model: string; trials: Trial[] }
export type Pivot = "task" | "model"
export type Sheet = { name: string; runs: Run[] }

// Dates in results.js are ISO calendar dates. Replace the whole run, never fill
// gaps in a newer run with trials from an older one.
function latestRuns(rows: Trial[]) {
  const runs = new Map<string, Run>()
  for (const row of rows) {
    const { task, model } = row
    const id = JSON.stringify([task, model])
    const run = runs.get(id)
    if (!run || row.date > run.trials[0].date) runs.set(id, { task, model, trials: [row] })
    else if (row.date === run.trials[0].date) run.trials.push(row)
  }
  for (const run of runs.values()) run.trials.sort((a, b) => a.trial - b.trial)
  return [...runs.values()]
}

// creative/poster/mta is the task mta, of the kind poster, in the category creative.
// An id with two parts has a category and no kind.
export function taskParts(id: string) {
  const parts = id.split("/")
  if (parts.length > 2) return { category: parts[0], kind: parts[1], name: parts.slice(2).join("/") }
  if (parts.length === 2) return { category: parts[0], kind: "", name: parts[1] }
  return { category: "", kind: "", name: id }
}

// A category is a plain word, so it can have a capital letter without a table of names.
export const categoryName = (category: string) => category ? category.replace(/[-_]/g, " ") : "other"

// The position at which each name first occurs.
function ranks(names: string[]) {
  const seen = new Map<string, number>()
  for (const name of names) if (!seen.has(name)) seen.set(name, seen.size)
  return seen
}

export function buildSheets(rows: Trial[]) {
  const runs = latestRuns(rows)
  // Categories, kinds and tasks keep the order in which they first occur in results.js.
  const seen = [...ranks(runs.map(run => run.task)).keys()]
  const kindOf = (task: string) => `${taskParts(task).category}/${taskParts(task).kind}`
  const categories = ranks(seen.map(task => taskParts(task).category))
  const kinds = ranks(seen.map(kindOf))
  const tasks = seen.slice().sort((a, b) =>
    categories.get(taskParts(a).category)! - categories.get(taskParts(b).category)! || kinds.get(kindOf(a))! - kinds.get(kindOf(b))!)
  // Models have the order of models.js. A model that is not there comes after, in the order of results.js.
  const listed = Object.keys(window.MODELS ?? {})
  const models = [...ranks([...listed, ...runs.map(run => run.model)]).keys()].filter(model => runs.some(run => run.model === model))

  const byModel = (a: Run, b: Run) => models.indexOf(a.model) - models.indexOf(b.model)
  const byTask = (a: Run, b: Run) => tasks.indexOf(a.task) - tasks.indexOf(b.task)
  return {
    task: tasks.map(name => ({ name, runs: runs.filter(run => run.task === name).sort(byModel) })),
    model: models.map(name => ({ name, runs: runs.filter(run => run.model === name).sort(byTask) })),
  }
}

export const modelName = (id: string) => window.MODELS?.[id]?.name || id
export const modelIcon = (id: string) => window.MODELS?.[id]?.icon || ""
export const promptText = (task: string) => (window.TASKS?.[task]?.prompt ?? "").trim()

// The effort is almost always the same for all trials of a run.
export function effortOf(trials: Trial[]) {
  return [...new Set(trials.map(trial => trial.effort).filter(Boolean))].join(", ")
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
    tokens != null && { label: "tokens", value: `${tokenCount(tokens)} tok` },
    cost != null && { label: "cost", value: money(cost) },
  ].filter(item => item !== false)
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
