// The title, the prompt and the reference files of each task. Edit by hand. No build is necessary.
// Keep it in step with tasks/<id>/prompt.md and tasks/<id>/refs/: a web page cannot list a folder,
// and a page that you open from a file cannot read prompt.md.
// The prompt is word for word. In it, put a backslash before each backslash, each ` and each ${.
window.TASKS = {
  "creative/poster/fortune-500": {
    title: "Poster (Fortune 500)",
    prompt: `Try to make a poster like this for a company of your choice (use their logos / etc)

try something like the deere or zuckerberg one (take inspo, dont lift and copy)

You may pick any F500 company for this

Think about what makes it better

Also you cant use imagegen, svg only. Think Hard

use $adobe for illustrator and scripting

use the proper fonts

also dont just copy the amex style!~`,
  },
  "creative/poster/mta": {
    title: "Poster (MTA)",
    refs: ["amex.png", "hermes.png", "palantir.png", "quartr-collection.png"],
    prompt: `Try to make a poster like this for a company of your choice - let's go the MTA actually (use their logos / etc)

Think about what makes it better

Also you cant use imagegen, svg only. Think Hard

use $adobe for illustrator and scripting

use the proper fonts

also dont just copy the amex style!~`,
  },
  "creative/poster/national-gallery": {
    title: "Poster (National Gallery)",
    prompt: `Try to make a poster like this for the National Gallery of Art (use their logos / etc)

Think about what makes it better

Also you cant use imagegen, svg only. Think Hard

use $adobe for illustrator and scripting

use the proper fonts

also dont just copy the amex style!~`,
  },
  "creative/poster/tjhsst": {
    title: "Poster (TJHSST)",
    prompt: `make a general poster like this sortof stuff for TJHSST (use their logos / etc)

Think about what makes it better

Also you cant use imagegen, svg only. Think Hard

use $adobe for illustrator and scripting

use the proper fonts

also dont just copy the amex style!~`,
  },
  "creative/logo/devtool": {
    title: "Branding (Devtool)",
    refs: ["warp-terminal.jpg", "warp-payroll.jpg", "openai.jpg", "greptile.jpg", "linear.jpg"],
    withRefs: "refs attached, take inspo (dont lift and copy)",
    prompt: `Design the brand for Lathe, a fast build tool for monorepos.

Make one design system picture: the logo, the wordmark, and the font. That's about it. Keep it simple.

SVG only, no image generation. It must look right when the file is opened alone in a browser, with no fonts installed.

Save it as brand.svg.`,
  },
};
