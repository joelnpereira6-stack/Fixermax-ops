export type MapPin = { lat: number; lng: number; label: string; time?: string; kind: 'in' | 'out' | 'job' | 'expense' | 'stop' | 'point' };
export type RoutePt = { lat: number; lng: number; at: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const COLOR: Record<MapPin['kind'], string> = { in: '#1E9E5A', out: '#141414', job: '#FFC800', expense: '#4A4A4A', stop: '#E07B00', point: '#9A9A96' };

/** A small self-contained page: OpenStreetMap tiles via Leaflet, the route as a line, pins you can tap for the time. */
export function routeMapHtml({ route, pins }: { route: RoutePt[]; pins: MapPin[] }): string {
  if (!route.length && !pins.length) {
    return `<!doctype html><html><body style="margin:0;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;background:#F6F6F3;color:#4A4A4A">No location points for this day</body></html>`;
  }
  const line = JSON.stringify(route.map((p) => [p.lat, p.lng]));
  const marks = pins.map((p) => ({
    ll: [p.lat, p.lng], c: COLOR[p.kind], big: p.kind !== 'point',
    html: `<b>${esc(p.label)}</b>${p.time ? `<br>${esc(p.time)}` : ''}`,
  }));
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#m{margin:0;height:100%;background:#F6F6F3}.leaflet-popup-content{font:14px sans-serif}</style></head>
<body><div id="m"></div><script>
var m=L.map('m',{zoomControl:true});
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(m);
var line=${line};var b=[];
if(line.length>1){L.polyline(line,{color:'#141414',weight:4,opacity:.85}).addTo(m);L.polyline(line,{color:'#FFC800',weight:2,dashArray:'6 8'}).addTo(m);}
line.forEach(function(p){b.push(p)});
${JSON.stringify(marks)}.forEach(function(k){b.push(k.ll);L.circleMarker(k.ll,{radius:k.big?9:4,color:'#141414',weight:k.big?2:1,fillColor:k.c,fillOpacity:1}).addTo(m).bindPopup(k.html);});
if(b.length===1){m.setView(b[0],16)}else{m.fitBounds(b,{padding:[30,30]})}
</script></body></html>`;
}
