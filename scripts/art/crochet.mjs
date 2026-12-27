// The crochet pictures. Each entry returns one SVG.
import { H, INK, W, ball, clip, cord, daisy, eyes, f, fabric, granny, ground, jit, shade, svg, tulip } from './draw.mjs'

const front = (t) => (t > Math.PI ? t - 2 * Math.PI : t)
const cheeks = (y, gap, r = 30, x = 500) => [-1, 1].map((s) => `<ellipse cx="${x + s * gap}" cy="${y}" rx="${r}" ry="${r * 0.58}" fill="#EE5F8E" opacity=".45"/>`).join('')
const smile = (x, y, w = 24) => `<path d="M${x - w} ${y}q${w} ${w * 0.95} ${w * 2} 0" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>`
const keyring = (y = 190) => `<circle cx="500" cy="${y}" r="72" fill="none" stroke="#B98A2E" stroke-width="16"/><circle cx="500" cy="${y - 3}" r="72" fill="none" stroke="#F3D27A" stroke-width="7"/>`
/** Kraft paper wrapped around a bunch. */
const wrap = (paper) =>
  `<path d="M250 690L500 1170L750 690Q500 800 250 690Z" fill="${paper}"/><path d="M250 690L500 1170L430 740Z" fill="${shade(paper, 0.25)}"/><path d="M750 690L500 1170L610 735Z" fill="${shade(paper, -0.18)}"/>`

const elephant = (skin, inner, back) => {
  const ear = (v, t) => (Math.abs(front(t)) < 0.95 && v > 0.2 && v < 0.82 ? inner : skin)
  return svg(W, H,
    ground(back, [[500, 1135, 290, 34]]) +
    ball({ x: 262, y: 520, rx: 150, ry: 178, rot: -8, color: ear, tilt: 0.1 }) + ball({ x: 738, y: 520, rx: 150, ry: 178, rot: 8, color: ear, tilt: 0.1 }) +
    ball({ x: 500, y: 890, rx: 220, ry: 220, color: skin }) +
    ball({ x: 372, y: 1070, rx: 88, ry: 76, color: skin, tilt: 0.1 }) + ball({ x: 628, y: 1070, rx: 88, ry: 76, color: skin, tilt: 0.1 }) +
    ball({ x: 500, y: 540, rx: 214, ry: 200, color: skin }) +
    cord([[500, 600], [496, 730], [486, 850], [598, 838]], 82, skin, 17) +
    eyes([402, 535, 18], [598, 535, 18]) + cheeks(610, 150))
}
const octopus = (skin, back) =>
  svg(W, H,
    ground(back, [[500, 1090, 330, 36]]) +
    [[-250, 1000], [250, 1000], [-150, 1070], [150, 1070], [-50, 1095], [60, 1095]].map(([dx, y], i) =>
      cord([[500 + dx * 0.5, 700], [500 + dx * 0.9, 880], [500 + dx * 0.8, y + 20], [500 + dx * 1.45, y - 30]], 78, shade(skin, i % 2 ? -0.05 : -0.14), 17)).join('') +
    ball({ x: 500, y: 520, rx: 262, ry: 262, color: skin }) +
    eyes([415, 590, 22], [585, 590, 22]) + smile(500, 640) + cheeks(655, 150, 34))
const bear = (fur, scarf, back) =>
  svg(W, H,
    ground(back, [[500, 1130, 270, 34]]) +
    [345, 655].map((x) => ball({ x, y: 330, rx: 80, ry: 78, color: (v, t) => (Math.abs(front(t)) < 0.8 && v > 0.25 && v < 0.8 ? shade(fur, 0.4) : fur), tilt: 0.05 })).join('') +
    ball({ x: 500, y: 890, rx: 208, ry: 220, color: (v, t) => (Math.abs(front(t)) < 0.75 && v > 0.25 && v < 0.8 ? shade(fur, 0.4) : fur) }) +
    ball({ x: 312, y: 860, rx: 62, ry: 125, rot: 26, color: fur }) + ball({ x: 688, y: 860, rx: 62, ry: 125, rot: -26, color: fur }) +
    ball({ x: 385, y: 1080, rx: 90, ry: 74, color: fur, tilt: 0.1 }) + ball({ x: 615, y: 1080, rx: 90, ry: 74, color: fur, tilt: 0.1 }) +
    ball({ x: 500, y: 510, rx: 224, ry: 200, color: fur }) +
    ball({ x: 500, y: 585, rx: 88, ry: 66, color: shade(fur, 0.45), tilt: 0.1 }) + ball({ x: 500, y: 558, rx: 28, ry: 20, st: 11, color: INK }) +
    eyes([405, 505, 18], [595, 505, 18]) + smile(500, 602, 20) +
    cord([[330, 700], [420, 752], [580, 752], [670, 700]], 62, scarf) + cord([[600, 740], [625, 800], [610, 860], [630, 920]], 58, scarf))
