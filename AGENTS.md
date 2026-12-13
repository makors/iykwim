# iykwim

My personal model benchmark. Each task is one prompt. I score the results myself.

## Run a task

When I say "run `<task>`": read `tasks/<task>/task.md`. For each model below, start 3 subagents with `delegate_task`. Give each one only the prompt text, word for word, the files in `tasks/<task>/refs/`, and a new empty folder out of this repository to work in. Do not help them, do not try again, and do not repair their output.

When a subagent stops, copy its deliverables to `runs/<task>/<model>/<n>/` and add one entry to `results.js`. Do not score. I give the scores; you write them into `results.js`.

## Models

| id | provider | model |
| --- | --- | --- |
| fable-5.2 | claudeAgent | claude-fable-5-2 |
| opus-5.5 | claudeAgent | claude-opus-5-5 |
| gpt-6.3-astra | codex | gpt-6.3-astra |
| gemini-4-neon | antigravity | gemini-4-neon |

## results.js

One entry for each trial. `file` is the main deliverable. `score` is 1 to 5, or `null` until I give it.

```js
{ task: "poster-mta", model: "fable-5.2", trial: 1, file: "runs/poster-mta/fable-5.2/1/poster.svg",
  minutes: 12, thread: "<thread link>", score: null, note: "" }
```

## See the results

Open `index.html`. It reads `results.js`. No server is necessary.
