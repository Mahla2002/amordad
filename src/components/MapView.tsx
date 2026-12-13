"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { circle } from "@turf/turf";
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
import type { PlantPlacement } from "@/lib/types";

setWorkerUrl("/maplibre-gl-worker.mjs");

const TEHRAN: [number, number] = [51.389, 35.6892];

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
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

export interface MapViewProps {
  drawing: boolean;
  onBoundary: (boundary: Feature<Polygon> | null) => void;
  placements: PlantPlacement[];
  colorFor: (speciesId: string) => string;
  /** Changes to this value move the map to the given point. */
  flyTo: [number, number] | null;
}

export default function MapView({ drawing, onBoundary, placements, colorFor, flyTo }: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const onBoundaryRef = useRef(onBoundary);
  useLayoutEffect(() => {
    onBoundaryRef.current = onBoundary;
  }, [onBoundary]);

  useEffect(() => {
    if (!container.current) return;
    const map = new MapLibreMap({ container: container.current, style: OSM_STYLE, center: TEHRAN, zoom: 16 });
    map.addControl(new NavigationControl(), "top-right");
    map.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");
    mapRef.current = map;

    map.on("load", () => {
      const draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawPolygonMode({
            styles: { fillColor: "#2f6b3a", fillOpacity: 0.15, outlineColor: "#1f4a28", outlineWidth: 2 },
          }),
          new TerraDrawRenderMode({ modeName: "static", styles: {} }),
        ],
      });
      draw.start();
      draw.setMode("static");
      draw.on("finish", (id) => {
        const feature = draw.getSnapshotFeature(id);
        if (feature?.geometry.type === "Polygon") {
          onBoundaryRef.current(feature as Feature<Polygon>);
          draw.setMode("static");
        }
      });
      drawRef.current = draw;

      map.addSource("plants", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "plants-fill",
        type: "fill",
        source: "plants",
        paint: { "fill-color": ["get", "color"], "fill-opacity": 0.55 },
      });
      map.addLayer({
        id: "plants-outline",
        type: "line",
        source: "plants",
        paint: { "line-color": "#1f2d1f", "line-width": 1 },
      });
    });

    return () => {
      drawRef.current?.stop();
      map.remove();
    };
  }, []);

  useEffect(() => {
    const draw = drawRef.current;
    if (!draw) return;
    if (drawing) {
      draw.clear();
      onBoundaryRef.current(null);
      draw.setMode("polygon");
    } else {
      draw.setMode("static");
    }
  }, [drawing]);

  useEffect(() => {
    const map = mapRef.current;
    const source = map?.getSource("plants") as GeoJSONSource | undefined;
    if (!source) return;
    const data: FeatureCollection = {
      type: "FeatureCollection",
      features: placements.map((p) =>
        circle(p.position, p.canopyRadiusM / 1000, {
          steps: 24,
          units: "kilometers",
          properties: { color: colorFor(p.speciesId), speciesId: p.speciesId },
        }),
      ),
    };
    source.setData(data);
  }, [placements, colorFor]);

  useEffect(() => {
    if (flyTo) mapRef.current?.flyTo({ center: flyTo, zoom: 18 });
  }, [flyTo]);

  return <div ref={container} className="h-full w-full" />;
}