const turtle = () =>
  svg(W, H,
    ground('#F6E3B4', [[520, 960, 350, 34]]) +
    [[330, 900], [470, 930], [640, 930], [760, 895]].map(([x, y]) => ball({ x, y, rx: 66, ry: 58, color: '#8CC27A', tilt: 0.1 })).join('') +
    ball({ x: 835, y: 830, rx: 50, ry: 26, rot: 18, color: '#8CC27A' }) +
    ball({ x: 215, y: 700, rx: 118, ry: 112, color: '#8CC27A' }) +
    ball({ x: 550, y: 720, rx: 300, ry: 228, tilt: 0.55, color: (v, t) => {
      const [row, col] = [v * 6.2, (t / (2 * Math.PI)) * (v < 0.3 ? 6 : 11) + (Math.floor(v * 6.2) % 2) / 2]
      if (v > 0.6) return '#F6A800'
      return row % 1 < 0.2 || col % 1 < 0.16 ? '#FFF1DA' : ['#1D7A6B', '#E0527F', '#2E9C86'][(Math.floor(row) + Math.floor(col)) % 3]
    } }) +
    eyes([165, 690, 16], [245, 690, 16]) + smile(204, 732, 16) + cheeks(738, 62, 19, 204))
const penguin = () =>
  svg(W, H,
    ground('#D8E6F7', [[500, 1085, 240, 32]]) +
    ball({ x: 420, y: 1065, rx: 78, ry: 40, color: '#F08312', tilt: 0.1 }) + ball({ x: 580, y: 1065, rx: 78, ry: 40, color: '#F08312', tilt: 0.1 }) +
    ball({ x: 268, y: 770, rx: 52, ry: 170, rot: 16, color: '#27324F' }) + ball({ x: 732, y: 770, rx: 52, ry: 170, rot: -16, color: '#27324F' }) +
    ball({ x: 500, y: 790, rx: 236, ry: 268, tilt: 0.1, color: (v, t) => (Math.abs(front(t)) < 0.85 && v > 0.2 ? '#FFF6E6' : '#2F3C60') }) +
    ball({ x: 500, y: 440, rx: 200, ry: 182, tilt: 0.1, color: (v, t) => (Math.min(Math.hypot((front(t) - 0.42) / 0.55, (v - 0.55) / 0.26), Math.hypot((front(t) + 0.42) / 0.55, (v - 0.55) / 0.26)) < 1 ? '#FFF6E6' : '#2F3C60') }) +
    eyes([428, 440, 17], [572, 440, 17]) + ball({ x: 500, y: 492, rx: 42, ry: 26, st: 12, color: '#F08312', tilt: 0.1 }) + cheeks(505, 112, 24) +
    cord([[330, 590], [420, 640], [580, 640], [670, 590]], 60, '#D6245F') + cord([[395, 630], [375, 700], [400, 760], [380, 820]], 54, '#D6245F'))
