# curswarm

A swarm of multiplayer cursors that makes things out of real HTML: drawing the boxes, typing the text, placing the images and option-dragging the copies. Point it at a page you already have, or hand it something new to build. Play it, reverse it, or tie it to scroll. No dependencies, about 10 KB gzipped.

```bash
npm install curswarm
```

**[See it live: vasiniks.github.io/curswarm](https://vasiniks.github.io/curswarm/)**

[![The demo site: cursors build a headline and a colourful working dashboard on a slowly moving mesh of triangles, the floor breaks along the lines of the mesh, and the camera flies over every page](docs/preview.webp)](https://vasiniks.github.io/curswarm/)

## Demo site

[The demo site](https://vasiniks.github.io/curswarm/) is built in front of you by a small crew of named cursors. The page stands on a slowly moving mesh of triangles, where the rest of the swarm sits and waits until there is something to carry. From one corner of every layer grows a crystal of coloured triangles. It scrolls by itself, at one easy pace, and waits at every page until the crew is done. Take over whenever you like; leave it alone for a while and it goes on. Five layers, and four ways to get from one to the next:

- **Canvas:** every few seconds a cursor moves one of the dividers between the words, and the letters stretch to fill the room. Drag them yourself, too. Beside them the crew makes four sample pages, one after another: a dashboard with a chart, a print shop with a basket, a week planner and a six-track beat machine. They all work: change the time span, fill the basket, plan an hour, play the beat. Then the floor breaks along the lines of the mesh, and the swarm sets the same pieces down again as the next page.
- **Moves:** drawing, typing, placing and copying, each on a real piece of interface: an app window, a workshop programme, a field guide and a quilt. A giant cursor drags the next layer open.
- **Scroll:** the page of a museum builds as you scroll down and comes apart as you scroll up, beside its live timeline. The next layer is pulled over it like a sheet.
- **Play:** type your own words, pick the cursors, seconds and order, and copy the code. Then the camera pulls back over the whole canvas.
- **Docs:** every control and option.

The site always plays its animations, also for visitors who prefer reduced motion. The library itself respects that setting unless you pass `reducedMotion: 'ignore'`.

Its source is in [`site/`](site), and every push to `main` that passes the tests is published. To run it yourself:

```bash
git clone https://github.com/Vasiniks/curswarm.git
cd curswarm
npm install
npm run dev
```

Then open the address it prints. `npm run build:site` writes a static copy to `site/dist` that works from any host or folder. Every [Actions run](https://github.com/Vasiniks/curswarm/actions) also has the built site attached as a download.

## Quick start

```js
import { curswarm } from 'curswarm'

const swarm = curswarm('#hero')
await swarm.play()
```

To make something that is not on the page yet:

```js
await swarm.make('<h1>Hello</h1><p>Built while you watch.</p>')
```

The old content is taken apart first. `make()` also takes elements, so buttons keep their listeners and work as soon as they stand. A string is read as HTML, so escape anything that came from a visitor.

Or without writing any JavaScript:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/curswarm"></script>

<main data-curswarm>Your page, unchanged</main>
```

`data-curswarm` builds when scrolled into view, `data-curswarm="load"` straight away, `data-curswarm="scrub"` as you scroll. `data-cursors`, `data-duration`, `data-order`, `data-names` and `data-colors` work too.

In React:

```jsx
import { useCurswarm } from 'curswarm/react'

const [ref, swarm] = useCurswarm({ autoplay: 'visible' })
return <section ref={ref}>…</section>
```

## Controls

| | |
| --- | --- |
| `play()` | Build the page. The promise resolves when it is finished. |
| `make(content)` | Take the old content apart and build this instead: an HTML string, an element, or a list of them. Called again before it is done, the latest wins. |
| `reverse()` | Take it apart again. |
| `pause()` `restart()` `finish()` | Hold, start over, or show the finished page now. |
| `seek(0.5)` | Jump to any moment from 0 to 1. |
| `scrub(fn?)` | Tie the build to scrolling, or to your own function returning 0 to 1. Returns a function that lets go. |
| `set(options)` | Change options while it runs. |
| `refresh()` | Measure again. Happens by itself when the target changes size. |
| `on(event, fn)` | `ready`, `progress`, `play`, `pause`, `done`. Returns a function that stops listening. |
| `destroy()` | Remove every trace. |
| `progress` `playing` `duration` `lanes` | Where it is, and who does what when. |

## Options

| Option | Default | |
| --- | --- | --- |
| `cursors` | `'auto'` | How many work at once. |
| `duration` | `'auto'` | Seconds for the whole build, whatever the page size. |
| `autoplay` | `false` | `true`, or `'visible'` to wait until it is on screen. |
| `order` | `'reading'` | `'center'`, `'scatter'`, or `(job) => number`. |
| `names` | 12 names | `false` hides the tags. |
| `colors` | 8 colors | |
| `scale` | `1` | Cursor size. |
| `trail` | `true` | Comet trails behind the cursors. |
| `flock` | `2` | Small, faint companions behind each cursor. `0` for none. |
| `blueprint` | `false` | `true`, or a color, outlines everything that is still to be built. |
| `sound` | `false` | Synthesised clicks and key taps. |
| `shy` | `true` | Cursors step aside for the visitor's pointer. |
| `seed` | `7` | Same seed, same choreography. |
| `reducedMotion` | `'respect'` | `'ignore'` plays even for visitors who prefer reduced motion. |
| `layer` | `document.body` | Where the cursor canvas goes. |

In your markup, `data-curswarm-ignore` leaves an element alone and `data-curswarm-whole` places it in one piece.

## What changed from swarm-cursors-js

Curswarm started from [swarm-cursors-js](https://github.com/surfsky/swarm-cursors-js) and was rewritten.

| | swarm-cursors-js | curswarm |
| --- | --- | --- |
| What gets built | A lookalike drawn over the page | The page itself, revealed in place |
| Text | Laid out again, so lines can shift | Yours, never moves |
| Timeline | Runs forward, a little different each time | Fixed: seek, reverse, pause, scrub |
| Length | Speed multiplier | Seconds |
| `play()` | Resolves when it starts | Resolves when it is finished |
| New content | No | `make()` builds any HTML in place |
| Copies | The box only | The whole element, contents included |
| Resizing | Not followed | Measured again, keeps its place |
| Types, npm package, React hook | No | Yes |

The original's built-in control panel is not included. `lanes`, `progress` and `seek` are enough to build your own.

## How it works

1. **Read.** Walk the target and list everything that paints: boxes, text, media, and siblings that match.
2. **Plan.** Hand each piece to a cursor, respecting what must exist first. The result is a fixed timeline.
3. **Reveal.** A shared stylesheet hides unbuilt boxes. Untyped letters are painted transparent with the CSS Custom Highlight API, so the text nodes are never touched. The cursors are drawn on one canvas no larger than the screen.

Browsers without the Highlight API show each text block at once instead of letter by letter.

## Good to know

- With `autoplay`, a page can flash before the script runs. Hide the target in your own CSS until then if that matters.
- While it builds, elements carry a temporary `data-curswarm-job` attribute, and some a temporary `clip-path` or `translate`.
- An element's own CSS animations keep running.

## Development

```bash
npm install
npm run dev            # the website
npm test               # scheduler tests
npm run test:browser   # real-browser tests (npx playwright install chromium first)
npm run build          # library to dist/, website to site/dist/
```

`node scripts/shoot.mjs <dir>` takes screenshots of the running site, `node scripts/preview.mjs <dir>` saves the frames for the preview above, and `node scripts/perf.mjs` measures frame times.

## Credits

The idea comes from [Joel Califa's Swarm](https://califa.github.io/swarm-site/) and [DhvanilPatel's swarm-cursors](https://github.com/DhvanilPatel/swarm-cursors), by way of [surfsky's swarm-cursors-js](https://github.com/surfsky/swarm-cursors-js) (MIT). The website uses plates from Ernst Haeckel's *Kunstformen der Natur* (public domain, via Wikimedia Commons) and the fonts Anybody and Martian Mono (SIL Open Font License).

MIT licensed.
