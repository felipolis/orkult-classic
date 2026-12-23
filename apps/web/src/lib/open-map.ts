import type Leaflet from 'leaflet';

type MapView = Leaflet.MapOptions & {
  /** The squares of the map, "https://…/{z}/{x}/{y}.png". */
  tiles: string;
};

/**
 * Opens a map on this element and draws on it; gives what closes it, as an effect wants. The
 * squares come from OpenStreetMap, whose credit stays on the map, as its rules ask. Leaflet reads
 * the window when it loads, so it only comes in the browser.
 */
export function openMap(
  element: HTMLElement,
  { tiles, ...options }: MapView,
  draw: (L: typeof Leaflet, map: Leaflet.Map) => void,
): () => void {
  let gone = false;
  let close = () => {};
  void import('leaflet').then(({ default: L }) => {
    if (gone) return;
    const map = L.map(element, options);
    L.tileLayer(tiles, {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    draw(L, map);
    close = () => map.remove();
  });
  return () => {
    gone = true;
    close();
  };
}
