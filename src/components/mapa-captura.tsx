"use client";

import { useEffect, useRef } from "react";
import type { LatLngExpression, Map as LeafletMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";

export type AreaCaptura = { id: string; lat: number; lng: number; raio_m: number; rotulo: string };

export function MapaCaptura({ areas, aoAdicionar }: { areas: AreaCaptura[]; aoAdicionar: (lat: number, lng: number) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layers = useRef<LayerGroup | null>(null);
  const clickRef = useRef(aoAdicionar);
  clickRef.current = aoAdicionar;

  useEffect(() => {
    let cancelar = false;
    void import("leaflet").then((L) => {
      if (cancelar || !container.current || mapRef.current) return;
      const map = L.map(container.current, { scrollWheelZoom: false }).setView([-14.2, -51.9] as LatLngExpression, 4);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const group = L.layerGroup().addTo(map);
      map.on("click", (event) => clickRef.current(event.latlng.lat, event.latlng.lng));
      mapRef.current = map;
      layers.current = group;
    });
    return () => {
      cancelar = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layers.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelar = false;
    void import("leaflet").then((L) => {
      if (cancelar || !mapRef.current || !layers.current) return;
      layers.current.clearLayers();
      for (const area of areas) {
        const point: LatLngExpression = [area.lat, area.lng];
        L.circle(point, { radius: area.raio_m, color: "#236b45", weight: 2, fillColor: "#64a47b", fillOpacity: 0.15 }).addTo(layers.current);
        L.circleMarker(point, { radius: 6, color: "#fff", weight: 2, fillColor: "#236b45", fillOpacity: 1 }).addTo(layers.current).bindTooltip(area.rotulo);
      }
    });
    return () => { cancelar = true; };
  }, [areas]);

  return <div ref={container} className="h-[300px] w-full overflow-hidden rounded-xl border border-linha bg-rebaixo sm:h-[360px]" aria-label="Mapa: clique para marcar uma área de busca" />;
}
