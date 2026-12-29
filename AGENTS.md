# andrewsloan.com

Andrew Sloan's portfolio. The homepage is **one page with many interactive
backgrounds** behind the same words. Each visit opens on one at random, and the
Next button moves to the next one. More are being added all the time, so whatever
you are asked to build is one of many, not the site.

## Rules that always apply

1. **A new interactive piece is a new background on the homepage.** It is not a page
   of its own, with its own title, header, layout or copy. In the code a background is
   called a world or a scene.
2. **The wordmark and text never move and never change.** Same words, order, links,
   size, font, spacing and position on every background. Design the background around
   them. Never restyle, reposition, animate, hide or duplicate them to suit it.
3. **Only change the words if Andrew asks for that specific change**, and then change
   them once, in `index.html`, for every background.
4. **Leave the other backgrounds, the Next and Previous buttons and the transition alone**
   unless the task is about them.

The fixed content, all of it in `index.html`:

- `.profile`: the Sloan wordmark (`orbit/media/wordmark.svg`), then "Co-founder & VP
  of Product at Integrate"
- `.profile-archive`: "Designing systems for frontier technology.", then "Formerly"
  with "Founded Cosma Schema", "VP of Brand at Momentus" and "Co-founded Generous",
  then the X, LinkedIn and Email links
- `#ways`: the buttons at the top right. `#next` is always there. `#previous` sits to its
  left once there is a background to go back to, and is `hidden` on the first one, so
  measure `#ways` or `#ways button:not([hidden])`, and do it again in `prepare()`

Their layout lives in `src/stage/style.css`. A background may set only two things about
them: the colour of the text, and whether it blends with what is behind it
(`mix-blend-mode`), so that it stays readable. By default it blends with `difference`,
which turns it dark on light and light on dark. No shine, glow or shadow on the
wordmark beyond what is already there.

If a request seems to need the text moved or changed, say so and ask first.

## How the page works

| Where | What it does |
| --- | --- |
| `index.html` | The words, every background's markup, and a small script that picks one before first paint |
| `src/stage/main.js` | The `WORLDS` list, first arrival, and the Next and Previous transition |
| `src/stage/style.css` | Shared layout: the words, buttons, scenes, transition, small screens |
| `src/stage/tilt.js` | Which way a phone is tipped, for any background that wants it. Glass and Compline do |
| `src/orbit/` | Orbit: a small gravity simulation, on black. Its tips and its Controls button are the exception to showing no instructions |
| `src/goo/` | Goo: liquid held by rigid circles, with Shape and Style buttons |
| `src/glass/` | Glass: metal solids dropped on a tilting pane of frosted glass, drawn in letters |
| `src/compline/` | Compline: a cloaked figure walking through endless printed places, with Snapshot and Sound buttons. Also takes `?place=` and `?ink=` (names in `places.js` and `palettes.js`) |

`WORLDS` in `src/stage/main.js` is the current list of backgrounds. Trust it over this
table. `?scene=<name>` opens one directly, for example `/?scene=goo`, and the address
always shows the current one, on arrival and after Next or Previous. Goo also takes
`?shape=` and `?goo=` (names in `shapes.js` and `materials.js`).

`<main>` holds the scenes first, then the words, Previous and Next on top. Each scene fills the
page:

```html
<div class="scene" id="NAME-scene"><div class="lens">
  <div id="NAME-field" tabindex="0" role="group" aria-label="…" aria-describedby="NAME-gestures">
    <canvas id="NAME" aria-hidden="true"></canvas>
  </div>
  <p id="NAME-gestures" class="sr-only">How to use it, by mouse, touch and keyboard.</p>
</div></div>
```

The stage loads a background's code only when it is needed and mounts it once. After
that it can be entered and left any number of times. `src/NAME/main.js` exports:

```js
export async function mount(){
  // Set up here, but draw nothing on a loop until enter().
  return {
    async prepare(){}, // optional: be ready to draw at the current page size
    enter(late){},     // start. Resolve when the words may come in. `late` means skip any intro
    settled(){},       // optional: a second after arriving
    leave(){}          // stop every loop, sound and held pointer. It may be entered again
  }
}
```

If it can't run, for example without WebGL, `mount()` must still return `enter` and
`leave` and show a quiet still image, so the page works.

`html[data-scene]` names the current background, `html[data-swap]` is set during a
transition, and `html[data-arrival]` tracks the first arrival (`loading`, `scene`,
`profile`).