const whale = () =>
  svg(W, H,
    ground('#FBD9CF', [[455, 985, 310, 32]]) + '<g transform="translate(20 85) scale(.9)">' +
    cord([[430, 470], [430, 390], [400, 330], [340, 340]], 26, '#BFE0F2', 13) + cord([[440, 470], [440, 390], [480, 320], [540, 345]], 26, '#BFE0F2', 13) +
    ball({ x: 812, y: 540, rx: 62, ry: 125, rot: -38, color: '#2F7FB8', point: 0.5 }) + ball({ x: 910, y: 610, rx: 58, ry: 115, rot: 58, color: '#2F7FB8', point: 0.5 }) +
    cord([[640, 800], [740, 800], [810, 740], [835, 640]], 120, '#2F7FB8', 18) +
    ball({ x: 445, y: 730, rx: 335, ry: 262, tilt: 0.12, color: (v) => (v > 0.66 ? (Math.floor(v * 40) % 3 ? '#FFF6E6' : '#CFE0EA') : '#3D93CC') }) +
    ball({ x: 560, y: 905, rx: 62, ry: 110, rot: -52, color: '#2F7FB8' }) +
    eyes([250, 720, 20], [470, 720, 20]) + smile(360, 762, 26) + cheeks(778, 160, 30, 360) + '</g>')
const cactus = () =>
  svg(W, H,
    ground('#F9D5C2', [[500, 1105, 230, 30]]) +
    ball({ x: 292, y: 560, rx: 62, ry: 120, rot: -14, color: '#4C9A5C' }) + ball({ x: 712, y: 500, rx: 58, ry: 108, rot: 16, color: '#4C9A5C' }) +
    ball({ x: 500, y: 570, rx: 176, ry: 300, tilt: 0.1, color: (v, t) => (Math.abs(((front(t) / 0.42 + 100.5) % 1) - 0.5) < 0.14 ? '#BFE0A8' : '#3E8A4F') }) +
    fabric(330, 850, 340, 240, (u, v) => (v < 0.2 ? '#FFF1DA' : Math.abs(((u * 6) % 1) - 0.5) * 0.5 + 0.5 < v ? '#E8803A' : '#C95A2A'), 18) +
    daisy(500, 285, 0.95, '#F564A3', '#F6A800', 8, 10) + eyes([448, 560, 15], [552, 560, 15]) + smile(500, 598, 18) + cheeks(606, 98, 22))
const sunflower = () => {
  const petals = (n, r, rx, ry, c, off) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 360 + off
    const t = (a * Math.PI) / 180
    return ball({ x: 500 + Math.sin(t) * r, y: 430 - Math.cos(t) * r, rx, ry, rot: a, st: 15, color: c, point: 0.55, tilt: 0.1 })
  }).join('')
  return svg(W, H,
    ground('#BFE0F2', []) + cord([[500, 560], [520, 780], [480, 980], [505, 1260]], 44, '#3E8A4F') +
    ball({ x: 350, y: 930, rx: 62, ry: 170, rot: -58, color: '#2F7A47', point: 0.6 }) + ball({ x: 655, y: 1010, rx: 62, ry: 170, rot: 56, color: '#3E8A4F', point: 0.6 }) +
    petals(14, 238, 52, 118, '#F29A05', 12) + petals(14, 210, 50, 112, '#FFC21A', 0) +
    ball({ x: 500, y: 430, rx: 158, tilt: 0.95, color: (v) => (Math.floor(v * 22) % 2 ? '#5B2E12' : '#7A4420') }))
}
const lavender = () => {
  const stems = [-190, -120, -62, 0, 60, 124, 192]
  return svg(W, H,
    ground('#F3E7C9', [[500, 1165, 200, 26]]) +
    stems.map((dx, i) => {
      const top = 300 + Math.abs(dx) * 0.75 + (i % 2) * 40
      let bunch = cord([[500 + dx * 1.5, top], [500 + dx * 1.2, top + 260], [500 + dx * 0.2, 800], [500 - dx * 0.45, 1150]], 20, '#5B9A5F', 13)
      for (let k = 0; k < 9; k++) for (const s of k ? [-1, 1] : [0]) {
        const y = top - 70 + k * 34
        bunch += ball({ x: 500 + dx * (1.5 - k * 0.022) + s * (14 + k * 1.2), y, rx: 21, ry: 25, st: 11, color: ['#8E6CC9', '#A98BE0', '#7452B3'][(k + i + (s > 0 ? 1 : 0)) % 3] })
      }
      return bunch
    }).join('') +
    cord([[425, 880], [465, 905], [535, 905], [575, 880]], 50, '#F59BB8') + cord([[455, 900], [420, 960], [440, 1010], [405, 1060]], 28, '#F59BB8') + cord([[545, 900], [585, 960], [560, 1010], [600, 1055]], 28, '#F59BB8'))
}
const rose = (x, y, s, c) =>
  [0, 72, 144, 216, 288].map((a) => ball({ x: x + Math.sin((a * Math.PI) / 180) * 48 * s, y: y - Math.cos((a * Math.PI) / 180) * 44 * s, rx: 62 * s, ry: 56 * s, rot: a, st: 15, color: shade(c, -0.12) })).join('') +
  ball({ x, y, rx: 70 * s, tilt: 0.9, st: 14, color: (v, t) => ((v * 5.5 + t / (2 * Math.PI)) % 1 < 0.3 ? shade(c, -0.42) : c) })
