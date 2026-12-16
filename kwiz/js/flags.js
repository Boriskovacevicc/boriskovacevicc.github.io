// Small inline flag drawings. Designs follow the well-known proportions
// closely enough to be recognised on a phone. No external images.

function n(v) {
  return Math.round(v * 100) / 100;
}

function svg(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

function rect(x, y, w, h, fill) {
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"/>`;
}

function stripes(w, h, colors, dir, ratios) {
  const parts = ratios && ratios.length === colors.length ? ratios : colors.map(() => 1);
  const sum = parts.reduce((a, b) => a + b, 0);
  const span = dir === "v" ? w : h;
  let offset = 0;
  let body = "";
  colors.forEach((color, i) => {
    const size = (span * parts[i]) / sum;
    body += dir === "v" ? rect(offset, 0, size, h, color) : rect(0, offset, w, size, color);
    offset += size;
  });
  return svg(w, h, body);
}

function starPoints(cx, cy, outer, inner, rotation = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rotation + (i * Math.PI) / 5;
    pts.push(`${n(cx + Math.cos(a) * r)},${n(cy + Math.sin(a) * r)}`);
  }
  return pts.join(" ");
}

function star(cx, cy, outer, inner, fill, rotation) {
  return `<polygon points="${starPoints(cx, cy, outer, inner, rotation)}" fill="${fill}"/>`;
}

function crossLayers(w, h, field, layers) {
  let body = rect(0, 0, w, h, field);
  layers.forEach((layer) => {
    body += rect(layer.x, 0, layer.w, h, layer.color);
    body += rect(0, layer.y, w, layer.h, layer.color);
  });
  return svg(w, h, body);
}

function clipped(w, h, inner) {
  const id = `k${w}x${h}${Math.random().toString(36).slice(2, 8)}`;
  return svg(
    w,
    h,
    `<defs><clipPath id="${id}"><rect width="${w}" height="${h}"/></clipPath></defs><g clip-path="url(#${id})">${inner}</g>`,
  );
}

function sun(cx, cy, rIn, rOut, color) {
  let d = "";
  const rays = 16;
  for (let i = 0; i < rays; i += 1) {
    const a = (i / rays) * Math.PI * 2;
    const spread = 0.11;
    d += `M${n(cx + Math.cos(a - spread) * rIn)} ${n(cy + Math.sin(a - spread) * rIn)} `;
    d += `L${n(cx + Math.cos(a) * rOut)} ${n(cy + Math.sin(a) * rOut)} `;
    d += `L${n(cx + Math.cos(a + spread) * rIn)} ${n(cy + Math.sin(a + spread) * rIn)} Z `;
  }
  return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(rIn)}" fill="${color}"/><path d="${d}" fill="${color}"/>`;
}

function triangle(cx, cy, r, pointUp) {
  const start = pointUp ? -Math.PI / 2 : Math.PI / 2;
  const pts = [];
  for (let i = 0; i < 3; i += 1) {
    const a = start + (i * 2 * Math.PI) / 3;
    pts.push(`${n(cx + r * Math.cos(a))},${n(cy + r * Math.sin(a))}`);
  }
  return pts.join(" ");
}

