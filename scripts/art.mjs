// Draws the home page picture and the sample pictures in public/. Run: npm run art
// To redraw only some of them: npm run art -- bunny lake
import { mkdir } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'
import sharp from 'sharp'
import { crochet } from './art/crochet.mjs'
import { decor } from './art/decor.mjs'
import { W, daisy, paint, reseed, svg, tulip } from './art/draw.mjs'
import { paintings } from './art/paintings.mjs'

const pictures = { ...crochet, ...paintings, ...decor }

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
for (const [name, draw] of jobs) {
  reseed(name)
  await save(name, draw(), W, [[`public/samples/${name}.webp`, 1000, 78], [`public/samples/${name}-s.webp`, 480, 72]])
}
reseed('hero')
if (!only.length || only.includes('hero')) await save('hero', hero(), 1120, [['public/hero.webp', 1120, 78], ['public/hero-s.webp', 720, 74]], '#c2185b')
