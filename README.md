# Amordad · امرداد

Amordad helps citizens, gardeners and city planners in arid and semi-arid regions plant **native, drought-resilient species** in the right place, so green spaces give more shade and cooling while using far less water.

The first version covers **Tehran and the central Iranian plateau** and works in Persian (right to left) and English.

## How it works

1. **Define.** Draw your land boundary on the map.
2. **Assess.** Amordad looks up the site's climate (last three years from Open-Meteo: temperatures, rainfall and reference evapotranspiration) and soil (ISRIC SoilGrids: clay, sand, pH). You add what data cannot see: soil depth, salinity, wind exposure and your goal (shade or water saving).
3. **Recommend.** Every species in the open dataset is scored against the site with transparent rules. Species that cannot survive a hard limit (too little soil, too much salt, too thirsty for the climate) are excluded, and each pick lists its reasons.
4. **Act.** A blueprint places trees on the sunny south and west sides, spaced by canopy size, fills gaps with shrubs, and estimates groundcover. A monthly watering schedule is derived from local evapotranspiration, and water use is compared with a lawn of the same size. The page prints cleanly or saves as PDF.

## Running locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # unit tests for assessment, recommendations and blueprint
npm run lint
npm run build
```

There is no backend or database yet. Climate and soil data are fetched directly from the browser, and the app can be hosted as a static Next.js site (for example on Vercel).

## Project layout

| Path | What it holds |
| --- | --- |
| `src/data/species-iran-central.json` | The open species dataset |
| `src/lib/assessment.ts` | Climate and soil lookups, with a Tehran fallback if a service is down |
| `src/lib/recommend.ts` | Species scoring and palette selection |
| `src/lib/blueprint.ts` | Plant placement and watering schedule |
| `src/lib/i18n.ts` | Persian and English text |
| `src/components/` | Map (MapLibre + Terra Draw) and the planner UI |

## Contributing species data

The dataset is a **first draft**: values were compiled from general knowledge and every entry has `"verified": false`. The most valuable contribution right now is review by botanists and local growers. To correct or add a species, edit the JSON file and open a pull request; `npm test` checks that every entry is well formed.

Field notes:

- `waterNeed` and `cropCoefficient` follow the WUCOLS bands (very low under 0.1, low 0.1 to 0.3, medium 0.4 to 0.6, high 0.7 to 0.9 of reference evapotranspiration).
- Tolerances are `low`, `medium` or `high`. `minSoilDepthCm` is the rooting depth the plant needs to thrive.

## Data sources

- Map tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
- Climate: [Open-Meteo](https://open-meteo.com/) historical weather API (CC BY 4.0)
- Soil: [ISRIC SoilGrids](https://soilgrids.org/) (CC BY 4.0)

## Roadmap

- Botanist review of the species dataset, and more regions
- Accounts and saved projects (PostgreSQL + PostGIS)
- Community editing and verification of species in the app
- Municipal dashboard: urban heat maps from satellite land-surface temperature and prioritised planting zones
- Impact tracking against the targets in the vision: 30% less water, 85% first-year survival, 1 to 3 °C cooler microclimates
