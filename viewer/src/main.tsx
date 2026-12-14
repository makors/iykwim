import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, ImageOff, X, ZoomIn, ZoomOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  buildSheets, categoryName, day, effortOf, groupRuns, mediaType, modelIcon, modelName, promptLink, promptText,
  source, stats, taskParts, type Pivot, type Run, type Sheet, type Trial, type Usage,
} from "./results"

const rows = window.RESULTS ?? []
const book = buildSheets(groupRuns(rows))

// One picture: a trial, or a reference image that came with a prompt.
type Item = { file: string; name: string; trial?: Trial }
// The pictures of one run, or the reference images of one task. The enlarged viewer steps through groups.
type Group = { key: string; run?: Run; items: Item[] }
type Place = { sheet: number; group: number; item: number }
type Go = (pivot: Pivot, name: string, part?: string) => void

const describe = (trial: Trial) => `${modelName(trial.model)}, ${trial.task}, trial ${trial.trial}`
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches
const glide = (): ScrollBehavior => calm() ? "instant" : "smooth"
const frameElement = ({ sheet, group, item }: Place) => document.getElementById(`frame-${sheet}-${group}-${item}`)

const groupCache = new WeakMap<Sheet, Group[]>()
function groupsOf(sheet: Sheet) {
  let groups = groupCache.get(sheet)
  if (!groups) {
    groups = sheet.runs.map(run => ({
      key: run.id, run, items: run.trials.map(trial => ({ file: trial.file, name: describe(trial), trial })),
    }))
    if (sheet.refs.length) {
      groups.unshift({ key: "refs", items: sheet.refs.map(file => ({ file, name: file.split("/").pop() ?? file })) })
    }
    groupCache.set(sheet, groups)
  }
  return groups
}

// The header index has two levels. Task view: categories, then tasks. Model view: models, then categories.
// A stop is one place that the second level can go to.
type Stop = { id: string; top: number; name: string }
const nav: Record<Pivot, { tops: string[]; stops: Stop[] }> = {
  task: {
    tops: book.chapters.map(chapter => chapter.name),
    stops: book.chapters.flatMap((chapter, top) =>
      book.task.slice(chapter.first, chapter.first + chapter.count).map((sheet, i) => ({
        id: i ? `sheet-${chapter.first + i}` : `chapter-${top}`, top, name: sheet.name,
      }))),
  },
  model: {
    tops: book.model.map(sheet => sheet.name),
    stops: book.model.flatMap((sheet, top) =>
      sheet.chapters.map((chapter, i) => ({ id: i ? `chapter-${top}-${i}` : `sheet-${top}`, top, name: chapter.name }))),
  },
}

function stopOf(pivot: Pivot, name: string) {
  const { tops, stops } = nav[pivot]
  return stops.findIndex(stop => (pivot === "task" ? stop.name : tops[stop.top]) === name)
}

// A picture above a place can load after the page went there, and it changes the height of the page.
// The page keeps its place for some seconds, or until you scroll, touch or press a key.
let release = () => {}
function hold(place: (behavior: ScrollBehavior) => void, smooth: boolean) {
  release()
  const main = document.querySelector("main")
  if (!main) return
  // A smooth scroll must come to its end before the page corrects its place.
  let ready = !smooth
  const settle = () => {
    ready = true
    place("instant")
  }
  const size = new ResizeObserver(() => { if (ready) place("instant") })
  const inputs = ["wheel", "touchstart", "pointerdown", "keydown"]
  const stop = () => {
    size.disconnect()
    clearTimeout(limit)
    clearTimeout(end)
    removeEventListener("scrollend", settle)
    inputs.forEach(name => removeEventListener(name, stop, true))
  }
  const limit = setTimeout(stop, 5000)
  const end = smooth ? setTimeout(settle, 1500) : undefined
  if (smooth) addEventListener("scrollend", settle, { once: true })
  inputs.forEach(name => addEventListener(name, stop, { capture: true, passive: true }))
  size.observe(main)
  release = stop
}

