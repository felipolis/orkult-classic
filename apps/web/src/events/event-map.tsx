'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { openMap } from '../maps/open-map.ts';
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

/** The small map under "onde", with the pin on the place Eventos found once. */
export function EventMap({ latitude, longitude, tiles, label }: EventMapProps) {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    return openMap(
      element,
      { tiles, center: [latitude, longitude], zoom: ZOOM, scrollWheelZoom: false },
      (L, map) =>
        L.circleMarker([latitude, longitude], {
          radius: 8,
          color: '#a3201c',
          weight: 2,
          fillColor: '#e2453c',
          fillOpacity: 1,
        }).addTo(map),
    );
  }, [latitude, longitude, tiles]);

  return <div ref={holder} className={styles.map} role="img" aria-label={label} />;
}
