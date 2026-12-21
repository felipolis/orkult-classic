'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import styles from './event-map.module.css';

type EventMapProps = {
  latitude: number;
  longitude: number;
  /** The squares of the map, "https://…/{z}/{x}/{y}.png". */
  tiles: string;
  label: string;
};

/** How close the map opens: a few streets around the place, as the map of 2008. */
const ZOOM = 16;

/**
 * The small map under "onde", with the pin on the place Eventos found once. The squares come
 * from OpenStreetMap, whose credit stays on the map, as its rules ask.
 */
export function EventMap({ latitude, longitude, tiles, label }: EventMapProps) {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    let gone = false;
    let remove = () => {};
    // Leaflet reads the window when it loads: only in the browser.
    void import('leaflet').then(({ default: L }) => {
      if (gone) return;
      const map = L.map(element, { scrollWheelZoom: false }).setView([latitude, longitude], ZOOM);
      L.tileLayer(tiles, {
        maxZoom: 19,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      L.circleMarker([latitude, longitude], {
        radius: 8,
        color: '#a3201c',
        weight: 2,
        fillColor: '#e2453c',
        fillOpacity: 1,
      }).addTo(map);
      remove = () => map.remove();
    });
    return () => {
      gone = true;
      remove();
    };
  }, [latitude, longitude, tiles]);

  return <div ref={holder} className={styles.map} role="img" aria-label={label} />;
}
