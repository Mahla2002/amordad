# Amordad · امرداد

Amordad helps citizens, gardeners and planners across **Iran** plant **native, climate-resilient species** in the right place, so green spaces give more shade, cleaner air and food while using far less water. The site works in Persian (right to left, default) and English.

## Pages

| Page | What it does |
| --- | --- |
| Home (`/fa`, `/en`) | Introduces Amordad in the palette and identity of the vision deck. |
| Native plants (`/plants`) | Seven climate zones of Iran on a map. Each zone lists its native trees, shrubs and groundcovers with distribution, water needs (WUCOLS), irrigation methods, soil needs and tolerances. |
| Soils (`/soils`) | Eleven WRB reference soil groups with USDA equivalents: where they occur in Iran, characteristics, suitable plants and irrigation. |
| My land (`/my-land`) | Define land by drawing or by coordinates, add existing trees, choose goals, then get a site assessment, ranked species, a planting layout, an interactive low-poly 3D model with four seasons and a 50-year timeline, forecasts with uncertainty ranges, orchard yield ranges, and a watering schedule. Plans are saved in the browser. |
| Contact (`/contact`) | Collaboration message and placeholder contact details. |
| Sources and methods (`/sources`) | Every reference, formula and limitation. |

## How My Land works

1. **Assess.** Climate from Open-Meteo (ERA5), last five full years: monthly temperatures, rainfall, reference evapotranspiration and record extremes; Köppen-Geiger class computed from them. Soil from ISRIC SoilGrids: clay, sand and pH at 5 to 15 cm plus the most likely WRB group. The climate zone is the nearest reference city. If a service is down, long-term zone normals are used and the page says so.
2. **Recommend.** Each species is checked against hard limits (record cold, heat, salinity, soil depth, pH, water in very arid sites) and scored for the chosen goals. Every reason is shown.
3. **Lay out.** Trees and shrubs are spread over the site by canopy size, kept clear of existing trees.
4. **Forecast.** Growth follows a Chapman-Richards curve with slow, likely and fast scenarios. Canopy cover, pollution removal (Nowak et al. 2006) and carbon uptake (Nowak et al. 2013) are given as ranges. Orchard yields only cover pistachio, pomegranate, almond, fig and barberry, scaled from published Iranian averages, and are labelled as estimates, never guarantees.
5. **Water.** FAO-56: ET0 × plant factor × canopy area minus effective rain, compared with a lawn of the same size.

## Running locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev      # http://localhost:3000 (redirects to /fa)
npm test         # unit tests for the science and planning logic
npm run lint
npm run build
```

There is no backend. Climate and soil data are fetched from the browser and plans live in `localStorage`, so the site can be hosted as a static Next.js app.

## Project layout

| Path | What it holds |
| --- | --- |
| `src/app/[lang]/` | Pages, one tree per language (`fa`, `en`) |
| `src/data/` | Species (86), zones, soils, irrigation methods, crops, sources, Iran outline |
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
