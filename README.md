# Prime numbers

An interactive art piece: up to **one million prime numbers** drawn as dots on a spiral whose turning angle you can change, animate, or tie to the clock. It runs in the browser with WebGL, has no dependencies and needs no build step.

*Ismael Faro, Prime Visual Exploration.*

## What it shows

Every integer gets a place on a spiral. Only the primes are drawn. Changing the spiral's angle makes hidden structure in the primes appear and disappear.

- **Ulam mode (variable turn).** Integers run along straight segments of length 1, 1, 2, 2, 3, 3, … and the path turns by an angle **α** at every corner. At α = 90° this is the classic [Ulam spiral](https://en.wikipedia.org/wiki/Ulam_spiral), with its diagonal lines of primes. Other angles give other patterns.
- **Polar mode.** Integer *n* sits at angle *n·θ* and at distance √*n* (or *n*) from the center. At the golden angle (≈137.5°) this is the sunflower-like [Vogel spiral](https://en.wikipedia.org/wiki/Fermat%27s_spiral). Changes of θ in the fourth or fifth decimal reshape the whole figure.
- **3D relief.** Each dot is raised by how fast it moves when the angle changes. Slow dots stay on the floor and fast ones rise.

- **Diffraction (polar mode).** An optional bar chart of how strongly the figure lines up in *m* directions, for *m* = 1 to 64. At angles 360°·a/q the orders that are multiples of *q* light up.

Color schemes: uniform, by order, by last digit (1/3/7/9), twin primes, and by speed.

### Prime search

A second tab, next to the spiral, with thirteen views:

- **Finding primes:** the sieve of Eratosthenes, counting the primes (π(x) against x / ln x and Li(x)), gaps between primes.
- **Hidden biases:** the prime race (Chebyshev), last digits of consecutive primes (Lemke Oliver & Soundararajan), Goldbach's comet.
- **Research frontier:** zeta zeros, primes as a crystal (Torquato), Sato–Tate, Gaussian primes (Green & Sawhney), partitions that detect primes (Craig, van Ittersum & Ono), primes in arithmetic progression (Green & Tao), and a static 3D prime-helix interference sieve where each prime coils around the number line through its multiples and interference peaks reveal the untouched "holes" (new primes). A "view" slider turns the camera from the side to looking straight down the number line, where every turn of every helix shows as a circle.

## Running locally

The page uses ES modules, so it must be served over HTTP. Opening `index.html` directly from disk (`file://`) will not work.

```sh
npm start            # python3 -m http.server on http://localhost:8000
# or
npm run dev          # Cloudflare's local server (wrangler dev)
```

Any static file server pointed at `public/` will also work.

### Single file, no server

```sh
npm run build        # writes dist/primes.html
```

`dist/primes.html` is the whole piece in one file. It opens with a double-click and works offline. It is generated from `public/`, so edit the sources there and build again. It needs a browser with import maps (Safari 16.4+, Chrome 89+, Firefox 108+).

## Controls

The left panel has every setting. Shortcuts:

| Key / gesture | Action |
|---|---|
| Space | Play or pause the angle animation |
| ← → | Change the angle (Shift ×10, Alt ÷10) |
| ↑ ↓ | Dot size |
| Q / E | Rotate the view |
| + / − | Zoom |
| M | Switch between Ulam and polar |
| 3 | Toggle the 3D relief |
| H | Hide or show the controls |
| F | Fullscreen |
| S | Save the canvas as a PNG |
| R | Reset the view |
| Drag | Pan (in 3D: orbit; hold Shift to pan) |
| Wheel | Zoom toward the cursor |
| Double-click | Reset the view |

In the Prime search tab, Space pauses or plays the view, R restarts it, and H and F work as above. The other shortcuts are off.

Hovering over a dot shows the prime, its index, and (in 3D or speed coloring) its relative speed.

### Clock mode

"Tie the angle to the clock" makes the angle a function of the real date and time: one full turn takes a set number of days from a chosen start date. The figure keeps its place across reloads and stays in sync on different screens, which suits a long-running installation.

## Sharing a view

The whole state is kept in the URL hash, so any view can be bookmarked or shared. Only values that differ from the defaults are written. For example:

```
#m=polar&n=1000000&col=speed&v3=1
```

Add `clean` (in the hash, or `?clean` in the query) to open the piece with no controls and no angle readout, for display:

```
https://<your-domain>/#clean&n=1000000
```

<details>
<summary>All hash parameters</summary>

| Key | Meaning | Key | Meaning |
|---|---|---|---|
| `m` | mode: `ulam` / `polar` | `sz` | dot size (px) |
| `au` | Ulam turn angle (°) | `al` | opacity (0–1) |
| `ap` | polar step angle (°) | `n` | number of primes (1–1,000,000) |
| `su` / `sp` | animation speed (°/s) per mode | `col` | `uniform` `order` `digit` `twins` `speed` |
| `d` | direction (`1` / `-1`) | `tr` | trail (0–1) |
| `play` | animating (`1`) | `att` | dim dense areas (`0`/`1`) |
| `rad` | polar radius: `sqrt` / `lin` | `path` | draw the spiral path |
| `rot` | view rotation (°) | `hud` | show the angle readout |
| `spin` | auto-rotation (°/s) | `ttl` | show the title |
| `z` | zoom | `ui` | show the controls |
| `px` / `py` | pan (px) | `v3` | 3D relief |
| `fit` | auto-fit | `tilt` / `h` / `g` | 3D tilt, height, height curve |
| `df` | diffraction spectrum, polar mode (`1`) | `tab` | visible tab: `spiral` / `search` |
| `viz` | Prime search view: `sieve` `count` `gaps` `race` `digits` `goldbach` `zeta` `crystal` `satotate` `gauss` `partitions` `progressions` `helix` | `cols` | columns of the sieve (6–210) |
| `c` | pin center to spiral start | `ck` / `t0` / `a0` / `days` | clock mode, start time (ms), start angle, days per turn |

</details>

## How it works

- **Data.** On load, a sieve of Eratosthenes over the odd numbers up to 15,485,863 yields the first million primes (≈100 ms). For each prime the code also stores which spiral segment it falls on and its offset along it.
- **GPU placement.** Positions are not computed per dot in JavaScript. Each frame, a small table of size 256×64 is rebuilt: segment corners and directions in Ulam mode, or two rotation tables (`n = 4096·a + b`) in polar mode. The table is uploaded as a float texture, and the vertex shader places each of the million points from two fixed indices. Moving the angle costs about the same with 1,000 or 1,000,000 primes.
- **Fallbacks.** Without float vertex textures, positions are computed in JavaScript and uploaded each frame. Without WebGL, a 2D canvas draws the dots, with no 3D or speed coloring. The canvas's `data-engine` attribute reports which path is active (`gpu`, `webgl`, `2d`).
- **Speed / 3D height.** Each point's speed is the derivative of its position with respect to the angle. It is computed analytically next to the position, which gives the 3D height and the speed colors.
- **Density.** When very many dots overlap, each dot is made more transparent so the image does not wash out to white. Opacity comes back as you zoom in.

## Project layout

```
public/                 everything that gets deployed
  index.html            markup and the pre-paint "clean" check
  css/style.css
  js/
    main.js             entry point: boot + animation loop
    primes.js           sieve and spiral segment data (no DOM)
    palette.js          color schemes and per-prime color bins (no DOM)
    state.js            state, spiral modes, URL hash (no DOM)
    model.js            geometry: positions, speeds, bounds (no DOM)
    shaders.js          GLSL sources
    renderer.js         WebGL / 2D drawing, viewport, view transform
    clock.js            clock mode
    diffraction.js      diffraction spectrum overlay
    views.js            the thirteen Prime search views (no DOM)
    search.js           Prime search tab: canvas, loop and controls
    controls.js         panel wiring and UI sync
    pointer.js          pan/orbit/zoom and hover tooltip
    keyboard.js         shortcuts
scripts/build.js        packs public/ into dist/primes.html
test/model.test.js      Node tests for the DOM-free modules
test/build.test.js      Node test for the standalone build
wrangler.jsonc          Cloudflare Workers static-assets config
```

## Tests

```sh
npm test
```

The tests check the sieve (including the 1,000,000th prime), the segment data, the classic Ulam layout at 90°, the polar incremental rotation against a direct computation, URL-hash parsing, and the Prime search views (prime counts, Li(x), the partition formula, and that every view draws), and that the standalone build is self-contained. They need Node 20+ and nothing else.

## Deploying

The site is deployed as static assets on Cloudflare Workers. Only `public/` is uploaded.

```sh
npm run deploy       # npx wrangler deploy
```

Any other static host works too: publish the `public/` folder.

## Browser support

Any current browser with WebGL. Touch is supported: drag to pan, and on narrow screens the panel docks at the bottom. `prefers-reduced-motion` disables panel transitions.
