// The paintings. Each scene gives a colour and a brush direction for every point of the canvas.
import { H, W, canvas, clamp, clip, mix, ramp, rnd, shade, svg } from './draw.mjs'

const ridge = (x, base, amp, k, ph) => base + amp * (Math.sin(x * k + ph) + 0.45 * Math.sin(x * k * 2.7 + ph * 2))
/** Where a point falls inside a turned ellipse: null outside, otherwise its own coordinates and distance. */
const inside = (x, y, cx, cy, rx, ry, rot = 0) => {
  const [dx, dy] = [x - cx, y - cy]
  const u = (dx * Math.cos(rot) + dy * Math.sin(rot)) / rx
  const v = (-dx * Math.sin(rot) + dy * Math.cos(rot)) / ry
  const d = u * u + v * v
  return d < 1 ? { u, v, d } : null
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
  moon: (w, h) => (x, y) => {
    const t = y / h
    const [mx, my, sea] = [w * 0.36, h * 0.27, h * 0.63]
    const m = Math.hypot(x - mx, y - my)
    if (y > sea) {
      const glint = Math.abs(x - mx) < 20 + (y - sea) * 0.3 && Math.sin(y * 0.19 + x * 0.02) > -0.1
      return { c: glint ? '#F7E9B5' : ramp([[0.63, '#4A6DB0'], [1, '#0F1B45']], t), a: Math.sin(x * 0.012) * 0.12, detail: 0.85 }
    }
    if (y > ridge(x, h * 0.585, 20, 0.011, 2.2)) return { c: '#101A3C', a: 0.2, detail: 0.9 }
    if (m < 66) return { c: '#FFF6D2', a: 0.5, detail: 1 }
    const turn = Math.atan2(y - my, x - mx) + 1.57
    if (m < 170) return { c: Math.sin(m * 0.2) > 0 ? '#C9D4EE' : '#7F9AD6', a: turn, detail: 1 }
    if (Math.sin(x * 0.071 + 3) * Math.sin(y * 0.083 + 1) > 0.93) return { c: '#FFE9A3', a: turn, detail: 1 }
    return { c: Math.sin(m * 0.055 + turn) > 0.3 ? '#3F63B5' : ramp([[0, '#0E1A4A'], [0.6, '#355099']], t), a: turn, detail: 0.7 }
  },
  dawn: (w, h) => (x, y) => {
    const t = y / h
    for (const [b, amp, k, ph, c] of [[0.88, 22, 0.013, 1, '#173B3F'], [0.76, 30, 0.01, 3.4, '#2C5E67'], [0.65, 38, 0.008, 5.2, '#5B8794'], [0.55, 46, 0.0065, 0.6, '#9AAFBE'], [0.46, 40, 0.009, 2.6, '#D3BFC9']])
      if (y > ridge(x, h * b, amp, k, ph)) return { c: rnd() > 0.7 ? shade(c, 0.1) : c, a: 0.35 * Math.cos(x * k + ph), detail: 0.7 }
    if (Math.hypot(x - w * 0.56, y - h * 0.3) < 50) return { c: '#FFF6D8', a: 0.6, detail: 1 }
    return { c: ramp([[0, '#F0889B'], [0.25, '#FBB787'], [0.45, '#FFE3AE']], t), a: 0.06 + Math.sin(y * 0.02) * 0.1, detail: 0.6 }
  },
  sunvase: (w, h) => (x, y) => {
    for (const [cx, cy, r] of [[0.47, 0.42, 0.15], [0.7, 0.4, 0.135], [0.27, 0.35, 0.14], [0.6, 0.22, 0.14], [0.38, 0.17, 0.12]]) {
      const [dx, dy] = [x - w * cx, y - h * cy]
      const [d, a] = [Math.hypot(dx, dy) / (w * r), Math.atan2(dy, dx)]
      if (d < 0.42) return { c: d < 0.2 ? '#3E1E0C' : '#6B3A17', a: a + 1.57, detail: 1 }
      if (d < 0.92 + 0.13 * Math.sin(a * 13)) return { c: Math.sin(a * 13) > 0.2 ? '#FFC21A' : dy > 0 ? '#E98A05' : '#F6A800', a, detail: 1 }
    }
    const body = inside(x, y, w * 0.5, h * 0.75, w * 0.18, h * 0.145)
    if (body || (Math.abs(x - w * 0.5) < w * 0.1 && y > h * 0.57 && y < h * 0.66)) {
      const u = (x - w * 0.5) / (w * 0.18)
      return { c: Math.abs((y / h - 0.75) * 30) % 3 < 0.8 ? '#2F6FB0' : ramp([[-1, '#FFFDF5'], [0.2, '#EDE7DA'], [1, '#B9B3C6']], u), a: 0.1, detail: 1 }
    }
    if (y < h * 0.62 && Math.abs(x - w * 0.49) < w * 0.33 && y > h * 0.3 && Math.sin(x * 0.05 + y * 0.03) > -0.2) return { c: rnd() > 0.5 ? '#2F7A47' : '#58A05A', a: -1.2, detail: 1 }
    if (y > h * 0.82) return { c: inside(x, y, w * 0.58, h * 0.89, w * 0.26, h * 0.035) ? '#8E3A2A' : ramp([[0.82, '#E0705A'], [1, '#C14E40']], y / h), a: 0.03, detail: 0.6 }
    return { c: mix('#8ECFC4', '#D6EFE2', clamp(1 - Math.hypot(x - w * 0.2, y - h * 0.15) / w, 0, 1)), a: 0.8 + Math.sin(x * 0.01), detail: 0.4 }
  },
  feather: (w, h) => (x, y) => {
    const [cx, cy] = [w * 0.5, h * 0.34]
    for (const [k, c] of [[0.3, '#1B1464'], [0.5, '#0B6FC2'], [0.72, '#12B5A6'], [0.88, '#C98A2B'], [1.04, '#8FBF3F']]) {
      const e = inside(x, y + (k < 0.6 ? Math.abs(x - cx) * 0.35 - 14 : 0), cx, cy, w * 0.27 * k, h * 0.205 * k)
      if (e) return { c, a: Math.atan2(y - cy, x - cx) + 1.57, detail: 1 }
    }
    const stem = cx + Math.sin((y - cy) * 0.0045) * 26
    if (y > cy && Math.abs(x - stem) < 7) return { c: '#F3E3B0', a: 1.57, detail: 1 }
    const [dx, dy] = [x - stem, y - cy]
    const wide = y < cy + h * 0.1 ? w * 0.42 * Math.sqrt(clamp(1 - (dy / (h * 0.29)) ** 2, 0, 1)) : w * 0.4 * (1 - (dy - h * 0.1) / (h * 0.78))
    if (Math.abs(dx) < wide * (0.88 + 0.12 * Math.sin(y * 0.22))) {
      const barb = Math.sin(dy * 0.16 + Math.abs(dx) * 0.11)
      return { c: barb > 0.35 ? '#D7B63E' : barb > -0.3 ? '#3E9A52' : '#0E6B5C', a: dx > 0 ? -0.62 : 0.62, detail: 1 }
    }
    return { c: mix('#241046', '#4A1E6B', clamp(y / h + Math.sin(x * 0.01) * 0.15, 0, 1)), a: 0.9, detail: 0.35 }
  },
  backwater: (w, h) => (x, y) => {
    const t = y / h
    const water = h * 0.6
    for (const [px, py, lean, r] of [[0.2, 0.2, 60, 0.24], [0.36, 0.31, -34, 0.18], [0.84, 0.25, -52, 0.22]]) {
      const [dx, dy] = [x - w * px, y - h * py]
      const [d, a] = [Math.hypot(dx, dy) / (w * r), Math.atan2(dy + Math.abs(dx) * -0.25, dx)]
      if (d < 1 && Math.sin(a * 9) > -0.15 + d * 0.75) return { c: rnd() > 0.45 ? '#0F3D35' : '#2E7A4A', a, detail: 1 }
      if (dy > 0 && y < water && Math.abs(dx - lean * Math.sin((dy / (water - h * py)) * 1.6)) < 9) return { c: '#3A2320', a: 1.4, detail: 1 }
    }
    const hull = inside(x, y, w * 0.56, h * 0.735, w * 0.3, h * 0.05)
    if (hull && hull.v > -0.1) return { c: hull.v > 0.5 ? '#23120F' : '#4A271B', a: 0, detail: 1 }
    const roof = inside(x, y, w * 0.55, h * 0.732, w * 0.17, h * 0.085)
    if (roof && roof.v < 0) return { c: Math.floor(roof.u * 7) % 2 ? '#C9893F' : '#A5672B', a: 1.2, detail: 1 }
    if (y > water) {
      const glint = Math.abs(x - w * 0.62) < 36 + (y - water) * 0.4 && Math.sin(y * 0.17 + x * 0.014) > 0
      return { c: glint ? '#FFE0A0' : ramp([[0.6, '#F29B62'], [0.75, '#7E8F8C'], [1, '#1D5560']], t), a: 0, detail: 0.85 }
    }
    if (y > h * 0.57 - 14 * Math.sin(x * 0.03) - 10 * Math.sin(x * 0.011)) return { c: '#1D4A3E', a: 0.1, detail: 1 }
    if (Math.hypot(x - w * 0.62, y - h * 0.46) < 54) return { c: '#FFF3C4', a: 0.6, detail: 1 }
    return { c: ramp([[0, '#F2C14E'], [0.3, '#F9A65A'], [0.58, '#F7825F']], t), a: 0.05 + Math.sin(x * 0.008) * 0.2, detail: 0.55 }
  },
  chai: (w, h) => (x, y) => {
    const [cx, top, foot] = [w * 0.48, h * 0.34, h * 0.78]
    const k = (y - top) / (foot - top)
    const half = w * (0.2 - 0.055 * k)
    const u = (x - cx) / half
    if (k > 0 && k < 1 && Math.abs(u) < 1) {
      if (k < 0.03 || k > 0.965) return { c: '#F4EFE6', a: 0, detail: 1 }
      if (Math.abs(u) > 0.93) return { c: '#E9D7BF', a: 1.5, detail: 1 }
      const rib = k > 0.4 && Math.sin(u * 14) > 0.55
      if (k < 0.12) return { c: '#E7D3B7', a: 1.5, detail: 1 }
      if (k < 0.2) return { c: '#EBC08A', a: 0, detail: 1 }
      return { c: rib ? '#E7A05A' : ramp([[-1, '#D98A45'], [0, '#BF6A28'], [1, '#8A4317']], u), a: 1.5, detail: 1 }
    }
    if (y < top && y > h * 0.06) for (const s of [-0.5, 0.05, 0.55]) if (Math.abs(x - cx - s * w * 0.16 - Math.sin(y * 0.026 + s * 5) * 20) < 9 * (1 - (top - y) / (h * 0.32))) return { c: '#F6F1E6', a: 1.4, detail: 1 }
    const biscuit = inside(x, y, w * 0.76, h * 0.81, w * 0.13, h * 0.042, -0.15) ?? inside(x, y, w * 0.79, h * 0.775, w * 0.13, h * 0.042, 0.1)
    if (biscuit) return { c: Math.hypot(biscuit.u % 0.4, biscuit.v) < 0.12 ? '#8A4B1C' : '#E3A552', a: 0.1, detail: 1 }
    if (inside(x, y, w * 0.5, h * 0.8, w * 0.25, h * 0.04)) return { c: '#7A2E1D', a: 0, detail: 1 }
    if (y > h * 0.68) return { c: (Math.floor(x / 74) + Math.floor((y - h * 0.68) / 60)) % 2 ? '#F6C445' : '#E9623E', a: 0.02, detail: 0.7 }
    return { c: mix('#0F6B70', '#2FA39B', clamp(1 - Math.hypot(x - cx, y - h * 0.3) / (w * 0.9), 0, 1)), a: 0.8 + Math.sin(x * 0.012), detail: 0.45 }
  },
  arcs: (w, h) => (x, y) => {
    const palette = ['#C2185B', '#F6A800', '#FFF1DA', '#1D6B4E', '#F59BB8', '#1F4E8C', '#F07C12', '#FFF1DA']
    const sun = Math.hypot(x - w * 0.74, y - h * 0.17)
    if (sun < w * 0.13) return { c: '#E9423A', a: Math.atan2(y - h * 0.17, x - w * 0.74) + 1.57, detail: 1 }
    const [ax, ay] = [w * 0.42, h * 1.02]
    const d = Math.hypot(x - ax, y - ay)
    if (d < h * 0.73) return { c: palette[Math.floor(d / (h * 0.0915)) % 8], a: Math.atan2(y - ay, x - ax) + 1.57, detail: 1 }
    const e = Math.hypot(x, y)
    if (e < w * 0.4) return { c: ['#1F4E8C', '#BFE0F2', '#1D6B4E'][Math.floor(e / (w * 0.134))], a: Math.atan2(y, x) + 1.57, detail: 1 }
    return { c: '#FBE9CF', a: 0.7, detail: 0.35 }
  },
  gulmohar: (w, h) => (x, y) => {
    const n = Math.sin(x * 0.031 + 1) * Math.sin(y * 0.037) + 0.6 * Math.sin(x * 0.07 + y * 0.05)
    const crown = inside(x, y, w * 0.52, h * 0.33, w * 0.47, h * 0.24)
    if (crown && crown.d < 0.85 + n * 0.2) return { c: n > 0.75 ? '#2F7A47' : ['#E8321E', '#F2552C', '#C41E2A', '#FF8038'][Math.floor(rnd() * 4)], a: rnd() * 6, detail: 1 }
    const lean = w * 0.52 + Math.sin(y * 0.008) * 22
    if (y > h * 0.4 && y < h * 0.79) {
      if (Math.abs(x - lean) < 20 + Math.max(0, y - h * 0.7) * 0.35) return { c: x < lean ? '#7A5240' : '#4A2E27', a: 1.5, detail: 1 }
      if (y < h * 0.6 && Math.abs(Math.abs(x - lean) - (h * 0.6 - y) * 0.85) < 9) return { c: '#5B3A30', a: x < lean ? 0.85 : -0.85, detail: 1 }
    }
    if (y > h * 0.76) {
      if (rnd() < 0.2 && inside(x, y, w * 0.5, h * 0.87, w * 0.46, h * 0.09)) return { c: '#E8421E', a: rnd() * 3, detail: 1 }
      return { c: Math.abs(x - w * 0.55 - (y - h * 0.76) * -0.5) < 40 + (y - h * 0.76) * 0.95 ? '#E8C79A' : '#7FAE5A', a: 0.05, detail: 0.8 }
    }
    if (y > ridge(x, h * 0.69, 14, 0.012, 1)) return { c: '#5E9A6B', a: 0.1, detail: 0.8 }
    return { c: ramp([[0, '#6FBDE0'], [0.7, '#E3F2EA']], y / h), a: 0.1, detail: 0.45 }
  },
  koi: (w, h) => (x, y) => {
    for (const [cx, cy, len, rot, ph] of [[0.36, 0.36, 0.27, 0.95, 0], [0.66, 0.58, 0.29, -2.2, 2], [0.32, 0.8, 0.22, -0.5, 4]]) {
      const [dx, dy] = [x - w * cx, y - h * cy]
      const u = (dx * Math.cos(rot) + dy * Math.sin(rot)) / (w * len)
      const v = (-dx * Math.sin(rot) + dy * Math.cos(rot)) / (w * len) - 0.09 * Math.sin(u * 2.6)
      if (Math.abs(u) < 1 && Math.abs(v) < 0.29 * Math.sqrt(1 - u * u) * (1 + u * 0.25)) {
        if (u > 0.62 && Math.abs(Math.abs(v) - 0.12) < 0.035) return { c: '#1A1020', a: rot, detail: 1 }
        return { c: Math.sin(u * 5.5 + ph) + Math.sin(v * 12 + ph) * 0.4 > 0.15 ? '#F0531C' : '#FFF7EA', a: rot, detail: 1 }
      }
      if (u < -0.86 && u > -1.55 && Math.abs(v) < (-u - 0.8) * 0.5) return { c: '#FBC6A4', a: rot + v * 1.6, detail: 1 }
      if (u > 0.05 && u < 0.42 && Math.abs(v) > 0.2 && Math.abs(v) < 0.52 - (u - 0.05) * 0.8) return { c: '#FBD3B8', a: rot + Math.sign(v) * 0.8, detail: 1 }
    }
    for (const [cx, cy, r, cut] of [[0.82, 0.2, 0.19, 2.4], [0.1, 0.62, 0.15, 0], [0.84, 0.88, 0.2, -2.2], [0.1, 0.08, 0.13, 1]]) {
      const [dx, dy] = [x - w * cx, y - h * cy]
      const [d, a] = [Math.hypot(dx, dy) / (w * r), Math.atan2(dy, dx)]
      if (d < 1 && Math.abs(Math.atan2(Math.sin(a - cut), Math.cos(a - cut))) > 0.2) return { c: Math.sin(a * 9) > 0.85 ? '#A7CF7A' : d > 0.88 ? '#2A6B3B' : '#4E9A4C', a, detail: 1 }
    }
    const wave = Math.sin(Math.hypot(x - w * 0.5, y - h * 0.5) * 0.06)
    return { c: wave > 0.8 ? '#4FB0AE' : mix('#0B5560', '#127A80', (Math.sin(x * 0.008 + y * 0.006) + 1) / 2), a: Math.atan2(y - h * 0.5, x - w * 0.5) + 1.57, detail: 0.5 }
  },
  blossom: (w, h) => (x, y) => {
    const branch = (px, y0, y1, bend) => h * (y0 + (y1 - y0) * px) + bend * Math.sin(px * 6)
    const main = (px) => branch(px, 0.86, 0.22, 34)
    for (const [px, off, r] of [[0.14, -34, 58], [0.27, 40, 50], [0.37, -52, 66], [0.5, 34, 56], [0.58, -66, 60], [0.7, 22, 64], [0.8, -58, 52], [0.91, 14, 60], [0.45, 150, 46], [0.24, -170, 44], [0.72, 170, 50], [0.62, -190, 42]]) {
      const [dx, dy] = [x - w * px, y - main(px) - off]
      const [d, a] = [Math.hypot(dx, dy) / r, Math.atan2(dy, dx) + px * 9]
      if (d < 0.17) return { c: '#C2185B', a, detail: 1 }
      if (d < 0.32) return { c: '#FFD65C', a, detail: 1 }
      if (d < 0.68 + 0.32 * Math.abs(Math.cos(a * 2.5))) return { c: d > 0.72 ? '#FFE3EC' : dy > 0 ? '#F28BAE' : '#FAB6CB', a, detail: 1 }
    }
    const px = x / w
    if (Math.abs(y - main(px)) < 17 - px * 9) return { c: y < main(px) ? '#8A5A48' : '#4A2B2A', a: -0.7, detail: 1 }
    for (const [from, dir] of [[0.2, -1], [0.4, 1], [0.68, 1], [0.58, -1]]) {
      const k = (px - from) / 0.12
      if (k > -0.3 && k < 1 && Math.abs(y - main(from) - dir * (k + 0.3) * 160) < 7) return { c: '#5B3A34', a: dir * 1.1, detail: 1 }
    }
    return { c: mix('#8CCBD9', '#E3F3EE', clamp(y / h + Math.sin(x * 0.01) * 0.12, 0, 1)), a: 0.6 + Math.sin(y * 0.008), detail: 0.4 }
  },
  lotus: (w, h) => (x, y) => {
    const flower = (cx, cy, s, tip, deep) => {
      for (const [a, len, wide] of [[0, 0.9, 0.3], [-0.42, 0.92, 0.29], [0.42, 0.92, 0.29], [-0.85, 0.98, 0.27], [0.85, 0.98, 0.27], [-1.24, 0.98, 0.22], [1.24, 0.98, 0.22], [-0.2, 1.1, 0.26], [0.2, 1.1, 0.26]]) {
        const e = inside(x, y, cx + Math.sin(a) * len * s * 0.5, cy - Math.cos(a) * len * s * 0.5, wide * s * 0.62, len * s * 0.52, a)
        if (e && e.d < 1 - 0.25 * Math.abs(e.u)) return { c: e.d > 0.74 ? '#FFF1F3' : ramp([[-1, tip], [0.2, '#F9B4C8'], [1, deep]], e.v), a: a - 1.57, detail: 1 }
      }
      return null
    }
    const bloom = flower(w * 0.5, h * 0.62, w * 0.42, '#E0407F', '#FFF3D6') ?? flower(w * 0.2, h * 0.36, w * 0.19, '#D6245F', '#FFE9D2') ?? flower(w * 0.82, h * 0.3, w * 0.16, '#D6245F', '#FFE9D2')
    if (bloom) return bloom
    for (const [cx, cy, r] of [[0.32, 0.74, 0.3], [0.76, 0.7, 0.28], [0.52, 0.88, 0.32], [0.16, 0.42, 0.2], [0.84, 0.37, 0.19], [0.06, 0.92, 0.2]]) {
      const e = inside(x, y, w * cx, h * cy, w * r, w * r * 0.36)
      if (e) return { c: e.d > 0.86 ? '#9CC97A' : Math.sin(Math.atan2(e.v, e.u) * 11) > 0.86 ? '#79B266' : '#2F7A4F', a: Math.atan2(e.v, e.u), detail: 1 }
    }
    return { c: Math.sin(y * 0.09 + Math.sin(x * 0.01)) > 0.75 ? '#5D9FB0' : ramp([[0, '#F6C9A8'], [0.25, '#7FB3B8'], [1, '#10404F']], y / h), a: 0, detail: 0.6 }
  },
  cat: (w, h) => (x, y) => {
    const [cx, cy, r] = [w * 0.5, h * 0.44, w * 0.29]
    const [dx, dy] = [(x - cx) / r, (y - cy) / r]
    const fur = (light, a) => ({ c: light > 0.3 ? '#F9B25E' : light > -0.25 ? '#EE8E33' : '#C9641D', a, detail: 1 })
    const side = Math.abs(dx)
    const eye = inside(side, dy, 0.42, -0.02, 0.2, 0.17)
    if (eye) return { c: Math.abs(eye.u) < 0.28 ? '#16181C' : eye.d > 0.8 ? '#4A2512' : '#8CC24A', a: 1.5, detail: 1 }
    if (dy > 0.26 && dy < 0.4 && side < 0.13 - (dy - 0.26) * 0.8) return { c: '#E8688A', a: 0, detail: 1 }
    if (inside(side, dy, 0.17, 0.5, 0.25, 0.2)) return { c: Math.abs(side - 0.02) < 0.022 ? '#8A4B2A' : '#FFF6E8', a: 0.4 * Math.sign(dx), detail: 1 }
    const ear = side > 0.32 && side < 0.98 && dy < -0.42 && dy > -1.36 + Math.abs(side - 0.74) * 2.1
    if (dx * dx + (dy * 1.1) ** 2 < 1) {
      const stripe = (dy < -0.3 && side < 0.36 && Math.sin(side * 24 + 1.5) > 0.35) || (side > 0.6 && Math.sin(dy * 17) > 0.5)
      return stripe ? { c: '#A9480F', a: dy < -0.3 ? 1.5 : 0.1, detail: 1 } : fur(-dx * 0.4 - dy * 0.6, Math.atan2(dy, dx))
    }
    if (ear) return dy > -1.08 + Math.abs(side - 0.74) * 2.4 ? { c: '#F3A6A0', a: 1.3, detail: 1 } : fur(0.1, 1.2)
    const body = inside(x, y, cx, h * 1.02, w * 0.4, h * 0.42)
    if (body) return side < 0.4 && y < h * 0.98 ? { c: '#FFF1DC', a: 1.5, detail: 1 } : Math.sin(y * 0.07 + side * 3) > 0.6 ? { c: '#A9480F', a: 0.4 * Math.sign(dx), detail: 1 } : fur(-dx * 0.5, 1.4)
    return { c: mix('#1E7F84', '#7CC7BC', clamp(1 - Math.hypot(x - w * 0.3, y - h * 0.25) / w, 0, 1)), a: 0.8 + Math.sin(x * 0.01), detail: 0.45 }
  },
  lemon: (w, h) => (x, y) => {
    const e = inside(x, y, w * 0.48, h * 0.55, w * 0.33, h * 0.22, -0.4) ?? inside(x, y, w * 0.75, h * 0.45, w * 0.1, h * 0.06, -0.4)
    if (e) return { c: ramp([[-1, '#FFF6A8'], [0, '#FFD92E'], [1, '#D99A06']], e.u * 0.5 + e.v * 0.8), a: Math.atan2(e.v, e.u) + 1.57, detail: 1 }
    if (inside(x, y, w * 0.66, h * 0.27, w * 0.24, h * 0.07, 0.4)) return { c: '#3E8A4F', a: 0.4, detail: 1 }
    return { c: inside(x, y, w * 0.55, h * 0.77, w * 0.32, h * 0.05) ? '#1F4E8C' : '#5FA8DB', a: 0.3, detail: 0.6 }
  },
  melon: (w, h) => (x, y) => {
    const [dx, dy] = [x - w * 0.5, y - h * 0.34]
    const d = Math.hypot(dx, dy) / (w * 0.4)
    if (dy > 0 && d < 1) {
      if (d < 0.76 && Math.sin(x * 0.11) * Math.sin(y * 0.1 + 1) > 0.82) return { c: '#22101C', a: 1.4, detail: 1 }
      return { c: d > 0.93 ? '#1D6B4E' : d > 0.83 ? '#E9F5D0' : '#EE4B5A', a: Math.atan2(dy, dx) + 1.57, detail: 1 }
    }
    return { c: '#FFE0A3', a: 0.5, detail: 0.6 }
  },
  cherry: (w, h) => (x, y) => {
    const e = inside(x, y, w * 0.34, h * 0.66, w * 0.19, w * 0.19) ?? inside(x, y, w * 0.68, h * 0.7, w * 0.19, w * 0.19)
    if (e) return { c: Math.hypot(e.u + 0.4, e.v + 0.4) < 0.24 ? '#FFD6DC' : e.v > 0.3 ? '#8E0F2C' : '#D3203F', a: Math.atan2(e.v, e.u) + 1.57, detail: 1 }
    const k = (y - h * 0.2) / (h * 0.32)
    if (k > 0 && k < 1 && (Math.abs(x - w * (0.56 - 0.22 * k * k)) < 7 || Math.abs(x - w * (0.56 + 0.12 * k * k)) < 7)) return { c: '#2F6B3C', a: 1.4, detail: 1 }
    if (inside(x, y, w * 0.72, h * 0.2, w * 0.2, h * 0.06, -0.3)) return { c: '#4E9A4C', a: -0.3, detail: 1 }
    return { c: '#F9C3D3', a: 0.6, detail: 0.6 }
  },
}
/** A canvas on a wall, with its side and its shadow. */
const hang = (scene, wall, x, y, w, h, layers) =>
  `<rect x="${x + 16}" y="${y + 26}" width="${w}" height="${h}" fill="${shade(wall, -0.6)}" opacity=".55" filter="url(#b)"/>` +
  `<path d="M${x + w} ${y}l12 9v${h - 1}l-12 -8zM${x} ${y + h}l12 9h${w}l-12 -9z" fill="${shade(wall, -0.35)}"/>` +
  `<g transform="translate(${x} ${y})">${clip(`M0 0H${w}V${h}H0Z`, canvas(w, h, scenes[scene](w, h), layers))}</g>`
