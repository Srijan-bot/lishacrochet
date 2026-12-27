// Drawing tools for the hero and the sample pictures: crochet stitch by stitch, paint stroke by stroke.
let seed = 7
/** Starts the random numbers from the picture's name, so a picture always comes out the same. */
export const reseed = (name) => {
  seed = [...name].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 2147483646, 7) + 1
}
const rnd = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const jit = (a) => (rnd() - 0.5) * 2 * a
const f = (v) => v.toFixed(1)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)]
  return hex(x.map((v, i) => v + (y[i] - v) * t))
}
// Lighter goes towards warm white, darker towards a deep plum, so shadows keep their colour.
const shade = (c, l) => (l > 0 ? mix(c, '#FFF6E6', Math.min(l, 0.8)) : mix(c, '#3A0A2A', Math.min(-l, 0.85)))
const LIGHT = [-0.48, -0.6, 0.64]

// ---------- Crochet ----------

const vStitch = (x, y, s, sx, sy, turn, color, light) => {
  const leg = (side) =>
    `<ellipse rx="${f(s * 0.29 * sx)}" ry="${f(s * 0.56 * sy)}" fill="${shade(color, light + side * 0.05)}" transform="translate(${f(x)} ${f(y)}) rotate(${f(turn)}) translate(${f(side * -s * 0.25 * sx)} 0) rotate(${side * 27})"/>`
  return leg(1) + leg(-1)
}

// A stuffed crochet form: rounds of V stitches wrapped over an ellipsoid and lit from the top left.
const ball = ({ x, y, rx, ry = rx, rot = 0, tilt = 0.4, st = 17, color, point = 0 }) => {
  const pick = typeof color === 'function' ? color : () => color
  const base = pick(0.5, 0)
  const rad = (rot * Math.PI) / 180
  const turnLight = [
    LIGHT[0] * Math.cos(rad) + LIGHT[1] * Math.sin(rad),
    -LIGHT[0] * Math.sin(rad) + LIGHT[1] * Math.cos(rad),
    LIGHT[2],
  ]
  const rows = Math.max(4, Math.round((Math.PI * ry) / (st * 0.9)))
  let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})">`
  out += `<ellipse rx="${f(rx * (1 - point * 0.25))}" ry="${f(ry * 0.98)}" fill="${shade(base, -0.34)}"/>`
  for (let i = 0; i < rows; i++) {
    const phi = (Math.PI * (i + 0.5)) / rows
    const ny = -Math.cos(phi)
    // `point` pinches the top, for petals and leaves
    const pinch = 1 - point * clamp((-ny + 0.35) / 1.35, 0, 1) ** 1.6
    const ring = Math.sin(phi) * pinch
    const n = Math.max(5, Math.round((2 * Math.PI * ring * rx) / st))
    for (let j = 0; j < n; j++) {
      const th = (2 * Math.PI * (j + (i % 2) / 2)) / n
      const nx = ring * Math.sin(th)
      const nz = ring * Math.cos(th)
      const vy = ny * Math.cos(tilt) + nz * Math.sin(tilt)
      const vz = nz * Math.cos(tilt) - ny * Math.sin(tilt)
      if (vz < 0.04) continue
      const lit = nx * turnLight[0] + vy * turnLight[1] + vz * turnLight[2]
      const light = -0.42 + clamp(lit, -0.2, 1) * 0.66 + jit(0.035)
      out += vStitch(nx * rx, vy * ry, st, Math.max(0.42, Math.sqrt(1 - Math.min(nx * nx, 0.99))), Math.max(0.5, Math.sqrt(1 - Math.min(vy * vy, 0.99))), nx * 14, pick(i / rows, th), light)
    }
  }
  return out + '</g>'
}

const bez = (p, t) => {
  const u = 1 - t
  return [0, 1].map((k) => u ** 3 * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t ** 3 * p[3][k])
}
const along = (p, count) =>
  Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count
    const [x, y] = bez(p, t)
    const [x2, y2] = bez(p, Math.min(1, t + 0.01))
    const [x1, y1] = bez(p, Math.max(0, t - 0.01))
    return { x, y, a: Math.atan2(y2 - y1, x2 - x1) }
  })
