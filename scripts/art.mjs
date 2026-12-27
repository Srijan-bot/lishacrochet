// Draws the home page picture and the sample products: crochet stitch by stitch, paintings
// stroke by stroke. Run: npm run art
import { mkdir } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'
import sharp from 'sharp'

let seed = 7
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

const scenes = {
  lake: (w, h) => (x, y) => {
    const t = y / h
    const sun = Math.hypot(x - w * 0.66, y - h * 0.33)
    const ridge = (base, amp, k, ph) => base + amp * (Math.sin(x * k + ph) + 0.45 * Math.sin(x * k * 2.7 + ph * 2))
    const water = h * 0.6
    if (t > 0.6) {
      const glint = Math.abs(x - w * 0.66) < 26 + (y - water) * 0.34 && Math.sin(y * 0.16 + x * 0.013) > -0.05
      if (y > ridge(h * 0.93, 16, 0.012, 1)) return { c: rnd() > 0.5 ? '#123F3C' : '#1D5A48', a: -1.35, detail: 1 }
      return { c: glint ? '#FFD27A' : ramp([[0.6, '#F08A6B'], [0.72, '#A65C86'], [1, '#2C4B7C']], t), a: 0, detail: 0.8 }
    }
    if (y > ridge(h * 0.55, 12, 0.014, 4)) return { c: '#274B63', a: 0.1, detail: 0.9 }
    if (y > ridge(h * 0.47, 26, 0.009, 1.4)) return { c: '#5A6796', a: 0.35, detail: 0.8 }
    if (y > ridge(h * 0.42, 34, 0.006, 5)) return { c: '#A783AC', a: -0.3, detail: 0.7 }
    if (sun < 52) return { c: '#FFF3C4', a: 0.6, detail: 1 }
    if (sun < 96) return { c: '#FFC76B', a: Math.atan2(y - h * 0.33, x - w * 0.66) + 1.57, detail: 0.9 }
    return { c: ramp([[0, '#3E8FA8'], [0.2, '#8FC3C0'], [0.34, '#FBC987'], [0.5, '#F58A72']], t), a: Math.sin(x * 0.01 + y * 0.02) * 0.35, detail: 0.5 }
  },
  marigolds: (w, h) => (x, y) => {
    const t = y / h
    const hill = h * 0.36 + 22 * Math.sin(x * 0.007 + 1) + 9 * Math.sin(x * 0.02)
    if (y < hill) {
      const cloud = Math.sin(x * 0.011 + 1.3) * Math.sin(y * 0.024 + 0.5) + 0.35 * Math.sin(x * 0.03 + y * 0.02)
      return { c: cloud > 0.42 ? '#FFFFFF' : ramp([[0, '#3D93D6'], [0.38, '#BFE3F2']], t), a: 0.08, detail: 0.6 }
    }
    if (y < hill + 46) return { c: Math.sin(x * 0.05) > 0.1 ? '#2F6B4C' : '#4C8A55', a: -1.3, detail: 0.9 }
    const depth = (y - hill) / (h - hill)
    const cell = 16 + depth * 62
    const row = Math.floor(y / (cell * 0.72))
    const ox = ((x + (row % 2) * cell * 0.5 + Math.sin(row * 7) * 9) % cell) - cell / 2
    const oy = (y % (cell * 0.72)) - cell * 0.36
    const r = Math.hypot(ox, oy)
    if (r < cell * 0.36) return { c: r < cell * 0.13 ? '#D9480F' : oy < 0 ? '#FFC21A' : '#F58A07', a: Math.atan2(oy, ox) + 1.57, detail: 1 }
    return { c: rnd() > 0.4 ? '#1F5A3A' : '#3A8148', a: -1.4, detail: 0.9 }
  },
  mangoes: (w, h) => (x, y) => {
    const table = h * 0.66
    const fruit = (cx, cy, rx, ry, rot) => {
      const [dx, dy] = [x - cx, y - cy]
      const u = (dx * Math.cos(rot) + dy * Math.sin(rot)) / rx
      const v = (-dx * Math.sin(rot) + dy * Math.cos(rot)) / ry
      const bulge = v - 0.22 * u * u + 0.1
      const d = u * u + bulge * bulge
      if (d > 1) return null
      const lit = -u * 0.45 - bulge * 0.7
      return { c: ramp([[-1, '#B53A12'], [-0.35, '#E8710F'], [0.1, '#FFAE17'], [0.55, '#FFD84D'], [1, '#FFF2B0']], lit), a: Math.atan2(bulge, u) + 1.57, detail: 1 }
    }
    const front = fruit(w * 0.4, h * 0.6, w * 0.27, h * 0.155, -0.25)
    if (front) return front
    const back = fruit(w * 0.66, h * 0.5, w * 0.23, h * 0.15, 0.5)
    if (back) return back
    const leaf = Math.abs((y - h * 0.33) + (x - w * 0.64) * 0.55) < 26 * Math.sin(clamp((x - w * 0.42) / (w * 0.42), 0, 1) * Math.PI)
    if (leaf) return { c: y < h * 0.33 - (x - w * 0.64) * 0.55 ? '#5CA35A' : '#246B46', a: -0.5, detail: 1 }
    if (y > table) {
      const sh = ((x - w * 0.56) / (w * 0.42)) ** 2 + ((y - h * 0.735) / (h * 0.055)) ** 2 < 1
      return { c: sh ? '#8E1F54' : ramp([[0.66, '#F08CB0'], [1, '#D94E86']], y / h), a: 0.04, detail: 0.6 }
    }
    return { c: mix('#1E6FA8', '#5FB3D4', clamp(1 - Math.hypot(x - w * 0.25, y - h * 0.2) / w, 0, 1)), a: 0.7 + Math.sin(x * 0.01), detail: 0.45 }
  },
  window: (w, h) => (x, y) => {
    const bloom = Math.sin(x * 0.021 + 2) * 60 + Math.sin(x * 0.05) * 26
    const top = y < h * 0.24 + bloom * 0.8 - Math.abs(x - w * 0.15) * 0.18 + (x < w * 0.24 ? h * 0.3 : 0)
    if (top && Math.sin(x * 0.09 + y * 0.05) + Math.sin(y * 0.11 - x * 0.03) > -0.75)
      return { c: ['#E0307F', '#F564A3', '#C2185B', '#F99AC1', '#3E7D4A'][Math.floor(rnd() * 5)], a: rnd() * 6, detail: 1 }
    const inWin = x > w * 0.32 && x < w * 0.76 && y > h * 0.3 && y < h * 0.76
    if (inWin) {
      const frame = x < w * 0.35 || x > w * 0.73 || y < h * 0.325 || y > h * 0.735 || Math.abs(x - w * 0.54) < 8
      if (frame) return { c: '#0F5B8C', a: Math.abs(x - w * 0.54) < 20 || x < w * 0.35 || x > w * 0.73 ? 1.57 : 0, detail: 1 }
      return { c: (y % 34) < 12 ? '#1C6FA3' : '#3C9BC9', a: 0, detail: 1 }
    }
    if (y > h * 0.76 && y < h * 0.79 && x > w * 0.29 && x < w * 0.79) return { c: '#D8B68E', a: 0, detail: 1 }
    if (y > h * 0.9) return { c: '#C98B5B', a: 0, detail: 0.7 }
    const shadow = x > w * 0.76 && x < w * 0.86 && y > h * 0.36 && y < h * 0.8
    return { c: shadow ? '#CFC6D8' : mix('#FFF9EC', '#F0DFC8', y / h), a: 0.9 + Math.sin(y * 0.01), detail: 0.35 }
  },
}

