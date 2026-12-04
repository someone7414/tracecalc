# TraceCalc

A free PCB trace width calculator (IPC-2221) in plain HTML/CSS/JS. It has no build step and no dependencies.

Live at https://someone7414.github.io/tracecalc/

## Setting up affiliate links and Buy Me a Coffee

Open `app.js` and fill in the `CONFIG` block at the top:

```js
buyMeACoffee: 'your-bmc-username',
affiliates: [
  { name: 'JLCPCB', ..., url: 'https://your-jlcpcb-referral-link' },
  { name: 'PCBWay', ..., url: 'https://your-pcbway-referral-link' }
]
```

Anything left empty stays hidden. You can add more entries (e.g. Digi-Key, Mouser) in the same format.

## Files

- `index.html`: page structure, SEO tags, ad slots (hidden)
- `style.css`: light and dark theme (copper accent in `--accent`)
- `app.js`: settings (`CONFIG`), math, EN/繁中 text (`I18N`), shareable URL state

## Turning on ads later

Remove the `hidden` class from `#ad-top` and `#ad-bottom` in `index.html`, then paste in your AdSense code. AdSense needs a custom domain. GitHub Pages doesn't allow sites whose main purpose is commercial transactions or SaaS, so move to Cloudflare Pages before you add a paid tier.

## Adding a new tool

Copy `index.html` to e.g. `impedance.html`, add a link to it in the `.tools-nav` section of every page, and give it its own JS file.

## Testing the math

```
node -e "const m=require('./app.js'); console.log(m.solveLayer({...m.DEFAULTS},'external'))"
```
