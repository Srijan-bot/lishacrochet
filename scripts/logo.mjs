// Builds every logo file from one drawing. All output is pure vector paths, no fonts needed.
// Run: npm run logo            (uses the tagline below)
//      npm run logo -- "Crochet and painting"
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import opentype from 'opentype.js'
import wawoff2 from 'wawoff2'
import { Resvg } from '@resvg/resvg-js'

const TAGLINE = process.argv[2] ?? 'Crocher and painting'
const NAME = `Lisha ${TAGLINE}`
const C = { pink: '#C2185B', marigold: '#F6A800', leaf: '#0F4C3A', white: '#FFFFFF' }

const loadFont = async (path) => {
  const ttf = await wawoff2.decompress(await readFile(path))
  return opentype.parse(Uint8Array.from(ttf).buffer)
}
const display = await loadFont('public/fonts/shrikhand.woff2')
const text = await loadFont('public/fonts/anek-latin.woff2')
const n = (v) => Math.round(v * 10) / 10

// The upright of the L: a crochet hook with its barb and thumb rest, leaning with the lettering.
const FLOOR = 366
const lean = (d) =>
  d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${n(+x + (FLOOR - y) * 0.16)} ${y}`)
const HOOK = lean(
  'M146 112C146 66 160 40 181 40C204 40 220 66 222 98C223 116 217 131 208 132C198 133 197 116 188 114' +
    'C178 112 174 123 175 136C177 158 200 172 200 206L200 380L146 380Z' +
    'M173 226C181 226 184 232 184 240L184 296C184 304 181 310 173 310C165 310 162 304 162 296L162 240C162 232 165 226 173 226Z',
)

// The foot of the L: a loaded brushstroke that breaks into bristles. `end` sets how far it runs.
const brush = (end) => {
  const top = 346
  const tips = [-26, 14, -10, 34, 2, 22, -34]
  const h = 9.6
  let d = `M118 372C112 352 128 342 152 345C${n(end * 0.45)} 336 ${n(end * 0.7)} 334 ${n(end - 96)} ${top - 6}`
  tips.forEach((t, i) => {
    const y = top - 4 + i * h
    d += `C${n(end - 50)} ${n(y - 1)} ${n(end + t - 24)} ${n(y)} ${n(end + t)} ${n(y + h * 0.45)}`
    if (i < tips.length - 1) d += `C${n(end + t - 26)} ${n(y + h * 0.8)} ${n(end - 58)} ${n(y + h * 0.7)} ${n(end - 74 - (i % 3) * 16)} ${n(y + h)}`
  })
  const slit = (x, y, w) => `M${n(x)} ${y}C${n(x + w * 0.3)} ${y - 4} ${n(x + w * 0.7)} ${y - 4} ${n(x + w)} ${y}C${n(x + w * 0.7)} ${y + 3} ${n(x + w * 0.3)} ${y + 3} ${n(x)} ${y}Z`
  return (
    d +
    `C${n(end - 90)} 414 ${n(end * 0.7)} 409 ${n(end * 0.5)} 414C${n(end * 0.35)} 418 176 428 142 423C120 420 126 402 118 396C112 390 122 384 118 372Z` +
    slit(end - 176, 374, 84) +
    slit(end - 214, 394, 96)
  )
}

// A flower crocheted from one looping strand: the angle swings back between petals, so loops cross.
const flower = (cx, cy, r, petals = 6) => {
  const steps = petals * 30
  const pts = Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Math.PI * 2
    const a = t + 0.44 * Math.sin(petals * t) - Math.PI / 2
    const q = r * (0.63 + 0.37 * Math.cos(petals * t))
    return `${n(cx + q * Math.cos(a))} ${n(cy + q * Math.sin(a))}`
  })
  return `M${pts.join('L')}Z`
}

const glyphs = (font, str, size, x, y) => {
  const p = font.getPath(str, x, y, size)
  return { d: p.toPathData(1), ...p.getBoundingBox() }
}
const fill = (d, color) => `<path d="${d}" fill="${color}" fill-rule="evenodd"/>`
// Fonts build letters from overlapping shapes, which "evenodd" would punch holes in.
const letters = (d, color) => `<path d="${d}" fill="${color}"/>`
const yarn = (d, color, width) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`

const mark = (main, accent) =>
  yarn('M210 122C228 108 246 118 262 140', accent, 13) +
  yarn(flower(338, 214, 104), accent, 14) +
  fill(HOOK, main) +
  fill(brush(462), main)

const wordmark = (main, accent, sub) => {
  const at = 246 - glyphs(display, 'ısha', 300, 0, 0).x1
  const word = glyphs(display, 'ısha', 300, at, 316)
  const stem = glyphs(display, 'ı', 300, at, 316)
  const tag = glyphs(text, TAGLINE, 74, 124 - glyphs(text, TAGLINE, 74, 0, 0).x1, 508)
  return (
    yarn(flower((stem.x1 + stem.x2) / 2 + 36, 88, 52), accent, 8.5) +
    fill(HOOK, main) +
    fill(brush(word.x2 - 6), main) +
    letters(word.d, main) +
    letters(tag.d, sub)
  )
}

// Crop every file tight to its drawing.
const wrap = (box, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(n).join(' ')}" role="img" aria-label="${NAME}"><title>${NAME}</title>${body}</svg>\n`
const bounds = (body) => {
  const b = new Resvg(wrap([0, 0, 1400, 700], body)).getBBox()
  return [b.x, b.y, b.width, b.height]
}
const tight = (body) => wrap(bounds(body), body)
// Centre a drawing on a coloured field, filling `part` of it.
const onField = (body, w, h, part, color, radius = 0) => {
  const [x, y, bw, bh] = bounds(body)
  const s = Math.min((w * part) / bw, (h * part) / bh)
  return wrap(
    [0, 0, w, h],
    `<rect width="${w}" height="${h}" rx="${radius}" fill="${color}"/>` +
      `<g transform="translate(${n((w - bw * s) / 2 - x * s)} ${n((h - bh * s) / 2 - y * s)}) scale(${s.toFixed(4)})">${body}</g>`,
  )
}

const files = {
  logo: tight(wordmark(C.pink, C.marigold, C.leaf)),
  'logo-white': tight(wordmark(C.white, C.marigold, C.white)),
  'logo-one-colour': tight(wordmark(C.leaf, C.leaf, C.leaf)),
  mark: tight(mark(C.pink, C.marigold)),
  'mark-white': tight(mark(C.white, C.marigold)),
  'mark-one-colour': tight(mark(C.leaf, C.leaf)),
  'app-icon': onField(mark(C.white, C.marigold), 480, 480, 0.72, C.pink, 108),
}
const square = onField(mark(C.white, C.marigold), 640, 640, 0.62, C.pink)
const share = onField(wordmark(C.white, C.marigold, C.white), 1200, 630, 0.68, C.pink)
const png = (svg, width) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng()

await mkdir('brand', { recursive: true })
await Promise.all([
  ...Object.entries(files).map(([name, svg]) => writeFile(`brand/${name}.svg`, svg)),
  writeFile('brand/telegram-photo.png', png(square, 640)),
  writeFile('public/logo.svg', files.logo),
  writeFile('public/logo-white.svg', files['logo-white']),
  writeFile('public/icon.svg', files['app-icon']),
  writeFile('public/icon-180.png', png(square, 180)),
  writeFile('public/icon-512.png', png(square, 512)),
  writeFile('public/share.png', png(share, 1200)),
])
console.log('Logo files written to brand/ and public/')