const roses = (colors, paper, back) => {
  const at = [[500, 300], [335, 360], [665, 360], [420, 455], [585, 455], [290, 520], [715, 520], [500, 590], [372, 640], [632, 640]]
  return svg(W, H,
    ground(back, [[500, 1170, 170, 24]]) +
    [[215, 640, -50], [785, 640, 50], [230, 400, -34], [770, 400, 34], [500, 190, 0]].map(([x, y, rot]) => ball({ x, y, rx: 44, ry: 105, rot, color: '#2F7A47', point: 0.6 })).join('') +
    at.map(([x, y], i) => rose(x, y, 1.02, colors[i % colors.length])).join('') + wrap(paper) +
    cord([[385, 905], [450, 940], [550, 940], [615, 905]], 46, colors[0]) + ball({ x: 440, y: 985, rx: 24, ry: 62, rot: 24, color: colors[0] }) + ball({ x: 555, y: 990, rx: 24, ry: 66, rot: -20, color: colors[0] }))
}
const strawberry = () =>
  svg(W, H,
    ground('#CFEBDD', [[500, 1080, 180, 26]]) + keyring() + cord([[500, 260], [508, 320], [494, 370], [500, 440]], 18, '#3E8A4F', 13) +
    ball({ x: 500, y: 760, rx: 232, ry: 290, rot: 180, tilt: -0.1, point: 0.5, color: (v, t) => (Math.floor(v * 22) % 4 === 1 && Math.abs(((t * 2.3 + (Math.floor(v * 5.5) % 2) * 0.5) % 1) - 0.5) < 0.13 ? '#FFE08A' : '#DB2B45') }) +
    [-70, -36, 0, 36, 70].map((a) => ball({ x: 500 + Math.sin((a * Math.PI) / 180) * 105, y: 520 + (1 - Math.cos((a * Math.PI) / 180)) * 60, rx: 36, ry: 88, rot: a + 180 - a * 0.2, color: '#3E8A4F', point: 0.5 })).join('') +
    eyes([435, 740, 16], [565, 740, 16]) + smile(500, 778, 20) + cheeks(786, 108, 24))
const avocado = () =>
  svg(W, H,
    ground('#FBE3EA', [[300, 1000, 190, 28], [705, 1000, 190, 28]]) +
    [[300, -8, 1], [705, 9, 0]].map(([x, rot, pit]) =>
      ball({ x, y: 690, rx: 188, ry: 290, rot, point: 0.42, color: '#3B6B35', tilt: 0.1 }) + ball({ x, y: 705, rx: 158, ry: 252, rot, point: 0.42, color: (v) => (v > 0.25 && v < 0.86 ? '#E3EBA0' : '#B9D46C'), tilt: 0.1 }) +
      ball({ x: x + (pit ? 6 : -6), y: 790, rx: 92, ry: 98, color: pit ? '#8A4B22' : '#CBD98A', tilt: 0.1 }) +
      eyes([x - 34, 640, 11], [x + 34, 640, 11]) + smile(x, 660, 12) + cheeks(668, 62, 16, x)).join('') +
    `<path d="M470 420c-22-34 -66-8 -44 28c12 20 32 32 44 40c12-8 32-20 44-40c22-36 -22-62 -44-28z" transform="translate(32 -40)" fill="#D6245F"/>`)