const onWall = (scene, wall, w = 720, h = 900) =>
  svg(W, H, `<rect width="${W}" height="${H}" fill="${wall}"/>${hang(scene, wall, (W - w) / 2, (H - h) / 2 - 10, w, h)}`)
const SMALL = [[38, 15], [20, 8], [12, 5]]

const walls = {
  lake: '#F3DCE4', marigolds: '#DDE9E0', mangoes: '#FBE7B8', window: '#D5E6F0', moon: '#EADFD0', dawn: '#E3E9E2', sunvase: '#F7DDE3', feather: '#E7E0EE',
  backwater: '#DCEBEA', chai: '#F6E6CF', arcs: '#E2E8EE', gulmohar: '#EFE7D8', koi: '#F9E0D3', blossom: '#EFE3EA', lotus: '#F4E9D6', cat: '#FBE0C2',
}
export const paintings = {
  ...Object.fromEntries(Object.entries(walls).map(([name, wall]) => [name, () => onWall(name, wall)])),
  minis: () =>
    svg(W, H, `<rect width="${W}" height="${H}" fill="#E4EDE6"/>` + hang('lemon', '#E4EDE6', 120, 150, 350, 420, SMALL) + hang('melon', '#E4EDE6', 540, 290, 350, 420, SMALL) + hang('cherry', '#E4EDE6', 230, 690, 350, 420, SMALL)),
}