// In the model view, `part` is a task: the page goes to the runs of that task.
function jump(pivot: Pivot, index: number, part: string, behavior: ScrollBehavior) {
  const stop = nav[pivot].stops[index]
  const parts = pivot === "model" && part ? book.model[stop.top].parts : []
  const at = parts.findIndex(item => item.name === part)
  function target() {
    const element = document.getElementById(at < 0 ? stop.id : `part-${stop.top}-${at}`)
    if (!element) return scrollY
    if (index === 0 && at < 0) return 0
    const bar = document.querySelector<HTMLElement>(".top")?.offsetHeight ?? 0
    // A part has a name that stays below the header. Other stops keep some air above them.
    return Math.round(element.getBoundingClientRect().top + scrollY - bar - (at < 0 ? 28 : 0))
  }
  const place = (how: ScrollBehavior) => {
    const top = target()
    if (Math.abs(top - scrollY) >= 1) window.scrollTo({ top, behavior: how })
  }
  // A place that is far away comes at once. A smooth scroll to it would load all the pictures on the way.
  const smooth = behavior === "smooth" && Math.abs(target() - scrollY) <= 2.5 * innerHeight
  place(smooth ? "smooth" : "instant")
  hold(place, smooth)
}

// The address keeps the place: #task/creative/poster/mta or #model/opus-5.5.
function readAddress() {
  let hash = location.hash
  try { hash = decodeURIComponent(hash) } catch { /* Keep the raw text. */ }
  const [, pivot, name] = hash.match(/^#(task|model)\/(.+)$/) ?? []
  return { pivot: (pivot ?? "task") as Pivot, name: name ?? "" }
}

function writeAddress(pivot: Pivot, name: string) {
  try { history.replaceState(null, "", `#${pivot}/${name}`) } catch { /* Not allowed here. */ }
}

function ModelName({ id }: { id: string }) {
  const icon = modelIcon(id)
  return (
    <span className="model">
      {icon && <img src={icon} alt="" onError={event => { event.currentTarget.hidden = true }} />}
      {modelName(id)}
    </span>
  )
}

function TaskName({ task, full = false }: { task: string; full?: boolean }) {
  const { category, kind, name } = taskParts(task)
  const lead = [full && category, kind].filter(Boolean).join(" / ")
  return lead ? <><span className="lead">{lead} / </span>{name}</> : <>{name}</>
}

function Stats({ usage }: { usage: Usage }) {
  const items = stats(usage)
  if (!items.length) return null
  return <span className="stats">{items.map(item => <span key={item.label}>{item.value}</span>)}</span>
}

function Blank({ file }: { file: string }) {
  return (
    <span className="blank">
      <ImageOff aria-hidden="true" />
      <span>{mediaType(file) ? "File not found" : "No preview"}</span>
    </span>
  )
}

function Picture({ item, eager = false }: { item: Item; eager?: boolean }) {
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

  if (state === "missing") return <Blank file={item.file} />
  return (
    <img ref={image} src={source(item.file)} alt={item.name} loading={eager ? "eager" : "lazy"} decoding="async"
      data-ready={state === "ready"} data-tall={tall}
      onLoad={event => settle(event.currentTarget)} onError={() => setState("missing")} />
  )
}

// A web page deliverable, drawn at desktop width and scaled down to the frame.
function PageThumb({ item, eager = false }: { item: Item; eager?: boolean }) {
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
      <iframe sandbox="allow-scripts" src={source(item.file)} title={item.name}
        loading={eager ? "eager" : "lazy"} tabIndex={-1} aria-hidden="true" />
    </span>
  )
}

function Media({ item, eager }: { item: Item; eager?: boolean }) {
  const kind = mediaType(item.file)
  return kind === "image" ? <Picture item={item} eager={eager} />
    : kind === "page" ? <PageThumb item={item} eager={eager} />
    : <Blank file={item.file} />
}

// The small picture that selects a trial when the strip scrolls sideways.
function Thumb({ trial }: { trial: Trial }) {
  const [failed, setFailed] = useState(false)
  if (mediaType(trial.file) !== "image" || failed) return <>{trial.trial}</>
  return <img src={source(trial.file)} alt="" loading="lazy" onError={() => setFailed(true)} />
}