const lengthOf = (p) => along(p, 20).reduce((s, q, i, a) => (i ? s + Math.hypot(q.x - a[i - 1].x, q.y - a[i - 1].y) : 0), 0)

// A crocheted cord following a curve.
const cord = (p, w, color, st = 15) => {
  const pts = along(p, Math.round(lengthOf(p) / (st * 0.72)))
  const across = Math.max(1, Math.round(w / (st * 0.85)))
  let out = `<path d="M${p[0].map(f).join(' ')}C${p.slice(1).map((q) => q.map(f).join(' ')).join(' ')}" fill="none" stroke="${shade(color, -0.45)}" stroke-width="${w}" stroke-linecap="round"/>`
  for (const q of pts)
    for (let k = 0; k < across; k++) {
      const o = ((k + 0.5) / across - 0.5) * w
      const light = 0.12 - (Math.abs(o) / w) * 0.7 + (o < 0 ? 0.05 : -0.08) + jit(0.03)
      out += vStitch(q.x - Math.sin(q.a) * o, q.y + Math.cos(q.a) * o, st, 0.95, 0.9, (q.a * 180) / Math.PI - 90, color, light)
    }
  return out
}

const tulip = (x, y, s, color, rot = 0) => {
  const at = (dx, dy, o) => ball({ x: dx * s, y: dy * s, st: 15 / s > 22 ? 22 : 15, ...o, rx: o.rx * s, ry: o.ry * s })
  return (
    `<g transform="translate(${x} ${y}) rotate(${rot})">` +
    at(-34, -8, { rx: 50, ry: 92, rot: -13, color: shade(color, -0.14), point: 0.6 }) +
    at(34, -8, { rx: 50, ry: 92, rot: 13, color: shade(color, -0.2), point: 0.6 }) +
    at(0, 12, { rx: 58, ry: 88, color, point: 0.62 }) +
    '</g>'
  )
}
const daisy = (x, y, s, petal, eye, petals = 9, rot = 0) => {
  let out = `<g transform="translate(${x} ${y}) rotate(${rot})">`
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * 360
    const r = (a * Math.PI) / 180
    out += ball({ x: Math.sin(r) * 62 * s, y: -Math.cos(r) * 62 * s, rx: 25 * s, ry: 48 * s, rot: a, st: 14, color: petal, tilt: 0.15 })
  }
  return out + ball({ x: 0, y: 0, rx: 36 * s, st: 14, color: eye, tilt: 0.7 }) + '</g>'
}

// A granny square worked outwards in rounds of three-stitch clusters.
const granny = (cx, cy, size, colors, rot = 0) => {
  const rounds = colors.length
  const step = size / 2 / (rounds + 0.15)
  let out = `<g transform="translate(${cx} ${cy}) rotate(${rot})"><rect x="${f(-size / 2)}" y="${f(-size / 2)}" width="${f(size)}" height="${f(size)}" rx="${f(size * 0.05)}" fill="${shade(colors.at(-1), -0.62)}"/>`
  const post = (x, y, a, len, w, c) => {
    const l = 0.05 + jit(0.06) + (Math.sin(a) * -0.09 - Math.cos(a) * 0.08)
    return (
      `<g transform="translate(${f(x)} ${f(y)}) rotate(${f((a * 180) / Math.PI)})"><rect x="${f(-w / 2)}" y="${f(-len / 2)}" width="${f(w)}" height="${f(len)}" rx="${f(w / 2)}" fill="${shade(c, l)}"/>` +
      [-0.24, 0.02, 0.28].map((o) => `<path d="M${f(-w * 0.36)} ${f(len * o + w * 0.2)}L${f(w * 0.36)} ${f(len * o - w * 0.2)}" stroke="${shade(c, l - 0.24)}" stroke-width="${f(w * 0.16)}" stroke-linecap="round"/>`).join('') +
      '</g>'
    )
  }
  for (let r = rounds; r >= 1; r--) {
    const c = colors[r - 1]
    const d = step * (r - 0.42)
    const w = step * 0.3
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2
      const place = (t, off, tilt = 0) => {
        const [px, py] = [t, -off]
        return [px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a), a + tilt]
      }
      if (r === 1) {
        for (const t of [-1, 0, 1]) out += post(...place(t * w * 1.05, d * 0.92, t * 0.3), step * 0.95, w * 1.05, c)
        continue
      }
      for (let k = 0; k < r - 1; k++) {
        const centre = (k - (r - 2) / 2) * step * 2 * ((r - 0.62) / r)
        for (const t of [-1, 0, 1]) out += post(...place(centre + t * w * 1.02, d, t * 0.1), step * 0.98, w, c)
      }
      for (const t of [-1, 0, 1]) {
        const [gx, gy, ga] = place(d + t * w * 0.72, d - t * w * 0.72, Math.PI / 4 + t * 0.2)
        out += post(gx, gy, ga, step * 1.1, w, c)
      }
    }
  }
  return out + '</g>'
}

