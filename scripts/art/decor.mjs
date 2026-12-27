// Painted glass, clay, wood and stone. Each entry returns one SVG.
import { H, INK, W, area, bloom, clip, cord, curve, dab, disc, dots, eyes, f, flat, glow, ground, halo, jit, mix, paint, ramp, rnd, shade, sprig, svg, vessel } from './draw.mjs'

const bottle = (top, bottom, w, neck) => {
  const at = (k) => top + (bottom - top) * k
  return [[top, neck + 6], [at(0.03), neck + 6], [at(0.045), neck], [at(0.24), neck + 3], [at(0.34), w * 0.7], [at(0.42), w * 0.97], [at(0.5), w], [at(0.93), w], [bottom, w * 0.86]]
}
const cork = (x, y, w) => vessel({ x, pts: [[y - w * 1.1, w * 1.02], [y + 14, w * 0.9]], color: '#C99A63', mouth: '#DDB583' })
const twine = (x, y, w, c = '#D9B07C') => [0, 1, 2, 3].map((i) => `<path d="M${x - w} ${y + i * 10}q${w} 16 ${w * 2} 0" fill="none" stroke="${shade(c, i % 2 ? -0.2 : 0)}" stroke-width="9" stroke-linecap="round"/>`).join('')
const wood = (x, y, w, h, c = '#C99A63') => area(x, y, w, h, (px, py) => ({ c: Math.sin(py * 0.09 + Math.sin(px * 0.006) * 3) > 0.7 ? shade(c, -0.16) : c, a: 0.02, detail: 0.5 }), [[190, 15], [120, 6]])
const berry = (x, y, r) => dab(x, y, r, r * 1.18, 0, '#DB2B45') + [[-0.4, -0.2], [0.3, -0.3], [0, 0.25], [-0.45, 0.4], [0.42, 0.35]].map(([a, b]) => `<ellipse cx="${f(x + a * r)}" cy="${f(y + b * r)}" rx="${f(r * 0.07)}" ry="${f(r * 0.11)}" fill="#FFE08A"/>`).join('') + [-50, 0, 50].map((a) => dab(x + a * r * 0.008, y - r * 1.05, r * 0.18, r * 0.4, a, '#3E8A4F')).join('')
const lemon = (x, y, r, rot = 0) => `<g transform="rotate(${rot} ${x} ${y})">${dab(x + r * 1.05, y, r * 0.3, r * 0.24, 0, '#E9B80C')}${dab(x, y, r * 1.15, r * 0.82, 0, '#FFD92E')}${dab(x - r * 1.2, y - r * 0.5, r * 0.26, r * 0.62, 60, '#3E8A4F')}</g>`

// ---------- Bottles and jars ----------

const garden = (paintColor, petals, leaf, back) =>
  svg(W, H,
    ground(back, [[510, 1130, 230, 32]]) +
    vessel({ pts: bottle(210, 1120, 178, 46), color: paintColor, art:
      area(300, 200, 400, 960, flat(paintColor, 1.4)) +
      sprig([[430, 1130], [390, 980], [470, 820], [425, 640]], leaf, 9, 26) + sprig([[540, 1130], [600, 960], [520, 800], [585, 600]], leaf, 10, 26) + sprig([[490, 1130], [500, 1040], [480, 980], [505, 900]], leaf, 5, 22) +
      bloom(425, 640, 62, petals[0], '#F6A800', 7) + bloom(590, 610, 54, petals[1], '#FFF1DA', 6, 10) + bloom(505, 800, 68, petals[2], '#F6A800', 8) + bloom(385, 900, 48, petals[1], '#FFF1DA', 6) + bloom(620, 910, 56, petals[0], '#F6A800', 7, 14) + bloom(500, 1020, 46, petals[2], '#FFF1DA', 6, 20) +
      dots(500, 330, [[0, 1, 9, petals[0]], [26, 8, 6, petals[1]]]) }) +
    cork(500, 212, 42) + twine(500, 268, 48))
const lights = () => {
  const spots = Array.from({ length: 26 }, (_, i) => [500 + Math.sin(i * 1.55) * (i > 21 ? 34 : 118), 1075 - i * 31])
  return svg(W, H,
    `<rect width="${W}" height="${H}" fill="#1B2447"/>` + halo(500, 760, 620) + halo(500, 1125, 380, 60) +
    vessel({ pts: bottle(170, 1120, 176, 44), color: '#5FA99A', glass: true, art:
      `<path d="M${spots[0].map(f).join(' ')}${curve(spots)}" fill="none" stroke="#D9B07C" stroke-width="3" opacity=".8"/>` + spots.map(([x, y]) => glow(x, y, 27)).join('') +
      bloom(410, 720, 58, '#FFFDF7', '#F6A800', 9) + bloom(590, 860, 66, '#FFFDF7', '#F6A800', 9, 12) + bloom(430, 1010, 54, '#FFFDF7', '#F6A800', 9, 5) + bloom(575, 640, 38, '#FFFDF7', '#F6A800', 8) }) +
    cork(500, 172, 40))
}
/** Stick dancers in the style of wall painting done with rice paste. */
const dancer = (x, y, s, up) =>
  `<g transform="translate(${f(x)} ${f(y)}) scale(${s})" stroke="#FFF6E6" stroke-width="5" stroke-linecap="round" fill="#FFF6E6"><circle cy="-52" r="10"/><path d="M-20 -36H20L0 -8ZM0 -8L18 20H-18Z" stroke="none"/><path d="M-20 -36L-38 ${up ? -58 : -14}M20 -36L38 ${up ? -14 : -58}M-9 20L-18 44L-8 58M9 20L20 42L30 54" fill="none"/></g>`
