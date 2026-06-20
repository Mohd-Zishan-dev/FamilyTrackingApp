import { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation, ZoomIn, ZoomOut, Crosshair } from 'lucide-react';
import { LocationUpdate, Profile } from '../../types';

interface Props {
  locations: (LocationUpdate & { profile?: Profile })[];
  currentUserId: string;
  familyName: string;
}

interface MapState {
  centerLat: number;
  centerLng: number;
  zoom: number;
}

const TILE_URL = (x: number, y: number, z: number) =>
  `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

function latLngToTile(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { x, y };
}

function latLngToPixel(lat: number, lng: number, centerLat: number, centerLng: number, zoom: number, width: number, height: number) {
  const scale = Math.pow(2, zoom);
  const worldSize = 256 * scale;

  function projectX(lng: number) {
    return ((lng + 180) / 360) * worldSize;
  }
  function projectY(lat: number) {
    const sinLat = Math.sin((lat * Math.PI) / 180);
    return ((0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize);
  }

  const cx = projectX(centerLng);
  const cy = projectY(centerLat);
  const px = projectX(lng);
  const py = projectY(lat);

  return {
    x: width / 2 + (px - cx),
    y: height / 2 + (py - cy),
  };
}

export default function MapView({ locations, currentUserId, familyName }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [mapState, setMapState] = useState<MapState | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const tileCache = useRef<Map<string, HTMLImageElement>>(new Map());
  const [, forceRender] = useState(0);
  const dragRef = useRef<{ startX: number; startY: number; startLat: number; startLng: number } | null>(null);

  useEffect(() => {
    if (mapState) return;
    if (locations.length > 0) {
      const avgLat = locations.reduce((s, l) => s + l.latitude, 0) / locations.length;
      const avgLng = locations.reduce((s, l) => s + l.longitude, 0) / locations.length;
      setMapState({ centerLat: avgLat, centerLng: avgLng, zoom: 15 });
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => setMapState({ centerLat: pos.coords.latitude, centerLng: pos.coords.longitude, zoom: 15 }),
        () => setMapState({ centerLat: 20.5937, centerLng: 78.9629, zoom: 5 })
      );
    }
  }, [locations, mapState]);

  useEffect(() => {
    if (locations.length > 0 && mapState === null) {
      const avgLat = locations.reduce((s, l) => s + l.latitude, 0) / locations.length;
      const avgLng = locations.reduce((s, l) => s + l.longitude, 0) / locations.length;
      setMapState({ centerLat: avgLat, centerLng: avgLng, zoom: 15 });
    }
  }, [locations]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !mapState) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { centerLat, centerLng, zoom } = mapState;
    const { w, h } = size;
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);

    const tileZoom = Math.min(Math.round(zoom), 18);
    const scale = Math.pow(2, zoom - tileZoom);
    const tileSize = 256 * scale;

    const centerTile = latLngToTile(centerLat, centerLng, tileZoom);
    const centerTilePixelX = ((centerLng + 180) / 360) * Math.pow(2, tileZoom) * tileSize;
    const sinLat = Math.sin((centerLat * Math.PI) / 180);
    const centerTilePixelY = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * Math.pow(2, tileZoom) * tileSize;

    const tilesX = Math.ceil(w / tileSize / 2) + 2;
    const tilesY = Math.ceil(h / tileSize / 2) + 2;

    for (let dx = -tilesX; dx <= tilesX; dx++) {
      for (let dy = -tilesY; dy <= tilesY; dy++) {
        const tx = centerTile.x + dx;
        const ty = centerTile.y + dy;
        const n = Math.pow(2, tileZoom);
        if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;

        const tileKey = `${tileZoom}/${tx}/${ty}`;
        const pixX = w / 2 + (tx * tileSize - centerTilePixelX) + tileSize / 2;
        const pixY = h / 2 + (ty * tileSize - centerTilePixelY) + tileSize / 2;

        let img = tileCache.current.get(tileKey);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = TILE_URL(tx, ty, tileZoom);
          img.onload = () => {
            tileCache.current.set(tileKey, img!);
            forceRender((n) => n + 1);
          };
          tileCache.current.set(tileKey, img);
        }

        if (img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, pixX - tileSize / 2, pixY - tileSize / 2, tileSize, tileSize);
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(pixX - tileSize / 2, pixY - tileSize / 2, tileSize, tileSize);
        }
      }
    }

    for (const loc of locations) {
      const { x, y } = latLngToPixel(loc.latitude, loc.longitude, centerLat, centerLng, zoom, w, h);
      const color = loc.profile?.avatar_color ?? '#3B82F6';
      const name = loc.profile?.display_name ?? '?';
      const isMe = loc.user_id === currentUserId;

      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 8;

      if (isMe) {
        ctx.beginPath();
        ctx.arc(x, y, 22, 0, Math.PI * 2);
        ctx.fillStyle = color + '30';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 18, 0, Math.PI * 2);
        ctx.fillStyle = color + '50';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.beginPath();
      ctx.moveTo(x, y + 14);
      ctx.lineTo(x - 5, y + 22);
      ctx.lineTo(x + 5, y + 22);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name[0]?.toUpperCase() ?? '?', x, y);

      ctx.fillStyle = '#1e293b';
      const labelW = ctx.measureText(name).width + 16;
      ctx.beginPath();
      const lx = x - labelW / 2;
      const ly = y - 40;
      roundRect(ctx, lx, ly, labelW, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px system-ui';
      ctx.fillText(name + (isMe ? ' (You)' : ''), x, ly + 10);
    }
  }, [locations, mapState, size, currentUserId]);

  function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function onMouseDown(e: React.MouseEvent) {
    if (!mapState) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, startLat: mapState.centerLat, startLng: mapState.centerLng };
  }

  function onMouseMove(e: React.MouseEvent) {
    if (!dragRef.current || !mapState) return;
    const { startX, startY, startLat, startLng } = dragRef.current;
    const scale = Math.pow(2, mapState.zoom);
    const worldSize = 256 * scale;
    const dLng = (-(e.clientX - startX) / worldSize) * 360;
    const sinStartLat = Math.sin((startLat * Math.PI) / 180);
    const startMercY = Math.log((1 + sinStartLat) / (1 - sinStartLat)) / 2;
    const dMercY = (e.clientY - startY) / worldSize * (2 * Math.PI);
    const newMercY = startMercY + dMercY;
    const newLat = (Math.atan(Math.sinh(newMercY)) * 180) / Math.PI;
    setMapState({ ...mapState, centerLat: newLat, centerLng: startLng + dLng });
  }

  function onMouseUp() { dragRef.current = null; }

  function onWheel(e: React.WheelEvent) {
    if (!mapState) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.5 : 0.5;
    setMapState({ ...mapState, zoom: Math.max(3, Math.min(18, mapState.zoom + delta)) });
  }

  function recenter() {
    if (locations.length === 0) return;
    const avgLat = locations.reduce((s, l) => s + l.latitude, 0) / locations.length;
    const avgLng = locations.reduce((s, l) => s + l.longitude, 0) / locations.length;
    setMapState((s) => s ? { ...s, centerLat: avgLat, centerLng: avgLng } : s);
  }

  const noLocations = locations.length === 0;

  return (
    <div ref={containerRef} className="relative w-full h-full bg-slate-900 overflow-hidden cursor-grab active:cursor-grabbing">
      <canvas
        ref={canvasRef}
        width={size.w}
        height={size.h}
        className="absolute inset-0"
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        onWheel={onWheel}
      />

      <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-slate-900/80 backdrop-blur border border-white/10 rounded-xl px-4 py-2 flex items-center gap-2 shadow-lg pointer-events-none">
        <Navigation className="w-4 h-4 text-blue-400" />
        <span className="text-sm font-medium text-white">{familyName}</span>
        <span className="text-xs text-slate-400">· {locations.length} sharing</span>
      </div>

      <div className="absolute right-3 bottom-16 flex flex-col gap-1.5">
        <button
          onClick={() => setMapState((s) => s ? { ...s, zoom: Math.min(18, s.zoom + 1) } : s)}
          className="w-9 h-9 rounded-xl bg-slate-800/90 backdrop-blur border border-white/10 flex items-center justify-center text-white hover:bg-slate-700 transition-all shadow-lg"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={() => setMapState((s) => s ? { ...s, zoom: Math.max(3, s.zoom - 1) } : s)}
          className="w-9 h-9 rounded-xl bg-slate-800/90 backdrop-blur border border-white/10 flex items-center justify-center text-white hover:bg-slate-700 transition-all shadow-lg"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={recenter}
          className="w-9 h-9 rounded-xl bg-slate-800/90 backdrop-blur border border-white/10 flex items-center justify-center text-white hover:bg-slate-700 transition-all shadow-lg"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>

      <div className="absolute bottom-2 right-14 text-[10px] text-slate-500 pointer-events-none">
        © OpenStreetMap contributors
      </div>

      {noLocations && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-slate-900/85 backdrop-blur border border-white/10 rounded-2xl p-6 text-center shadow-2xl max-w-xs mx-4">
            <MapPin className="w-10 h-10 text-blue-400/60 mx-auto mb-3" />
            <p className="text-white font-medium">No locations yet</p>
            <p className="text-slate-400 text-sm mt-1">
              Press "Share Location" above to appear on the map. Your family members will see you here.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