// ---------- Paint ----------

// One loaded brushstroke: dozens of bristle lines that start and stop unevenly.
const paint = (p, width, color, { dry = 0.25, taper = 0 } = {}) => {
  const lines = Math.round(width / 2.1)
  const pts = along(p, 26)
  let out = ''
  for (let i = 0; i < lines; i++) {
    const o = (i / (lines - 1) - 0.5) * 2
    const from = Math.floor(rnd() * 3 * dry * 2)
    const to = pts.length - Math.floor(rnd() ** 2 * 14 * dry * (1 + Math.abs(o)))
    const wob = jit(0.6)
    const d = pts.slice(from, to).map((q, k) => {
      const t = (from + k) / pts.length
      const w = (width / 2) * (taper ? Math.sin(Math.PI * clamp(t * (1 - taper) + taper * 0.5, 0.02, 0.98)) : 1)
      return `${f(q.x - Math.sin(q.a) * (o * w + wob))} ${f(q.y + Math.cos(q.a) * (o * w + wob))}`
    })
    if (d.length < 3) continue
    out += `<path d="M${d.join('L')}" fill="none" stroke="${shade(color, jit(0.16) + (o < 0 ? 0.07 : -0.07))}" stroke-width="${f(2.4 + rnd() * 1.4)}" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  return out
}

// Fills a canvas with dabs, big to small, sampling a scene function for colour and direction.
const canvas = (w, h, scene, layers = [[64, 26], [34, 14], [19, 8]]) => {
  let out = `<rect width="${w}" height="${h}" fill="${scene(w / 2, h / 2).c}"/>`
  layers.forEach(([len, thick], li) => {
    const gap = thick * (li === 0 ? 0.8 : 1.05)
    const spots = []
    for (let y = -gap; y < h + gap; y += gap) for (let x = -len; x < w + len; x += len * 0.55) spots.push([x + jit(len * 0.4), y + jit(gap * 0.7), rnd()])
    spots.sort((a, b) => a[2] - b[2])
    for (const [x, y] of spots) {
      const s = scene(clamp(x, 0, w - 1), clamp(y, 0, h - 1))
      if (li > 0 && rnd() > (s.detail ?? 0.6)) continue
      const a = (s.a ?? 0) + jit(0.22)
      const L = (len / 2) * (0.7 + rnd() * 0.6)
      const [dx, dy, bend] = [Math.cos(a) * L, Math.sin(a) * L, jit(thick * 0.5)]
      const c = shade(s.c, jit(0.09))
      const line = (o, color, sw) =>
        `<path d="M${f(x - dx - Math.sin(a) * o)} ${f(y - dy + Math.cos(a) * o)}Q${f(x + bend - Math.sin(a) * o)} ${f(y + bend + Math.cos(a) * o)} ${f(x + dx - Math.sin(a) * o)} ${f(y + dy + Math.cos(a) * o)}" stroke="${color}" stroke-width="${f(sw)}" fill="none" stroke-linecap="round"/>`
      out += line(0, c, thick) + line(-thick * 0.27, shade(c, 0.12), thick * 0.14) + line(thick * 0.26, shade(c, -0.1), thick * 0.12)
    }
  })
  return out
}
const ramp = (stops, t) => {
  const i = stops.findIndex((s) => s[0] >= t)
  if (i <= 0) return stops[i === 0 ? 0 : stops.length - 1][1]
  const [a, b] = [stops[i - 1], stops[i]]
  return mix(a[1], b[1], (t - a[0]) / (b[0] - a[0]))
}

// ---------- Pictures ----------

const svg = (w, h, body, top = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${top} ${w} ${h - top}"><defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter></defs>${body}</svg>`
const W = 1000
const H = 1250
const ground = (color, shadows) =>
  `<rect width="${W}" height="${H}" fill="${color}"/>` +
  shadows.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${shade(color, -0.55)}" opacity=".5" filter="url(#b)"/>`).join('')
const eyes = (...spots) => spots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#22101C"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.32}" fill="#fff"/>`).join('')

const INK = '#5B2A3E'

// ---------- Painted glass, clay and wood ----------

/** Joins points with a smooth curve. */
const curve = (q) =>
  q.slice(1).map((p, i) => {
    const [a, b, d] = [q[i - 1] ?? q[i], q[i], q[i + 2] ?? p]
    return `C${f(b[0] + (p[0] - a[0]) / 6)} ${f(b[1] + (p[1] - a[1]) / 6)} ${f(p[0] - (d[0] - b[0]) / 6)} ${f(p[1] - (d[1] - b[1]) / 6)} ${f(p[0])} ${f(p[1])}`
  }).join('')
let ids = 0
const clip = (d, body) => `<clipPath id="k${++ids}"><path d="${d}"/></clipPath><g clip-path="url(#k${ids})">${body}</g>`
/** A brush-textured area. `scene` gives the colour and stroke direction at each point. */
const area = (x, y, w, h, scene, layers = [[46, 18], [24, 10]]) => `<g transform="translate(${x} ${y})">${canvas(w, h, scene, layers)}</g>`
const flat = (c, a = 0) => () => ({ c, a, detail: 0.5 })

/** A round object seen from the front: bottle, pot, mug. `pts` are [y, half width] from top to bottom. */
const vessel = ({ x = 500, pts, color, art = '', glass = false, mouth = '' }) => {
  const right = pts.map(([y, w]) => [x + w, y])
  const left = pts.map(([y, w]) => [x - w, y]).reverse()
  const [yb, wb] = pts.at(-1)
  const [y0, w0] = pts[0]
  const w = Math.max(...pts.map((p) => p[1]))
  const d = `M${right[0].map(f).join(' ')}${curve(right)}Q${x} ${f(yb + wb * 0.22)} ${left[0].map(f).join(' ')}${curve(left)}Z`
  const g = `g${++ids}`
  const stops = [[0, '#2A0A22', 0.55], [0.13, '#2A0A22', 0.16], [0.28, '#FFF6E6', 0.3], [0.44, '#FFF6E6', 0], [0.7, '#2A0A22', 0.1], [1, '#2A0A22', 0.6]]
  const streak = (k, width, o) => {
    const line = pts.map(([y, pw]) => [x + pw * k, y])
    return `<path d="M${line[0].map(f).join(' ')}${curve(line)}" fill="none" stroke="#fff" stroke-width="${f(width)}" stroke-linecap="round" opacity="${o}"/>`
  }
  return (
    `<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="${f(x - w)}" x2="${f(x + w)}" y1="0" y2="0">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${glass ? a * 0.7 : a}"/>`).join('')}</linearGradient>` +
    clip(d, `<path d="${d}" fill="${color}" fill-opacity="${glass ? 0.5 : 1}"/>${art}<path d="${d}" fill="url(#${g})"/>${streak(-0.66, w * 0.055, glass ? 0.75 : 0.4)}${glass ? streak(0.78, w * 0.03, 0.5) : ''}`) +
    (mouth ? `<ellipse cx="${x}" cy="${y0}" rx="${w0}" ry="${f(w0 * 0.2)}" fill="${shade(color, 0.18)}"/><ellipse cx="${x}" cy="${f(y0 + 2)}" rx="${f(w0 * 0.9)}" ry="${f(w0 * 0.155)}" fill="${mouth}"/>` : '')
  )
}
/** A flat round object seen from above: plate, coaster, clock. */
const disc = (x, y, r, color, art = '') => {
  const g = `g${++ids}`
  return (
    `<circle cx="${x + r * 0.06}" cy="${y + r * 0.1}" r="${r}" fill="#2A0A22" opacity=".4" filter="url(#b)"/><circle cx="${x}" cy="${y + r * 0.025}" r="${r}" fill="${shade(color, -0.45)}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>${art}` +
    `<radialGradient id="${g}" cx=".32" cy=".26" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2A0A22" stop-opacity=".3"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${g})"/>`
  )
}

/** One press of a loaded brush. */
const dab = (x, y, rx, ry, rot, c) =>
  `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})"><ellipse rx="${f(rx)}" ry="${f(ry)}" fill="${shade(c, jit(0.07))}"/><ellipse cx="${f(-rx * 0.25)}" cy="${f(-ry * 0.12)}" rx="${f(rx * 0.3)}" ry="${f(ry * 0.62)}" fill="${shade(c, 0.24)}" opacity=".75"/></g>`
const bloom = (x, y, r, petal, eye, n = 6, rot = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 360 + rot
    const t = (a * Math.PI) / 180
    return dab(x + Math.sin(t) * r * 0.58, y - Math.cos(t) * r * 0.58, (r * 1.75) / n, r * 0.48, a, petal)
  }).join('') + dab(x, y, r * 0.24, r * 0.24, 0, eye)