const beanie = (a, b, back) => {
  let pom = ''
  for (let i = 0; i < 520; i++) {
    const [t, r] = [i * 2.4, 96 * Math.sqrt(i / 520)]
    pom += `<path d="M${f(500 + Math.cos(t) * r * 0.55)} ${f(262 + Math.sin(t) * r * 0.55)}L${f(500 + Math.cos(t) * (r + 22) + jit(8))} ${f(262 + Math.sin(t) * (r + 22) + jit(8))}" stroke="${shade(b, -Math.sin(t) * 0.22 - Math.cos(t) * 0.16 + jit(0.1))}" stroke-width="8" stroke-linecap="round"/>`
  }
  return svg(W, H,
    ground(back, [[500, 980, 330, 36]]) + pom +
    clip('M0 0H1000V830H0Z', ball({ x: 500, y: 800, rx: 300, ry: 470, tilt: 0, st: 19, color: (v) => ([3, 4, 8, 9].includes(Math.floor(v * 24) % 12) ? b : a) })) +
    fabric(182, 800, 636, 160, (u) => (Math.floor(u * 32) % 2 ? shade(a, -0.16) : a), 20))
}
const booties = (c, trim, back) => {
  const one = (x, y, s) =>
    `<g transform="translate(${x} ${y}) scale(${s} 1)">` +
    ball({ x: 0, y: -120, rx: 92, ry: 110, color: c }) + ball({ x: 62, y: 0, rx: 168, ry: 92, color: c, tilt: 0.3 }) +
    cord([[-96, 62], [0, 108], [130, 108], [222, 50]], 30, trim) + cord([[-86, -196], [-30, -176], [30, -176], [86, -196]], 46, trim) +
    cord([[-84, -104], [-20, -70], [50, -74], [98, -96]], 24, trim, 12) + daisy(74, -96, 0.42, trim, '#F6A800', 6) + '</g>'
  return svg(W, H, ground(back, [[350, 748, 250, 32], [734, 976, 250, 32]]) + '<g transform="translate(500 640) scale(1.2) translate(-465 -734)">' + one(330, 700, -1) + one(600, 890, 1) + '</g>')
}
const blanket = () => {
  const yarn = ['#F6A800', '#C2185B', '#3D93D6', '#1D6B4E', '#F0527F', '#8E6CC9', '#F08312', '#2E9C86']
  let sq = ''
  for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) {
    const k = r * 5 + c * 3
    sq += granny(60 + c * 178, 50 + r * 178, 175, [yarn[k % 8], '#FFF1DA', yarn[(k + 3) % 8], '#FFF1DA'])
  }
  return svg(W, H, `<rect width="${W}" height="${H}" fill="#FFF1DA"/><g transform="rotate(-5 500 625)">${sq}</g>` +
    `<path d="M-20 900Q420 700 1020 960L1020 1000Q420 740 -20 940Z" fill="#3A0A2A" opacity=".2" filter="url(#s)"/><path d="M-20 340Q520 480 1020 250L1020 280Q520 520 -20 380Z" fill="#fff" opacity=".25" filter="url(#s)"/>`)
}
const cushion = (colors, back) =>
  svg(W, H,
    ground(back, [[505, 985, 400, 46]]) +
    `<path d="M150 285Q500 235 850 285Q905 625 850 975Q500 1025 150 975Q95 625 150 285Z" fill="${shade(colors.at(-1), -0.2)}"/>` +
    clip('M150 285Q500 235 850 285Q905 625 850 975Q500 1025 150 975Q95 625 150 285Z', granny(500, 630, 760, colors) + `<radialGradient id="puff"><stop offset=".35" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#3A0A2A" stop-opacity=".5"/></radialGradient><rect x="90" y="220" width="820" height="820" fill="url(#puff)"/>`) +
    [[150, 285], [850, 285], [150, 975], [850, 975]].map(([x, y]) => ball({ x, y, rx: 40, color: colors[0] })).join(''))
