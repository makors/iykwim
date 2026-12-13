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

export type Run = {
  id: string
  task: string
  model: string
  date: string
  trials: Trial[]
}

export function groupRuns(rows: Trial[]) {
  const runs = new Map<string, Run>()
  for (const row of rows) {
    const { task, model, date } = row
    const id = JSON.stringify([date, task, model])
    if (!runs.has(id)) runs.set(id, { id, task, model, date, trials: [] })
    runs.get(id)!.trials.push(row)
  }
  for (const run of runs.values()) run.trials.sort((a, b) => a.trial - b.trial)
  // Later entries come first when several runs share a date.
  return [...runs.values()].reverse().sort((a, b) => (b.date || "").localeCompare(a.date || ""))
}

export function meanUsage(trials: Trial[]) {
  const mean: Usage = {}
  for (const field of ["seconds", "tokens", "cost"] as const) {
    const values = trials.map(t => t[field]).filter((n): n is number => Number.isFinite(n))
    if (values.length) mean[field] = values.reduce((a, b) => a + b, 0) / values.length
  }
  return mean
}

export function money(amount: number) {
  return `$${amount.toFixed(2)}`
}

export function stats({ seconds, tokens, cost }: Usage) {
  return {
    time: seconds != null ? `${Math.round(seconds)}s` : "",
    tokens: tokens != null ? Math.round(tokens).toLocaleString("en-US") : "",
    cost: cost != null ? money(cost) : "",
  }
}

export function summary(usage: Usage) {
  const s = stats(usage)
  return [s.time, s.tokens && `${s.tokens} tokens`, s.cost].filter(Boolean).join(" · ")
}

export function mediaType(file: string) {
  if (/^data:image\/|\.(svg|png|jpe?g|webp|avif|gif)([?#].*)?$/i.test(file)) return "image"
  if (/\.html?([?#].*)?$/i.test(file) && !/^[a-z][\w+.-]*:/i.test(file.trim())) return "page"
}

// Results use repository-root paths, while this page lives in viewer/.
export function source(file: string) {
  return /^([a-z][\w+.-]*:|\/)/i.test(file.trim()) ? file : `../${file}`
}
