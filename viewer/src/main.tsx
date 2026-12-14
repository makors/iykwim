import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, ImageOff, X, ZoomIn, ZoomOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  buildSheets, mediaType, modelIcon, modelName, promptLink, promptText,
  source, stats, taskParts, type Pivot, type Run, type Sheet, type Trial,
} from "./results"

// A task can run with its reference images or without them. The switch in the header selects one set.
const rows = window.RESULTS ?? []
const canSwitchRefs = rows.some(row => row.refs) && rows.some(row => !row.refs)
function storedRefs() {
  try { return localStorage.getItem("iykwim-refs") === "on" } catch { return false }
}
const books = [false, true].map(on => buildSheets(rows.filter(row => Boolean(row.refs) === on)))
// The App component keeps the selection in its state and sets these two before each render.
let withRefs = canSwitchRefs ? storedRefs() : rows.some(row => row.refs)
let book = books[+withRefs]

// One picture: a trial, or a reference image that came with a prompt.
type Item = { file: string; name: string; trial?: Trial }
// The pictures of one run, or the reference images of one task. The enlarged viewer steps through groups.
type Group = { task: string; index: number; items: Item[]; run?: Run }
type RunGroup = Group & { run: Run }
type Place = { group: number; item: number }
type Open = (place: Place) => void
type Go = (pivot: Pivot, name: string, focus?: string) => void

const describe = (trial: Trial) => `${modelName(trial.model)}, ${trial.task}, trial ${trial.trial}`
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches
const glide = (): ScrollBehavior => calm() ? "instant" : "smooth"
const frameElement = ({ group, item }: Place) => document.getElementById(`frame-${group}-${item}`)

// The page and the enlarged viewer share one picture order. References
// appear once, before the first run of each task.
function pictures(sheet: Sheet) {
  const groups: Group[] = []
  const sections: { task: string; refs?: Group; runs: RunGroup[] }[] = []
  for (const run of sheet.runs) {
    const { task } = run
    let section = sections.at(-1)
    if (!section || section.task !== task) {
      section = { task, runs: [] }
      sections.push(section)
      const items = withRefs ? window.TASKS?.[task]?.refs?.map(name => ({ name, file: `tasks/${task}/refs/${name}` })) : undefined
      if (items?.length) {
        section.refs = { task, items, index: groups.length }
        groups.push(section.refs)
      }
    }
    const items = run.trials.map(trial => ({ file: trial.file, name: describe(trial), trial }))
    const group = { task, run, items, index: groups.length }
    section.runs.push(group)
    groups.push(group)
  }
  return { groups, sections }
}

