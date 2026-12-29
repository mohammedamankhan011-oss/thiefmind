/* The opening: two eyes open in the dark, the name draws itself around them, and the eyes become the thief by the house.
   The two eyes are the dots of the two letters i in ThiefMind. It plays once in a tab, for under three seconds, and only on
   the home page. A tap, a key or a scroll ends it at once, so it never keeps a person in trouble waiting. Nothing plays with reduced motion. */
const KEY = "thiefmind-intro";
/** The letters of the site's own font, Figtree ExtraBold (SIL Open Font License), without the two dots. */
const LETTERS = ["M220 0V-552H16V-700H584V-552H380V0Z", "M652 0V-700H808V-440Q833 -476 868 -494Q903 -512 946 -512Q1007 -512 1048 -488Q1089 -463 1109 -413Q1130 -363 1130 -285V0H974V-256Q974 -296 965 -319Q956 -343 939 -354Q922 -365 899 -366Q854 -367 831 -342Q808 -316 808 -264V0Z", "M1234 0V-500H1390V0Z", "M1740 12Q1663 12 1603 -21Q1543 -54 1509 -114Q1475 -172 1475 -250Q1475 -328 1509 -386Q1544 -446 1604 -479Q1664 -512 1742 -512Q1814 -512 1871 -478Q1928 -444 1962 -377Q1995 -310 1995 -210H1637Q1642 -166 1672 -141Q1702 -116 1745 -116Q1782 -116 1807 -132Q1832 -148 1842 -174L1980 -126Q1961 -80 1924 -48Q1888 -18 1841 -3Q1794 12 1740 12ZM1641 -314H1832Q1828 -344 1813 -361Q1798 -378 1778 -386Q1758 -394 1738 -394Q1718 -394 1698 -386Q1677 -379 1661 -362Q1646 -344 1641 -314Z", "M2111 0V-377H2032V-500H2111V-546Q2111 -628 2154 -675Q2197 -722 2286 -722Q2319 -722 2355 -710Q2391 -699 2417 -684L2359 -574Q2347 -582 2335 -586Q2323 -589 2313 -589Q2289 -589 2278 -573Q2267 -556 2267 -518V-500H2380V-377H2267V0Z", "M2482 0V-700H2659L2845 -424L3032 -700H3209V0H3048V-450L2846 -154L2643 -450V0Z", "M3337 0V-500H3493V0Z", "M3604 0V-500H3751L3757 -436Q3782 -472 3818 -492Q3854 -512 3899 -512Q3959 -512 4000 -488Q4041 -463 4062 -413Q4082 -363 4082 -285V0H3926V-256Q3926 -296 3917 -319Q3908 -343 3891 -354Q3875 -365 3851 -366Q3806 -367 3783 -342Q3760 -316 3760 -264V0Z", "M4377 12Q4307 12 4256 -20Q4206 -51 4178 -110Q4151 -169 4151 -250Q4151 -332 4178 -390Q4206 -449 4256 -480Q4307 -512 4377 -512Q4424 -512 4460 -494Q4495 -475 4519 -441V-700H4675V0H4526L4522 -63Q4499 -27 4462 -8Q4425 12 4377 12ZM4418 -132Q4446 -132 4468 -145Q4489 -158 4503 -182Q4516 -207 4519 -237V-263Q4516 -293 4503 -317Q4489 -341 4467 -354Q4445 -368 4417 -368Q4387 -368 4364 -353Q4340 -338 4327 -311Q4313 -285 4313 -250Q4313 -215 4327 -189Q4341 -162 4365 -147Q4388 -132 4418 -132Z"];
/** The two dots, in the same units: centre and radius. */
const EYES = [[1312, -652.4], [3415, -652.4]], EYE = 88, VIEW = [-24, -764, 4754, 800];

export function wantsIntro() {
  try { if (sessionStorage.getItem(KEY)) return false; sessionStorage.setItem(KEY, "1"); } catch { return false; }
  return !matchMedia("(prefers-reduced-motion: reduce)").matches && !document.hidden;
}

