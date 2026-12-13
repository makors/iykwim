---
name: adobe
description: Make vector work in Adobe Illustrator with scripts. Use when a prompt says to use $adobe.
---

# adobe

Use Adobe Illustrator through ExtendScript (`.jsx`) files. Do not click through the interface when a script can do the work.

## 1. Find Illustrator

Use the first one that applies.

- **This machine has its own skill for Illustrator** (for example `adobe-win`, which reaches Illustrator on a different computer). Use that skill to run scripts and to move files.
- **macOS with Illustrator installed** (`ls /Applications | grep -i illustrator`):
  `osascript -e 'tell application "Adobe Illustrator" to do javascript file (POSIX file "/full/path/script.jsx")'`
- **Windows with Illustrator installed:**
  `& "C:\Program Files\Adobe\Adobe Illustrator <year>\Support Files\Contents\Windows\Illustrator.exe" C:\full\path\script.jsx`
- **None of these:** stop and say that this machine cannot do the task. Do not draw the SVG by hand in its place.

## 2. Work

- Write one `.jsx` file for each step, run it, and look at the result. Export a PNG preview with `exportFile` to see your work.
- Only one agent can use Illustrator at a time. Do not start a second session.
- Close documents that you opened. Do not change the preferences of the application.

## 3. Deliver

Export with `ExportOptionsSVG`. Convert text to outlines before you export, so that the file needs no installed fonts. The SVG must have no embedded raster images and no links to other files.