// One run: its trials side by side, each with its own time, tokens and cost.
const Strip = memo(function Strip({ run, at, group, pivot, columns, eager, open, go }: {
  run: Run; at: number; group: number; pivot: Pivot; columns: number; eager: boolean
  open: (place: Place) => void; go: Go
}) {
  const scroller = useRef<HTMLDivElement>(null)
  // The trials in view. A narrow screen shows one or two, and the strip scrolls sideways.
  const [view, setView] = useState({ first: 0, count: run.trials.length })
  const items = groupsOf(book[pivot][at])[group].items
  const effort = effortOf(run.trials)

  useEffect(() => {
    const element = scroller.current!
    let frame = 0
    function read() {
      frame = 0
      const tile = element.firstElementChild as HTMLElement | null
      if (!tile) return
      const step = tile.offsetWidth + (parseFloat(getComputedStyle(element).columnGap) || 0)
      const scrolls = element.scrollWidth > element.clientWidth + 1
      const count = scrolls ? Math.max(1, Math.round(element.clientWidth / step)) : run.trials.length
      const first = Math.round(element.scrollLeft / step)
      setView(old => old.first === first && old.count === count ? old : { first, count })
    }
    const queue = () => { frame ||= requestAnimationFrame(read) }
    const size = new ResizeObserver(queue)
    size.observe(element)
    element.addEventListener("scroll", queue, { passive: true })
    return () => {
      size.disconnect()
      element.removeEventListener("scroll", queue)
      cancelAnimationFrame(frame)
    }
  }, [run])

  function show(trial: number) {
    const element = scroller.current!
    element.scrollTo({ left: (element.children[trial] as HTMLElement).offsetLeft, behavior: glide() })
  }

  return (
    <article className="strip">
      <header>
        <p className="who">
          {pivot === "task" ? (
            <button className="name" title={`Show all runs of ${modelName(run.model)}`}
              onClick={() => go("model", run.model, run.task)}>
              <ModelName id={run.model} />
            </button>
          ) : <time dateTime={run.date}>{day(run.date)}</time>}
          {effort && <span className="effort" title="Reasoning effort">{effort}</span>}
        </p>
        {view.count < run.trials.length && (
          <div className="thumbs" role="group" aria-label="Trials">
            {run.trials.map((trial, t) => (
              <button key={t} aria-current={t >= view.first && t < view.first + view.count}
                aria-label={`Show trial ${trial.trial}`} onClick={() => show(t)}>
                <Thumb trial={trial} />
              </button>
            ))}
          </div>
        )}
      </header>
      <div className="frames" ref={scroller} data-tiles style={{ "--n": columns } as React.CSSProperties}>
        {items.map((item, t) => (
          <figure className="frame" key={t}>
            <div className="shot">
              <Media item={item} eager={eager} />
              <button className="hit" id={`frame-${at}-${group}-${t}`} aria-label={`Enlarge ${item.name}`}
                onClick={() => open({ sheet: at, group, item: t })} />
            </div>
            <figcaption>
              <span>Trial {item.trial!.trial}</span>
              <Stats usage={item.trial!} />
            </figcaption>
          </figure>
        ))}
      </div>
    </article>
  )
})

// The runs of one date in a task sheet, or the runs of one task in a model sheet.
function Parts({ sheet, at, pivot, from = 0, to = sheet.parts.length, open, go }: {
  sheet: Sheet; at: number; pivot: Pivot; from?: number; to?: number; open: (place: Place) => void; go: Go
}) {
  const first = sheet.refs.length ? 1 : 0
  return sheet.parts.slice(from, to).map((part, i) => (
    <section className="part" id={`part-${at}-${from + i}`} key={part.name}>
      <h4 className="part-name">
        {pivot === "task" ? <time dateTime={part.name}>{day(part.name)}</time> : (
          <button className="name" title={`Show all models on ${part.name}`} onClick={() => go("task", part.name)}>
            <TaskName task={part.name} />
          </button>
        )}
      </h4>
      {part.runs.map(run => {
        const r = sheet.runs.indexOf(run)
        return <Strip key={run.id} run={run} at={at} group={first + r} pivot={pivot} columns={sheet.columns}
          eager={at === 0 && r < 2} open={open} go={go} />
      })}
    </section>
  ))
}