// The address keeps the place: #task/creative/poster/mta or #model/opus-5.5.
function readAddress() {
  let hash = location.hash
  try { hash = decodeURIComponent(hash) } catch { /* Keep the raw text. */ }
  const [, pivot, name] = hash.match(/^#(task|model)\/(.+)$/) ?? []
  return { pivot: (pivot ?? "model") as Pivot, name: name ?? "" }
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

function taskName(task: string) {
  const title = window.TASKS?.[task]?.title
  if (title) return title
  const name = taskParts(task).name.replace(/[-_]/g, " ")
  // Preserve acronyms written in the prompt without a list of special cases.
  if (promptText(task).match(/\b[A-Z][A-Z0-9]+\b/g)?.includes(name.toUpperCase())) return name.toUpperCase()
  return name.charAt(0).toUpperCase() + name.slice(1)
}

function Stats({ trial, enlarged = false }: { trial: Trial; enlarged?: boolean }) {
  const items = stats(trial)
  if (enlarged && trial.effort && trial.effort !== "xhigh") items.push({ label: "effort", value: trial.effort })
  if (!items.length) return null
  return (
    <figcaption className="stats">
      {items.map(({ label, value }) => (
        <span key={label} title={label}><span className="sr-only">{label}: </span>{value}</span>
      ))}
    </figcaption>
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

// The recorded size keeps the space of a picture before it loads, so the page does not move.
function ratio(item: Item) {
  const [w, h] = item.trial?.size ?? []
  return w && h && h / w <= 2 ? { aspectRatio: `${w} / ${h}` } : undefined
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
      data-ready={state === "ready"} data-tall={tall} style={ratio(item)}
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

// A video plays without sound while it is on the screen.
function Clip({ item }: { item: Item }) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = video.current!
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) element.play().catch(() => {})
      else element.pause()
    }, { threshold: .4 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return <video ref={video} src={source(item.file)} muted loop playsInline preload="metadata" style={ratio(item)} />
}

function Media({ item, eager }: { item: Item; eager?: boolean }) {
  // In the grid, a trial can show a still picture or a short video in place of its page or game.
  const file = item.trial?.preview ?? item.file
  if (file !== item.file) item = { ...item, file }
  const kind = mediaType(file)
  return kind === "image" ? <Picture item={item} eager={eager} />
    : kind === "video" ? <Clip item={item} />
    : kind === "page" ? <PageThumb item={item} eager={eager} />
    : <Blank file={item.file} />
}

// The small picture that selects a trial when the strip scrolls sideways.
function Thumb({ trial }: { trial: Trial }) {
  const [failed, setFailed] = useState(false)
  const file = trial.preview ?? trial.file, kind = mediaType(file)
  if (kind === "video" && !failed) return <video src={source(file)} muted playsInline preload="metadata" onError={() => setFailed(true)} />
  if (kind !== "image" || failed) return <>{trial.trial}</>
  return <img src={source(file)} alt="" loading="lazy" onError={() => setFailed(true)} />
}

// One run: its trials side by side, each with its own time, tokens and cost.
function Strip({ group, pivot, open, go }: {
  group: RunGroup; pivot: Pivot; open: Open; go: Go
}) {
  const { run, items, index } = group
  const scroller = useRef<HTMLDivElement>(null)
  // The trials in view. A narrow screen shows one or two, and the strip scrolls sideways.
  const [view, setView] = useState({ first: 0, count: run.trials.length })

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
    <article className="strip" data-model={run.model}>
      <header>
        {pivot === "task" && (
          <h3 className="who">
            <button className="name" title={`Show all runs of ${modelName(run.model)}`}
              onClick={() => go("model", run.model, run.task)}>
              <ModelName id={run.model} />
            </button>
          </h3>
        )}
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
      <div className="frames" ref={scroller} data-tiles style={{ "--n": Math.max(3, items.length) } as React.CSSProperties}>
        {items.map((item, t) => (
          <figure className="frame" key={t}>
            <div className="shot">
              <Media item={item} eager={index < 2} />
              <button className="hit" id={`frame-${index}-${t}`} aria-label={`Enlarge ${item.name}`}
                onClick={() => open({ group: index, item: t })} />
            </div>
            <Stats trial={item.trial!} />
          </figure>
        ))}
      </div>
    </article>
  )
}

// The prompt of a task, word for word, and its reference images.
function Brief({ task, refs, open }: { task: string; refs?: Group; open: Open }) {
  const [text, setText] = useState(() => promptText(task))
  const [whole, setWhole] = useState(false)
  const [long, setLong] = useState(false)
  const body = useRef<HTMLParagraphElement>(null)
  const note = withRefs ? window.TASKS?.[task]?.withRefs : ""
  const shown = text && note ? `${text}\n\n${note}` : text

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
  }, [shown, whole])

  if (!text && !refs) {
    return (
      <a className="raw" href={promptLink(task)} target="_blank" rel="noopener">
        Prompt <ArrowUpRight aria-hidden="true" />
      </a>
    )
  }
  return (
    <div className="brief" role="group" aria-label="Prompt">
      {text && (
        <div className="prompt">
          <p ref={body} id={`prompt-${task}`} data-whole={whole}>{shown}</p>
          {(long || whole) && (
            <button aria-expanded={whole} aria-controls={`prompt-${task}`} onClick={() => setWhole(!whole)}>
              {whole ? "Show less" : "Show all"}
              <ChevronDown aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {refs && (
        <div className="refs" data-tiles>
          {refs.items.map((item, i) => (
            <span className="shot" key={item.file}>
              <Picture item={{ ...item, name: `Reference ${item.name}` }} />
              <button className="hit" id={`frame-${refs.index}-${i}`} aria-label={`Enlarge the reference ${item.name}`}
                onClick={() => open({ group: refs.index, item: i })} />
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function Picker({ pivot, sheet, narrow, go }: { pivot: Pivot; sheet: Sheet; narrow: boolean; go: Go }) {
  const list = useRef<HTMLElement>(null)
  const tasks = pivot === "task"
  const label = (name: string) => tasks ? taskName(name) : <ModelName id={name} />

  useLayoutEffect(() => {
    list.current?.querySelector("[aria-current=true]")?.scrollIntoView({ block: "nearest" })
  }, [sheet, narrow])

  const entries = book[pivot].map((entry, i, sheets) => {
    const { name, runs } = entry
    const newCategory = tasks && i > 0 && taskParts(sheets[i - 1].name).category !== taskParts(name).category
    const pick = () => go(pivot, name)
    const cover = tasks && runs.flatMap(run => run.trials).find(trial => mediaType(trial.file) === "image")
    const content = (
      <>
        {tasks && <span className="cover">{cover ? <Thumb trial={cover} /> : taskParts(name).kind}</span>}
        {label(name)}
      </>
    )
    return narrow ? (
      <DropdownMenuItem key={name} data-new-category={newCategory} data-current={entry === sheet} onSelect={pick}>
        {content}
      </DropdownMenuItem>
    ) : (
      <button key={name} data-new-category={newCategory} title={name} aria-current={entry === sheet} onClick={pick}>
        {content}
      </button>
    )
  })

  if (!narrow) return <nav className="sidebar" ref={list} aria-label={tasks ? "Tasks" : "Models"}>{entries}</nav>
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="jump">
        <span>{label(sheet.name)}</span><ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="jump-menu" align="start" sideOffset={6} collisionPadding={10}>
        {entries}
      </DropdownMenuContent>
    </DropdownMenu>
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
    const piece = event.currentTarget.querySelector(".piece")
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
      <figure>
        {kind === "page" ? <iframe key={item.file} sandbox="allow-scripts" src={source(item.file)} title={item.name} />
          : kind === "video" ? <video key={item.file} src={source(item.file)} controls autoPlay loop playsInline />
          : !image ? <Blank file={item.file} />
          : (
            <span className="piece" style={{ "--ratio": ratio, width: zoom && fit ? fit * scale : undefined } as React.CSSProperties}>
              <img src={source(item.file)} alt={item.name} draggable={false} onError={() => setFailed(item.file)}
                onLoad={({ currentTarget: img }) => { if (img.naturalHeight) setNatural({ w: img.naturalWidth, h: img.naturalHeight }) }} />
            </span>
          )}
        {item.trial && !zoom && <Stats trial={item.trial} enlarged />}
      </figure>
    </div>
  )
}

function Viewer({ groups, pivot, place, move, open, setOpen }: {
  groups: Group[]; pivot: Pivot; place: Place
  move: (group: number, item: number) => void; open: boolean; setOpen: (open: boolean) => void
}) {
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
            <span>{taskName(group.task)}</span>
            {trial ? <ModelName id={trial.model} /> : <span>Reference</span>}
            <span className="sr-only">{trial ? `Trial ${trial.trial}` : item.name}</span>
          </DialogTitle>
          <div className="viewer-actions">
            {image && (
              <Button size="icon" aria-label={zoom ? "Make the picture smaller" : "Make the picture larger"}
                title={zoom ? "Smaller (Z)" : "Larger (Z)"} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
                {zoom ? <ZoomOut /> : <ZoomIn />}
              </Button>
            )}
            <Button size="icon" aria-label="Previous picture" disabled={at <= 0} onClick={() => step(-1)}><ArrowLeft /></Button>
            <Button size="icon" aria-label="Next picture" disabled={at === flat.length - 1} onClick={() => step(1)}><ArrowRight /></Button>
            <DialogClose asChild><Button size="icon" aria-label="Close"><X /></Button></DialogClose>
          </div>
        </header>
        <Stage item={item} zoom={zoom} setZoom={setZoom} />
        <aside className="map" ref={map} aria-label="All pictures">
          {groups.map((g, i) => (
            <div className="map-run" key={i} data-current={i === place.group}>
              {groups.length > 1 && (
                <p>{!g.run ? "References" : pivot === "task" ? <ModelName id={g.run.model} /> : taskName(g.task)}</p>
              )}
              <div className="frames" style={{ "--n": Math.max(3, Math.min(g.items.length, 4)) } as React.CSSProperties}>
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

function Results({ pivot, sheet, go }: { pivot: Pivot; sheet: Sheet; go: Go }) {
  const { groups, sections } = useMemo(() => pictures(sheet), [sheet])
  const [place, setPlace] = useState<Place | null>(null)
  const [viewing, setViewing] = useState(false)
  const models = pivot === "model"
  function open(next: Place) {
    setPlace(next)
    setViewing(true)
  }

  return (
    <main onKeyDown={tiles} data-view={pivot}>
      {sections.map(({ task, refs, runs }) => (
        <section className="result" data-task={task} key={task}>
          <h2 className="task-title">{models ? (
            <button className="name" title={`Show all models on ${task}`} onClick={() => go("task", task)}>
              {taskName(task)}
            </button>
          ) : taskName(task)}</h2>
          <Brief task={task} refs={refs} open={open} />
          {runs.map(group => <Strip key={group.index} group={group} pivot={pivot} open={open} go={go} />)}
        </section>
      ))}
      {place && (
        <Viewer groups={groups} pivot={pivot} place={place} open={viewing} setOpen={setViewing}
          move={(group, item) => setPlace({ group, item })} />
      )}
    </main>
  )
}

function App() {
  const [{ pivot, name }, setAddress] = useState(readAddress)
  const [refsOn, setRefsOn] = useState(withRefs)
  withRefs = refsOn
  book = books[+refsOn]
  const sheet = book[pivot].find(entry => entry.name === name) ?? book[pivot][0]
  const narrow = useNarrow()
  const target = useRef("")
  const stay = useRef(false)

  // The other set of results replaces the pictures in place. The page does not load again and keeps its position.
  function switchRefs() {
    try { localStorage.setItem("iykwim-refs", refsOn ? "off" : "on") } catch { /* The choice is then for this visit only. */ }
    stay.current = true
    setRefsOn(!refsOn)
  }
  const picker = book[pivot].length > 1

  const go: Go = (next, id, focus = "") => {
    if (next === pivot && id === sheet.name) return window.scrollTo({ top: 0, behavior: glide() })
    target.current = focus
    location.hash = `${next}/${id.split("/").map(encodeURIComponent).join("/")}`
  }

  // Changing the grouping keeps the task or model that is currently in view.
  function switchTo(value: string) {
    if (value !== "model" && value !== "task") return
    const entries = document.querySelectorAll<HTMLElement>(`main [data-${value}]`)
    const current = [...entries].find(el => el.getBoundingClientRect().bottom > innerHeight * .25)
    go(value, current?.dataset[value] ?? book[value][0].name, value === "model" ? sheet.name : "")
  }

  useEffect(() => {
    const read = () => setAddress(readAddress())
    addEventListener("hashchange", read)
    return () => removeEventListener("hashchange", read)
  }, [])

  useLayoutEffect(() => {
    const task = target.current
    target.current = ""
    if (stay.current) return void (stay.current = false)
    const main = document.querySelector("main")!
    const section = task && [...main.querySelectorAll<HTMLElement>("[data-task]")].find(el => el.dataset.task === task)
    if (!section || section === main.firstElementChild) return void window.scrollTo(0, 0)
    // Images above the chosen task can finish loading after the view changes.
    const align = () => { section.scrollIntoView({ block: "start" }) }
    align()
    const size = new ResizeObserver(align)
    size.observe(main)
    const inputs = ["wheel", "touchstart", "pointerdown", "keydown"]
    const stop = () => {
      size.disconnect()
      clearTimeout(limit)
      inputs.forEach(name => removeEventListener(name, stop, true))
    }
    const limit = setTimeout(stop, 5000)
    inputs.forEach(name => addEventListener(name, stop, { capture: true, passive: true }))
    return stop
  }, [sheet])

  return (
    <>
      <header className="top">
        <div className="top-row">
          <h1><img src="logo.svg" alt="" />iykwim</h1>
          {sheet && <>
            {picker && narrow && <Picker pivot={pivot} sheet={sheet} narrow go={go} />}
            {!picker && pivot === "model" && <ModelName id={sheet.name} />}
            <div className="controls">
              {canSwitchRefs && (
                <button className="refs-switch" role="switch" aria-checked={refsOn} onClick={switchRefs}>
                  References<span aria-hidden="true" />
                </button>
              )}
              <ToggleGroup type="single" value={pivot} aria-label="Group the results" onValueChange={switchTo}>
                <ToggleGroupItem value="task">Tasks</ToggleGroupItem>
                <ToggleGroupItem value="model">Models</ToggleGroupItem>
              </ToggleGroup>
            </div>
          </>}
        </div>
      </header>
      {sheet ? (
        <div className="browser">
          {picker && !narrow && <Picker pivot={pivot} sheet={sheet} narrow={false} go={go} />}
          <Results key={`${pivot}/${sheet.name}/${refsOn}`} pivot={pivot} sheet={sheet} go={go} />
        </div>
      ) : (
        <main className="empty">
          <img src="empty.svg" alt="" />
          <h2>No trials yet</h2>
          <p>Tell an agent in this project: <code>run all</code></p>
        </main>
      )}
    </>
  )
}

createRoot(document.getElementById("root")!).render(<App />)
