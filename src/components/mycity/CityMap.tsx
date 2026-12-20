"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection } from "geojson";
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type StyleSpecification,
} from "maplibre-gl";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { Cell, City, Hotspot, Metric } from "@/lib/city";
import { layerRange, RAMPS, rampStops } from "./ramps";

setWorkerUrl(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/maplibre-gl-worker.mjs`);

const STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#efe9dc" } },
    {
      id: "osm",
      type: "raster",
      source: "osm",
      paint: { "raster-saturation": -0.8, "raster-opacity": 0.85 },
    },
  ],
};

export interface CityMapProps {
  city: City;
  cells: Cell[];
  metric: Metric;
  hotspots: Hotspot[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** Text for the hover tooltip of a cell. */
  describe: (cell: Cell) => string;
}

function cellsGeo(cells: Cell[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: cells.map((c) => ({
      type: "Feature",
      id: c.id,
      properties: {
        id: c.id,
        heat: c.heat,
        pollution: c.pollution,
        cover: c.cover,
        priority: c.priority,
      },
      geometry: { type: "Polygon", coordinates: [c.ring] },
    })),
  };
}

function fillColor(metric: Metric, cells: Cell[]): ExpressionSpecification {
  const [min, max] = layerRange(cells.map((c) => c[metric]));
  const stops = rampStops(metric, min, max);
  return [
    "interpolate",
    ["linear"],
    ["get", metric],
    ...stops.flatMap(([v, c]) => [v, c]),
  ] as ExpressionSpecification;
}

export default function CityMap({
  city,
  cells,
  metric,
  hotspots,
  selected,
  onSelect,
  describe,
}: CityMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const ready = useRef(false);
  const markers = useRef<Marker[]>([]);
  const pending = useRef<Map<string, () => void>>(new Map());
  const cb = useRef({ onSelect, describe, cells });
  useLayoutEffect(() => {
    cb.current = { onSelect, describe, cells };
  }, [onSelect, describe, cells]);

  useEffect(() => {
    if (!container.current) return;
    const map = new MapLibreMap({
      container: container.current,
      style: STYLE,
      center: city.center,
      zoom: city.zoom,
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");
    mapRef.current = map;
    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 8,
      className: "city-tip",
    });
    map.on("load", () => {
      map.addSource("cells", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("outline", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "cells",
        type: "fill",
        source: "cells",
        paint: { "fill-color": "#ccc", "fill-opacity": 0.72, "fill-antialias": false },
      });
      map.addLayer({
        id: "cells-hover",
        type: "line",
        source: "cells",
        paint: { "line-color": "#1d2a22", "line-width": 2 },
        filter: ["==", ["get", "id"], ""],
      });
      map.addLayer({
        id: "cells-selected",
        type: "line",
        source: "cells",
        paint: { "line-color": "#1d2a22", "line-width": 3 },
        filter: ["==", ["get", "id"], ""],
      });
      map.addLayer({
        id: "outline",
        type: "line",
        source: "outline",
        paint: {
          "line-color": "#1e4a2f",
          "line-width": 2,
          "line-dasharray": [3, 2],
        },
      });
      map.resize();
      ready.current = true;
      pending.current.forEach((fn) => fn());
      pending.current.clear();
    });
    map.on("mousemove", "cells", (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const id = String(f.properties?.id);
      map.setFilter("cells-hover", ["==", ["get", "id"], id]);
      map.getCanvas().style.cursor = "pointer";
      const cell = cb.current.cells.find((c) => c.id === id);
      if (cell)
        popup.setLngLat(e.lngLat).setText(cb.current.describe(cell)).addTo(map);
    });
    map.on("mouseleave", "cells", () => {
      map.setFilter("cells-hover", ["==", ["get", "id"], ""]);
      map.getCanvas().style.cursor = "";
      popup.remove();
    });
    map.on("click", "cells", (e) => {
      const id = e.features?.[0]?.properties?.id;
      if (id != null) cb.current.onSelect(String(id));
    });
    return () => {
      ready.current = false;
      map.remove();
      mapRef.current = null;
    };
    // The map is created once; later props update it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Data, colours and hotspot markers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      (map.getSource("cells") as GeoJSONSource).setData(cellsGeo(cells));
      (map.getSource("outline") as GeoJSONSource).setData({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: city.outline },
      });
      map.setPaintProperty("cells", "fill-color", fillColor(metric, cells));
      markers.current.forEach((m) => m.remove());
      markers.current = hotspots.map((h, i) => {
        const el = document.createElement("button");
        el.type = "button";
        el.textContent = String(i + 1);
        el.className =
          "flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-ink text-xs font-bold text-white shadow-md";
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          cb.current.onSelect(h.cell.id);
        });
        return new Marker({ element: el }).setLngLat(h.cell.center).addTo(map);
      });
    };
    if (ready.current) apply();
    else pending.current.set("data", apply);
  }, [cells, metric, hotspots, city]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const go = () =>
      map.flyTo({ center: city.center, zoom: city.zoom, duration: 900 });
    if (ready.current) go();
  }, [city]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () =>
      map.setFilter("cells-selected", ["==", ["get", "id"], selected ?? ""]);
    if (ready.current) apply();
    else pending.current.set("selected", apply);
    const cell = cells.find((c) => c.id === selected);
    if (cell && ready.current)
      map.easeTo({ center: cell.center, duration: 500 });
  }, [selected, cells]);

  return (
    <div
      ref={container}
      className="h-full w-full"
      dir="ltr"
      data-ramp={RAMPS[metric].join(",")}
    />
  );
}