const toran = () => {
  const flower = (x, y, r, c) => ball({ x, y, rx: r, ry: r * 0.92, st: 19, tilt: 0.3, color: (v) => (Math.floor(v * 9) % 2 ? shade(c, -0.14) : shade(c, 0.08)) })
  return svg(W, H,
    `<rect width="${W}" height="${H}" fill="#1E6F7A"/><rect x="60" y="0" width="880" height="${H}" fill="#175A64"/>${[90, 520].map((x) => `<rect x="${x}" y="330" width="390" height="980" rx="8" fill="none" stroke="#0F444C" stroke-width="16"/>`).join('')}<rect width="${W}" height="150" fill="#E9C98F"/>` +
    [110, 240, 370, 500, 630, 760, 890].map((x, i) => {
      const n = [6, 5, 4, 3, 4, 5, 6][i]
      let s = cord([[x, 170], [x, 300], [x, 400], [x, 210 + n * 112]], 14, '#3E8A4F', 11)
      for (let k = 0; k < n; k++) s += flower(x, 250 + k * 112, 52, (k + i) % 2 ? '#FFC21A' : '#F07C12')
      return s + ball({ x: x - 20, y: 262 + n * 112, rx: 22, ry: 60, rot: 196, color: '#3E8A4F', point: 0.6 }) + ball({ x: x + 20, y: 262 + n * 112, rx: 22, ry: 60, rot: 164, color: '#2F7A47', point: 0.6 })
    }).join('') +
    Array.from({ length: 10 }, (_, i) => flower(50 + i * 100, 158, 56, i % 2 ? '#F07C12' : '#FFC21A')).join(''))
}
const earrings = (petal, eye, back) =>
  svg(W, H,
    ground(back, []) + `<rect x="190" y="150" width="620" height="920" rx="26" fill="#3A0A2A" opacity=".35" filter="url(#b)"/><rect x="180" y="130" width="620" height="920" rx="26" fill="#FFFDF7"/>` +
    [345, 635].map((x) => `<circle cx="${x}" cy="262" r="8" fill="#C9BDAF"/><path d="M${x} 262q-44 -62 14 -70q44 0 26 62q-22 70 -40 118" fill="none" stroke="#C99A2E" stroke-width="9" stroke-linecap="round"/><circle cx="${x}" cy="384" r="15" fill="none" stroke="#C99A2E" stroke-width="7"/>` +
      ball({ x, y: 436, rx: 34, st: 12, color: shade(eye, 0.1) }) + daisy(x, 590, 1.16, petal, eye, 8, x > 500 ? 12 : -8) + ball({ x, y: 772, rx: 26, ry: 60, rot: 180, st: 12, color: '#3E8A4F', point: 0.6 })).join('') +
    `<path d="M430 960h140" stroke="#C2185B" stroke-width="10" stroke-linecap="round"/>`)
const sling = (a, b, back) =>
  svg(W, H,
    ground(back, [[505, 1130, 230, 30]]) + cord([[330, 470], [150, -160], [850, -160], [670, 470]], 26, b, 13) +
    fabric(300, 450, 400, 670, (u, v) => {
      const [x, y] = [(u - 0.5) * 2.6, (0.42 - v) * 3.6]
      if ((x * x + y * y - 0.42) ** 3 - x * x * y ** 3 * 0.9 < 0) return b
      return v < 0.06 || v > 0.94 || (v > 0.78 && v < 0.82) || (v > 0.86 && v < 0.9) ? b : a
    }, 18) + ball({ x: 330, y: 465, rx: 24, color: '#F6A800', st: 11 }) + ball({ x: 670, y: 465, rx: 24, color: '#F6A800', st: 11 }))