// ---------- Pictures ----------

const svg = (w, h, body, top = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${top} ${w} ${h - top}"><defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter></defs>${body}</svg>`
const W = 1000
const H = 1250
const ground = (color, shadows) =>
  `<rect width="${W}" height="${H}" fill="${color}"/>` +
  shadows.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${shade(color, -0.55)}" opacity=".5" filter="url(#b)"/>`).join('')
const onWall = (scene, wall, w = 720, h = 900) => {
  const [x, y] = [(W - w) / 2, (H - h) / 2 - 10]
  return svg(W, H,
    `<rect width="${W}" height="${H}" fill="${wall}"/><rect x="${x + 16}" y="${y + 26}" width="${w}" height="${h}" fill="${shade(wall, -0.6)}" opacity=".55" filter="url(#b)"/>` +
    `<path d="M${x + w} ${y}l12 9v${h - 1}l-12 -8zM${x} ${y + h}l12 9h${w}l-12 -9z" fill="${shade(wall, -0.35)}"/>` +
    `<clipPath id="c"><rect width="${w}" height="${h}"/></clipPath><g transform="translate(${x} ${y})" clip-path="url(#c)">${canvas(w, h, scenes[scene](w, h))}</g>`)
}
const eyes = (...spots) => spots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#22101C"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.32}" fill="#fff"/>`).join('')

const INK = '#5B2A3E'
const pictures = {
  tulips: () => {
    const stems = [[500, 470, -4, '#F0527F'], [330, 520, -16, '#F6A800'], [670, 520, 15, '#FBE3E8'], [415, 350, -8, '#FFF1DA'], [595, 345, 9, '#D6245F']]
    const tie = [500, 960]
    return svg(W, H,
      ground('#CFE4F2', [[520, 1175, 250, 30]]) +
      stems.map(([x, y]) => cord([[x, y + 70], [x, y + 260], [tie[0] + (x - 500) * 0.25, 800], [tie[0] + (x - 500) * 0.12, tie[1] + 190]], 24, '#3E8A4F')).join('') +
      ball({ x: 325, y: 830, rx: 48, ry: 200, rot: -24, color: '#2F7A47', point: 0.6 }) +
      ball({ x: 680, y: 830, rx: 48, ry: 200, rot: 24, color: '#2F7A47', point: 0.6 }) +
      [3, 4, 1, 2, 0].map((i) => tulip(stems[i][0], stems[i][1], 1.18, stems[i][3], stems[i][2])).join('') +
      cord([[430, 985], [465, 1010], [535, 1010], [570, 985]], 52, '#F6A800') +
      ball({ x: 432, y: 1052, rx: 26, ry: 70, rot: 22, color: '#F6A800' }) + ball({ x: 545, y: 1058, rx: 26, ry: 74, rot: -18, color: '#F6A800' }))
  },
  bunny: () => {
    const fur = '#F7EADB'
    return svg(W, H,
      ground('#F9CFDC', [[500, 1130, 270, 34]]) +
      ball({ x: 410, y: 290, rx: 58, ry: 185, rot: -9, color: (v, t) => (Math.abs(t > Math.PI ? t - 2 * Math.PI : t) < 0.55 && v > 0.16 && v < 0.86 ? '#F295B2' : fur), tilt: 0.1 }) +
      ball({ x: 592, y: 290, rx: 58, ry: 185, rot: 10, color: (v, t) => (Math.abs(t > Math.PI ? t - 2 * Math.PI : t) < 0.55 && v > 0.16 && v < 0.86 ? '#F295B2' : fur), tilt: 0.1 }) +
      ball({ x: 500, y: 900, rx: 205, ry: 225, color: (v) => (v > 0.18 && v < 0.74 ? (Math.floor(v * 25) % 4 < 2 ? '#C2185B' : '#F6A800') : fur) }) +
      ball({ x: 322, y: 850, rx: 56, ry: 122, rot: 28, color: fur }) + ball({ x: 678, y: 850, rx: 56, ry: 122, rot: -28, color: fur }) +
      ball({ x: 388, y: 1085, rx: 92, ry: 66, color: fur, tilt: 0.1 }) + ball({ x: 612, y: 1085, rx: 92, ry: 66, color: fur, tilt: 0.1 }) +
      ball({ x: 500, y: 565, rx: 218, ry: 192, color: fur }) +
      eyes([415, 580, 19], [585, 580, 19]) +
      ball({ x: 500, y: 632, rx: 24, ry: 18, st: 11, color: '#E66A91' }) +
      `<path d="M500 652v24M500 676q-22 24 -46 10M500 676q22 24 46 10" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>` +
      `<ellipse cx="362" cy="642" rx="34" ry="20" fill="#EE7FA4" opacity=".5"/><ellipse cx="638" cy="642" rx="34" ry="20" fill="#EE7FA4" opacity=".5"/>`)
  },
  tote: () => {
    const sets = [['#F6A800', '#FFF1DA', '#C2185B', '#FFF1DA'], ['#C2185B', '#F59BB8', '#1D6B4E', '#FFF1DA'], ['#FFF1DA', '#3D93D6', '#F6A800', '#FFF1DA'], ['#1D6B4E', '#F6A800', '#F0527F', '#FFF1DA']]
    let sq = ''
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) sq += granny(290 + c * 210, 600 + r * 210, 206, sets[(r * 3 + c * 2 + (r > 1 ? 1 : 0)) % 4])
    return svg(W, H,
      ground('#FFDF94', [[510, 1148, 330, 30]]) +
      cord([[330, 490], [320, 130], [680, 130], [670, 490]], 44, '#1D6B4E') +
      `<rect x="180" y="490" width="640" height="640" rx="22" fill="#0E3B2B"/>` + sq +
      cord([[196, 492], [400, 484], [600, 484], [804, 492]], 34, '#1D6B4E'))
  },
  mushroom: () => {
    const spots = [[-0.45, 0.42], [0.35, 0.34], [-0.05, 0.62], [0.72, 0.55], [-0.85, 0.62], [0.12, 0.16]]
    return svg(W, H,
      ground('#CBE6D2', [[500, 1090, 210, 28]]) +
      `<circle cx="500" cy="190" r="76" fill="none" stroke="#B98A2E" stroke-width="17"/><circle cx="500" cy="187" r="76" fill="none" stroke="#F3D27A" stroke-width="7"/>` +
      cord([[500, 262], [506, 300], [494, 340], [500, 400]], 18, '#C2185B', 13) +
      ball({ x: 500, y: 860, rx: 150, ry: 210, color: '#FFF1DA' }) +
      ball({ x: 500, y: 590, rx: 300, ry: 220, tilt: 0.12, color: (v, t) => {
        const a = t > Math.PI ? t - 2 * Math.PI : t
        return spots.some(([sa, sv]) => Math.hypot((a - sa) * 0.95, (v - sv) * 2.6) < 0.25) ? '#FFF6E6' : v > 0.72 ? '#F9D9C6' : '#D6245F'
      } }) +
      eyes([440, 885, 16], [560, 885, 16]) + `<path d="M480 912q20 20 40 0" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>`)
  },
  daisies: () =>
    svg(W, H,
      ground('#1D6B4E', []) +
      [[330, 330, 2.15, '#FFF6E6', '#F6A800', 9, 5], [700, 480, 1.9, '#F59BB8', '#C2185B', 8, 14], [350, 800, 1.95, '#FFC93C', '#B0480D', 9, 8], [690, 950, 2.1, '#BFE0F2', '#F6A800', 9, 0]]
        .map(([x, y, s, p, e, k, r]) => `<circle cx="${x + 10}" cy="${y + 20}" r="${104 * s}" fill="#0A2E20" opacity=".55" filter="url(#b)"/>` + daisy(x, y, s, p, e, k, r)).join('')),
  chick: () =>
    svg(W, H,
      ground('#BFE0F2', [[500, 1030, 240, 32]]) +
      ball({ x: 430, y: 1010, rx: 62, ry: 34, color: '#F08312', tilt: 0.1 }) + ball({ x: 575, y: 1010, rx: 62, ry: 34, color: '#F08312', tilt: 0.1 }) +
      ball({ x: 500, y: 765, rx: 262, ry: 245, color: '#FFC93C' }) +
      ball({ x: 262, y: 780, rx: 62, ry: 125, rot: 22, color: '#F6A800' }) + ball({ x: 738, y: 780, rx: 62, ry: 125, rot: -22, color: '#F6A800' }) +
      ball({ x: 500, y: 455, rx: 198, ry: 182, color: '#FFD65C' }) +
      ball({ x: 470, y: 268, rx: 20, ry: 48, rot: -18, st: 13, color: '#F6A800' }) + ball({ x: 512, y: 256, rx: 20, ry: 54, rot: 8, st: 13, color: '#F6A800' }) +
      eyes([425, 450, 18], [575, 450, 18]) +
      ball({ x: 500, y: 510, rx: 48, ry: 30, st: 13, color: '#F08312', tilt: 0.1 }) +
      `<ellipse cx="372" cy="512" rx="32" ry="19" fill="#F0527F" opacity=".45"/><ellipse cx="628" cy="512" rx="32" ry="19" fill="#F0527F" opacity=".45"/>`),
  lake: () => onWall('lake', '#F3DCE4'),
  marigolds: () => onWall('marigolds', '#DDE9E0'),
  mangoes: () => onWall('mangoes', '#FBE7B8'),
  window: () => onWall('window', '#D5E6F0'),
}

// Home page picture: crocheted flowers whose stems are brushstrokes. Transparent ground.
const hero = () => {
  const green = ['#2F9A5B', '#1D7A4B', '#5DB86A', '#14603C']
  const heads = [
    [560, 300, 1.5, '#F6A800', 0, 't'], [250, 430, 1.32, '#FFE9D2', -17, 't'], [880, 420, 1.36, '#FF8FB1', 16, 't'],
    [405, 640, 1.3, '#FFF6E6', 10, 'd'], [735, 655, 1.2, '#8CCBEA', -8, 'd'],
  ]
  const stem = (x, y, i) => paint([[x, y], [x + (560 - x) * 0.15, y + 260], [560 + (x - 560) * 0.35, 900], [560 + (x - 560) * 0.24 + 10, 1290]], 34, green[i % 4], { dry: 0.7 })
  return svg(1120, 1300,
    heads.map(([x, y], i) => stem(x, y, i)).join('') +
    paint([[520, 1190], [360, 1050], [190, 960], [90, 760]], 88, '#1D7A4B', { dry: 0.5, taper: 0.4 }) +
    paint([[600, 1200], [780, 1060], [930, 960], [1030, 740]], 92, '#2F9A5B', { dry: 0.5, taper: 0.4 }) +
    heads.map(([x, y, s, c, r, k]) => (k === 't' ? tulip(x, y, s, c, r) : daisy(x, y, s, c, c === '#FFF6E6' ? '#F6A800' : '#FFF1DA', 9, r))).join(''), 140)
}

// `background` drops the see-through layer, which makes the file a third of the size.
const save = async (name, markup, width, files, background) => {
  const png = new Resvg(markup, { fitTo: { mode: 'width', value: width } }).render().asPng()
  await Promise.all(files.map(([path, w, quality]) => (background ? sharp(png).flatten({ background }) : sharp(png)).resize(w).webp({ quality, effort: 5 }).toFile(path)))
  console.log(name)
}

const only = process.argv.slice(2)
await mkdir('public/samples', { recursive: true })
const jobs = Object.entries(pictures).filter(([n]) => !only.length || only.includes(n))
for (const [name, draw] of jobs) await save(name, draw(), W, [[`public/samples/${name}.webp`, 1000, 78], [`public/samples/${name}-s.webp`, 480, 72]])
if (!only.length || only.includes('hero')) await save('hero', hero(), 1120, [['public/hero.webp', 1120, 78], ['public/hero-s.webp', 720, 74]], '#c2185b')
