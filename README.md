# TraceCalc

Free engineering calculators in plain HTML/CSS/JS: a PCB trace width calculator and a battery pack sizing calculator. It uses IPC-2152 by default (through the Brooks & Adam 2015 curve fit) and keeps IPC-2221 for comparison. It has no build step and no dependencies.

Live at https://someone7414.github.io/tracecalc/

## Affiliate links

Open `app.js` and fill in the `CONFIG` block at the top:

```js
affiliates: [
  { name: 'PCBWay', ..., url: 'https://your-pcbway-referral-link' }
]
```

Entries with an empty url stay hidden. You can add more entries (e.g. Digi-Key, Mouser) in the same format.

## Buy Me a Coffee

The floating widget script is at the end of `index.html`, just before `</body>` (id `oscarkuo`). It stays fixed in the bottom-right corner. Edit its `data-` attributes to change the color, position or margins.

## Files

- `index.html`: page structure, SEO tags, ad slots (hidden), Buy Me a Coffee floating widget
- `style.css`: light and dark theme (copper accent in `--accent`)
- `app.js`: affiliate links (`CONFIG`), math, EN/繁中 text (`I18N`), shareable URL state
- `battery.html` / `battery.js`: battery pack calculator (S×P from targets, or pack specs from S×P). Cell presets are in `PRESETS` at the top of `battery.js`

## Turning on ads later

Remove the `hidden` class from `#ad-top` and `#ad-bottom` in `index.html`, then paste in your AdSense code. AdSense needs a custom domain. GitHub Pages doesn't allow sites whose main purpose is commercial transactions or SaaS, so move to Cloudflare Pages before you add a paid tier.

## Adding a new tool

Copy `index.html` to e.g. `impedance.html`, add a link to it in the `.tools-nav` section of every page, and give it its own JS file.

## Testing the math

```
node -e "const m=require('./app.js'); console.log(m.solveLayer({...m.DEFAULTS},'external'))"
node -e "const b=require('./battery.js'); console.log(b.solve({...b.DEFAULTS}))"
```