const scarf = () => {
  const yarn = ['#C2185B', '#F59BB8', '#FFF1DA', '#F6A800', '#1D6B4E']
  const strip = (x, y, h, off) => fabric(x, y, 230, h, (u, v) => yarn[Math.floor((v * h) / 74 + off) % 5], 19) +
    Array.from({ length: 11 }, (_, i) => cord([[x + 14 + i * 20, y + h - 6], [x + 12 + i * 20 + jit(6), y + h + 40], [x + 14 + i * 20 + jit(10), y + h + 70], [x + 14 + i * 20 + jit(14), y + h + 104]], 11, yarn[i % 5], 10)).join('')
  return svg(W, H, ground('#CFE4F2', [[410, 1160, 170, 24], [660, 1060, 160, 24]]) + `<g transform="rotate(4 600 500)">${strip(540, 170, 760, 2)}</g><g transform="rotate(-3 400 500)">${strip(270, 170, 860, 0)}</g>` + `<rect x="190" y="118" width="640" height="26" rx="13" fill="#B7793F"/><rect x="190" y="118" width="640" height="9" rx="4" fill="#E0AE76"/>` + fabric(262, 110, 520, 96, (u) => yarn[Math.floor(u * 7) % 5], 19))
}
const bookmark = () =>
  svg(W, H,
    ground('#F7D9A8', []) + `<g transform="rotate(8 500 625)"><rect x="170" y="230" width="640" height="840" rx="14" fill="#3A0A2A" opacity=".4" filter="url(#b)"/><rect x="160" y="210" width="640" height="840" rx="12" fill="#FFFDF7"/><path d="M480 210v840" stroke="#E4DACB" stroke-width="10"/>${Array.from({ length: 17 }, (_, i) => `<path d="M205 ${290 + i * 42}h${230 - (i % 4) * 18}M525 ${290 + i * 42}h${232 - (i % 3) * 24}" stroke="#CFC4B4" stroke-width="7" stroke-linecap="round"/>`).join('')}</g>` +
    `<g transform="rotate(-9 500 600)">${fabric(432, 330, 136, 640, (u, v) => (Math.abs(u - 0.5) > 0.38 ? '#FFF1DA' : Math.abs(((v * 9) % 1) - 0.5) + Math.abs(u - 0.5) < 0.36 ? '#F6A800' : '#2E9C86'), 16)}${Array.from({ length: 7 }, (_, i) => cord([[470 + i * 10, 965], [462 + i * 13, 1010], [456 + i * 15, 1060], [450 + i * 17 + jit(6), 1120]], 11, '#C2185B', 10)).join('')}</g>` + daisy(454, 300, 1.25, '#F59BB8', '#F6A800', 9, 4))
const scrunchies = () =>
  svg(W, H,
    ground('#D9F0E4', []) + [[340, 360, 1, ['#C2185B', '#F0527F']], [660, 610, 0.95, ['#F6A800', '#FFD65C']], [350, 890, 1.02, ['#8E6CC9', '#BBA0EA']]].map(([x, y, s, c]) =>
      `<ellipse cx="${x + 12}" cy="${y + 30}" rx="${205 * s}" ry="${190 * s}" fill="none" stroke="#1D4A3A" stroke-width="80" opacity=".4" filter="url(#b)"/>` +
      Array.from({ length: 19 }, (_, i) => {
        const t = (i / 19) * 2 * Math.PI
        return ball({ x: x + Math.cos(t) * 146 * s, y: y + Math.sin(t) * 138 * s, rx: 34, ry: 64, rot: (t * 180) / Math.PI + 90 + (i % 2 ? 14 : -14), st: 14, color: c[i % 2] })
      }).join('')).join(''))
const doll = (skin, hair, dress, trim, back) =>
  svg(W, H,
    ground(back, [[500, 1165, 210, 28]]) +
    [430, 570].map((x) => cord([[x, 960], [x, 1020], [x, 1070], [x, 1110]], 62, skin) + ball({ x, y: 1125, rx: 54, ry: 38, color: trim, tilt: 0.1 })).join('') +
    ball({ x: 500, y: 430, rx: 232, ry: 226, color: hair, tilt: 0.5 }) +
    [-1, 1].map((s) => ball({ x: 500 + s * 236, y: 560, rx: 58, ry: 150, rot: s * -10, color: hair }) + ball({ x: 500 + s * 214, y: 440, rx: 34, ry: 26, st: 12, color: trim })).join('') +
    ball({ x: 338, y: 800, rx: 40, ry: 118, rot: 30, color: skin }) + ball({ x: 662, y: 800, rx: 40, ry: 118, rot: -30, color: skin }) +
    ball({ x: 500, y: 850, rx: 208, ry: 210, point: 0.55, tilt: 0.1, color: (v) => (v > 0.7 && v < 0.77 ? trim : dress) }) +
    ball({ x: 500, y: 470, rx: 200, ry: 186, color: (v, t) => (v < 0.27 + Math.abs(front(t)) * 0.1 ? hair : skin), tilt: 0.1 }) +
    eyes([428, 490, 17], [572, 490, 17]) + smile(500, 540, 22) + cheeks(546, 122, 28) + daisy(610, 318, 0.55, '#FFF6E6', '#F6A800', 7))