const zigzag = (y, amp, n, x0 = 300, x1 = 700) => `<path d="M${Array.from({ length: n + 1 }, (_, i) => `${f(x0 + ((x1 - x0) * i) / n)} ${f(y + (i % 2 ? -amp : amp))}`).join('L')}" fill="none" stroke="#FFF6E6" stroke-width="6" stroke-linejoin="round"/>`
const band = (y) => `<path d="M290 ${y}q210 22 420 0" fill="none" stroke="#FFF6E6" stroke-width="6"/>`
const warli = (c, back) =>
  svg(W, H,
    ground(back, [[510, 1130, 240, 32]]) +
    vessel({ pts: bottle(190, 1120, 190, 50), color: c, art:
      area(290, 180, 420, 980, flat(c, 0.2)) + zigzag(330, 11, 14, 420, 580) + band(520) + zigzag(556, 14, 16) + band(585) +
      [325, 412, 500, 588, 675].map((x, i) => dancer(x, 690, 1, i % 2)).join('') + band(772) + [340, 420, 500, 580, 660].map((x) => dots(x, 806, [[0, 1, 9, '#FFF6E6'], [22, 8, 4, '#FFF6E6']])).join('') + band(845) +
      [365, 455, 545, 635].map((x, i) => dancer(x, 945, 1, (i + 1) % 2)).join('') + band(1024) + zigzag(1060, 14, 16) + band(1090), mouth: '#3A150C' }))
const trio = () => {
  const sunset = (h) => (x, y) => {
    const t = y / h
    if (Math.hypot(x - 120, y - h * 0.62) < 44) return { c: '#FFF3C4', a: 0.5, detail: 1 }
    return { c: ramp([[0, '#2B2F77'], [0.34, '#8E4A9E'], [0.56, '#F0637A'], [0.76, '#FBA950'], [1, '#FFD98A']], t), a: Math.sin(x * 0.02) * 0.25, detail: 0.8 }
  }
  const one = (x, top, w, neck) =>
    vessel({ x, pts: bottle(top, 1110, w, neck), color: '#F0637A', mouth: '#1B1440', art:
      area(x - w - 10, top - 10, w * 2 + 20, 1170 - top, sunset(1170 - top), [[36, 15], [20, 8]]) +
      Array.from({ length: 11 }, (_, i) => `<path d="M${f(x - w + (i * w) / 5)} 1130q${f(jit(14))} -60 ${f(jit(26))} ${f(-90 - rnd() * 110)}" fill="none" stroke="#1B1440" stroke-width="7" stroke-linecap="round"/>`).join('') +
      [[-0.4, 0.52], [0.2, 0.46], [0.45, 0.55]].map(([a, k]) => `<path d="M${f(x + a * w - 17)} ${f(top + (1110 - top) * k)}q9 -14 17 0q9 -14 17 0" fill="none" stroke="#1B1440" stroke-width="5" stroke-linecap="round"/>`).join('') })
  return svg(W, H, ground('#FBE3C6', [[245, 1125, 150, 24], [530, 1125, 160, 26], [800, 1125, 130, 22]]) + one(240, 380, 122, 32) + one(530, 170, 136, 36) + one(800, 520, 112, 30))
}
const lantern = () => {
  const colors = ['#E8321E', '#F6A800', '#1D8A6B', '#2F6FD0', '#C2185B', '#8E4AC9', '#FFD65C', '#12A5B5']
  const at = Array.from({ length: 10 }, (_, r) => Array.from({ length: 7 }, (_, c) => [270 + c * 77 + (c % 6 ? jit(24) : 0), 395 + r * 78 + (r % 9 ? jit(24) : 0)]))
  let cells = ''
  for (let r = 0; r < 9; r++) for (let c = 0; c < 6; c++) {
    const q = [at[r][c], at[r][c + 1], at[r + 1][c + 1], at[r + 1][c]]
    cells += `<path d="M${q.map((p) => p.map(f).join(' ')).join('L')}Z" fill="${colors[Math.floor(rnd() * 8)]}" stroke="#2A1626" stroke-width="9" stroke-linejoin="round"/>`
  }
  return svg(W, H,
    `<rect width="${W}" height="${H}" fill="#2B1B3D"/>` + halo(500, 760, 640) + halo(500, 1125, 440, 70) +
    `<path d="M330 330C250 40 750 40 670 330" fill="none" stroke="#B9AFA6" stroke-width="13"/>` +
    vessel({ pts: [[330, 158], [365, 158], [385, 166], [440, 216], [500, 226], [1040, 226], [1095, 200]], color: '#FFD98A', art: cells + `<radialGradient id="flame" cx=".5" cy=".62" r=".55"><stop offset="0" stop-color="#FFF6CF" stop-opacity=".85"/><stop offset=".5" stop-color="#FFC24A" stop-opacity=".3"/><stop offset="1" stop-color="#FFC24A" stop-opacity="0"/></radialGradient><rect x="260" y="330" width="480" height="790" fill="url(#flame)"/>` }) +
    vessel({ pts: [[300, 168], [350, 172]], color: '#B9AFA6', mouth: '#8A7F78' }))
}
const vase = (ink, back) =>
  svg(W, H,
    ground(back, [[510, 1110, 210, 30]]) +
    vessel({ pts: [[170, 112], [205, 98], [330, 66], [440, 122], [600, 240], [750, 262], [920, 200], [1050, 122], [1100, 140]], color: '#F8F6EE', mouth: shade(ink, -0.3), art:
      [205, 420, 470, 960, 1010].map((y) => `<path d="M200 ${y}q300 40 600 0" fill="none" stroke="${ink}" stroke-width="12"/>`).join('') +
      Array.from({ length: 13 }, (_, i) => dab(290 + i * 35, 458 + Math.sin((i / 12) * Math.PI) * 14, 9, 17, 0, shade(ink, 0.2))).join('') +
      sprig([[500, 940], [420, 860], [360, 800], [300, 700]], ink, 7, 28, 7) + sprig([[500, 940], [580, 860], [640, 800], [700, 700]], ink, 7, 28, 7) + sprig([[500, 930], [500, 860], [500, 800], [500, 760]], ink, 3, 24, 7) +
      bloom(500, 690, 112, ink, '#F6A800', 9) + bloom(500, 690, 66, shade(ink, 0.4), '#F6A800', 8, 20) + bloom(325, 660, 52, shade(ink, 0.2), '#F6A800', 7) + bloom(675, 660, 52, shade(ink, 0.2), '#F6A800', 7) + bloom(365, 850, 38, shade(ink, 0.3), '#F6A800', 6) + bloom(635, 850, 38, shade(ink, 0.3), '#F6A800', 6) + dots(500, 300, [[0, 1, 10, ink], [26, 7, 6, '#F6A800']]) }))

