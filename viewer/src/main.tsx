import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { ArrowLeft, ArrowRight, ArrowUpRight, ImageOff, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  buildSheets, day, groupRuns, mediaType, money, promptLink, source, stats, taskGroup, taskPart,
  type Pivot, type Run, type Sheet, type Trial, type Usage,
} from "./results"

const rows = window.RESULTS ?? []
const sheets = buildSheets(groupRuns(rows))
const other: Record<Pivot, Pivot> = { task: "model", model: "task" }

type Place = { sheet: number; run: number; trial: number }

const sheetElement = (i: number) => document.getElementById(`sheet-${i}`)
const frameElement = ({ sheet, run, trial }: Place) => document.getElementById(`frame-${sheet}-${run}-${trial}`)
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches

// The address keeps the place: #task/poster/mta or #model/opus-5.5.
function readAddress() {
  let hash = location.hash
  try { hash = decodeURIComponent(hash) } catch { /* Keep the raw text. */ }
  const [, pivot, name] = hash.match(/^#(task|model)\/(.+)$/) ?? []
  return { pivot: (pivot ?? "task") as Pivot, name: name ?? "" }
}

function writeAddress(pivot: Pivot, name: string) {
  try { history.replaceState(null, "", `#${pivot}/${name}`) } catch { /* Not allowed here. */ }
}

function TaskName({ task }: { task: string }) {
  const part = taskPart(task)
  return part ? <><span>{taskGroup(task)} / </span>{part}</> : <>{task}</>
}

function describe(trial: Trial) {
  return `${trial.model}, ${trial.task}, trial ${trial.trial}`
}

function Stats({ usage, mean = 0 }: { usage: Usage; mean?: number }) {
  const items = stats(usage)
  if (!items.length) return null
  return (
    <span className="stats" title={mean > 1 ? `Mean of ${mean} trials` : undefined}>
      {mean > 1 && <i>avg</i>}
      {items.map(item => <span key={item.label}>{item.value}{item.label === "tokens" && " tok"}</span>)}
    </span>
  )
}

function Blank({ file }: { file: string }) {
  return (
    <span className="blank">
      <ImageOff aria-hidden="true" />
      <span>{mediaType(file) ? "File not found" : "No preview"}</span>
    </span>
  )
}

function Picture({ trial, eager = false }: { trial: Trial; eager?: boolean }) {
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading")
  const [tall, setTall] = useState(false)
  const image = useRef<HTMLImageElement>(null)

  function settle(img: HTMLImageElement) {
    if (!img.naturalWidth) return setState("missing")
    setTall(img.naturalHeight / img.naturalWidth > 2)
    setState("ready")
  }
  // A cached image can finish before React attaches the handlers.
  useEffect(() => {
    if (image.current?.complete) settle(image.current)
  }, [])

  if (state === "missing") return <Blank file={trial.file} />
  return (
    <img ref={image} src={source(trial.file)} alt={describe(trial)} loading={eager ? "eager" : "lazy"} decoding="async"
      data-ready={state === "ready"} data-tall={tall}
      onLoad={e => settle(e.currentTarget)} onError={() => setState("missing")} />
  )
}

// A web page deliverable, drawn at desktop width and scaled down to the frame.
function PageThumb({ trial, eager = false }: { trial: Trial; eager?: boolean }) {
  const box = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const element = box.current!
    const fit = () => element.style.setProperty("--scale", String(element.clientWidth / 1280))
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    fit()
    return () => observer.disconnect()
  }, [])
  return (
    <span className="page" ref={box}>
      <iframe sandbox="allow-scripts" src={source(trial.file)} title={describe(trial)}
        loading={eager ? "eager" : "lazy"} tabIndex={-1} aria-hidden="true" />
    </span>
  )
}

function Media({ trial, eager }: { trial: Trial; eager?: boolean }) {
  const kind = mediaType(trial.file)
  return kind === "image" ? <Picture trial={trial} eager={eager} />
    : kind === "page" ? <PageThumb trial={trial} eager={eager} />
    : <Blank file={trial.file} />
}

function Frame({ trial, id, eager, onOpen }: { trial: Trial; id: string; eager: boolean; onOpen: () => void }) {
  return (
    <div className="frame">
      <Media trial={trial} eager={eager} />
      <button className="hit" id={id} aria-label={`Enlarge ${describe(trial)}`} onClick={onOpen} />
    </div>
  )
}

