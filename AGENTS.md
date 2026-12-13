# iykwim

My own model benchmark. Nothing is scored. I only look at the results.

A prompt is a file: `tasks/poster/mta.md` is `poster/mta`. All prompts in `tasks/poster/` share `tasks/poster/refs/`.

When I say "run `poster/mta`" (or "run `poster`" for all its prompts): for each model below, start 3 subagents with `delegate_task`. Give each one only the prompt, word for word, the refs, and a new empty folder out of this repository. Do not help them and do not repair their output. Then copy each deliverable to `runs/poster/mta/<model>/<n>/` and add one line to `results.js`:

```js
{ task: "poster/mta", model: "fable-5.2", date: "2026-12-13", trial: 1, file: "runs/poster/mta/fable-5.2/1/poster.svg" },
```

| model | provider | provider model |
| --- | --- | --- |
| fable-5.2 | claudeAgent | claude-fable-5-2 |
| opus-5.5 | claudeAgent | claude-opus-5-5 |
| gpt-6.3-astra | codex | gpt-6.3-astra |
| gemini-4-neon | antigravity | gemini-4-neon |

To see the results, open `viewer/index.html`.