## Adding a background

1. `index.html`: add the scene markup before `.profile`, and the name to `worlds` in
   the script in `<head>`. If its page isn't black, add its colour to the inline
   `<style>` and set `theme-color` beside the existing goo line, or it flashes black.
2. `src/stage/main.js`: add it to `WORLDS`.
3. `src/stage/style.css`: import `src/NAME/style.css`, add the scene to the visibility
   rule beside `#orbit-scene` and `#goo-scene`, and to the arrival animation if it
   should fade in. If the page is light, follow the `[data-scene=goo]` rules.
4. `src/NAME/`: `main.js` and `style.css`, with everything else it needs. Give the scene
   element a background colour, which the browser bar takes on. Start ids and selectors
   with the name, because every background shares one document.
5. If it has buttons of its own, use the `.boxed` class, put them inside its scene, and
   add them wherever `#switch`, `#shape` and `#style` are listed in `src/stage/main.js`
   and `src/stage/style.css`, so they arrive with the words.

Once it is in `WORLDS` it is public as soon as it reaches `main`. Until Andrew wants
that, keep it on a branch and open it with `?scene=NAME`.

## What a background should do

- Look good behind and around the text, at desktop, tablet and phone sizes. The text is
  on the left: wordmark mid-height and the rest at the bottom on wide pages, wordmark at
  the top on phones. Measure elements marked `data-text` instead of hard-coding this.
- Leave the text's links, Next and Previous easy to click. A custom cursor gives way to the
  normal pointer near them.
- Keep the page clean: no visible instructions, no names of options, few controls.
  Instructions go in the `sr-only` paragraph.
- Respond to mouse, touch and keyboard. Listeners on `document` do nothing unless this
  background is the one showing.
- To answer to a phone being tipped, use `Tilt` from `src/stage/tilt.js`: `start()` in
  `enter()`, `stop()` in `leave()`. iPhones ask permission on the first touch, so it must
  also work without.
- On phones, the foot of anything in the bottom right corner sits at
  `max(var(--corner),env(safe-area-inset-bottom))`, level with the last line of the text.
- Respect `prefers-reduced-motion`.
- Stay smooth. Stop drawing when it is left or the tab is hidden, and lower the
  resolution on slow machines. No flashes or flicker.

## Working here

- `npm run dev` starts Vite. In the Claude app, use the `site` entry in
  `.claude/launch.json` (port 5183). `npm run build` writes `dist/`, which git ignores.
- Plain JavaScript modules and CSS, no framework. Match the compact style and the short,
  plain comments already there.
- There are no automated tests. Check in a browser, on desktop and phone sizes: open
  `/?scene=NAME`, press Next all the way round and Previous back again, and
  look for console errors.
- Check the words haven't moved. Run this in the console on `/?scene=orbit` and on
  `/?scene=NAME` at the same window size, once the words are up. The results must match:

  ```js
  JSON.stringify([...document.querySelectorAll('[data-text],.former h2,.socials a')].map(e=>{const b=e.getBoundingClientRect();return [e.textContent.trim()||'wordmark',...[b.x,b.y,b.width,b.height].map(Math.round)]}))
  ```

- Several agents may be working in this folder at once. Leave changes you didn't make,
  stage files by name, and never use `git add -A` or discard someone else's work.
- Start new work on a new branch from `origin/main`. Commit, push or open a pull request
  only when Andrew asks.
- **Merging to `main` publishes to andrewsloan.com**, through Vercel. Every pull request
  gets a preview build. Merge only when Andrew asks for it to go live.
- The repository is public. Keep secrets and private details out of it.

## Everything else in the repo

- `public/`: copied to the site as is. It includes the old blog and `work/` pages, whose
  addresses must keep working, plus fonts, redirects and sitemaps.
- `blog/`, `orbit/`: pages built by Vite. `orbit/media/` also holds the wordmark and icon.
- `lab/`: old private addresses. `lab/goo/` only redirects to the homepage. Don't start
  new backgrounds here.
- `vercel.json`: redirects and headers. `LAUNCH.md`: notes from the move off WordPress.
- `concepts/`, `concepts.html`, `reference/`, `img/`, `tools/` and the loose files in
  `src/` (`main.js`, `sky.js` and so on): earlier studies. They aren't part of the site.

Keep this file true. If you change how backgrounds plug in, update it in the same change.