// ---------- Clay ----------

const leafy = (x, y, n, len, c, spread = 78) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((i / (n - 1)) * 2 - 1) * spread
    const t = (a * Math.PI) / 180
    const l = len * (1 - Math.abs(a) / 260) * (0.9 + rnd() * 0.2)
    return paint([[x, y], [x + Math.sin(t) * l * 0.4, y - l * 0.5], [x + Math.sin(t) * l * 0.8, y - Math.cos(t) * l * 0.85], [x + Math.sin(t) * l * 1.15, y - Math.cos(t) * l]], len * 0.17, shade(c, jit(0.18)), { dry: 0.2, taper: 0.75 })
  }).join('')
const planter = (c, ring, back) =>
  svg(W, H,
    ground(back, [[510, 1130, 230, 32]]) + leafy(500, 700, 13, 560, '#2F7A47') + leafy(500, 700, 8, 400, '#58A05A', 58) +
    vessel({ pts: [[790, 188], [1080, 150], [1120, 136]], color: c, art: dots(500, 965, [[0, 1, 20, ring[0]], [40, 10, 10, ring[1]], [68, 14, 12, ring[2]], [100, 20, 11, ring[0]], [130, 26, 10, ring[1]], [158, 34, 8, ring[2]], [184, 44, 7, ring[0]]]) }) +
    vessel({ pts: [[670, 236], [690, 240], [790, 226], [806, 214]], color: shade(c, 0.05), mouth: '#3A2320', art: Array.from({ length: 14 }, (_, i) => dots(268 + i * 36, 748 + Math.sin((i / 13) * Math.PI) * 24, [[0, 1, 11, ring[i % 3]]])).join('') }) + leafy(500, 690, 5, 300, '#7CB66A', 44))