/** A painted stem with leaves on both sides. */
const sprig = (p, leaf, n = 8, s = 20, w = 6) =>
  `<path d="M${p[0].map(f).join(' ')}C${p.slice(1).map((q) => q.map(f).join(' ')).join(' ')}" fill="none" stroke="${shade(leaf, -0.2)}" stroke-width="${w}" stroke-linecap="round"/>` +
  along(p, n + 1).slice(1, -1).map((q, i) => {
    const side = i % 2 ? 1 : -1
    return dab(q.x - Math.sin(q.a) * side * s * 0.9, q.y + Math.cos(q.a) * side * s * 0.9, s * 0.42, s, (q.a * 180) / Math.PI + 90 - side * 52, leaf)
  }).join('')
/** Dot painting: rings of [radius, how many, dot size, colour]. */
const dots = (cx, cy, rings) =>
  rings.map(([r, n, size, c], k) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + (k % 2) / 2) / n) * 2 * Math.PI
      const [x, y] = [cx + Math.sin(a) * r, cy - Math.cos(a) * r]
      return `<circle cx="${f(x)}" cy="${f(y + size * 0.14)}" r="${f(size)}" fill="${shade(c, -0.35)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(size)}" fill="${c}"/><circle cx="${f(x - size * 0.3)}" cy="${f(y - size * 0.32)}" r="${f(size * 0.26)}" fill="#fff" opacity=".65"/>`
    }).join(''),
  ).join('')
