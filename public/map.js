/* A small map from OpenStreetMap pictures. It asks only for the pictures you can see.
   The picture server learns which area is viewed. It gets our site name (its rules ask for that), never the link or the PIN. */
const SIZE = 256, MIN = 3, MAX = 19;
const toWorld = (lat, lon, zoom) => {
  const s = SIZE * 2 ** zoom, sin = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180);
  return [(lon + 180) / 360 * s, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s];
};
export const tilesFor = ([x, y], zoom, width, height) => {
  const n = 2 ** zoom, left = x - width / 2, top = y - height / 2, list = [];
  for (let ty = Math.floor(top / SIZE); ty * SIZE < top + height; ty++) for (let tx = Math.floor(left / SIZE); tx * SIZE < left + width; tx++) {
    if (ty >= 0 && ty < n) list.push({ key: `${zoom}/${((tx % n) + n) % n}/${ty}`, left: Math.round(tx * SIZE - left), top: Math.round(ty * SIZE - top) });
  }
  return list;
};
/** A circle of the right size for how exact the place is. */
export const circle = (lat, metres, zoom) => metres / (40075016.7 * Math.cos(lat * Math.PI / 180) / (SIZE * 2 ** zoom));

export function openMap(box) {
  box.innerHTML = `<div class="tiles" aria-hidden="true"></div><svg class="spots" aria-hidden="true"></svg><div class="zoom"><button data-z="1" aria-label="Zoom in">+</button><button data-z="-1" aria-label="Zoom out">\u2212</button><button data-z="0" aria-label="Back to the phone"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg></button></div><p class="osm">\u00a9 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></p><p class="nomap" hidden>The map pictures did not load. The buttons below still work.</p>`;
  const tiles = box.querySelector(".tiles"), svg = box.querySelector("svg.spots"), have = new Map();
  let zoom = 16, middle = [0, 0], places = [], follow = true, drag = null, loaded = false;
  function draw() {
    const w = box.clientWidth, h = box.clientHeight, wanted = new Set();
    if (!w || !places.length) return;
    for (const t of tilesFor(middle, zoom, w, h)) {
      let img = have.get(t.key);
      wanted.add(t.key);
      if (!img) {
        img = document.createElement("img"); img.alt = ""; img.width = img.height = SIZE; img.draggable = false;
        img.referrerPolicy = "origin"; // OpenStreetMap needs to see which site asks.
        img.onload = () => { loaded = true; box.querySelector(".nomap").hidden = true; };
        img.onerror = () => { img.style.visibility = "hidden"; if (!loaded) box.querySelector(".nomap").hidden = false; };
        img.src = `https://tile.openstreetmap.org/${t.key}.png`; have.set(t.key, img); tiles.append(img);
      }
      img.style.transform = `translate(${t.left}px,${t.top}px)`;
    }
    for (const [key, img] of have) if (!wanted.has(key)) { img.remove(); have.delete(key); }
    const at = (p) => { const [x, y] = toWorld(p.lat, p.lon, zoom); return [x - middle[0] + w / 2, y - middle[1] + h / 2].map(Math.round); }, [x, y] = at(places[0]);
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.innerHTML = (places[0].acc > 0 ? `<circle class="acc" cx="${x}" cy="${y}" r="${Math.min(circle(places[0].lat, places[0].acc, zoom), 5000).toFixed(1)}"/>` : "")
      + places.slice(1).map((p) => { const [a, b] = at(p); return `<circle class="old" cx="${a}" cy="${b}" r="5"/>`; }).join("")
      + `<path class="pin" d="M${x} ${y}c-4-9-13-14-13-24a13 13 0 0 1 26 0c0 10-9 15-13 24z"/><circle cx="${x}" cy="${y - 24}" r="5" fill="#fff"/>`;
  }
  const home = () => { middle = toWorld(places[0].lat, places[0].lon, zoom); };
  function zoomBy(by) {
    if (by) { const next = Math.max(MIN, Math.min(MAX, zoom + by)), k = 2 ** (next - zoom); middle = middle.map((v) => v * k); zoom = next; }
    if (!by || follow) { follow = true; home(); }
    draw();
  }
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-z]"); if (b) zoomBy(Number(b.dataset.z)); });
  box.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || !e.isPrimary) return; drag = [e.clientX, e.clientY]; box.setPointerCapture(e.pointerId); });
  box.addEventListener("pointermove", (e) => { if (!drag || !e.isPrimary) return; middle = [middle[0] - e.clientX + drag[0], middle[1] - e.clientY + drag[1]]; drag = [e.clientX, e.clientY]; follow = false; draw(); });
  for (const end of ["pointerup", "pointercancel"]) box.addEventListener(end, () => { drag = null; });
  const seen = new ResizeObserver(draw); seen.observe(box);
  return {
    /** Newest place first. The map moves with the phone until the person moves the map. */
    show(list) {
      const first = !places.length; places = list;
      if (first) zoom = list[0].acc > 1500 ? 12 : list[0].acc > 300 ? 14 : 16;
      if (follow) home();
      draw();
    },
    close() { seen.disconnect(); box.innerHTML = ""; have.clear(); },
  };
}