const faces = () => {
  const pot = (x, c, plant, s = 1) =>
    plant + vessel({ x, pts: [[760, 132 * s], [775, 134 * s], [900, 134 * s], [1010, 112 * s], [1030, 96 * s]], color: c, mouth: '#3A2320', art: `<path d="M${x - 62} 890q18 20 36 0M${x + 26} 890q18 20 36 0" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M${x - 14} 920q14 14 28 0" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><ellipse cx="${x - 72}" cy="922" rx="20" ry="12" fill="#EE5F8E" opacity=".6"/><ellipse cx="${x + 72}" cy="922" rx="20" ry="12" fill="#EE5F8E" opacity=".6"/>` })
  const rosette = (x, y, c) => [[9, 108, 0], [8, 78, 20], [6, 46, 8]].map(([n, r, off], k) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 360 + off
    const t = (a * Math.PI) / 180
    return dab(x + Math.sin(t) * r * 0.62, y - Math.cos(t) * r * 0.5, r * 0.3, r * 0.5, a, shade(c, k * 0.14))
  }).join('')).join('')
  const spike = (x) => vessel({ x, pts: [[500, 30], [540, 62], [640, 74], [790, 66]], color: '#3E8A4F', art: Array.from({ length: 40 }, () => `<path d="M${f(x + jit(66))} ${f(540 + rnd() * 220)}l${f(jit(9))} -13" stroke="#E9F5D0" stroke-width="4" stroke-linecap="round"/>`).join('') }) + bloom(x, 494, 40, '#F564A3', '#F6A800', 7)
  return svg(W, H, ground('#E8E2F4', [[195, 1035, 130, 22], [505, 1035, 130, 22], [812, 1035, 130, 22]]) + pot(195, '#F9C3D3', leafy(195, 790, 9, 270, '#58A05A', 62)) + pot(505, '#FFE08A', spike(505)) + pot(812, '#A9DCD0', rosette(812, 712, '#6FAF8C')))
}
const diyas = (colors, back) => {
  const one = (x, y, s, c, d) =>
    `<ellipse cx="${x}" cy="${y + 128 * s}" rx="${150 * s}" ry="${24 * s}" fill="#12041A" opacity=".5" filter="url(#s)"/>` + halo(x, y - 70 * s, 270 * s) +
    vessel({ x, pts: [[y, 176 * s], [y + 16 * s, 176 * s], [y + 62 * s, 142 * s], [y + 108 * s, 82 * s], [y + 126 * s, 66 * s]], color: c, mouth: '#7A3B10', art: Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * 2; return dots(x + a * 160 * s, y + (44 + (1 - a * a) * 26) * s, [[0, 1, 11 * s, d[i % 2]]]) + dots(x + a * 118 * s, y + (74 + (1 - a * a) * 18) * s, [[0, 1, 7 * s, d[(i + 1) % 2]]]) }).join('') }) +
    `<path d="M${x} ${y - 150 * s}C${x + 58 * s} ${y - 70 * s} ${x + 38 * s} ${y - 4 * s} ${x} ${y}C${x - 38 * s} ${y - 4 * s} ${x - 50 * s} ${y - 62 * s} ${x} ${y - 150 * s}Z" fill="#FF9A1F"/><path d="M${x + 2} ${y - 104 * s}C${x + 30 * s} ${y - 48 * s} ${x + 20 * s} ${y - 6 * s} ${x} ${y - 4 * s}C${x - 20 * s} ${y - 6 * s} ${x - 24 * s} ${y - 44 * s} ${x + 2} ${y - 104 * s}Z" fill="#FFF3B8"/>`
  return svg(W, H, `<rect width="${W}" height="${H}" fill="${back}"/>` + one(290, 420, 1, colors[0], ['#FFF6E6', '#F6A800']) + one(725, 500, 1, colors[1], ['#FFF6E6', '#FFD65C']) + one(270, 870, 1.08, colors[2], ['#FFD65C', '#FFF6E6']) + one(730, 960, 1.1, colors[3], ['#FFF6E6', '#F59BB8']))
}
const bells = () => {
  const one = (x, y, c, d) =>
    vessel({ x, pts: [[y, 22], [y + 22, 72], [y + 90, 104], [y + 170, 128], [y + 205, 152]], color: c, art: Array.from({ length: 15 }, (_, i) => { const a = (i / 14 - 0.5) * 2; return dots(x + a * 138, y + 180 + (1 - a * a) * 20, [[0, 1, 9, d]]) + dots(x + a * 92, y + 92 + (1 - a * a) * 14, [[0, 1, 7, d]]) }).join('') + bloom(x, y + 148, 34, d, c, 6) }) +
    `<path d="M${x} ${y + 225}v44" stroke="#8A5A2B" stroke-width="7"/><circle cx="${x}" cy="${y + 280}" r="19" fill="#C99A2E"/>`
  return svg(W, H, ground('#D9ECE4', []) + `<path d="M500 0V980" stroke="#A8763E" stroke-width="16"/><path d="M500 0V980" stroke="#D9B07C" stroke-width="7" stroke-dasharray="10 9"/>` + one(500, 150, '#C2185B', '#FFD65C') + one(500, 480, '#1D7A6B', '#FFF1DA') + one(500, 810, '#F07C12', '#FFF6E6') + [130, 460, 790].map((y) => `<circle cx="500" cy="${y}" r="24" fill="#F6A800"/><circle cx="493" cy="${y - 7}" r="7" fill="#fff" opacity=".6"/>`).join(''))
}

// ---------- Things to use every day ----------

const mug = (body, art, back, inner = '#FFF6E6') =>
  svg(W, H,
    ground(back, [[490, 1000, 290, 34]]) +
    `<path d="M690 560C900 520 910 850 680 850" fill="none" stroke="${shade(body, -0.35)}" stroke-width="66"/><path d="M690 554C894 516 902 842 680 842" fill="none" stroke="${body}" stroke-width="50"/><path d="M700 540C850 520 872 640 868 700" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".5"/>` +
    vessel({ x: 460, pts: [[430, 246], [450, 250], [900, 238], [970, 214], [985, 196]], color: body, mouth: inner, art }))
