# Amordad · امرداد

Amordad helps citizens, gardeners and planners across **Iran** plant **native, climate-resilient species** in the right place, so green spaces give more shade, cleaner air and food while using far less water. The site works in Persian (right to left, default) and English.

## Pages

| Page | What it does |
| --- | --- |
| Home (`/fa`, `/en`) | Introduces Amordad in the palette and identity of the vision deck. |
| Native plants (`/plants`) | Seven climate zones of Iran on a map. Each zone lists its native trees, shrubs and groundcovers with distribution, water needs (WUCOLS), irrigation methods, soil needs, tolerances and planting months. `/plants/all` lists all 126 plants, including fruit trees, citrus, vegetables and field crops, with planting calendars, varieties and harvest ranges. |
| Soils (`/soils`) | Eleven WRB reference soil groups with USDA equivalents: where they occur in Iran, characteristics, suitable plants and irrigation. |
| My land (`/my-land`) | Define land by drawing or by coordinates, add existing trees, declare water sources (well hours, network turns, municipal, seasonal, rainwater), pick a land use and priorities, then get a site assessment, ranked species, editable plant numbers with reasons, six explained layouts, a seasonal 3D model (blossom, fruit, autumn colour, bare winter) with a 50-year timeline, min–max harvest ranges, a monthly water balance and an irrigation design. Plans are saved in the browser. |
| My city (`/my-city`) | Heat, air pollution, tree cover and greening-priority maps for five cities, the top hotspots, suitable street trees, live air quality, and a link to plan planting at any spot. |
| Contact (`/contact`) | Collaboration message and placeholder contact details. |
| Sources and methods (`/sources`) | Every reference, formula and limitation. |

## How My Land works

1. **Assess.** Climate from Open-Meteo (ERA5), last five full years: monthly temperatures, rainfall, reference evapotranspiration and record extremes; Köppen-Geiger class computed from them. Soil from ISRIC SoilGrids: clay, sand and pH at 5 to 15 cm plus the most likely WRB group. The climate zone is the nearest reference city. If a service is down, long-term zone normals are used and the page says so.
2. **Recommend.** Each species is checked against hard limits (record cold, heat, salinity, soil depth, pH, water in very arid sites) and scored for the chosen goals. Every reason is shown.
3. **Lay out.** Suggested numbers come from space and water, and can be edited. Six layouts are ranked by the chosen priorities and land use; open areas and paths stay clear.
4. **Forecast.** Growth follows a Chapman-Richards curve with slow, likely and fast scenarios. Canopy cover, pollution removal (Nowak et al. 2006) and carbon uptake (Nowak et al. 2013) are given as ranges. Harvests are min–likely–max ranges per plant or per m², labelled as estimates, never guarantees.
5. **Water.** FAO-56: ET0 × plant factor × canopy area minus effective rain, balanced month by month against the declared water sources and a rain tank, compared with a lawn of the same size.

## Publishing on GitHub Pages (free)

The workflow in `.github/workflows/pages.yml` builds the site as static files and publishes it on every push to `main`.

1. In the repository on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions** (one time).
2. Merge to `main`, or run the workflow by hand from the **Actions** tab.
3. The site appears at `https://<user>.github.io/amordad/` and opens in Persian.

To try the static build locally: `NEXT_PUBLIC_BASE_PATH=/amordad npm run build:pages`, which writes `out/`.

## Running locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev      # http://localhost:3000 (redirects to /fa)
npm test         # unit tests for the science and planning logic
npm run lint
npm run build
```

There is no backend. Climate and soil data are fetched from the browser and plans live in `localStorage`, so the site can be hosted as a static Next.js app (see Publishing on GitHub Pages above).

## Project layout

| Path | What it holds |
| --- | --- |
| `src/app/[lang]/` | Pages, one tree per language (`fa`, `en`) |
| `src/data/` | Species (126), cities, zones, soils, irrigation methods, crops, sources, Iran outline |
| `src/lib/` | Pure TypeScript logic: climate, assessment, recommendations, layout, forecasts, saved plans |
| `src/i18n/` | All Persian and English text |
| `src/components/` | Site chrome, plant and soil explorers, and the My Land map, 3D scene and results |

## Data status and limitations

The plant and soil data were compiled from published floras, FAO and university sources listed on the Sources page. Every species has `"verified": false` until a botanist reviews it. Yield bounds around the published averages, and the use of US pollution-removal rates for Iran, are documented assumptions. Corrections are very welcome as pull requests; `npm test` checks the data is well formed.

## Data sources

- Map tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors; Iran outline from Natural Earth
- Climate: [Open-Meteo](https://open-meteo.com/) historical weather API (CC BY 4.0)
- Soil: [ISRIC SoilGrids](https://soilgrids.org/) (CC BY 4.0)
- Full reference list: `src/data/sources.json` and the Sources page
