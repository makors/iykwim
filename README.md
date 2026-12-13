# <img src="viewer/logo.svg" width="42" align="absmiddle" alt=""> iykwim

*if you know what I mean*

I am tired of the "slop" and design benchmarks. Who cares? So, I have made my own model benchmark. It's not really a benchmark, though, just a way for me to gague how good a model really is.

You can see my runs on https://iykwim.idiot.systems. :)

### Getting Started

Open this repo in [T3 Code](https://t3.codes) and tell an agent to run this benchmark. It *should* see the [AGENTS.md](AGENTS.md), and once your agent of choice is done, you can open [viewer/index.html](viewer/index.html) to look through the results. You only need `cd viewer && bun install && bun run build` if you change the viewer source. You don't even have to sell your data to Sam Altman, Dario Amodei, or Peter Thiel! Wow!

### Example Task

### Repository Structure

```text
tasks/<task>/<subdivision>/
  prompt.md   the prompt
  refs/       references
runs/         run artifacts to view
viewer/
  index.html  the viewer
  results.js  list of trials
```
