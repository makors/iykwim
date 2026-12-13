import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { ArrowLeft, ArrowRight, ArrowUpRight, Columns3, FileCode2, Rows2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { groupRuns, meanUsage, mediaType, money, source, stats, summary, type Run, type Trial } from "./results"

const runs = groupRuns(window.RESULTS ?? [])
const unique = (values: string[]) => [...new Set(values.filter(Boolean))]
const tasks = unique(runs.map(run => run.task))
const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" })
const trialElement = (i: number) => document.getElementById(`trial-${i}`)

function Filter({ label, values, value, onChange }: {
  label: string; values: string[]; value: string; onChange: (v: string) => void
}) {
  if (values.length < 2) return null
  return (
    <Select value={value || "*"} onValueChange={v => onChange(v === "*" ? "" : v)}>
      <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent position="popper" align="start" collisionPadding={10}>
        <SelectItem value="*">All {label}s</SelectItem>
        {values.map(v => <SelectItem key={v} value={v}>{v.replace("/", " / ")}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

function Spend({ trials }: { trials: Trial[] }) {
  const known = trials.filter(t => t.cost != null)
  if (!known.length) return null
  const total = known.reduce((sum, t) => sum + t.cost!, 0)
  return <span className="spend"><span>{known.length === trials.length ? "Total" : "Recorded"}</span> <b>{money(total)}</b></span>
}

function Media({ trial, large = false, lazy = false }: { trial: Trial; large?: boolean; lazy?: boolean }) {
  const src = source(trial.file)
  const name = `${trial.task}, ${trial.model}, trial ${trial.trial}`
  const loading = lazy ? "lazy" : "eager"
  switch (mediaType(trial.file)) {
    case "image":
      return <img src={src} alt={name} loading={loading} />
    case "page":
      return <iframe sandbox="allow-scripts" title={name} src={src} loading={loading} tabIndex={large ? 0 : -1} />
    default:
      return <span>Preview unavailable</span>
  }
}

function TrialList({ run, start, current }: { run: Run; start: number; current: number }) {
  const mean = stats(meanUsage(run.trials))
  const columns = (["time", "tokens", "cost"] as const).filter(key => mean[key])
  const grid = columns.length ? { gridTemplateColumns: `56px repeat(${columns.length}, 1fr)` } : undefined
  return (
    <div className={columns.length ? "trial-list" : "trial-list thumbnails"}>
      {columns.length > 0 && <div className="metrics" style={grid}>
        <span />{columns.map(key => <span key={key}>{key}</span>)}
      </div>}
      {run.trials.map((trial, i) => {
        const index = start + i
        const values = stats(trial)
        return (
          <button key={index} className="metrics" style={grid} aria-current={index === current}
            aria-label={`Go to trial ${trial.trial}: ${summary(trial)}`}
            onClick={() => {
              trialElement(index)?.scrollIntoView({
                block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
              })
            }}>
            {mediaType(trial.file) === "image"
              ? <img src={source(trial.file)} loading="lazy" alt="" />
              : <span className="page-icon"><FileCode2 size={16} aria-hidden="true" />{trial.trial}</span>}
            {columns.map(key => <span key={key}>{values[key]}</span>)}
          </button>
        )
      })}
      {columns.length > 0 && run.trials.length > 1 && (
        <div className="metrics average" style={grid} title="Mean of recorded values per trial">
          <span>Avg.</span>{columns.map(key => <span key={key}>{mean[key]}</span>)}
        </div>
      )}
    </div>
  )
}

function RunHeading({ run }: { run: Run }) {
  const prompt = run.task.split("/").map(encodeURIComponent).join("/")
  const mean = summary(meanUsage(run.trials))
  const stamp = new Date(`${run.date}T00:00:00`)
  return (
    <div className="heading">
      <a href={`../tasks/${prompt}/prompt.md`} target="_blank" rel="noopener" title="Open prompt">
        {run.task.replace("/", " / ")} <ArrowUpRight size={15} />
      </a>
      <h2>{run.model}</h2>
      {run.date && <time dateTime={run.date}>{Number.isNaN(+stamp) ? run.date : day.format(stamp)}</time>}
      {mean && run.trials.length > 1 && <span className="mean">Avg. {mean}</span>}
    </div>
  )
}

// Only the sections gaining or losing the active trial need to update on scroll.
const RunSection = memo(function RunSection({ run, start, current, compare, enlarge }: {
  run: Run; start: number; current: number; compare: boolean; enlarge: (i: number) => void
}) {
  return (
    <section>
      <div className="context">
        <RunHeading run={run} />
        {!compare && <TrialList run={run} start={start} current={current} />}
      </div>
      <div className="works">
        {run.trials.map((trial, i) => {
          const index = start + i
          const caption = summary(trial)
          return (
            <figure key={index}>
              <div className="media">
                <Media trial={trial} lazy={index >= 3} />
                <button className="art" id={`trial-${index}`} data-index={index}
                  aria-label={`Enlarge ${trial.model}, ${trial.task}, trial ${trial.trial}`}
                  onClick={() => enlarge(index)} />
              </div>
              {caption && <figcaption>{caption}</figcaption>}
            </figure>
          )
        })}
      </div>
    </section>
  )
})

function Preview({ trials, index, setIndex, close }: {
  trials: Trial[]; index: number; setIndex: (i: number) => void; close: () => void
}) {
  const [open, setOpen] = useState(true)
  const trial = trials[index]
  const previous = () => setIndex(Math.max(0, index - 1))
  const next = () => setIndex(Math.min(trials.length - 1, index + 1))
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="preview" showCloseButton={false} aria-describedby={undefined}
        onCloseAutoFocus={e => {
          e.preventDefault()
          trialElement(index)?.focus()
          close()
        }}
        onKeyDown={e => {
          if (e.key === "ArrowLeft") previous()
          if (e.key === "ArrowRight") next()
        }}>
        <div className="preview-bar">
          <DialogTitle aria-live="polite">
            {trial.model} / {trial.task} / Trial {trial.trial}
            <span>{[trial.date, summary(trial)].filter(Boolean).join(" · ")}</span>
          </DialogTitle>
          <Button size="icon" aria-label="Previous trial" disabled={!index} onClick={previous}><ArrowLeft /></Button>
          <Button size="icon" aria-label="Next trial" disabled={index === trials.length - 1} onClick={next}><ArrowRight /></Button>
          <DialogClose asChild><Button size="icon" aria-label="Close"><X /></Button></DialogClose>
        </div>
        <div className="stage" key={index}><Media large trial={trial} /></div>
      </DialogContent>
    </Dialog>
  )
}

function Dashboard() {
  const [task, setTask] = useState("")
  const [model, setModel] = useState("")
  const [date, setDate] = useState("")
  const [compare, setCompare] = useState(false)
  const [current, setCurrent] = useState(0)
  const [preview, setPreview] = useState<number | null>(null)
  const anchor = useRef<number | null>(null)

  const { models, dates, sections, trials } = useMemo(() => {
    const matching = runs.filter(r => !task || r.task === task)
    const byModel = matching.filter(r => !model || r.model === model)
    const trials: Trial[] = []
    const sections = byModel.filter(r => !date || r.date === date).map(run => {
      const start = trials.length
      trials.push(...run.trials)
      return { run, start }
    })
    return { models: unique(matching.map(r => r.model)), dates: unique(byModel.map(r => r.date)), sections, trials }
  }, [task, model, date])

  // Keep the other filters if the new selection still has matching trials.
  function select(nextTask: string, nextModel: string) {
    const matching = runs.filter(r => !nextTask || r.task === nextTask)
    if (!matching.some(r => r.model === nextModel)) nextModel = ""
    if (!matching.some(r => (!nextModel || r.model === nextModel) && r.date === date)) setDate("")
    setTask(nextTask)
    setModel(nextModel)
  }

  useLayoutEffect(() => {
    if (anchor.current != null) {
      const item = trialElement(anchor.current)
      const target = compare || !anchor.current ? item?.closest("section") : item
      target?.scrollIntoView({ block: "start" })
      anchor.current = null
    } else {
      window.scrollTo(0, 0)
      setCurrent(0)
    }
  }, [sections, compare])

  // Track the artwork at the reading line, not the top edge behind the sticky header.
  useEffect(() => {
    const header = document.querySelector("header")!
    let observer: IntersectionObserver
    function track() {
      observer?.disconnect()
      const top = header.offsetHeight
      document.documentElement.style.setProperty("--bar", `${top}px`)
      const line = Math.round((innerHeight + top) / 2)
      observer = new IntersectionObserver(entries => {
        const hit = entries.find(entry => entry.isIntersecting)
        if (hit) setCurrent(Number(hit.target.getAttribute("data-index")))
      }, { rootMargin: `-${line}px 0px -${innerHeight - line - 1}px` })
      document.querySelectorAll(".art").forEach(item => observer.observe(item))
    }
    const resize = new ResizeObserver(track)
    resize.observe(header)
    window.addEventListener("resize", track)
    return () => {
      observer?.disconnect()
      resize.disconnect()
      window.removeEventListener("resize", track)
    }
  }, [sections, compare])

  return (
    <>
      <header>
        <div className="bar">
          <h1><img src="logo.svg" alt="" />iykwim</h1>
          {[tasks, models, dates].some(options => options.length > 1) && (
            <nav aria-label="Filter runs">
              <Filter label="task" values={tasks} value={task} onChange={v => select(v, model)} />
              <Filter label="model" values={models} value={model} onChange={v => select(task, v)} />
              <Filter label="date" values={dates} value={date} onChange={setDate} />
            </nav>
          )}
          <Spend trials={trials} />
          {runs.length > 0 && (
            <div className="layouts" role="group" aria-label="Layout">
              {[false, true].map(grid => {
                const name = grid ? "Compare side by side" : "Scroll through trials"
                return <Button size="icon" key={name} title={name} aria-label={name} aria-pressed={grid === compare}
                  onClick={() => {
                    if (grid === compare) return
                    anchor.current = current
                    setCompare(grid)
                  }}>{grid ? <Columns3 /> : <Rows2 />}</Button>
              })}
            </div>
          )}
        </div>
      </header>
      <main className={compare ? "compare" : "feed"} key={JSON.stringify([task, model, date])}
        onKeyDown={e => {
          if (e.altKey || e.ctrlKey || e.metaKey) return
          const index = Number((e.target as HTMLElement).dataset.index)
          const step = compare ? 3 : 1
          const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -step, ArrowDown: step }[e.key]
          if (delta && trialElement(index + delta)) {
            e.preventDefault()
            trialElement(index + delta)?.focus()
          }
        }}>
        {!runs.length && <div className="empty"><img src="empty.svg" alt="" /><h2>No trials yet</h2><p>Tell an agent in this project: <code>run poster</code></p></div>}
        {sections.map(({ run, start }) => (
          <RunSection key={run.id} run={run} start={start} compare={compare} enlarge={setPreview}
            current={!compare && current >= start && current < start + run.trials.length ? current : -1} />
        ))}
      </main>
      {preview != null && <Preview trials={trials} index={preview} setIndex={setPreview} close={() => setPreview(null)} />}
    </>
  )
}

createRoot(document.getElementById("root")!).render(<Dashboard />)
