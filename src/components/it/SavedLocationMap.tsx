import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { savedCoordinate } from '@/lib/loginLocations';

export interface LocationPoint {
  id: string;
  latitude: number | null;
  longitude: number | null;
  label: string;
}

// Only the referrer-restricted browser key belongs here; never use the server connector key.
let mapsReady: Promise<any> | undefined;
function loadMaps() {
  if (mapsReady) return mapsReady;
  const key = import.meta.env['VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY'];
  const channel = import.meta.env['VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID'];
  if (!key || !channel) return Promise.reject(new Error('Google Maps browser configuration is unavailable.'));
  mapsReady = new Promise((resolve, reject) => {
    const globals = window as unknown as Record<string, any>;
    if (globals["google"]?.maps?.Map) { resolve(globals["google"].maps); return; }
    const script = document.createElement('script');
    const timeout = window.setTimeout(() => reject(new Error('Google Maps did not load.')), 15000);
    globals["greatAgroLoginMapReady"] = () => {
      window.clearTimeout(timeout);
      resolve(globals["google"].maps);
      delete globals["greatAgroLoginMapReady"];
    };
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, channel, loading: 'async', callback: 'greatAgroLoginMapReady', language: 'en', region: 'UG' })}`;
    script.async = true;
    script.onerror = () => { window.clearTimeout(timeout); reject(new Error('Google Maps could not load.')); };
    document.head.appendChild(script);
  });
  return mapsReady;
}

export default function SavedLocationMap({ points, selectedId, onSelect }: {
  points: LocationPoint[]; selectedId?: string | null; onSelect?: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const mapRef = useRef<any>(null);
  const sdkRef = useRef<any>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    let cancelled = false;
    loadMaps().then(sdk => {
      if (cancelled || !container.current) return;
      sdkRef.current = sdk;
      mapRef.current = new sdk.Map(container.current, { zoom: 12, center: { lat: 0, lng: 0 }, clickableIcons: false, streetViewControl: false, mapTypeControl: false });
      setReady(true);
    }).catch(reason => { if (!cancelled) setError(reason.message); });
    return () => { cancelled = true; mapRef.current = null; };
  }, []);

  useEffect(() => {
    const sdk = sdkRef.current, map = mapRef.current;
    if (!ready || !sdk || !map) return;
    const markers: any[] = [];
    const bounds = new sdk.LatLngBounds();
    const info = new sdk.InfoWindow();
    for (const point of points) {
      const position = savedCoordinate(point.latitude, point.longitude);
      if (!position) continue;
      const marker = new sdk.Marker({ map, position, title: point.label });
      const show = () => {
        const content = document.createElement('p');
        content.className = 'text-sm text-foreground bg-background';
        content.textContent = point.label;
        info.setContent(content); info.open({ map, anchor: marker });
      };
      marker.addListener('click', () => { show(); selectRef.current?.(point.id); });
      if (point.id === selectedId) { map.setCenter(position); map.setZoom(15); show(); }
      markers.push(marker); bounds.extend(position);
    }
    if (!selectedId && markers.length) { map.fitBounds(bounds); if (markers.length === 1) map.setZoom(14); }
    return () => { info.close(); markers.forEach(marker => { sdk.event.clearInstanceListeners(marker); marker.setMap(null); }); };
  }, [ready, points, selectedId]);

  const selected = points.find(point => point.id === selectedId) ?? points[0];
  const position = selected && savedCoordinate(selected.latitude, selected.longitude);
  return <div className="relative h-[360px] w-full overflow-hidden rounded-md border bg-muted sm:h-[420px]">
    <div ref={container} className="h-full w-full" aria-label="Recorded employee locations" />
    {(!ready || error) && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted px-5 text-center text-sm text-muted-foreground">
      <MapPin className="h-6 w-6" />
      <p>{error || 'Loading Google Maps…'}</p>
      {error && position && <Button asChild variant="outline" size="sm"><a href={`https://www.google.com/maps?q=${position.lat},${position.lng}`} target="_blank" rel="noreferrer">Open recorded location</a></Button>}
    </div>}
  </div>;
}