const lemonMug = lemon(330, 610, 58, -20) + lemon(560, 560, 52, 24) + lemon(450, 740, 62, 8) + lemon(640, 760, 52, -30) + lemon(290, 850, 50, 30) + lemon(530, 900, 50, -12) + [[430, 610], [620, 650], [330, 740], [560, 800], [420, 890]].map(([x, y]) => bloom(x, y, 22, '#FFFDF7', '#F6A800', 5)).join('')
const daisyMug = [[310, 600, 62], [500, 570, 54], [630, 680, 60], [410, 740, 68], [280, 860, 54], [560, 860, 66]].map(([x, y, r]) => bloom(x, y, r, '#FFFDF7', '#F6A800', 10)).join('') + [[405, 610], [560, 720], [330, 720], [430, 880], [670, 830]].map(([x, y]) => dab(x, y, 9, 24, 40, '#1D6B4E') + dab(x + 18, y, 9, 24, -40, '#1D6B4E')).join('')
const berryMug = [[320, 610, 44], [500, 580, 40], [640, 690, 44], [410, 760, 48], [280, 870, 40], [560, 890, 46]].map(([x, y, r]) => berry(x, y, r)).join('') + [[410, 640], [560, 740], [310, 760], [430, 900], [660, 850]].map(([x, y]) => bloom(x, y, 24, '#FFFDF7', '#F6A800', 5)).join('')
const kettle = (body, back) =>
  svg(W, H,
    ground(back, [[500, 1050, 330, 38]]) +
    `<path d="M250 470C200 90 800 90 750 470" fill="none" stroke="#2A1626" stroke-width="30"/><path d="M262 400C270 160 730 160 738 400" fill="none" stroke="#fff" stroke-width="6" opacity=".35"/>` +
    `<path d="M700 800C830 760 830 560 905 520L960 560C900 640 900 860 720 930Z" fill="${shade(body, -0.12)}"/><path d="M728 806C840 770 846 600 908 548" fill="none" stroke="#fff" stroke-width="11" opacity=".35" stroke-linecap="round"/>` +
    vessel({ x: 490, pts: [[470, 128], [510, 190], [620, 272], [780, 300], [930, 276], [1030, 214]], color: body, art:
      sprig([[230, 900], [330, 800], [420, 860], [500, 780]], '#BFE0A8', 7, 24) + sprig([[760, 900], [660, 790], [580, 850], [500, 780]], '#BFE0A8', 7, 24) +
      bloom(490, 760, 98, '#F564A3', '#F6A800', 8) + bloom(490, 760, 52, '#FBC4D4', '#F6A800', 7, 20) + bloom(330, 740, 60, '#FFF1DA', '#F07C12', 7) + bloom(655, 740, 60, '#FFF1DA', '#F07C12', 7) + bloom(390, 910, 48, '#F6A800', '#C2185B', 6) + bloom(595, 910, 48, '#F6A800', '#C2185B', 6) +
      Array.from({ length: 21 }, (_, i) => { const a = (i / 20 - 0.5) * 2; return dots(490 + a * 210, 560 + (1 - a * a) * 34, [[0, 1, 8, '#FFF1DA']]) }).join('') }) +
    vessel({ x: 490, pts: [[418, 40], [440, 100], [478, 134]], color: shade(body, 0.08) }) + `<circle cx="490" cy="398" r="27" fill="#C2185B"/><circle cx="481" cy="389" r="8" fill="#fff" opacity=".6"/>`)
const lotusTop = (x, y, s, c) => [-72, 72, -44, 44, -18, 18].map((a) => dab(x + Math.sin((a * Math.PI) / 180) * 58 * s, y - Math.cos((a * Math.PI) / 180) * 58 * s, 24 * s, 66 * s, a, shade(c, Math.abs(a) > 50 ? -0.08 : 0.08))).join('') + dab(x, y - 60 * s, 25 * s, 70 * s, 0, shade(c, 0.25)) + dab(x, y + 6 * s, 84 * s, 13 * s, 0, '#2F7A47')
const tray = () => {
  const box = 'M190 210H810Q850 210 850 250V1000Q850 1040 810 1040H190Q150 1040 150 1000V250Q150 210 190 210Z'
  const inner = 'M225 285H775V965H225Z'
  return svg(W, H,
    ground('#F4DDE4', []) + `<path d="${box}" transform="translate(14 26)" fill="#3A0A2A" opacity=".5" filter="url(#b)"/>` +
    clip(box, wood(150, 210, 700, 830)) + `<path d="${inner}" fill="#3A0A2A" opacity=".5" transform="translate(-7 -8)"/>` +
    clip(inner, area(225, 285, 550, 680, (x, y) => ({ c: Math.sin(y * 0.07 + Math.sin(x * 0.012)) > 0.8 ? '#3C9AA0' : '#0F6E78', a: 0, detail: 0.6 })) +
      [[330, 420, 1.15], [640, 520, 1.5], [360, 760, 1.6], [660, 850, 1.1]].map(([x, y, s]) => lotusTop(x, y, s, '#F0638E')).join('') + [[480, 400, 52], [500, 640, 60], [260, 590, 44], [540, 900, 50], [720, 690, 46]].map(([x, y, r]) => dab(x, y, r, r * 0.42, 8, '#58A05A')).join('')) +
    [210, 1040].map((y) => `<rect x="410" y="${y - (y < 500 ? -18 : 62)}" width="180" height="44" rx="22" fill="#5B3416"/><rect x="418" y="${y - (y < 500 ? -26 : 54)}" width="164" height="36" rx="18" fill="#F4DDE4"/>`).join(''))
}
const coasters = () =>
  svg(W, H, ground('#DCE7D8', []) + [[300, 330, '#1F4E8C', ['#FFF6E6', '#F6A800', '#5FC3D6']], [710, 440, '#C2185B', ['#FFD65C', '#FFF6E6', '#F59BB8']], [300, 800, '#1D6B4E', ['#F6A800', '#BFE0A8', '#FFF6E6']], [710, 910, '#4A2470', ['#F59BB8', '#FFF6E6', '#5FC3D6']]].map(([x, y, c, d]) =>
    disc(x, y, 196, '#C99A63', `<circle cx="${x}" cy="${y}" r="180" fill="${c}"/>` + dots(x, y, [[0, 1, 17, d[0]], [32, 8, 9, d[1]], [58, 12, 11, d[2]], [88, 16, 12, d[0]], [116, 22, 10, d[1]], [141, 28, 9, d[2]], [163, 38, 7, d[0]]]))).join(''))
const plate = (c, d, back) =>
  svg(W, H, ground(back, []) + disc(500, 620, 400, c, `<circle cx="500" cy="620" r="372" fill="none" stroke="${d[1]}" stroke-width="7"/>` +
    [[14, 268, 38, 82, d[0]], [14, 268, 20, 52, d[2]]].map(([n, r, rx, ry, k]) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI; return dab(500 + Math.sin(t) * r, 620 - Math.cos(t) * r, rx, ry, (t * 180) / Math.PI, k) }).join('')).join('') +
    bloom(500, 620, 172, d[2], d[1], 10) + bloom(500, 620, 104, d[0], d[1], 8, 14) + dots(500, 620, [[0, 1, 20, d[1]], [184, 28, 8, d[1]], [352, 56, 8, d[0]]])))