const SheetSection = memo(function SheetSection({ sheet, index, pivot, open, go }: {
  sheet: Sheet; index: number; pivot: Pivot
  open: (place: Place) => void; go: (pivot: Pivot, name: string) => void
}) {
  return (
    <section className="sheet" id={`sheet-${index}`} aria-labelledby={`sheet-name-${index}`}>
      <header className="sheet-head">
        <h2 id={`sheet-name-${index}`}>{pivot === "task" ? <TaskName task={sheet.name} /> : sheet.name}</h2>
        {pivot === "task" && (
          <a href={promptLink(sheet.name)} target="_blank" rel="noopener">
            Prompt <ArrowUpRight aria-hidden="true" />
          </a>
        )}
      </header>
      <div className="strips" data-single={sheet.runs.length === 1}>
        {sheet.runs.map((run, r) => {
          const name = pivot === "task" ? run.model : run.task
          // For a model, each task group starts a row. Pictures of one shape then stay side by side.
          const first = pivot === "model" && r > 0 && taskGroup(run.task) !== taskGroup(sheet.runs[r - 1].task)
          return (
            <article className="strip" key={run.id} data-first={first}>
              <header>
                <p>
                  <button className="name" title={`Show all runs of ${name}`} onClick={() => go(other[pivot], name)}>
                    {pivot === "task" ? name : <TaskName task={name} />}
                  </button>
                  {run.date && <time dateTime={run.date}>{day(run.date)}</time>}
                </p>
                <Stats usage={run.mean} mean={run.trials.length} />
              </header>
              <div className="frames" style={{ "--n": sheet.columns } as React.CSSProperties}>
                {run.trials.map((trial, t) => (
                  <Frame key={t} trial={trial} id={`frame-${index}-${r}-${t}`} eager={index === 0}
                    onOpen={() => open({ sheet: index, run: r, trial: t })} />
                ))}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
})

// The list of sheets in the header. A line marks the sheet that you look at.
function Index({ pivot, list, active, go }: {
  pivot: Pivot; list: Sheet[]; active: number; go: (pivot: Pivot, name: string) => void
}) {
  const nav = useRef<HTMLElement>(null)
  const [marker, setMarker] = useState<React.CSSProperties>()

  useLayoutEffect(() => {
    const scroller = nav.current!
    function place() {
      const button = scroller.querySelector<HTMLElement>("[aria-current=true]")
      if (!button) return setMarker(undefined)
      setMarker({ width: button.offsetWidth, translate: `${button.offsetLeft}px` })
      const left = button.offsetLeft - (scroller.clientWidth - button.offsetWidth) / 2
      if (scroller.scrollWidth > scroller.clientWidth) scroller.scrollTo({ left, behavior: calm() ? "instant" : "smooth" })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(scroller)
    document.fonts?.ready.then(place)
    return () => observer.disconnect()
  }, [pivot, active, list])

  const groups: { name: string; items: number[] }[] = []
  list.forEach((sheet, i) => {
    const name = pivot === "task" && taskPart(sheet.name) ? taskGroup(sheet.name) : ""
    const last = groups[groups.length - 1]
    if (last && last.name === name) last.items.push(i)
    else groups.push({ name, items: [i] })
  })

  return (
    <nav className="index" ref={nav} aria-label={pivot === "task" ? "Tasks" : "Models"}>
      <div className="track">
        {groups.map(group => (
          <div className="group" key={`${group.name}-${group.items[0]}`}>
            {group.name && <span>{group.name}</span>}
            {group.items.map(i => (
              <button key={i} aria-current={i === active} onClick={() => go(pivot, list[i].name)}>
                {group.name ? taskPart(list[i].name) : list[i].name}
              </button>
            ))}
          </div>
        ))}
        {marker && <i className="marker" style={marker} />}
      </div>
    </nav>
  )
}

// The picture stays in place while the next one loads, so two trials can be compared by eye.
function StageMedia({ trial }: { trial: Trial }) {
  const [ratio, setRatio] = useState<number>()
  const [failed, setFailed] = useState("")
  const kind = mediaType(trial.file)
  if (kind === "page") {
    return <iframe key={trial.file} sandbox="allow-scripts" src={source(trial.file)} title={describe(trial)} />
  }
  if (kind !== "image" || failed === trial.file) return <Blank file={trial.file} />
  return (
    <span className="piece" style={{ "--ratio": ratio } as React.CSSProperties}>
      <img src={source(trial.file)} alt={describe(trial)} onError={() => setFailed(trial.file)}
        onLoad={({ currentTarget: img }) => img.naturalHeight && setRatio(img.naturalWidth / img.naturalHeight)} />
    </span>
  )
}

function Viewer({ sheet, pivot, place, move, open, setOpen }: {
  sheet: Sheet; pivot: Pivot; place: Place
  move: (run: number, trial: number) => void; open: boolean; setOpen: (open: boolean) => void
}) {
  const run = sheet.runs[place.run]
  const trial = run.trials[place.trial]
  const map = useRef<HTMLElement>(null)

  const flat = sheet.runs.flatMap((r, i) => r.trials.map((_, t) => [i, t] as const))
  const at = flat.findIndex(([r, t]) => r === place.run && t === place.trial)
  const step = (by: number) => flat[at + by] && move(...flat[at + by])
  const jump = (by: number) => {
    const next = sheet.runs[place.run + by]
    if (next) move(place.run + by, Math.min(place.trial, next.trials.length - 1))
  }

  // The map follows the run on the stage. The dialog is not in the page at the first effect, so it also runs at open.
  // It returns nothing: scrollIntoView gives a promise in new browsers, and an effect must not return one.
  const follow = () => { map.current?.querySelector("[data-current=true]")?.scrollIntoView({ block: "nearest", inline: "center" }) }
  useEffect(follow, [place])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="viewer" showCloseButton={false} aria-describedby={undefined}
        onOpenAutoFocus={e => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
          follow()
        }}
        onCloseAutoFocus={e => {
          e.preventDefault()
          const frame = frameElement(place)
          frame?.focus({ preventScroll: true })
          frame?.scrollIntoView({ block: "nearest" })
        }}
        onKeyDown={e => {
          if (e.altKey || e.ctrlKey || e.metaKey) return
          const keys: Record<string, () => void> = {
            ArrowLeft: () => step(-1), ArrowRight: () => step(1), ArrowUp: () => jump(-1), ArrowDown: () => jump(1),
          }
          if (!keys[e.key]) return
          e.preventDefault()
          keys[e.key]()
        }}>
        <header className="viewer-bar">
          <DialogTitle className="viewer-title" aria-live="polite">
            <b>{run.model}</b>
            <span className="meta">
              <span><TaskName task={run.task} /></span>
              {run.date && <span>{day(run.date, true)}</span>}
              <span>Trial {trial.trial}</span>
            </span>
          </DialogTitle>
          <Stats usage={trial} />
          <div className="viewer-actions">
            <Button asChild size="icon">
              <a href={source(trial.file)} target="_blank" rel="noopener" aria-label="Open the file in a new tab" title="Open the file in a new tab">
                <ArrowUpRight />
              </a>
            </Button>
            <Button size="icon" aria-label="Previous trial" disabled={at <= 0} onClick={() => step(-1)}><ArrowLeft /></Button>
            <Button size="icon" aria-label="Next trial" disabled={at === flat.length - 1} onClick={() => step(1)}><ArrowRight /></Button>
            <DialogClose asChild><Button size="icon" aria-label="Close"><X /></Button></DialogClose>
          </div>
        </header>
        <div className="stage"><StageMedia trial={trial} /></div>
        <aside className="map" ref={map} aria-label={`All trials of ${sheet.name}`}>
          {sheet.runs.map((r, i) => (
            <div className="map-run" key={r.id} data-current={i === place.run}>
              <p>
                <b>{pivot === "task" ? r.model : <TaskName task={r.task} />}</b>
                {r.date && <time dateTime={r.date}>{day(r.date)}</time>}
              </p>
              <div className="frames" style={{ "--n": sheet.columns } as React.CSSProperties}>
                {r.trials.map((item, t) => {
                  const shown = i === place.run && t === place.trial
                  return (
                    <div className="thumb" key={t} data-shown={shown}>
                      <Media trial={item} />
                      <button className="hit" aria-current={shown} aria-label={`Show ${describe(item)}`} onClick={() => move(i, t)} />
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </aside>
      </DialogContent>
    </Dialog>
  )
}

function Totals() {
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`
  const priced = rows.filter(row => row.cost != null)
  const spent = priced.reduce((sum, row) => sum + row.cost!, 0)
  return (
    <footer>
      <span>{count(rows.length, "trial")}, {count(sheets.model.length, "model")}, {count(sheets.task.length, "task")}</span>
      {priced.length > 0 && <span>{money(spent)} {priced.length === rows.length ? "spent" : "recorded"}</span>}
    </footer>
  )
}

function App() {
  const [pivot, setPivot] = useState(() => readAddress().pivot)
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState<Place | null>(null)
  const [viewing, setViewing] = useState(false)
  const target = useRef<string | null>(readAddress().name)
  const header = useRef<HTMLElement>(null)
  const list = sheets[pivot]

  const go = useCallback((next: Pivot, name: string) => {
    const index = sheets[next].findIndex(sheet => sheet.name === name)
    writeAddress(next, name)
    const behavior = calm() ? "instant" : "smooth"
    setPivot(current => {
      if (current !== next) target.current = name
      else if (index > 0) sheetElement(index)?.scrollIntoView({ block: "start", behavior })
      else window.scrollTo({ top: 0, behavior })
      return next
    })
  }, [])

  const open = useCallback((next: Place) => {
    setPlace(next)
    setViewing(true)
  }, [])

  // Sheets stop below the header, which is taller on a phone.
  useLayoutEffect(() => {
    const bar = header.current!
    const measure = () => document.documentElement.style.setProperty("--bar", `${bar.offsetHeight}px`)
    const size = new ResizeObserver(measure)
    size.observe(bar)
    measure()
    return () => size.disconnect()
  }, [])

  // A new pivot starts at its top, or at the sheet that a link names.
  useLayoutEffect(() => {
    const index = list.findIndex(sheet => sheet.name === target.current)
    target.current = null
    if (index > 0) sheetElement(index)?.scrollIntoView({ block: "start", behavior: "instant" })
    else window.scrollTo({ top: 0, behavior: "instant" })
    setActive(Math.max(index, 0))
  }, [pivot])

  // The active sheet is the last one that starts above a line under the header.
  useEffect(() => {
    let frame = 0
    function update() {
      frame = 0
      const line = header.current!.offsetHeight + innerHeight * .22
      let current = 0
      list.forEach((_, i) => {
        const element = sheetElement(i)
        if (element && element.getBoundingClientRect().top <= line) current = i
      })
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) current = list.length - 1
      setActive(current)
    }
    const queue = () => { frame ||= requestAnimationFrame(update) }
    addEventListener("scroll", queue, { passive: true })
    addEventListener("resize", queue)
    return () => {
      removeEventListener("scroll", queue)
      removeEventListener("resize", queue)
      cancelAnimationFrame(frame)
    }
  }, [list])

  useEffect(() => {
    if (list[active] && (scrollY > 0 || location.hash)) writeAddress(pivot, list[active].name)
  }, [pivot, active, list])

  return (
    <>
      <header className="top" ref={header}>
        <div className="top-row">
          <h1><img src="logo.svg" alt="" />iykwim</h1>
          {rows.length > 0 && <>
            {list.length > 1 && <Index pivot={pivot} list={list} active={active} go={go} />}
            <ToggleGroup type="single" value={pivot} aria-label="Group the results"
              onValueChange={value => value && setPivot(value as Pivot)}>
              <ToggleGroupItem value="task">Tasks</ToggleGroupItem>
              <ToggleGroupItem value="model">Models</ToggleGroupItem>
            </ToggleGroup>
          </>}
        </div>
      </header>
      {rows.length ? (
        <>
          <main key={pivot}>
            {list.map((sheet, i) => <SheetSection key={sheet.name} sheet={sheet} index={i} pivot={pivot} open={open} go={go} />)}
          </main>
          <Totals />
        </>
      ) : (
        <main className="empty">
          <img src="empty.svg" alt="" />
          <h2>No trials yet</h2>
          <p>Tell an agent in this project: <code>run poster</code></p>
        </main>
      )}
      {place && list[place.sheet] && (
        <Viewer sheet={list[place.sheet]} pivot={pivot} place={place} open={viewing} setOpen={setViewing}
          move={(run, trial) => setPlace({ sheet: place.sheet, run, trial })} />
      )}
    </>
  )
}

createRoot(document.getElementById("root")!).render(<App />)
