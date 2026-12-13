// Rebuild the static files in place. Refresh viewer/index.html to see changes.
const watchers = ["js", "css"].map(name =>
  Bun.spawn(["bun", "run", name, name === "css" ? "--watch=always" : "--watch"], {
    stdout: "inherit", stderr: "inherit",
  })
)

function stop() {
  for (const watcher of watchers) watcher.kill()
}

process.on("SIGINT", stop)
process.on("SIGTERM", stop)
process.exitCode = await Promise.race(watchers.map(watcher => watcher.exited))
stop()