const mirror = () =>
  svg(W, H, ground('#F7DDE3', []) + disc(500, 620, 400, '#143C46', dots(500, 620, [[262, 40, 9, '#FFD65C'], [288, 40, 12, '#12B5A6'], [318, 40, 14, '#F59BB8'], [350, 48, 12, '#FFF6E6'], [377, 64, 9, '#F6A800']])) +
    `<linearGradient id="silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4FAFC"/><stop offset=".48" stop-color="#C5D6DE"/><stop offset=".52" stop-color="#E9F1F4"/><stop offset="1" stop-color="#9FB6C1"/></linearGradient><circle cx="500" cy="620" r="244" fill="#0A2228"/><circle cx="500" cy="620" r="236" fill="url(#silver)"/><path d="M350 640L560 430M400 720L700 420" stroke="#fff" stroke-width="16" opacity=".55" stroke-linecap="round"/>`)
const clock = () =>
  svg(W, H, ground('#CFE4F2', []) + disc(500, 620, 390, '#FFF1DA',
    Array.from({ length: 12 }, (_, i) => { const t = (i / 12) * 2 * Math.PI; const [x, y] = [500 + Math.sin(t) * 292, 620 - Math.cos(t) * 292]; return [-26, 26].map((o) => dab(x + Math.cos(t) * o * 1.9, y + Math.sin(t) * o * 1.9, 13, 34, (t * 180) / Math.PI + 90 + o, '#3E8A4F')).join('') + bloom(x, y, i % 3 ? 42 : 62, ['#C2185B', '#F07C12', '#F59BB8'][i % 3], '#F6A800', 7) }).join('') + dots(500, 620, [[372, 60, 7, '#1D6B4E'], [196, 36, 6, '#F59BB8']])) +
    `<g stroke-linecap="round" stroke="${INK}"><path d="M500 620L392 548" stroke-width="20"/><path d="M500 620L588 436" stroke-width="14"/></g><circle cx="500" cy="620" r="22" fill="#C2185B"/>`)