export async function playIntro() {
  const $ = (q) => document.querySelector(q), name = $("#top .name"), thief = $("#person");
  if (!name || !thief || !document.body.animate) return;
  const box = document.createElement("div");
  box.id = "intro"; box.setAttribute("aria-hidden", "true"); box.innerHTML = `<div class="dark"></div>`;
  document.body.append(box);
  const all = [];
  let over = false, timer = 0;
  const end = () => { if (over) return; over = true; clearTimeout(timer); all.forEach((a) => a.cancel()); box.remove(); removeEventListener("keydown", end, true); removeEventListener("scroll", end); removeEventListener("hashchange", end); };
  // click, not pointerdown: if the cover goes away before the finger is up, the same tap presses the button under it.
  box.addEventListener("click", end); addEventListener("keydown", end, true);
  // After a scroll, or on another page, the name and the eyes would land in the wrong place.
  addEventListener("scroll", end, {passive:true}); addEventListener("hashchange", end);
  // The name can fly to the right place only when its font is there. A slow network does not hold the page.
  const font = document.fonts.load("750 21px Figtree", "ThiefMind");
  try { await Promise.race([font, new Promise((r) => setTimeout(r, 500))]); } catch { /* the page's other font is fine */ }
  if (over || !name.isConnected) return end();
  const [vx, vy, vw, vh] = VIEW, W = Math.min(innerWidth * .82, 820), k = W / vw, H = vh * k, X = (innerWidth - W) / 2, Y = innerHeight * .46 - H / 2;
  const svg = (cls, inside) => `<svg class="${cls}" viewBox="${VIEW.join(" ")}" width="${W}" height="${H}">${inside}</svg>`;
  box.innerHTML = `<div class="dark"></div><div class="word" style="left:${X}px;top:${Y}px;width:${W}px;height:${H}px">
    ${svg("line", LETTERS.map((d) => `<path d="${d}" pathLength="1" stroke-width="${Math.max(15, 2.2 / k)}"/>`).join(""))}${svg("light", LETTERS.map((d) => `<path d="${d}"/>`).join("") + EYES.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${EYE}"/>`).join(""))}</div>
    ${EYES.map(([x, y]) => `<i style="left:${X + (x - vx - EYE) * k}px;top:${Y + (y - vy - EYE) * k}px;width:${2 * EYE * k}px;height:${2 * EYE * k}px"></i>`).join("")}`;

  const out = "cubic-bezier(.2,.8,.2,1)", both = "cubic-bezier(.65,0,.2,1)";
  const run = (el, frames, delay, duration, easing = out, fill = "both") => { const a = el.animate(frames, {delay,duration,easing,fill}); all.push(a); return a; };
  const word = box.querySelector(".word"), eyes = [...box.querySelectorAll("i")];
  // 1. The eyes open, look to both sides, and blink.
  const look = Math.max(5, W * .013);
  eyes.forEach((e) => run(e, [
    {transform:"scale(1,.04)",opacity:0,offset:0},{transform:"scale(1,.04)",opacity:1,offset:.08},{transform:"scale(1)",opacity:1,offset:.22},
    {transform:`translateX(${-look}px)`,offset:.38},{transform:`translateX(${-look}px)`,offset:.5},{transform:`translateX(${look}px)`,offset:.66},{transform:`translateX(${look}px)`,offset:.76},
    {transform:"scale(1)",offset:.86},{transform:"scale(1,.06)",offset:.92},{transform:"scale(1)",opacity:1,offset:1}], 120, 1000, "ease-in-out"));
  // 2. The name draws itself, from the eyes outwards.
  const mid = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => Math.min(Math.abs(n - 2), Math.abs(n - 6)));
  box.querySelectorAll(".line path").forEach((p, n) => run(p, [{strokeDashoffset:1,opacity:1},{strokeDashoffset:0,opacity:1}], 700 + mid[n] * 130, 760, both));
  // 3. The light rises inside the letters.
  run(box.querySelector(".light"), [{clipPath:"inset(100% 0 0 0)"},{clipPath:"inset(0 0 0 0)"}], 1480, 420, both);
  run(box.querySelector(".line"), [{opacity:1},{opacity:0}], 1780, 200, "linear");
  // 4. The name flies to its place, and the night street appears.
  const flight = () => {
    const r = document.createRange(); r.selectNodeContents(name); const to = r.getBoundingClientRect(), small = to.width / (4726 * k);
    const dx = to.left - X - (0 - vx) * k * small, base = to.top + to.height / 2 + to.width / 4.72 * .35, dy = base - Y - (0 - vy) * k * small;
    return [{transform:"none"},{transform:`translate(${dx}px,${dy}px) scale(${small})`}];
  };
  const fly = run(word, flight(), 1980, 560, both);
  font.then(() => { if (!over) fly.effect.setKeyframes(flight()); }, () => {}); // A late font changes the size of the name.
  run(box.querySelector(".dark"), [{opacity:1},{opacity:0}], 1980, 460, "ease-in");
  run(name, [{opacity:0},{opacity:0}], 0, 2540, "linear", "backwards");
  // 5. The eyes become the thief beside the house.
  const eye = thief.querySelectorAll(".eyes");
  eyes.forEach((e, n) => { const a = e.getBoundingClientRect(), b = eye[n].getBoundingClientRect(), z = b.width / (2 * EYE * k), ex = b.left + b.width / 2 - (X + (EYES[n][0] - vx) * k), ey = b.top + b.height / 2 - (Y + (EYES[n][1] - vy) * k);
    run(e, [{transform:"none"},{transform:`translate(${ex * .45}px,${ey * .3 - 26}px) scale(${(1 + z) / 2})`,offset:.45},{transform:`translate(${ex}px,${ey}px) scale(${z},${z * .75})`}], 1900, 700, both, "forwards");
    run(e, [{opacity:1},{opacity:0}], 2600, 160, "linear", "forwards"); });
  run(thief, [{opacity:0},{opacity:1}], 2440, 260, "linear", "backwards");
  // 6. The windows light up one by one, and the two choices come in.
  document.querySelectorAll("aside [data-r]").forEach((e, n) => run(e, [{opacity:.08},{opacity:1}], 2080 + n * 90, 260, "ease-out", "backwards"));
  document.querySelectorAll(".hero>:not(.end),.hero .end>*").forEach((e, n) => run(e, [{opacity:0,transform:"translateY(16px)"},{opacity:1,transform:"none"}], 2060 + n * 60, 440, out, "backwards"));

  timer = setTimeout(end, 2780);
  setTimeout(() => { box.style.pointerEvents = "none"; }, 2060); // From here the buttons are there and can be used.
}
