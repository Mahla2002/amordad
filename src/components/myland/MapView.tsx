"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { bbox, buffer, circle, lineString } from "@turf/turf";
import type { Feature, FeatureCollection, Polygon } from "geojson";
import {
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
  type StyleSpecification,
} from "maplibre-gl";
import { useEffect, useLayoutEffect, useRef } from "react";
import { TerraDraw, TerraDrawPolygonMode, TerraDrawRenderMode } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";

setWorkerUrl(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/maplibre-gl-worker.mjs`);

const IRAN_CENTER: [number, number] = [53.7, 32.4];

const OSM_STYLE: StyleSpecification = {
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
  layers: [{ id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.35 } }],
};

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

export type MapMode = "idle" | "draw" | "addTree";

export interface MapCircle {
  id: string;
  position: [number, number];
  radiusM: number;
  color: string;
  existing?: boolean;
}

export interface MapViewProps {
  mode: MapMode;
  boundary: Feature<Polygon> | null;
  onBoundary: (boundary: Feature<Polygon>) => void;
  onMapClick: (lngLat: [number, number]) => void;
  circles: MapCircle[];
  /** Changes to this value move the map to the given point. */
  flyTo: [number, number] | null;
  /** Paths and open areas the layout keeps clear. */
  features?: { paths: { line: [number, number][]; widthM: number }[]; open: [number, number][][] } | null;
}

export default function MapView({ mode, boundary, onBoundary, onMapClick, circles, flyTo, features }: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const loaded = useRef(false);
  const pending = useRef<((map: MapLibreMap) => void)[]>([]);
  const callbacks = useRef({ onBoundary, onMapClick, mode });
  useLayoutEffect(() => {
    callbacks.current = { onBoundary, onMapClick, mode };
  }, [onBoundary, onMapClick, mode]);

  useEffect(() => {
    if (!container.current) return;
    const map = new MapLibreMap({ container: container.current, style: OSM_STYLE, center: IRAN_CENTER, zoom: 4.6 });
    map.addControl(new NavigationControl(), "top-right");
    map.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");
    mapRef.current = map;

    map.on("load", () => {
      map.addSource("boundary", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "boundary-fill", type: "fill", source: "boundary", paint: { "fill-color": "#d9a25a", "fill-opacity": 0.18 } });
      map.addLayer({
        id: "boundary-line",
        type: "line",
        source: "boundary",
        paint: { "line-color": "#1e4a2f", "line-width": 2.5, "line-dasharray": [2, 1] },
      });
      map.addSource("layout", { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "layout-fill",
        type: "fill",
        source: "layout",
        paint: {
          "fill-color": ["case", ["==", ["get", "kind"], "path"], "#b9a37e", "#f3ecdf"],
          "fill-opacity": ["case", ["==", ["get", "kind"], "path"], 0.85, 0.55],
        },
      });
      map.addLayer({
        id: "layout-line",
        type: "line",
        source: "layout",
        filter: ["==", ["get", "kind"], "open"],
        paint: { "line-color": "#5f8c7e", "line-width": 1.5, "line-dasharray": [1, 1.5] },
      });
      map.addSource("plants", { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "plants-fill",
        type: "fill",
        source: "plants",
        paint: { "fill-color": ["get", "color"], "fill-opacity": 0.6 },
      });
      map.addLayer({
        id: "plants-outline",
        type: "line",
        source: "plants",
        paint: {
          "line-color": ["case", ["get", "existing"], "#c1653f", "#143322"],
          "line-width": ["case", ["get", "existing"], 2.5, 0.8],
        },
      });

      const draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawPolygonMode({
            styles: { fillColor: "#d9a25a", fillOpacity: 0.25, outlineColor: "#1e4a2f", outlineWidth: 2 },
          }),
          new TerraDrawRenderMode({ modeName: "static", styles: {} }),
        ],
      });
      draw.start();
      draw.setMode("static");
      draw.on("finish", (id) => {
        const feature = draw.getSnapshotFeature(id);
        if (feature?.geometry.type === "Polygon") {
          draw.clear();
          draw.setMode("static");
          callbacks.current.onBoundary({ type: "Feature", properties: {}, geometry: feature.geometry as Polygon });
        }
      });
      drawRef.current = draw;
      loaded.current = true;
      const queued = pending.current.splice(0);
      queued.forEach((fn) => fn(map));
    });

    map.on("click", (e) => {
      if (callbacks.current.mode === "addTree") callbacks.current.onMapClick([e.lngLat.lng, e.lngLat.lat]);
    });

    return () => {
      drawRef.current?.stop();
      map.remove();
    };
  }, []);

  // Run an update now if the map is ready, otherwise once it loads.
  const whenReady = (fn: (map: MapLibreMap) => void) => {
    const map = mapRef.current;
    if (!map) return;
    if (loaded.current) fn(map);
    else pending.current.push(fn);
  };

  useEffect(() => {
    whenReady(() => {
      const draw = drawRef.current;
      if (!draw) return;
      if (mode === "draw") {
        draw.clear();
        draw.setMode("polygon");
      } else draw.setMode("static");
    });
    const canvas = mapRef.current?.getCanvas();
    if (canvas) canvas.style.cursor = mode === "addTree" ? "crosshair" : "";
  }, [mode]);

  useEffect(() => {
    whenReady((map) => {
      (map.getSource("boundary") as GeoJSONSource).setData(boundary ?? EMPTY);
      if (boundary) {
        const [w, s, e, n] = bbox(boundary);
        map.fitBounds(
          [
            [w, s],
            [e, n],
          ],
          { padding: 60, maxZoom: 19, duration: 800 },
        );
      }
    });
  }, [boundary]);

  useEffect(() => {
    whenReady((map) => {
      const data: FeatureCollection = {
        type: "FeatureCollection",
        features: circles.map((c) =>
          circle(c.position, Math.max(c.radiusM, 0.6) / 1000, {
            steps: 24,
            units: "kilometers",
            properties: { color: c.color, id: c.id, existing: Boolean(c.existing) },
          }),
        ),
      };
      (map.getSource("plants") as GeoJSONSource).setData(data);
    });
  }, [circles]);

  useEffect(() => {
    whenReady((map) => {
      const list: Feature[] = [];
      for (const poly of features?.open ?? [])
        list.push({ type: "Feature", properties: { kind: "open" }, geometry: { type: "Polygon", coordinates: [poly] } });
      for (const p of features?.paths ?? []) {
        const b = buffer(lineString(p.line), p.widthM / 2 / 1000, { units: "kilometers" });
        if (b) list.push({ ...b, properties: { kind: "path" } });
      }
      (map.getSource("layout") as GeoJSONSource).setData({ type: "FeatureCollection", features: list });
    });
  }, [features]);

  useEffect(() => {
    if (flyTo) mapRef.current?.flyTo({ center: flyTo, zoom: 17 });
  }, [flyTo]);

  return <div ref={container} className="h-full w-full" />;
}