const stones = () => {
  const stone = (x, y, rx, ry, rot, c, art) => {
    const d = `M${-rx} ${ry * 0.1}C${-rx * 1.02} ${-ry * 0.75} ${-rx * 0.4} ${-ry * 1.05} ${rx * 0.12} ${-ry}C${rx * 0.8} ${-ry * 0.94} ${rx * 1.06} ${-ry * 0.3} ${rx} ${ry * 0.2}C${rx * 0.93} ${ry * 0.86} ${rx * 0.3} ${ry * 1.04} ${-rx * 0.2} ${ry}C${-rx * 0.75} ${ry * 0.95} ${-rx * 0.98} ${ry * 0.6} ${-rx} ${ry * 0.1}Z`
    return `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="${d}" transform="translate(12 26)" fill="#2A0A22" opacity=".5" filter="url(#b)"/><path d="${d}" fill="${c}"/>${clip(d, art + `<ellipse cx="${-rx * 0.3}" cy="${-ry * 0.45}" rx="${rx * 0.5}" ry="${ry * 0.28}" fill="#fff" opacity=".22" filter="url(#s)"/><path d="${d}" fill="none" stroke="#2A0A22" stroke-width="${ry * 0.3}" opacity=".22" filter="url(#s)"/>`)}</g>`
  }
  const spot = (x, y, r, c = '#22101C') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
  return svg(W, H, ground('#EFE4CF', []) +
    stone(300, 320, 190, 148, -8, '#DB2B45', `<path d="M-60 -170Q-110 0 -60 170H-230V-170Z" fill="#22101C"/><path d="M-60 0H220" stroke="#22101C" stroke-width="10"/>` + [[0, -70, 24], [80, -84, 20], [60, 64, 26], [140, 48, 20], [-14, 78, 18], [140, -36, 17]].map((s) => spot(...s)).join('') + spot(-120, -36, 17, '#fff') + spot(-120, 36, 17, '#fff') + spot(-124, -34, 8) + spot(-124, 38, 8)) +
    stone(730, 380, 172, 150, 10, '#F6C445', [-60, 10, 80].map((x) => `<path d="M${x} -160Q${x + 34} 0 ${x} 160H${x + 34}Q${x + 68} 0 ${x + 34} -160Z" fill="#22101C"/>`).join('') + spot(-112, -30, 13) + spot(-112, 30, 13)) +
    stone(270, 700, 160, 165, 0, '#2B2F77', `<path d="M30 -84A92 92 0 1 0 74 74A74 74 0 1 1 30 -84Z" fill="#FFF3C4"/>` + [[70, -40], [96, 30], [40, 10], [-110, -80], [110, -90], [60, 110]].map(([x, y]) => spot(x, y, 7, '#FFE9A3')).join('')) +
    stone(705, 740, 200, 150, -6, '#BFE0D0', sprig([[-150, 60], [-60, -10], [40, 70], [150, -30]], '#2F7A47', 10, 26) + bloom(-60, -20, 46, '#F0638E', '#F6A800', 7) + bloom(70, 34, 52, '#F6A800', '#C2185B', 7)) +
    stone(330, 1040, 190, 130, 5, '#5FA8DB', [-60, 0, 60].map((y, i) => `<path d="M-200 ${y + 20}q50 -46 100 0t100 0t100 0t100 0" fill="none" stroke="${['#FFF6E6', '#1F4E8C', '#FFF6E6'][i]}" stroke-width="16"/>`).join('')) +
    stone(745, 1060, 150, 120, -4, '#E9883A', `<path d="M-80 -100L-52 -30L-116 -44ZM80 -100L52 -30L116 -44Z" fill="#A9480F"/>` + eyes([-44, 0, 15], [44, 0, 15]) + `<path d="M-10 26h20l-10 11zM0 38q-16 20 -30 6M0 38q16 20 30 6" fill="#E8688A" stroke="${INK}" stroke-width="5"/>`))
}
const keys = () => {
  const house = 'M220 560L500 270L780 560V960H220Z'
  return svg(W, H, ground('#E3EAD8', []) + `<path d="${house}" transform="translate(14 26)" fill="#2A0A22" opacity=".5" filter="url(#b)"/>` +
    clip(house, area(220, 260, 560, 700, flat('#FFF1DA', 0.02)) + `<path d="M180 600L500 270L820 600V480L500 170L180 480Z" fill="#C2185B"/>` + Array.from({ length: 11 }, (_, i) => `<circle cx="${245 + i * 51}" cy="${573 - (5 - Math.abs(i - 5)) * 53}" r="15" fill="#FFD65C"/>`).join('') +
      `<path d="M430 800V670A70 70 0 0 1 570 670V800Z" fill="#1D7A6B"/><circle cx="548" cy="736" r="9" fill="#FFD65C"/>` + [[290, 650], [640, 650]].map(([x, y]) => `<rect x="${x}" y="${y}" width="84" height="84" rx="8" fill="#5FA8DB" stroke="#1F4E8C" stroke-width="9"/><path d="M${x + 42} ${y}v84M${x} ${y + 42}h84" stroke="#1F4E8C" stroke-width="7"/>`).join('') + bloom(500, 505, 46, '#F6A800', '#C2185B', 8) + Array.from({ length: 9 }, (_, i) => dab(250 + i * 62, 810 - (i % 2) * 14, 12, 30, i % 2 ? 18 : -18, '#3E8A4F') + bloom(262 + i * 60, 778 + (i % 2) * 18, 20, ['#F0638E', '#F07C12', '#8E6CC9'][i % 3], '#FFD65C', 6)).join('') + `<rect x="200" y="838" width="600" height="140" fill="#B7793F"/>`) +
    [300, 433, 566, 700].map((x) => `<circle cx="${x}" cy="880" r="17" fill="#8A6A1E"/><path d="M${x} 885v40q0 26 24 22" fill="none" stroke="#D9AE3A" stroke-width="13" stroke-linecap="round"/>`).join('') +
    `<g transform="translate(436 950) rotate(8)" fill="none" stroke="#8C96A0" stroke-width="13"><circle cy="24" r="24"/><path d="M0 48V170M0 128h24M0 158h30"/></g>` + cord([[706, 950], [700, 980], [712, 1000], [704, 1020]], 14, '#C2185B', 11) + bloom(704, 1070, 52, '#F59BB8', '#F6A800', 8))
}
const box = () => {
  const top = 'M300 470H700L820 640H180Z'
  const face = 'M180 640H820V960H180Z'
  return svg(W, H, ground('#D8E3F3', [[510, 975, 360, 34]]) +
    clip(face, area(180, 640, 640, 320, flat('#1D6B4E', 0.02)) + sprig([[190, 900], [330, 780], [420, 900], [500, 800]], '#BFE0A8', 8, 25) + sprig([[810, 900], [670, 780], [580, 900], [500, 800]], '#BFE0A8', 8, 25) + bloom(300, 830, 60, '#F0638E', '#F6A800', 7) + bloom(700, 830, 60, '#F0638E', '#F6A800', 7) + bloom(400, 880, 40, '#FFF1DA', '#F6A800', 6) + bloom(600, 880, 40, '#FFF1DA', '#F6A800', 6) + `<rect x="180" y="640" width="640" height="86" fill="#C2185B"/>` + Array.from({ length: 17 }, (_, i) => dots(200 + i * 38, 684, [[0, 1, 9, i % 2 ? '#FFD65C' : '#FFF6E6']])).join('') + `<rect x="180" y="722" width="640" height="9" fill="#3A0A2A" opacity=".6"/><rect x="740" y="640" width="80" height="320" fill="#3A0A2A" opacity=".2"/>`) +
    clip(top, area(180, 470, 640, 170, flat('#D6245F', 0.02)) + `<g transform="translate(500 556) scale(1 .5)">${bloom(0, 0, 120, '#F6A800', '#FFF1DA', 10)}${bloom(0, 0, 66, '#FFF1DA', '#C2185B', 8, 12)}${[-200, 200].map((x) => bloom(x, 10, 74, '#F59BB8', '#F6A800', 8)).join('')}</g>`) +
    `<rect x="462" y="690" width="76" height="70" rx="10" fill="#C99A2E"/><circle cx="500" cy="722" r="11" fill="#5B3A0A"/><path d="M470 698h60" stroke="#fff" stroke-width="6" opacity=".5" stroke-linecap="round"/>`)
}
const cottonBag = () => {
  const bag = 'M210 420H790L820 1110Q500 1140 180 1110Z'
  return svg(W, H, ground('#CFE8E0', [[505, 1125, 330, 30]]) + [[350, 640], [372, 618]].map(([a, b], i) => `<path d="M${a} 430C${a - 10} 60 ${b + 40} 60 ${b + 12} 430" fill="none" stroke="${i ? '#EADFC8' : '#CDBE9F'}" stroke-width="34"/>`).join('') +
    clip(bag, area(180, 410, 640, 730, (x, y) => ({ c: mix('#F6ECD8', '#E3D5B8', x / 640), a: (Math.floor(x / 12) + Math.floor(y / 12)) % 2 ? 0 : 1.57, detail: 0.3 }), [[60, 26], [16, 5]]) +
      sprig([[500, 1090], [470, 960], [520, 860], [500, 760]], '#3E8A4F', 6, 38, 10) + sprig([[500, 1080], [400, 1000], [340, 940], [320, 850]], '#58A05A', 6, 32, 8) + sprig([[500, 1080], [600, 1000], [670, 930], [680, 840]], '#58A05A', 6, 32, 8) +
      bloom(500, 690, 150, '#FFC21A', '#5B2E12', 16) + bloom(500, 690, 112, '#F29A05', '#5B2E12', 13, 9) + dab(500, 690, 50, 50, 0, '#5B2E12') + dots(500, 690, [[18, 7, 6, '#C98A2B'], [38, 14, 5, '#C98A2B']]) + bloom(320, 830, 72, '#F0638E', '#F6A800', 9) + bloom(682, 820, 78, '#5FA8DB', '#FFF1DA', 9) + `<path d="M205 450H795" stroke="#CDBE9F" stroke-width="7" stroke-dasharray="16 9"/>`))
}
const magnets = () => {
  const tile = (x, y, c, art) => `<rect x="${x - 132}" y="${y - 118}" width="270" height="270" rx="40" fill="#2A0A22" opacity=".45" filter="url(#s)"/><rect x="${x - 135}" y="${y - 135}" width="270" height="270" rx="40" fill="${shade(c, -0.3)}"/><rect x="${x - 135}" y="${y - 140}" width="270" height="264" rx="40" fill="${c}"/>${art}<path d="M${x - 100} ${y - 116}h120" stroke="#fff" stroke-width="10" opacity=".45" stroke-linecap="round"/>`
  return svg(W, H, ground('#D7DDE4', []) +
    tile(300, 270, '#FFF1DA', bloom(300, 262, 100, '#F0638E', '#F6A800', 8)) + tile(690, 270, '#5FA8DB', lemon(700, 262, 72, -16)) +
    tile(300, 630, '#1D6B4E', bloom(300, 622, 104, '#FFFDF7', '#F6A800', 11)) + tile(690, 630, '#F9C3D3', berry(690, 632, 72)) +
    tile(300, 990, '#F6A800', `<path d="M210 1080V960L300 880L390 960V1080Z" fill="#C2185B"/><rect x="274" y="1010" width="52" height="70" rx="26" fill="#FFF1DA"/><circle cx="300" cy="958" r="17" fill="#FFF1DA"/>`) + tile(690, 990, '#2B2F77', `<path d="M716 902A86 86 0 1 0 756 1040A70 70 0 1 1 716 902Z" fill="#FFF3C4"/>` + dots(748, 940, [[0, 1, 9, '#FFE9A3'], [44, 3, 6, '#FFE9A3']])))
}

