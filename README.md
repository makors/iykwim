# <img src="viewer/logo.svg" width="42" align="absmiddle" alt=""> iykwim

*if you know what I mean*

My own model benchmark. I give each model the same prompt three times, then look at what it made. No scores. I just want to see which [MTA poster](tasks/poster/mta/prompt.md) I'd put on my wall.

### Run it

Open this repo in T3 Code and tell an agent `run poster/mta`. Or say `run poster` for all the poster prompts. The agent follows [AGENTS.md](AGENTS.md).

Open [viewer/index.html](viewer/index.html) locally to look through the results. No server needed.

### What's where

```text
tasks/<task>/<subdivision>/
  prompt.md   what I asked for
  refs/       references
runs/         what they made
viewer/
  index.html  the viewer
  results.js  list of trials
```