// The prompt of a task, word for word, and its reference images.
function Brief({ sheet, at, open }: { sheet: Sheet; at: number; open: (place: Place) => void }) {
  const task = sheet.name
  const [text, setText] = useState(() => promptText(task))
  const [whole, setWhole] = useState(false)
  const [long, setLong] = useState(false)
  const body = useRef<HTMLParagraphElement>(null)

  // On a web server the page reads prompt.md itself, so the text is always the one that the models got.
  // A page that you open from a file cannot do this. It shows the copy in tasks.js.
  useEffect(() => {
    if (!/^https?:$/.test(location.protocol)) return
    let live = true
    fetch(promptLink(task))
      .then(response => response.ok && !/html/i.test(response.headers.get("content-type") ?? "") ? response.text() : "")
      .then(file => { if (live && file.trim()) setText(file.trim()) })
      .catch(() => { /* Keep the copy. */ })
    return () => { live = false }
  }, [task])

  useLayoutEffect(() => {
    const element = body.current
    if (!element || whole) return
    const check = () => setLong(element.scrollHeight > element.clientHeight + 1)
    const size = new ResizeObserver(check)
    size.observe(element)
    check()
    return () => size.disconnect()
  }, [text, whole])

  if (!text && !sheet.refs.length) {
    return (
      <a className="raw" href={promptLink(task)} target="_blank" rel="noopener">
        Prompt <ArrowUpRight aria-hidden="true" />
      </a>
    )
  }
  return (
    <div className="brief">
      {text && (
        <div className="prompt">
          <h4>Prompt</h4>
          {/* Closed, it leaves out the empty lines. Open, it is the file as written. */}
          <p ref={body} id={`prompt-${at}`} data-whole={whole}>{whole ? text : text.replace(/\n\s*\n/g, "\n")}</p>
          {(long || whole) && (
            <button aria-expanded={whole} aria-controls={`prompt-${at}`} onClick={() => setWhole(!whole)}>
              {whole ? "Show less" : "Show all"}
            </button>
          )}
        </div>
      )}
      {sheet.refs.length > 0 && (
        <div className="refs">
          <h4>{sheet.refs.length === 1 ? "Reference" : "References"}</h4>
          <div data-tiles>
            {groupsOf(sheet)[0].items.map((item, i) => (
              <span className="shot" key={item.file}>
                <Picture item={{ ...item, name: `Reference ${item.name}` }} />
                <button className="hit" id={`frame-${at}-0-${i}`} aria-label={`Enlarge the reference ${item.name}`}
                  onClick={() => open({ sheet: at, group: 0, item: i })} />
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

const TaskSheet = memo(function TaskSheet({ at, open, go }: { at: number; open: (place: Place) => void; go: Go }) {
  const sheet = book.task[at]
  return (
    <section className="sheet" id={`sheet-${at}`} aria-labelledby={`sheet-name-${at}`}>
      <header className="sheet-head">
        <h3 className="title two" id={`sheet-name-${at}`}><TaskName task={sheet.name} /></h3>
        <Brief sheet={sheet} at={at} open={open} />
      </header>
      <Parts sheet={sheet} at={at} pivot="task" open={open} go={go} />
    </section>
  )
})

const ModelSheet = memo(function ModelSheet({ at, open, go }: { at: number; open: (place: Place) => void; go: Go }) {
  const sheet = book.model[at]
  return (
    <section className="sheet" id={`sheet-${at}`} aria-labelledby={`sheet-name-${at}`}>
      <h2 className="title one" id={`sheet-name-${at}`}><ModelName id={sheet.name} /></h2>
      {sheet.chapters.map((chapter, i) => (
        <section className="chapter" id={i ? `chapter-${at}-${i}` : undefined} key={chapter.name}>
          <h3 className="title two category">{categoryName(chapter.name)}</h3>
          <Parts sheet={sheet} at={at} pivot="model" from={chapter.first} to={chapter.first + chapter.count} open={open} go={go} />
        </section>
      ))}
    </section>
  )
})

type Entry = { key: string; label: React.ReactNode; group?: string; stop: number }

// One level of the header index. It is a row of names. When the row does not fit, it is a menu.
function Level({ name, order, entries, current, menu, pick }: {
  name: string; order: "one" | "two"; entries: Entry[]; current: number; menu: boolean; pick: (stop: number) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  const [fits, setFits] = useState(true)
  const [marker, setMarker] = useState<React.CSSProperties>()
  const keys = entries.map(entry => entry.key).join("|")

  useLayoutEffect(() => {
    const element = list.current!
    function place() {
      setFits(element.scrollWidth <= element.clientWidth + 1)
      const button = element.querySelector<HTMLElement>("[aria-current=true]")
      setMarker(button ? { width: button.offsetWidth, translate: `${button.offsetLeft}px` } : undefined)
    }
    place()
    const size = new ResizeObserver(place)
    size.observe(element)
    document.fonts?.ready.then(place)
    return () => size.disconnect()
  }, [keys, current])

  const folded = menu || !fits
  const heads = entries.map((entry, i) => entry.group && entry.group !== entries[i - 1]?.group ? entry.group : "")
  return (
    <div className={`level ${order}`} data-folded={folded}>
      {/* The row stays in the page when it is folded: its width tells if it fits again. */}
      <div className="list" ref={list} aria-hidden={folded || undefined} inert={folded || undefined}>
        {entries.map((entry, i) => (
          <Fragment key={entry.key}>
            {heads[i] && <span className="kind">{heads[i]}</span>}
            <button aria-current={i === current} onClick={() => pick(entry.stop)}>{entry.label}</button>
          </Fragment>
        ))}
        {marker && <i className="marker" style={marker} />}
      </div>
      {folded && (entries.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger className="jump" aria-label={`${name}: choose`}>
            <span>{entries[current]?.group && <i>{entries[current].group} / </i>}{entries[current]?.label}</span>
            <ChevronDown aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="jump-menu" align="start" sideOffset={6} collisionPadding={10}>
            {entries.map((entry, i) => (
              <Fragment key={entry.key}>
                {heads[i] && <DropdownMenuLabel>{heads[i]}</DropdownMenuLabel>}
                <DropdownMenuItem data-current={i === current} onSelect={() => pick(entry.stop)}>{entry.label}</DropdownMenuItem>
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : <span className="jump">{entries[0]?.label}</span>)}
    </div>
  )
}

function Index({ pivot, active, narrow, pick }: { pivot: Pivot; active: number; narrow: boolean; pick: (stop: number) => void }) {
  const { tops, stops } = nav[pivot]
  const top = stops[active]?.top ?? 0
  const category = (name: string) => <span className="category">{categoryName(name)}</span>
  const one: Entry[] = tops.map((name, i) => ({
    key: name, stop: stops.findIndex(stop => stop.top === i),
    label: pivot === "task" ? category(name) : <ModelName id={name} />,
  }))
  const two: Entry[] = stops.flatMap((stop, i) => stop.top !== top ? [] : [{
    key: stop.id, stop: i,
    label: pivot === "task" ? taskParts(stop.name).name : category(stop.name),
    group: pivot === "task" ? taskParts(stop.name).kind : undefined,
  }])
  // The second row stays when the active entry has one stop only, so the header keeps its height.
  const deep = stops.length > tops.length
  return (
    <nav className="index" aria-label={pivot === "task" ? "Categories and tasks" : "Models and categories"}>
      <Level name={pivot === "task" ? "Category" : "Model"} order="one" entries={one} current={top} menu={narrow} pick={pick} />
      {deep && <Level name={pivot === "task" ? "Task" : "Category"} order="two" entries={two}
        current={two.findIndex(entry => entry.stop === active)} menu={narrow} pick={pick} />}
    </nav>
  )
}

// One picture at full size. A click makes it larger at that point, and you drag to move it.
// The picture stays in place while the next one loads, so two trials can be compared by eye.
function Stage({ item, zoom, setZoom }: { item: Item; zoom: boolean; setZoom: (zoom: boolean) => void }) {
  const stage = useRef<HTMLDivElement>(null)
  const [natural, setNatural] = useState<{ w: number; h: number }>()
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [failed, setFailed] = useState("")
  const point = useRef([.5, .5])
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const kind = mediaType(item.file)
  const image = kind === "image" && failed !== item.file

  useLayoutEffect(() => {
    const element = stage.current!
    const measure = () => setBox({ w: element.offsetWidth, h: element.offsetHeight })
    const size = new ResizeObserver(measure)
    size.observe(element)
    measure()
    return () => size.disconnect()
  }, [])

  const ratio = natural && natural.w / natural.h
  const fit = ratio ? Math.min(box.w, box.h * ratio) : 0
  // Larger means at least two times, and as far as the real size of the file, to four times.
  const scale = natural && fit ? Math.min(4, Math.max(2, natural.w / fit)) : 2

  useLayoutEffect(() => {
    const element = stage.current!
    if (!zoom) return void (point.current = [.5, .5])
    const [x, y] = point.current
    element.scrollTo({
      left: x * element.scrollWidth - element.clientWidth / 2, top: y * element.scrollHeight - element.clientHeight / 2,
      behavior: "instant",
    })
  }, [zoom])

  function click(event: React.MouseEvent<HTMLDivElement>) {
    const moved = drag.current?.moved
    drag.current = null
    const piece = event.currentTarget.firstElementChild
    if (moved || !piece) return
    const edge = piece.getBoundingClientRect()
    const x = (event.clientX - edge.left) / edge.width, y = (event.clientY - edge.top) / edge.height
    if (!zoom && (x < 0 || x > 1 || y < 0 || y > 1)) return
    point.current = [x, y]
    setZoom(!zoom)
  }

  return (
    <div className="stage" ref={stage} data-zoom={zoom && image} onClick={image ? click : undefined}
      onPointerDown={event => {
        if (!zoom || !image || event.pointerType !== "mouse" || event.button !== 0) return
        const element = event.currentTarget
        drag.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop, moved: false }
        element.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        const start = drag.current
        if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return
        const x = event.clientX - start.x, y = event.clientY - start.y
        if (!start.moved && Math.hypot(x, y) < 4) return
        start.moved = true
        event.currentTarget.scrollTo({ left: start.left - x, top: start.top - y, behavior: "instant" })
      }}>
      {kind === "page" ? <iframe key={item.file} sandbox="allow-scripts" src={source(item.file)} title={item.name} />
        : !image ? <Blank file={item.file} />
        : (
          <span className="piece" style={{ "--ratio": ratio, width: zoom && fit ? fit * scale : undefined } as React.CSSProperties}>
            <img src={source(item.file)} alt={item.name} draggable={false} onError={() => setFailed(item.file)}
              onLoad={({ currentTarget: img }) => { if (img.naturalHeight) setNatural({ w: img.naturalWidth, h: img.naturalHeight }) }} />
          </span>
        )}
    </div>
  )
}

function Viewer({ sheet, pivot, place, move, open, setOpen }: {
  sheet: Sheet; pivot: Pivot; place: Place
  move: (group: number, item: number) => void; open: boolean; setOpen: (open: boolean) => void
}) {
  const groups = groupsOf(sheet)
  const group = groups[place.group]
  const item = group.items[place.item]
  const trial = item.trial
  const image = mediaType(item.file) === "image"
  const map = useRef<HTMLElement>(null)
  const [zoom, setZoom] = useState(false)

  const flat = groups.flatMap((g, i) => g.items.map((_, t) => [i, t] as const))
  const at = flat.findIndex(([g, t]) => g === place.group && t === place.item)
  const step = (by: number) => { if (flat[at + by]) move(...flat[at + by]) }
  const hop = (by: number) => {
    const next = groups[place.group + by]
    if (next) move(place.group + by, Math.min(place.item, next.items.length - 1))
  }

  // The map follows the run on the stage. The dialog is not in the page at the first effect, so it also runs at open.
  // It returns nothing: scrollIntoView gives a promise in new browsers, and an effect must not return one.
  const follow = () => { map.current?.querySelector("[data-current=true]")?.scrollIntoView({ block: "nearest", inline: "center" }) }
  useEffect(follow, [place])
  useEffect(() => {
    if (!open || !image) setZoom(false)
  }, [open, image])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="viewer" showCloseButton={false} aria-describedby={undefined}
        onOpenAutoFocus={event => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement).focus()
          follow()
        }}
        onCloseAutoFocus={event => {
          event.preventDefault()
          const frame = frameElement(place)
          frame?.focus({ preventScroll: true })
          frame?.scrollIntoView({ block: "nearest", inline: "nearest" })
        }}
        onEscapeKeyDown={event => {
          if (!zoom) return
          event.preventDefault()
          setZoom(false)
        }}
        onKeyDown={event => {
          if (event.altKey || event.ctrlKey || event.metaKey) return
          const keys: Record<string, () => void> = {
            ArrowLeft: () => step(-1), ArrowRight: () => step(1), ArrowUp: () => hop(-1), ArrowDown: () => hop(1),
            z: () => { if (image) setZoom(!zoom) },
          }
          const key = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key]
          if (!key) return
          event.preventDefault()
          key()
        }}>
        <header className="viewer-bar">
          <DialogTitle className="viewer-title" aria-live="polite">
            <b>{trial ? <ModelName id={trial.model} /> : "Reference"}</b>
            <span className="meta">
              <span><TaskName task={trial?.task ?? sheet.name} full /></span>
              {trial?.date && <span>{day(trial.date)}</span>}
              {trial ? <span>Trial {trial.trial}</span> : <span>{item.name}</span>}
              {trial?.effort && <span title="Reasoning effort">{trial.effort}</span>}
            </span>
          </DialogTitle>
          {trial && <Stats usage={trial} />}
          <div className="viewer-actions">
            {image && (
              <Button size="icon" aria-label={zoom ? "Make the picture smaller" : "Make the picture larger"}
                title={zoom ? "Smaller (Z)" : "Larger (Z)"} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
                {zoom ? <ZoomOut /> : <ZoomIn />}
              </Button>
            )}
            <Button asChild size="icon">
              <a href={source(item.file)} target="_blank" rel="noopener" aria-label="Open the file in a new tab" title="Open the file in a new tab">
                <ArrowUpRight />
              </a>
            </Button>
            <Button size="icon" aria-label="Previous picture" disabled={at <= 0} onClick={() => step(-1)}><ArrowLeft /></Button>
            <Button size="icon" aria-label="Next picture" disabled={at === flat.length - 1} onClick={() => step(1)}><ArrowRight /></Button>
            <DialogClose asChild><Button size="icon" aria-label="Close"><X /></Button></DialogClose>
          </div>
        </header>
        <Stage item={item} zoom={zoom} setZoom={setZoom} />
        <aside className="map" ref={map} aria-label={`All pictures of ${pivot === "task" ? sheet.name : modelName(sheet.name)}`}>
          {groups.map((g, i) => (
            <div className="map-run" key={g.key} data-current={i === place.group}>
              <p>
                <b>{!g.run ? "References" : pivot === "task" ? <ModelName id={g.run.model} /> : <TaskName task={g.run.task} />}</b>
                {g.run?.date && <time dateTime={g.run.date}>{day(g.run.date, false)}</time>}
              </p>
              <div className="frames" style={{ "--n": Math.max(sheet.columns, g.run ? 0 : Math.min(g.items.length, 4)) } as React.CSSProperties}>
                {g.items.map((entry, t) => {
                  const shown = i === place.group && t === place.item
                  return (
                    <div className="thumb" key={t} data-shown={shown}>
                      <Media item={entry} />
                      <button className="hit" aria-current={shown} aria-label={`Show ${entry.name}`} onClick={() => move(i, t)} />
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

// Arrow keys go from picture to picture on the page: left and right in reading order, up and down by row.
function tiles(event: React.KeyboardEvent<HTMLElement>) {
  const hit = event.target as HTMLElement
  const row = hit.closest<HTMLElement>("[data-tiles]")
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !row || !hit.matches(".hit")) return
  const hits = (root: Element) => [...root.querySelectorAll<HTMLElement>(".hit")]
  let next: HTMLElement | undefined
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    const all = hits(event.currentTarget).filter(element => element.closest("[data-tiles]"))
    next = all[all.indexOf(hit) + (event.key === "ArrowRight" ? 1 : -1)]
  } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-tiles]")]
    const other = all[all.indexOf(row) + (event.key === "ArrowDown" ? 1 : -1)]
    const list = other ? hits(other) : []
    next = list[Math.min(hits(row).indexOf(hit), list.length - 1)]
  } else return
  event.preventDefault()
  if (!next) return
  next.focus({ preventScroll: true })
  // A strip that scrolls sideways brings the picture into view. Then the page shows the whole run with its name.
  const frames = next.closest<HTMLElement>("[data-tiles]")!
  const tile = next.closest<HTMLElement>(".frame")
  if (tile && frames.scrollWidth > frames.clientWidth + 1) frames.scrollTo({ left: tile.offsetLeft, behavior: glide() })
  ;(next.closest(".strip, .brief") ?? next).scrollIntoView({ block: "nearest", behavior: glide() })
}

function useNarrow() {
  const query = "(max-width: 760px)"
  const [narrow, setNarrow] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const list = matchMedia(query)
    const update = () => setNarrow(list.matches)
    list.addEventListener("change", update)
    return () => list.removeEventListener("change", update)
  }, [])
  return narrow
}

function App() {
  const [pivot, setPivot] = useState(() => readAddress().pivot)
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState<Place | null>(null)
  const [viewing, setViewing] = useState(false)
  const target = useRef<{ name: string; part: string } | null>({ name: readAddress().name, part: "" })
  const header = useRef<HTMLElement>(null)
  const shown = useRef(pivot)
  const narrow = useNarrow()
  const { tops, stops } = nav[pivot]
  shown.current = pivot

  const go = useCallback<Go>((next, name, part = "") => {
    const stop = stopOf(next, name)
    if (stop < 0) return
    if (shown.current === next) return jump(next, stop, part, glide())
    target.current = { name, part }
    setPivot(next)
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

  // A new view starts at its top, or at the place that a link names.
  useLayoutEffect(() => {
    const want = target.current
    target.current = null
    const stop = want ? stopOf(pivot, want.name) : -1
    document.documentElement.style.setProperty("--bar", `${header.current!.offsetHeight}px`)
    if (stop >= 0) jump(pivot, stop, want!.part, "instant")
    else window.scrollTo({ top: 0, behavior: "instant" })
    setActive(Math.max(stop, 0))
  }, [pivot])

  // The active stop is the last one that starts above a line under the header.
  useEffect(() => {
    let frame = 0
    function update() {
      frame = 0
      const line = header.current!.offsetHeight + innerHeight * .22
      let current = 0
      stops.forEach((stop, i) => {
        const element = document.getElementById(stop.id)
        if (element && element.getBoundingClientRect().top <= line) current = i
      })
      if (scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 2) current = stops.length - 1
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
  }, [stops])

  useEffect(() => {
    const stop = stops[active]
    if (stop && (scrollY > 0 || location.hash)) writeAddress(pivot, pivot === "task" ? stop.name : tops[stop.top])
  }, [pivot, active, stops, tops])

  // An address that you type or go back to.
  useEffect(() => {
    const read = () => {
      const { pivot: next, name } = readAddress()
      go(next, name)
    }
    addEventListener("hashchange", read)
    return () => removeEventListener("hashchange", read)
  }, [go])

  const sheet = place && book[pivot][place.sheet]
  return (
    <>
      <header className="top" ref={header}>
        <div className="top-row">
          <h1><img src="logo.svg" alt="" />iykwim</h1>
          {rows.length > 0 && <>
            {stops.length > 1 && <Index pivot={pivot} active={active} narrow={narrow} pick={stop => jump(pivot, stop, "", glide())} />}
            <ToggleGroup type="single" value={pivot} aria-label="Group the results"
              onValueChange={value => { if (value) setPivot(value as Pivot) }}>
              <ToggleGroupItem value="task">Tasks</ToggleGroupItem>
              <ToggleGroupItem value="model">Models</ToggleGroupItem>
            </ToggleGroup>
          </>}
        </div>
      </header>
      {rows.length ? (
        <main key={pivot} data-long={stops.length > 1} onKeyDown={tiles}>
          <p className="intro">Each model gets the same prompt three times, with no help and no repairs. Nothing is scored.</p>
          {pivot === "task" ? book.chapters.map((chapter, c) => (
            <section className="chapter" id={`chapter-${c}`} key={chapter.name}>
              <h2 className="title one category">{categoryName(chapter.name)}</h2>
              {book.task.slice(chapter.first, chapter.first + chapter.count).map((item, i) =>
                <TaskSheet key={item.name} at={chapter.first + i} open={open} go={go} />)}
            </section>
          )) : book.model.map((item, i) => <ModelSheet key={item.name} at={i} open={open} go={go} />)}
        </main>
      ) : (
        <main className="empty">
          <img src="empty.svg" alt="" />
          <h2>No trials yet</h2>
          <p>Tell an agent in this project: <code>run all</code></p>
        </main>
      )}
      {place && sheet && (
        <Viewer sheet={sheet} pivot={pivot} place={place} open={viewing} setOpen={setViewing}
          move={(group, item) => setPlace({ sheet: place.sheet, group, item })} />
      )}
    </>
  )
}

createRoot(document.getElementById("root")!).render(<App />)