export const decor = {
  garden: () => garden('#1F3A6B', ['#F0638E', '#FFF1DA', '#F6A800'], '#7CB66A', '#FBE3EA'),
  gardenwhite: () => garden('#FFF9EC', ['#C2185B', '#5FA8DB', '#F07C12'], '#3E8A4F', '#CFE4DA'),
  gardenyellow: () => garden('#F6B21A', ['#C2185B', '#FFF6E6', '#D9480F'], '#1D6B4E', '#D8E6F7'),
  lights,
  warli: () => warli('#8C3B1E', '#F3E2C3'),
  warliblack: () => warli('#2A2326', '#F4D9CF'),
  trio, lantern,
  vase: () => vase('#1F55A8', '#FBE3C6'),
  vasegreen: () => vase('#12806F', '#F9DCE4'),
  planter: () => planter('#C95A2A', ['#FFF6E6', '#12B5A6', '#FFD65C'], '#DDECE6'),
  planterblue: () => planter('#1F4E8C', ['#FFF6E6', '#F59BB8', '#5FC3D6'], '#FBE9CF'),
  faces,
  diyas: () => diyas(['#C2185B', '#1D7A6B', '#2F6FD0', '#D9480F'], '#3B0F3A'),
  diyasgold: () => diyas(['#D9480F', '#C2185B', '#B0277A', '#E07B12'], '#2A1030'),
  bells,
  mug: () => mug('#FFFDF7', lemonMug, '#BFE0E8'),
  mugdaisy: () => mug('#F59BB8', daisyMug, '#DDEBD5'),
  mugberry: () => mug('#FFF3E3', berryMug, '#F9D3DC'),
  kettle: () => kettle('#0F7F80', '#FBE3B8'),
  kettlered: () => kettle('#B8213F', '#D5ECE6'),
  tray, coasters,
  plate: () => plate('#143C7A', ['#FFF6E6', '#F6A800', '#5FC3D6'], '#F4E4CC'),
  platered: () => plate('#A5173F', ['#FFF1DA', '#FFD65C', '#F59BB8'], '#D9E8E2'),
  mirror, clock, stones, keys, box, cottonbag: cottonBag, magnets,
}
