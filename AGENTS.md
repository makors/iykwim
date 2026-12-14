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

A deliverable can be a picture, a video (`.mp4`, `.webm`), or a web page or game (`.html`). Copy the full folder that the subagent made: a page can use its own scripts, pictures and data files, with relative links. `file` is the entry file. The viewer shows a page in a sandbox, so you can play a game on the site.

For a page or a game, you can add `preview: "runs/.../preview.mp4"` (or a `.png`): the grid shows the preview, and a click opens the real page. Record the preview yourself from the deliverable as it is, 5 to 15 seconds, with no sound. Do not change the deliverable to make it look better.

A task that has `refs/` can run two ways: without the references (the default) and with them. When I say "with references", give each subagent the `refs/` folder and the prompt followed by the line in `refs.md` of the task, copy the deliverables to `runs/<task>/refs/<model>/<n>/`, and add `refs: true` to each line in `viewer/results.js`. Put the same line in `withRefs` of the task in `viewer/tasks.js`. The viewer has a References switch that shows one set or the other.

## Writing prompts

When you write a new `prompt.md`, prompt literally like me. Read `tasks/creative/poster/*/prompt.md` first: I wrote those, word for word. Copy that voice. This is one of them:

```
Try to make a poster like this for a company of your choice - let's go the MTA actually (use their logos / etc)

Think about what makes it better

Also you cant use imagegen, svg only. Think Hard

use the proper fonts

also dont just copy the amex style!~
```

Short loose lines, one thought each, typed fast. Asides in brackets. No file names, no "save it as", no technical requirements, no tidy grammar. If I gave you the words, use my words and change nothing.

Most tasks need no special software. Some prompts name a skill with `$`, for example `$adobe`. Those skills are in `skills/`. Such a task is opt-in: do not include it in "run `creative/poster`" or "run all" unless I say "with skills" or name the task. Before you start, do the "Find" step of the skill on this machine. If it fails, skip the task and tell me. Give each subagent the skill folder with the prompt, and run one trial at a time.

| model | provider | provider model |
| --- | --- | --- |
| fable-5.2 | acpRegistry_devin | claude-fable-5-2-medium (`thought_level: xhigh`) |
| opus-5.5 | acpRegistry_devin | claude-opus-5-5-medium (`thought_level: xhigh`) |
| gpt-6.3-astra | codex | gpt-6.3-astra |
| gemini-4-neon | antigravity | gemini-4-neon |

Do not use Claude Code (`claudeAgent`) for the trials. Run the Claude models in Devin. A trial that ran in Devin gets `harness: "devin"` on its line in `viewer/results.js`.

The viewer has two more hand-edited files. `viewer/tasks.js` has the title, the prompt, word for word, and the names of the reference files of each task. Write a title as the kind of work, then the subject in brackets: `Branding (Devtool)`, `Poster (MTA)`: when you add or change a task, change it there too. `viewer/models.js` has the name and the icon of each model: when you add a model to the table, add it there too.

To see the results, open `viewer/index.html`. Only after changing the viewer source, run `cd viewer && bun install && bun run build`. New trials need no build.