const bunch = (colors, ribbon, back) => {
  const stems = [[500, 470, -4], [330, 520, -16], [670, 520, 15], [415, 350, -8], [595, 345, 9]].map((s, i) => [...s, colors[i]])
  const tie = [500, 960]
  return svg(W, H,
    ground(back, [[520, 1175, 250, 30]]) +
    stems.map(([x, y]) => cord([[x, y + 70], [x, y + 260], [tie[0] + (x - 500) * 0.25, 800], [tie[0] + (x - 500) * 0.12, tie[1] + 190]], 24, '#3E8A4F')).join('') +
    ball({ x: 325, y: 830, rx: 48, ry: 200, rot: -24, color: '#2F7A47', point: 0.6 }) +
    ball({ x: 680, y: 830, rx: 48, ry: 200, rot: 24, color: '#2F7A47', point: 0.6 }) +
    [3, 4, 1, 2, 0].map((i) => tulip(stems[i][0], stems[i][1], 1.18, stems[i][3], stems[i][2])).join('') +
    cord([[430, 985], [465, 1010], [535, 1010], [570, 985]], 52, ribbon) +
    ball({ x: 432, y: 1052, rx: 26, ry: 70, rot: 22, color: ribbon }) + ball({ x: 545, y: 1058, rx: 26, ry: 74, rot: -18, color: ribbon }))
}

export const crochet = {
  tulips: () => bunch(['#F0527F', '#F6A800', '#FBE3E8', '#FFF1DA', '#D6245F'], '#F6A800', '#CFE4F2'),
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
  tulipspink: () => bunch(['#F0527F', '#F59BB8', '#D6245F', '#FBC4D4', '#E0307F'], '#C2185B', '#FFF1DA'),
  tulipsyellow: () => bunch(['#FFC21A', '#F6A800', '#FFE08A', '#F6A800', '#FFD65C'], '#1D6B4E', '#F9CFDC'),
  elephant: () => elephant('#9DB4C8', '#F7B5C6', '#FBE3B8'),
  octopus: () => octopus('#F58FB0', '#D8F0EA'),
  octopusblue: () => octopus('#5FA8DB', '#FFE9BF'),
  octopuslilac: () => octopus('#A98BE0', '#E5F3D6'),
  bear: () => bear('#B87843', '#C2185B', '#DCEBDD'),
  bearcream: () => bear('#EAD3B0', '#1D7A6B', '#F9CFDC'),
  turtle, penguin, whale, cactus, sunflower, lavender,
  roses: () => roses(['#C2183C', '#E0385A'], '#D9B07C', '#FBE3EA'),
  rosespastel: () => roses(['#F59BB8', '#FFF1DA', '#FBC98E'], '#F4E6D2', '#CFE4F2'),
  strawberry, avocado,
  beanie: () => beanie('#C2185B', '#FFF1DA', '#CFE4F2'),
  beaniegreen: () => beanie('#1D6B4E', '#F6A800', '#F9E2C4'),
  beanieblue: () => beanie('#2F5FA8', '#BFE0F2', '#FBDDE6'),
  booties: () => booties('#FBD0DC', '#FFFDF7', '#CBE6D2'),
  bootiesblue: () => booties('#A9D3EE', '#FFFDF7', '#FFE7B5'),
  blanket,
  cushion: () => cushion(['#F6A800', '#FFF1DA', '#C2185B', '#F59BB8', '#FFF1DA', '#1D6B4E'], '#F9CFDC'),
  cushionblue: () => cushion(['#FFF1DA', '#3D93D6', '#FFF1DA', '#F6A800', '#BFE0F2', '#1F4E8C'], '#FBE3B8'),
  toran,
  earrings: () => earrings('#FFF6E6', '#F6A800', '#F59BB8'),
  earringsblue: () => earrings('#5FA8DB', '#FFF1DA', '#FFD98A'),
  sling: () => sling('#F59BB8', '#C2185B', '#DDF0E6'),
  slinggreen: () => sling('#BFD9A8', '#1D6B4E', '#FBE3EA'),
  scarf, bookmark, scrunchies,
  doll: () => doll('#D9A074', '#2B1A14', '#F6A800', '#C2185B', '#D5ECF5'),
  dollred: () => doll('#F2CBA6', '#A8432A', '#2E9C86', '#FFF1DA', '#FBDDE6'),
}