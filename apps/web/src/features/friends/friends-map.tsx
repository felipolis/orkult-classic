'use client';

import 'leaflet/dist/leaflet.css';
import type { Map as LeafletMap, Marker } from 'leaflet';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useRef } from 'react';
import blueMan from '@/features/people/icons/profile.png';
import { profileLink } from '@/features/people/names.ts';
import { openMap } from '@/lib/open-map.ts';
import styles from './friends-map.module.css';

type FriendOnMap = {
  userId: string;
  name: string;
  photo: ReactNode;
  /** Absent when they show no city, or it is not on the map. */
  point?: { latitude: number; longitude: number };
};

type FriendsMapProps = {
  friends: FriendOnMap[];
  /** The squares of the map, "https://…/{z}/{x}/{y}.png". */
  tiles: string;
};

/** A whole city, when a friend is clicked. */
const CITY_ZOOM = 10;
/** The world, until somebody is on the map. */
const WORLD = { center: [10, -20] as [number, number], zoom: 2 };

/**
 * "friends map" (Help, March 2008): a little blue man in each city, whose bubble says who lives
 * there, and the friends on the right, who take the map to where they are.
 */
export function FriendsMap({ friends, tiles }: FriendsMapProps) {
  const t = useTranslations('FriendsMap');
  const holder = useRef<HTMLDivElement>(null);
  const opened = useRef<{ map: LeafletMap; men: Map<string, Marker> }>(undefined);

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    const close = openMap(element, { tiles, ...WORLD }, (L, map) => {
      const icon = L.icon({ iconUrl: blueMan.src, iconSize: [16, 16], popupAnchor: [0, -8] });
      const men = new Map<string, Marker>();
      for (const [key, here] of byCity(friends)) {
        const { latitude, longitude } = here.point;
        const title = here.friends.map(({ name }) => name).join(', ');
        const man = L.marker([latitude, longitude], { icon, title, alt: title })
          .bindPopup(bubbleOf(here.friends), { maxHeight: 160 })
          .addTo(map);
        men.set(key, man);
      }
      if (men.size > 0) {
        const all = L.latLngBounds([...men.values()].map((man) => man.getLatLng()));
        map.fitBounds(all, { maxZoom: CITY_ZOOM, padding: [30, 30] });
      }
      opened.current = { map, men };
    });
    return () => {
      opened.current = undefined;
      close();
    };
  }, [friends, tiles]);

  function show({ point }: FriendOnMap): void {
    if (!point || !opened.current) return;
    const { map, men } = opened.current;
    map.setView([point.latitude, point.longitude], CITY_ZOOM);
    men.get(cityKey(point))?.openPopup();
  }

  return (
    <div className={styles.place}>
      <section ref={holder} className={styles.map} aria-label={t('title')} />
      <ul className={styles.friends}>
        {friends.map((friend) => (
          <li key={friend.userId}>
            {friend.point ? (
              <button type="button" className={styles.friend} onClick={() => show(friend)}>
                {friend.photo}
                {friend.name}
              </button>
            ) : (
              <a className={styles.friend} href={profileLink(friend.userId)}>
                {friend.photo}
                <span>
                  {friend.name}
                  <span className={styles.missing}>{t('notOnMap')}</span>
                </span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

type Point = NonNullable<FriendOnMap['point']>;

function cityKey({ latitude, longitude }: Point): string {
  return `${latitude},${longitude}`;
}

/** Friends of one city share one little man. */
function byCity(friends: FriendOnMap[]) {
  const cities = new Map<string, { point: Point; friends: FriendOnMap[] }>();
  for (const friend of friends) {
    if (!friend.point) continue;
    const key = cityKey(friend.point);
    const here = cities.get(key) ?? { point: friend.point, friends: [] };
    here.friends.push(friend);
    cities.set(key, here);
  }
  return cities;
}

/** Leaflet takes elements: names go in as text, never as HTML. */
function bubbleOf(friends: FriendOnMap[]): HTMLElement {
  const list = document.createElement('ul');
  list.className = styles.bubble ?? '';
  for (const { userId, name } of friends) {
    const link = document.createElement('a');
    link.href = profileLink(userId);
    link.textContent = name;
    list.appendChild(document.createElement('li')).appendChild(link);
  }
  return list;
}
