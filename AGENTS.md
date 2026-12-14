# iykwim

My own model benchmark. Nothing is scored. I only look at the results.

Each task has a folder: `tasks/creative/poster/mta/` has `prompt.md` and `refs/`, and its id is `creative/poster/mta`.

The first folder is the category (`creative`), the second is the kind of work (`poster`), and the third is the task. The viewer groups the results by category. A new category is only a new folder.

When I say "run `creative/poster/mta`" (or "run `creative/poster`" for all its prompts): for each model below, start 3 subagents with `delegate_task`. Give each one only the prompt, word for word, its refs, and a new empty folder out of this repository. Do not help them and do not repair their output. Then copy each deliverable to `runs/creative/poster/mta/<model>/<n>/` and add one line to `viewer/results.js`:

```js
{ task: "creative/poster/mta", model: "fable-5.2", date: "2026-12-13", trial: 1, file: "runs/creative/poster/mta/fable-5.2/1/poster.svg",
  size: [1600, 1000], effort: "xhigh", seconds: 612, tokens: 1840000, cost: 3.41 },
```

Run each model at `xhigh` reasoning effort unless I name a different level. If a provider has no `xhigh`, use its highest level. `effort` is the level that the subagent really ran at. `size` is the width and height of a picture (for an SVG, from its `viewBox`); the viewer uses it to keep the space before the picture loads. `seconds` is the run time of the subagent thread. `tokens` is all tokens (input, cache, and output) and `cost` is US dollars. Get them from the session log of the subagent (`~/.claude/projects/` or `~/.codex/sessions/`) and the prices in `~/.t3/userdata/usage-model-rates.json`. Leave out a field that you cannot get. Do not guess.

## Writing prompts

When you write a new `prompt.md`, prompt literally like me. Short, casual, the way I type in a chat. For example: "Design me a brand for this. Give me the logo, wordmark, font. That's all. Save it as an SVG." No formal sentences, no lists of requirements, no explaining. If I gave you the words, use my words and change nothing.

Most tasks need no special software. Some prompts name a skill with `$`, for example `$adobe`. Those skills are in `skills/`. Such a task is opt-in: do not include it in "run `creative/poster`" or "run all" unless I say "with skills" or name the task. Before you start, do the "Find" step of the skill on this machine. If it fails, skip the task and tell me. Give each subagent the skill folder with the prompt, and run one trial at a time.

| model | provider | provider model |
| --- | --- | --- |
| fable-5.2 | claudeAgent | claude-fable-5-2 |
| opus-5.5 | claudeAgent | claude-opus-5-5 |
| gpt-6.3-astra | codex | gpt-6.3-astra |
| gemini-4-neon | antigravity | gemini-4-neon |

The viewer has two more hand-edited files. `viewer/tasks.js` has the prompt, word for word, and the names of the reference files of each task: when you add or change a task, change it there too. `viewer/models.js` has the name and the icon of each model: when you add a model to the table, add it there too.

To see the results, open `viewer/index.html`. Only after changing the viewer source, run `cd viewer && bun install && bun run build`. New trials need no build.
