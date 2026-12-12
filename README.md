# Nuclear Energy Relief Map

An interactive 3D relief map of the world. Each country rises according to how much electricity it generates from nuclear power; a slider moves through the years.

- **Height** = √(TWh), scaled against the largest value in any year, so heights are comparable across the whole timeline. Each country is a raised block, lit from one side so it casts a shadow.
- **Colour** runs from deep pool blue to white-hot with height, so the biggest producers glow brightest. **Grey** means no data for that year (not zero). The legend shows the exact map colour at 0, 50, 100, 250, 500 and 750 TWh.
- The timeline along the bottom is a chart of world nuclear output (Chernobyl and Fukushima are marked). Click or drag on it to change the year, or press Play.
- Hover a country for its output and world rank. Drag to rotate and scroll to zoom (the camera turns in place; it does not pan across the world). "Top view" looks straight down so small countries (Belgium, the Netherlands) are not hidden behind tall neighbours; "Reset view" goes back to the tilted view.

No build step, no npm at runtime, no CDN: it is a folder of static files.

## Run locally

Browsers block ES modules and `fetch` on `file://`, so serve the folder:

```powershell
python -m http.server 8000
```

Then open <http://localhost:8000>. (`npx serve` works too.)

## Deploy

Everything uses relative URLs, so it works from the root of a domain or a sub-path.

- **GitHub Pages:** push this repo to GitHub, then Settings → Pages → "Deploy from a branch" → `main` / root.
- **Netlify:** drag the project folder onto <https://app.netlify.com/drop>. No build command; publish directory is the folder itself.
- **Anywhere else:** upload the files (`index.html`, `style.css`, `src/`, `vendor/`, `data/`) to any static host.

## Update the data

Replace `data/electricity-generation-from-nuclear.csv` with a newer export that has the same columns (`Entity,Code,Year,Nuclear`, values in TWh). The slider range, colour scale and rankings are computed from the file. Aggregates (codes starting `OWID_`, `EMBER_`, `EI_`, or empty) are ignored, except Kosovo (`OWID_KOS`), the Soviet Union (`OWID_USS`) and the world total (`OWID_WRL`), which are used.

## About the data

- Grey countries have no row for that year. Ukraine, for example, has no data after 2022; many small countries only appear from 1985.
- Slovenia starts in 1990 and Armenia in 2000, although both operated reactors earlier (under Yugoslavia and the USSR). The map shows the file as it is.
- 1965–1984: the Soviet Union is reported as one total, so all 15 successor states are drawn at that value and hover as "USSR". From 1985 they split into their own values.
- The slider starts in 1965, the first year in which at least 10 countries report. The UK alone reports in 1955–64 and those years are not shown.
- The final year is incomplete (fewer countries have reported), so more of the map is grey in 2025.
- Country outlines are Natural Earth 110m (public domain). France is drawn without its overseas territories, which would otherwise rise with the mainland, and Crimea is drawn as part of Ukraine because the data counts it there.

## Tests

```powershell
node --test tests/
```

Covers CSV parsing, dataset queries (including missing-data and USSR years), the scale helpers, the timeline chart helpers, Play-button year stepping, country geometry and Crimea/France fixes. The final rendering is checked by eye in a browser.

## Layout

```
index.html, style.css
src/   data.js (CSV + queries) · scale.js (height/colour/legend) · timeline.js (Play)
       chart.js (world-output timeline path, ordinals)
       geo.js (GeoJSON -> extruded country meshes) · scene.js (renderer, lights, camera)
       ui.js (overlay) · main.js (wiring)
vendor/  three.js and OrbitControls (vendored), fonts/ (Archivo, OFL)
data/    the CSV and countries.geojson
```