/** A soft pool of light. */
const halo = (x, y, rx, ry = rx, c = '#FFB04A', o = 0.6) =>
  `<radialGradient id="h${c.slice(1)}"><stop offset="0" stop-color="${c}"/><stop offset=".4" stop-color="${c}" stop-opacity=".5"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#h${c.slice(1)})" opacity="${o}"/>`
const glow = (x, y, r, c = '#FFC85A') => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${c}" opacity=".6" filter="url(#b)"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.3)}" fill="#FFF3CF"/>`

/** Flat crochet: rows of V stitches. `color(u, v)` gets the place across and down, from 0 to 1. */
const fabric = (x, y, w, h, color, st = 17) => {
  const [cols, rows] = [Math.round(w / (st * 0.98)), Math.round(h / (st * 0.86))]
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${shade(color(0.5, 0.5), -0.5)}"/>`
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const [u, v] = [(c + 0.5) / cols, (r + 0.5) / rows]
      out += vStitch(x + u * w, y + v * h, st, 0.98, 0.95, 0, color(u, v), 0.1 - Math.abs(u - 0.42) * 0.3 + jit(0.04))
    }
  return out
}

export {
  rnd, jit, f, clamp, rgb, hex, mix, shade, ball, bez, along, lengthOf, cord, vStitch, tulip, daisy, granny,
  paint, canvas, ramp, svg, ground, eyes, W, H, INK, curve, clip, area, flat, vessel, disc, dab, bloom, sprig,
  dots, glow, halo, fabric,
}
