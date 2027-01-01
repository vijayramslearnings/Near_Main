import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { VendorVerificationStatus } from '../lib/types';
import { Card } from './ui';

export interface VendorMapPoint {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  status: VendorVerificationStatus;
  orderingAvailable: boolean;
  inventoryText: string;
}

interface GoogleLatLngLiteral {
  lat: number;
  lng: number;
}

interface GoogleMapLiteralBounds {
  extend(position: GoogleLatLngLiteral): void;
}

interface GoogleMapInstance {
  fitBounds(bounds: unknown): void;
}

interface GoogleMarkerInstance {
  setMap(map: GoogleMapInstance | null): void;
  addListener(event: string, handler: () => void): void;
}

interface GoogleInfoWindowInstance {
  setContent(content: string): void;
  open(options: { map: GoogleMapInstance; anchor: GoogleMarkerInstance }): void;
}

interface GoogleMapsNamespace {
  Map: new (
    element: HTMLElement,
    options: { center: GoogleLatLngLiteral; zoom: number; mapTypeControl?: boolean; streetViewControl?: boolean; fullscreenControl?: boolean },
  ) => GoogleMapInstance;
  LatLngBounds: new () => GoogleMapLiteralBounds;
  Marker: new (options: {
    map: GoogleMapInstance;
    position: GoogleLatLngLiteral;
    title: string;
    icon: { path: number; scale: number; fillColor: string; fillOpacity: number; strokeColor: string; strokeWeight: number };
  }) => GoogleMarkerInstance;
  InfoWindow: new () => GoogleInfoWindowInstance;
  SymbolPath: { CIRCLE: number };
}

declare global {
  interface Window {
    google?: { maps?: GoogleMapsNamespace };
    __nearoGoogleMapsInit?: () => void;
  }
}

const SCRIPT_ID = 'nearo-google-maps-js';
let mapsPromise: Promise<GoogleMapsNamespace> | null = null;

function loadGoogleMaps(apiKey: string): Promise<GoogleMapsNamespace> {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (mapsPromise) return mapsPromise;

  mapsPromise = new Promise<GoogleMapsNamespace>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      mapsPromise = null;
      reject(new Error('Google Maps took too long to load.'));
    }, 12000);

    window.__nearoGoogleMapsInit = () => {
      window.clearTimeout(timeout);
      if (window.google?.maps) resolve(window.google.maps);
      else reject(new Error('Google Maps JavaScript API is unavailable.'));
    };

    const existing = document.getElementById(SCRIPT_ID);
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&loading=async&callback=__nearoGoogleMapsInit`;
    script.onerror = () => {
      window.clearTimeout(timeout);
      mapsPromise = null;
      reject(new Error('Could not load the Google Maps JavaScript API. Check the browser key and its referrer restrictions.'));
    };
    document.head.appendChild(script);
  });
  return mapsPromise;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const markerColor = (point: VendorMapPoint): string => {
  if (point.status === 'verified') return point.orderingAvailable ? '#16a34a' : '#2563eb';
  if (point.status === 'pending') return '#f59e0b';
  if (point.status === 'rejected') return '#dc2626';
  return '#64748b';
};

/**
 * Live map of registered vendors using the Google Maps JavaScript API (the correct API for a
 * React web dashboard). The browser key is supplied at build time via VITE_GOOGLE_MAPS_API_KEY
 * and must be restricted to your dashboard origins + Maps JavaScript API only.
 */
export function VendorMap({ points, apiKey }: { points: VendorMapPoint[]; apiKey: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<GoogleMapInstance | null>(null);
  const markersRef = useRef<GoogleMarkerInstance[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(apiKey ? 'loading' : 'idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    let cancelled = false;
    setStatus('loading');
    setError(null);
    loadGoogleMaps(apiKey)
      .then((maps) => {
        if (cancelled || !containerRef.current) return;
        if (!mapRef.current) {
          mapRef.current = new maps.Map(containerRef.current, {
            center: points[0] ? { lat: points[0].lat, lng: points[0].lng } : { lat: 9.0192, lng: 38.7525 },
            zoom: 12,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: true,
          });
        }
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load Google Maps.');
      });
    return () => {
      cancelled = true;
    };
    // The map instance is created once per key; markers are handled in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  useEffect(() => {
    if (status !== 'ready' || !mapRef.current) return;
    const maps = window.google?.maps;
    const map = mapRef.current;
    if (!maps) return;

    for (const marker of markersRef.current) marker.setMap(null);
    markersRef.current = [];

    if (points.length === 0) return;
    const infoWindow = new maps.InfoWindow();
    const bounds = new maps.LatLngBounds();

    for (const point of points) {
      const marker = new maps.Marker({
        map,
        position: { lat: point.lat, lng: point.lng },
        title: point.name,
        icon: {
          path: maps.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: markerColor(point),
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
      });
      marker.addListener('click', () => {
        infoWindow.setContent(
          `<div style="min-width:200px;font-family:system-ui,sans-serif;line-height:1.4">
            <div style="font-weight:700;font-size:13px;margin-bottom:2px">${escapeHtml(point.name)}</div>
            <div style="font-size:12px;color:#475569;margin-bottom:4px">${escapeHtml(point.address)}</div>
            <div style="font-size:12px;color:#0f172a">Status: <b>${escapeHtml(point.status)}</b></div>
            <div style="font-size:12px;color:#0f172a">Inventory: ${escapeHtml(point.inventoryText)}</div>
            <div style="font-size:12px;color:${point.orderingAvailable ? '#15803d' : '#b45309'}">
              ${point.orderingAvailable ? 'Live for NEAR ordering' : 'Not available for NEAR ordering'}
            </div>
          </div>`,
        );
        infoWindow.open({ map, anchor: marker });
      });
      markersRef.current.push(marker);
      bounds.extend({ lat: point.lat, lng: point.lng });
    }
    map.fitBounds(bounds);
  }, [points, status]);

  useEffect(
    () => () => {
      for (const marker of markersRef.current) marker.setMap(null);
      markersRef.current = [];
    },
    [],
  );

  if (!apiKey) {
    return (
      <Card className="flex flex-col items-start gap-2 p-5 sm:flex-row sm:items-center sm:gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <MapPin className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Live vendor map is not configured</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Set <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">VITE_GOOGLE_MAPS_API_KEY</code> (a
            referrer-restricted browser key for Maps JavaScript API) and rebuild the dashboard to show vendor locations
            on a Google Map. Every vendor below still shows its coordinates and can be managed normally.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200/80 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span className="font-semibold text-slate-700 dark:text-slate-200">Vendor locations</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" /> Verified &amp; live
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" /> Verified, not live
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" /> Pending
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-600" aria-hidden="true" /> Rejected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-500" aria-hidden="true" /> Unlinked
        </span>
      </div>
      <div className="relative">
        <div ref={containerRef} className="h-72 w-full bg-slate-100 dark:bg-slate-800" aria-label="Map of vendor locations" />
        {status === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-sm text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
            Loading Google Map…
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/90 px-6 text-center text-sm text-rose-600 dark:bg-slate-900/90 dark:text-rose-400">
            {error ?? 'Could not load Google Maps.'}
          </div>
        )}
      </div>
    </Card>
  );
}
