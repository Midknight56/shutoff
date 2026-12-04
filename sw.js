// Keeps the page working with no signal after the first visit.
const CACHE = 'shutoff-e89b00a83038';
const FILES = ["./","app.js","icon.svg","index.html","layout.js","manifest.webmanifest","pictures/basement-circuit.svg","pictures/bedroom-three-circuit.svg","pictures/bedroom-two-circuit.svg","pictures/car-charger.svg","pictures/dining-room-circuit.svg","pictures/dishwasher-circuit.svg","pictures/dryer-circuit.svg","pictures/dryer-gas-cock.svg","pictures/entry-lights.svg","pictures/freezer-circuit.svg","pictures/fridge-circuit.svg","pictures/furnace-circuit.svg","pictures/furnace-gas-cock.svg","pictures/garage-door-circuit.svg","pictures/garage-outlets.svg","pictures/garage-subpanel-feed.svg","pictures/gas-main.svg","pictures/half-bath-circuit.svg","pictures/heater-breaker.svg","pictures/heater-cold-in.svg","pictures/hot-main-out.svg","pictures/kids-bath-circuit.svg","pictures/kids-bath-toilet-stop.svg","pictures/kitchen-cold-stop.svg","pictures/kitchen-counter-1.svg","pictures/kitchen-counter-2.svg","pictures/kitchen-hot-stop.svg","pictures/laundry-cold-stop.svg","pictures/laundry-hot-stop.svg","pictures/living-room-circuit.svg","pictures/main-bath-circuit.svg","pictures/main-bath-hot-stop.svg","pictures/main-bath-toilet-stop.svg","pictures/main-breaker.svg","pictures/microwave-circuit.svg","pictures/old-garden-valve.svg","pictures/primary-bedroom-circuit.svg","pictures/range-circuit.svg","pictures/range-gas-cock.svg","pictures/smoke-alarms.svg","pictures/spare-breaker.svg","pictures/sump-pump-circuit.svg","pictures/upstairs-cold-branch.svg","pictures/washer-circuit.svg","pictures/water-main.svg","queries.json","seed.cypher","style.css","wasm/opfs.js","wasm/relate.js","wasm/relate_bg.wasm","wasm/snippets/relate-wasm-a53e75858bb6d8c3/js/opfs.js","wasm/trap.js","worker.js"];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
