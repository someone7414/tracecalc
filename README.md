# TraceCalc

A free PCB trace width calculator (IPC-2221) in plain HTML/CSS/JS. It has no build step and no dependencies.

## Deploy to GitHub Pages

1. Create a new public repo named `tracecalc` on GitHub.
2. Upload every file in this folder to the repo root, including `.nojekyll`.
3. In the repo, open **Settings → Pages** and set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, then click Save.
4. About a minute later the site is live at `https://YOUR-USERNAME.github.io/tracecalc/`.
5. Replace `YOUR-USERNAME` in `index.html` (the canonical link and the footer GitHub link) with your username.

## Files

- `index.html`: page structure, SEO tags, ad slots (hidden)
- `style.css`: light and dark theme (copper accent in `--accent`)
- `app.js`: math, EN/繁中 text (`I18N`), shareable URL state

## Turning on ads later

Remove the `hidden` class from `#ad-top` and `#ad-bottom` in `index.html`, then paste in your AdSense code. GitHub Pages doesn't allow sites whose main purpose is commercial transactions or SaaS, so move to Cloudflare Pages before you add a paid tier.

## Adding a new tool

Copy `index.html` to e.g. `impedance.html`, add a link to it in the `.tools-nav` section of every page, and give it its own JS file.

## Testing the math

```
node -e "const m=require('./app.js'); console.log(m.solveLayer({...m.DEFAULTS},'external'))"
```