const FLAGS = {
  japan: () => svg(30, 20, `${rect(0, 0, 30, 20, "#fff")}<circle cx="15" cy="10" r="6" fill="#bc002d"/>`),
  switzerland: () => svg(32, 32, `${rect(0, 0, 32, 32, "#ff0000")}${rect(13, 6, 6, 20, "#fff")}${rect(6, 13, 20, 6, "#fff")}`),
  sweden: () => crossLayers(16, 10, "#006aa7", [{ x: 5, w: 2, y: 4, h: 2, color: "#fecc00" }]),
  denmark: () => crossLayers(16, 10, "#c8102e", [{ x: 5, w: 2, y: 4, h: 2, color: "#fff" }]),
  finland: () => crossLayers(16, 10, "#fff", [{ x: 5, w: 2, y: 4, h: 2, color: "#003580" }]),
  norway: () => crossLayers(22, 16, "#ba0c2f", [
    { x: 6, w: 4, y: 6, h: 4, color: "#fff" },
    { x: 7, w: 2, y: 7, h: 2, color: "#00205b" },
  ]),
  iceland: () => crossLayers(22, 16, "#02529c", [
    { x: 6, w: 4, y: 6, h: 4, color: "#fff" },
    { x: 7, w: 2, y: 7, h: 2, color: "#dc1e35" },
  ]),
  france: () => stripes(30, 20, ["#002395", "#fff", "#ed2939"], "v"),
  italy: () => stripes(30, 20, ["#009246", "#fff", "#ce2b37"], "v"),
  belgium: () => stripes(15, 13, ["#000", "#fdda24", "#ef3340"], "v"),
  ireland: () => stripes(24, 12, ["#169b62", "#fff", "#ff883e"], "v"),
  germany: () => stripes(30, 20, ["#000", "#dd0000", "#ffce00"], "h"),
  spain: () => stripes(30, 20, ["#aa151b", "#f1bf00", "#aa151b"], "h", [1, 2, 1]),
  netherlands: () => stripes(30, 20, ["#ae1c28", "#fff", "#21468b"], "h"),
  russia: () => stripes(30, 20, ["#fff", "#0039a6", "#d52b1e"], "h"),
  ukraine: () => stripes(30, 20, ["#005bbb", "#ffd500"], "h"),
  poland: () => stripes(30, 20, ["#fff", "#dc143c"], "h"),
  austria: () => stripes(30, 20, ["#ed2939", "#fff", "#ed2939"], "h"),
  hungary: () => stripes(30, 20, ["#ce2939", "#fff", "#477050"], "h"),
  romania: () => stripes(30, 20, ["#002b7f", "#fcd116", "#ce1126"], "v"),
  nigeria: () => stripes(24, 12, ["#008751", "#fff", "#008751"], "v"),
  indonesia: () => stripes(30, 20, ["#ce1126", "#fff"], "h"),
  colombia: () => stripes(30, 20, ["#fcd116", "#003893", "#ce1126"], "h", [2, 1, 1]),
  thailand: () => stripes(30, 20, ["#a51931", "#f4f5f8", "#2d2a4a", "#f4f5f8", "#a51931"], "h", [1, 1, 2, 1, 1]),
  greece: () => {
    let body = "";
    for (let i = 0; i < 9; i += 1) body += rect(0, i * 2, 27, 2, i % 2 ? "#fff" : "#0d5eaf");
    body += rect(0, 0, 10, 10, "#0d5eaf");
    body += rect(4, 0, 2, 10, "#fff");
    body += rect(0, 4, 10, 2, "#fff");
    return svg(27, 18, body);
  },
  "united-states": () => {
    const stripeH = 100 / 13;
    let body = "";
    for (let i = 0; i < 13; i += 1) {
      body += rect(0, i * stripeH, 190, stripeH + 0.2, i % 2 ? "#fff" : "#b22234");
    }
    const cantonH = 7 * stripeH;
    body += rect(0, 0, 76, cantonH, "#3c3b6e");
    for (let row = 0; row < 9; row += 1) {
      const count = row % 2 ? 5 : 6;
      const y = ((row + 1) * cantonH) / 10;
      for (let col = 0; col < count; col += 1) {
        const x = count === 6 ? ((col + 1) * 76) / 7 : ((col + 1) * 76) / 6;
        body += star(x, y, 2.15, 0.85, "#fff");
      }
    }
    return svg(190, 100, body);
  },
  china: () => {
    const big = { x: 5, y: 5 };
    let body = rect(0, 0, 30, 20, "#de2910");
    body += star(big.x, big.y, 3, 1.2, "#ffde00");
    [[10, 2], [12, 4], [12, 7], [10, 9]].forEach(([x, y]) => {
      body += star(x, y, 1, 0.4, "#ffde00", Math.atan2(big.y - y, big.x - x));
    });
    return svg(30, 20, body);
  },
  vietnam: () => svg(30, 20, `${rect(0, 0, 30, 20, "#da251d")}${star(15, 10, 6, 2.4, "#ff0")}`),
  brazil: () => svg(20, 14, `${rect(0, 0, 20, 14, "#009c3b")}<polygon points="10,1.3 18.5,7 10,12.7 1.5,7" fill="#ffdf00"/><circle cx="10" cy="7" r="3.35" fill="#002776"/>`),
  canada: () => {
    const red = "#ff0000";
    const lobe = (points) => `<polygon points="${points}" fill="${red}"/>`;
    const leaf = [
      lobe("50,2 38,24 62,24"),
      lobe("86,6 56,20 70,34"),
      lobe("14,6 44,20 30,34"),
      lobe("104,38 64,30 66,50"),
      lobe("-4,38 36,30 34,50"),
      lobe("76,74 56,46 46,58"),
      lobe("24,74 44,46 54,58"),
      lobe("34,22 66,22 70,48 58,62 42,62 30,48"),
      rect(46, 52, 8, 40, red),
    ].join("");
    return svg(120, 60, `${rect(0, 0, 30, 60, red)}${rect(90, 0, 30, 60, red)}${rect(30, 0, 60, 60, "#fff")}<g transform="translate(35 3) scale(0.48)">${leaf}</g>`);
  },
  "united-kingdom": () => clipped(60, 30, `
    ${rect(0, 0, 60, 30, "#012169")}
    <path d="M0 0 L60 30 M60 0 L0 30" stroke="#fff" stroke-width="6"/>
    <path d="M0 0 L60 30 M60 0 L0 30" stroke="#c8102e" stroke-width="2.2"/>
    <path d="M30 0 V30 M0 15 H60" stroke="#fff" stroke-width="10"/>
    <path d="M30 0 V30 M0 15 H60" stroke="#c8102e" stroke-width="6"/>
  `),
  india: () => {
    let body = stripes(30, 20, ["#ff9933", "#fff", "#138808"], "h").replace(/<\/?svg[^>]*>/g, "");
    const cx = 15;
    const cy = 10;
    const r = 2.7;
    body += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#000080" stroke-width="0.28"/>`;
    body += `<circle cx="${cx}" cy="${cy}" r="0.28" fill="#000080"/>`;
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      body += `<line x1="${cx}" y1="${cy}" x2="${n(cx + Math.cos(a) * r)}" y2="${n(cy + Math.sin(a) * r)}" stroke="#000080" stroke-width="0.12"/>`;
    }
    return svg(30, 20, body);
  },
  argentina: () => svg(18, 12, `${rect(0, 0, 18, 4, "#74acdf")}${rect(0, 4, 18, 4, "#fff")}${rect(0, 8, 18, 4, "#74acdf")}${sun(9, 6, 1.05, 1.85, "#f6b40e")}`),
  turkey: () => svg(120, 80, `
    ${rect(0, 0, 120, 80, "#e30a17")}
    <circle cx="48" cy="40" r="22" fill="#fff"/>
    <circle cx="56" cy="40" r="17.5" fill="#e30a17"/>
    ${star(74, 40, 12, 4.8, "#fff")}
  `),
  israel: () => svg(22, 16, `
    ${rect(0, 0, 22, 16, "#fff")}
    ${rect(0, 2, 22, 1.7, "#0038b8")}
    ${rect(0, 12.3, 22, 1.7, "#0038b8")}
    <polygon points="${triangle(11, 8, 3.1, true)}" fill="none" stroke="#0038b8" stroke-width="0.45"/>
    <polygon points="${triangle(11, 8, 3.1, false)}" fill="none" stroke="#0038b8" stroke-width="0.45"/>
  `),
  chile: () => svg(18, 12, `${rect(0, 0, 18, 12, "#fff")}${rect(0, 6, 18, 6, "#d52b1e")}${rect(0, 0, 6, 6, "#0039a6")}${star(3, 3, 1.55, 0.62, "#fff")}`),
  czechia: () => svg(30, 20, `${rect(0, 0, 30, 10, "#fff")}${rect(0, 10, 30, 10, "#d7141a")}<polygon points="0,0 0,20 15,10" fill="#11457e"/>`),
  jamaica: () => clipped(24, 12, `
    <polygon points="0,0 12,6 0,12" fill="#000"/>
    <polygon points="24,0 12,6 24,12" fill="#000"/>
    <polygon points="0,0 12,6 24,0" fill="#009b3a"/>
    <polygon points="0,12 12,6 24,12" fill="#009b3a"/>
    <path d="M0 0 L24 12 M24 0 L0 12" stroke="#fed100" stroke-width="2.3"/>
  `),
  greenland: () => svg(18, 12, `
    ${rect(0, 0, 18, 6, "#fff")}
    ${rect(0, 6, 18, 6, "#c8102e")}
    <path d="M3 6 A4 4 0 0 1 11 6 Z" fill="#c8102e"/>
    <path d="M3 6 A4 4 0 0 0 11 6 Z" fill="#fff"/>
  `),
  bangladesh: () => svg(20, 12, `${rect(0, 0, 20, 12, "#006a4e")}<circle cx="8.6" cy="6" r="3.6" fill="#f42a41"/>`),
  england: () => svg(30, 18, `${rect(0, 0, 30, 18, "#fff")}${rect(13, 0, 4, 18, "#ce1124")}${rect(0, 7, 30, 4, "#ce1124")}`),
  scotland: () => clipped(30, 18, `${rect(0, 0, 30, 18, "#005eb8")}<path d="M0 0 L30 18 M30 0 L0 18" stroke="#fff" stroke-width="3"/>`),
};

export const FLAG_IDS = Object.keys(FLAGS);

export function flagSvg(id) {
  const draw = FLAGS[id];
  if (!draw) return "";
  return draw();
}
