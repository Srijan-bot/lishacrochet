// Sample pieces for trying the shop. Every one is marked "Sample", and the admin can remove one or all of them.
// `npm run samples` puts them in the database on this computer, `npm run samples:live` in the live shop.
// Running it again only brings back samples that are missing. It never changes a piece that is already there.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { slugify } from '../src/lib.ts'

const CARE = { crochet: 'Wipe with a damp cloth', painting: 'Keep out of direct sun', decor: 'Wipe with a soft dry cloth' }
const TOY = 'Cotton yarn, fibre filling'
const WASH = 'Hand wash cold, dry flat'
const CANVAS = { size: '20 x 25 cm (8 x 10 in)', materials: 'Acrylic on stretched canvas, signed on the back', kind: 'one', stock: 1, days: 3 }
const GLASS = 'Acrylic paint on a cleaned glass bottle, varnished'

// Pictures are drawn by `npm run art` and live in public/samples. The first one is the main picture.
const crochet = [
  { title: 'Tulips that stay', price: 899, kind: 'made', days: 5, hours: 6, size: '32 cm tall (12.5 in)', materials: 'Cotton yarn, wire stems', care: 'Dust with a soft dry brush', pick: ['Colours', 'Mixed, All pink, All yellow'], pics: ['tulips', 'tulipspink', 'tulipsyellow'], for: ['birthday', 'for-her', 'just-because'], featured: 1,
    text: 'Five crocheted tulips tied with a ribbon. They need no water, and they look the same next spring.\n\nGood for a desk, a bedside, or someone who always forgets to water things.' },
  { title: 'Octopus for small hands', price: 649, stock: 6, days: 2, hours: 5, size: '20 cm tall (8 in)', materials: TOY, pick: ['Colour', 'Pink, Blue, Lilac'], pics: ['octopus', 'octopusblue', 'octopuslilac'], for: ['new-baby', 'birthday'], featured: 1,
    text: 'Eight soft arms to hold, pull and tangle. Everyone picks a favourite arm.' },
  { title: 'Rose bouquet in paper', price: 1399, kind: 'made', days: 7, hours: 11, size: '38 cm tall (15 in)', materials: 'Cotton yarn, wire stems, kraft paper', care: 'Dust with a soft dry brush', pick: ['Colours', 'Red, Pastel'], pics: ['roses', 'rosespastel'], for: ['for-her', 'birthday', 'just-because'], featured: 1,
    text: 'Ten roses, wrapped and tied, ready to hand over at the door. The anniversary flowers that are still there on the next one.' },
  { title: 'Bunny in stripes', price: 749, stock: 3, days: 2, hours: 7, size: '24 cm tall (9.5 in)', materials: TOY, pics: ['bunny'], for: ['birthday', 'new-baby'], featured: 1,
    text: 'A soft bunny in a striped jumper that does not come off. The ears fold down for hugging.' },
  { title: 'Bear with a scarf', price: 1199, kind: 'made', days: 7, hours: 10, size: '28 cm tall (11 in)', materials: TOY, pick: ['Colour', 'Brown, Cream'], pics: ['bear', 'bearcream'], for: ['birthday', 'new-baby'],
    text: 'The one that goes on every trip. The scarf is sewn on, so it cannot get lost.' },
  { title: 'Pompom beanie', price: 699, kind: 'made', days: 5, hours: 5, size: 'Fits 54 to 58 cm (21 to 23 in)', materials: 'Soft acrylic yarn', care: WASH, pick: ['Colour', 'Pink, Green, Blue'], pics: ['beanie', 'beaniegreen', 'beanieblue'], for: ['birthday', 'just-because'],
    text: 'Thick stripes, a snug ribbed edge, and a pompom that is far too big on purpose.' },
  { title: 'Phone sling with a heart', price: 599, kind: 'made', days: 4, hours: 5, size: '12 x 20 cm (5 x 8 in), strap 110 cm', materials: 'Cotton yarn, cotton lining, metal rings', care: WASH, pick: ['Colour', 'Pink, Green'], pics: ['sling', 'slinggreen'], for: ['for-her', 'birthday'],
    text: 'For a phone, a card and some change, and nothing else to carry.' },
  { title: 'Granny square cushion cover', price: 1099, kind: 'made', days: 8, hours: 12, size: '40 x 40 cm (16 x 16 in)', materials: 'Cotton yarn, button back', care: WASH, pick: ['Colours', 'Bright, Blue'], pics: ['cushion', 'cushionblue'], for: ['new-home', 'for-her'],
    text: 'One big square that starts with a star and grows for two evenings. The cushion inside is yours to add.' },
  { title: 'Doll with bunches', price: 1499, kind: 'made', days: 9, hours: 14, size: '30 cm tall (12 in)', materials: TOY, pick: ['Hair and dress', 'Black hair with mustard, Red hair with green'], pics: ['doll', 'dollred'], for: ['birthday', 'new-baby'],
    text: 'She has a daisy in her hair and time for every tea party. Tell me a name and I will write it on her tag.' },
  { title: 'Baby booties', price: 449, stock: 5, days: 2, hours: 4, size: '10 cm sole (4 in), 0 to 6 months', materials: 'Soft cotton yarn', care: WASH, pick: ['Colour', 'Pink, Blue'], pics: ['booties', 'bootiesblue'], for: ['new-baby'],
    text: 'So small that people say "oh" out loud. They stay on, because the ankle is ribbed.' },
  { title: 'Daisy earrings', price: 199, stock: 10, days: 2, hours: 1.5, size: '5 cm long (2 in)', materials: 'Cotton thread, metal hooks', care: 'Keep dry', pick: ['Colour', 'White, Blue'], pics: ['earrings', 'earringsblue'], for: ['for-her', 'just-because'],
    text: 'Light enough to forget you are wearing them, until someone asks where they are from.' },
  { title: 'Granny square blanket', price: 4499, kind: 'made', days: 21, hours: 60, size: '120 x 150 cm (47 x 59 in)', materials: 'Soft acrylic yarn', care: WASH, pics: ['blanket'], for: ['new-home', 'new-baby'],
    text: 'Eighty small squares, joined one by one. It takes me three weeks and lasts much longer than that.' },
  { title: 'Marigold door toran', price: 1299, stock: 2, days: 2, hours: 15, size: '90 cm wide, 45 cm drop (35 x 18 in)', materials: 'Cotton yarn, cotton cord', care: 'Shake out the dust', pics: ['toran'], for: ['new-home', 'just-because'],
    text: 'Marigolds for the front door that do not dry out by evening. Put it up every festival, or leave it up all year.' },
  { title: 'Patchwork turtle', price: 849, stock: 3, days: 2, hours: 8, size: '22 cm long (8.5 in)', materials: TOY, pics: ['turtle'], for: ['birthday', 'new-baby'],
    text: 'Slow, steady, and wearing a very good shell.' },
  { title: 'Little grey elephant', price: 999, stock: 2, days: 2, hours: 9, size: '25 cm tall (10 in)', materials: TOY, pics: ['elephant'], for: ['birthday', 'new-baby'],
    text: 'Big pink ears for telling secrets to.' },
  { title: 'Blue whale', price: 799, stock: 4, days: 2, hours: 7, size: '26 cm long (10 in)', materials: TOY, pics: ['whale'], for: ['birthday', 'new-baby'],
    text: 'A whale you can carry under one arm. The splash on top is soft too.' },
  { title: 'Penguin in a red scarf', price: 949, stock: 0, days: 2, hours: 8, size: '24 cm tall (9.5 in)', materials: TOY, pics: ['penguin'], for: ['birthday'],
    text: 'Dressed for snow, happy on a bookshelf.' },
  { title: 'Lavender bunch', price: 549, stock: 5, days: 2, hours: 5, size: '30 cm tall (12 in)', materials: 'Cotton yarn, wire stems', care: 'Dust with a soft dry brush', pics: ['lavender'], for: ['for-her', 'new-home', 'just-because'],
    text: 'Seven stems and a pink bow. Add a drop of lavender oil if you want the smell as well.' },
  { title: 'One tall sunflower', price: 349, stock: 9, days: 2, hours: 3, size: '40 cm tall (16 in)', materials: 'Cotton yarn, wire stem', care: 'Dust with a soft dry brush', pics: ['sunflower'], for: ['for-her', 'just-because'],
    text: 'One is enough to cheer up a whole room.' },
  { title: 'Cactus that never pricks', price: 399, stock: 7, days: 2, hours: 4, size: '16 cm tall (6 in)', materials: TOY, pics: ['cactus'], for: ['new-home', 'just-because'],
    text: 'Always in flower, never thirsty, safe to hug.' },
  { title: 'Granny square tote', price: 1299, kind: 'made', days: 8, hours: 14, size: '34 x 34 cm (13 x 13 in)', materials: 'Cotton yarn, cotton lining', care: WASH, pics: ['tote'], for: ['birthday', 'for-her'],
    text: 'Nine squares, no two joined in the same order. It is lined, so your keys stay inside.' },
  { title: 'Striped winter scarf', price: 999, kind: 'one', stock: 1, days: 2, hours: 12, size: '18 x 160 cm (7 x 63 in)', materials: 'Soft acrylic yarn', care: WASH, pics: ['scarf'], for: ['birthday', 'just-because'],
    text: 'Made from the ends of twelve other projects, which is why there is only one.' },
  { title: 'Avocado pair', price: 599, stock: 4, days: 2, hours: 5, size: '12 cm tall each (4.7 in)', materials: TOY, pics: ['avocado'], for: ['just-because', 'birthday'],
    text: 'One has the stone, one has the space for it. Keep both, or give one away.' },
  { title: 'Little yellow chick', price: 499, stock: 2, days: 2, hours: 4, size: '14 cm tall (5.5 in)', materials: TOY, pics: ['chick'], for: ['birthday', 'new-baby'],
    text: 'Round, soft and a bit surprised to see you.' },
  { title: 'Daisy coasters, set of four', slug: 'daisy-coasters', price: 449, stock: 4, days: 2, hours: 4, size: '12 cm across (4.7 in)', materials: 'Cotton yarn', care: WASH, pics: ['daisies'], for: ['for-her', 'new-home'],
    text: 'Four daisies for four cups of tea. Thick enough to protect a wooden table.' },
  { title: 'Mushroom key friend', price: 249, stock: 8, days: 2, hours: 1.5, size: '7 cm tall (3 in)', materials: 'Cotton yarn, metal ring', pics: ['mushroom'], for: ['birthday', 'just-because'],
    text: 'Small enough for a school bag, easy to find at the bottom of a big one.' },
  { title: 'Strawberry key ring', price: 229, stock: 12, days: 2, hours: 1.5, size: '6 cm tall (2.4 in)', materials: 'Cotton yarn, metal ring', pics: ['strawberry'], for: ['birthday', 'just-because'],
    text: 'In season all year.' },
  { title: 'Scrunchies, set of three', price: 249, stock: 6, days: 2, hours: 2, size: '10 cm across (4 in)', materials: 'Cotton yarn, elastic', care: WASH, pics: ['scrunchies'], for: ['for-her', 'birthday'],
    text: 'Soft on hair, bright on a wrist. Pink, yellow and lilac.' },
  { title: 'Flower bookmark', price: 149, stock: 15, days: 2, hours: 1, size: '20 cm long (8 in)', materials: 'Cotton thread', care: 'Keep dry', pics: ['bookmark'], for: ['birthday', 'just-because'],
    text: 'It marks the page and looks out over the top of the book.' },
]

const paintings = [
  { title: 'Palms on the backwater', price: 2200, hours: 12, pics: ['backwater'], for: ['new-home'], featured: 1, text: 'A boat going home in Kerala, just before the light goes.' },
  { title: 'Sunflowers in a striped vase', price: 1900, hours: 10, pics: ['sunvase'], for: ['for-her', 'new-home'], featured: 1, text: 'Five sunflowers that all wanted to be in front.' },
  { title: 'Your pet, painted', price: 2500, kind: 'made', days: 10, hours: 14, size: 'You choose the size', pick: ['Size', '20 x 25 cm, 30 x 40 cm'], pics: ['cat'], for: ['birthday', 'just-because'], featured: 1,
    text: 'Send me a photo of your cat, dog or parrot on Telegram, and I paint them on canvas. I show you the sketch before I start with colour.\n\nThe ginger one in the picture is only an example.' },
  { title: 'Moon over the sea', price: 2100, hours: 11, pics: ['moon'], for: ['new-home', 'just-because'], text: 'The night was dark blue, and the water would not keep still.' },
  { title: 'Chai at four', price: 1400, hours: 6, pics: ['chai'], for: ['new-home', 'just-because'], text: 'A cutting chai, two biscuits, and nobody asking for anything.' },
  { title: 'Peacock feather', price: 1800, hours: 9, pics: ['feather'], for: ['for-her', 'new-home'], text: 'One feather, painted large, so you can see every green in it.' },
  { title: 'Lotus morning', price: 2300, hours: 13, pics: ['lotus'], for: ['for-her', 'new-home'], text: 'Three lotuses opening before anyone else is awake.' },
  { title: 'Gulmohar in May', price: 2000, hours: 10, pics: ['gulmohar'], for: ['new-home'], text: 'The tree that turns red when everything else gives up in the heat.' },
  { title: 'Hills at first light', price: 1900, hours: 8, pics: ['dawn'], for: ['new-home', 'just-because'], text: 'Five lines of hills, each one a little paler than the last.' },
  { title: 'Round and round', price: 1600, hours: 7, pics: ['arcs'], for: ['new-home', 'birthday'], text: 'No story here, only colours that like each other. It hangs well any way up.' },
  { title: 'Blossom branch', price: 1700, hours: 8, pics: ['blossom'], for: ['for-her', 'just-because'], text: 'Pink flowers on a pale blue morning. A quiet one for a bedroom.' },
  { title: 'Three small fruits', price: 1200, kind: 'stock', stock: 2, days: 4, hours: 7, size: '10 x 12 cm each (4 x 5 in)', pics: ['minis'], for: ['new-home', 'birthday'], text: 'A lemon, a melon and two cherries on three little canvases. I paint each set again by hand, so yours will differ a little.' },
  { title: 'Evening at the lake', price: 1700, hours: 9, pics: ['lake'], for: ['new-home'], text: 'The ten minutes when the water turns pink. Unframed and ready to hang.' },
  { title: 'Marigold field', price: 1900, hours: 11, pics: ['marigolds'], for: ['for-her'], text: 'Row after row of marigolds under a clear sky. The paint is thick enough to feel.' },
  { title: 'Two mangoes', price: 1500, hours: 6, pics: ['mangoes'], for: ['new-home'], text: 'Summer on a pink table. Made for a kitchen wall.' },
  { title: 'Koi in green water', price: 2400, stock: 0, hours: 13, pics: ['koi'], for: ['new-home'], text: 'Three fish going round, with no plans to stop.' },
  { title: 'Blue shutters', price: 1800, stock: 0, hours: 10, pics: ['window'], for: ['new-home'], text: 'A closed window and a bougainvillea that does not care.' },
].map((p) => ({ ...CANVAS, ...p }))

const decor = [
  { title: 'Flower garden bottle', price: 799, kind: 'made', days: 5, hours: 5, size: '30 cm tall (12 in)', materials: GLASS, pick: ['Colour', 'Navy, White, Yellow'], pics: ['garden', 'gardenwhite', 'gardenyellow'], for: ['for-her', 'new-home', 'birthday'], featured: 1,
    text: 'An old bottle with a garden growing up it. It holds a few stems, or a string of lights, or nothing at all.' },
  { title: 'Dot-painted mirror', price: 1599, kind: 'one', stock: 1, days: 3, hours: 12, size: '35 cm across (14 in)', materials: 'Acrylic on wood, glass mirror', pics: ['mirror'], for: ['for-her', 'new-home'], featured: 1,
    text: 'About three hundred dots, put down one at a time around a round mirror.' },
  { title: 'Bottle of fairy lights', price: 899, stock: 4, days: 2, hours: 4, size: '32 cm tall (12.5 in)', materials: 'Painted glass bottle, LED string, battery cap', pics: ['lights'], for: ['new-home', 'for-her', 'just-because'], featured: 1,
    text: 'White daisies on green glass, with small lights inside. Switch it on when the big light is too much.' },
  { title: 'Lemon, daisy or strawberry mug', price: 449, kind: 'made', days: 4, hours: 3, size: '300 ml (10 oz)', materials: 'Ceramic mug, baked ceramic paint', care: 'Wash by hand', pick: ['Pattern', 'Lemons, Daisies, Strawberries'], pics: ['mug', 'mugdaisy', 'mugberry'], for: ['birthday', 'new-home', 'just-because'],
    text: 'Pick your breakfast. The paint is only on the outside.' },
  { title: 'Sunset bottles, set of three', price: 1799, kind: 'one', stock: 1, days: 3, hours: 11, size: '20 to 32 cm tall (8 to 12.5 in)', materials: GLASS, pics: ['trio'], for: ['new-home', 'just-because'],
    text: 'One evening sky across three bottles. Stand them close together and the horizon joins up.' },
  { title: 'Painted diyas, set of four', price: 349, stock: 20, days: 2, hours: 3, size: '8 cm across (3 in)', materials: 'Terracotta, acrylic paint', pick: ['Colours', 'Bright, Warm'], pics: ['diyas', 'diyasgold'], for: ['new-home', 'just-because'],
    text: 'Four little lamps with dots around the rim. Use oil and a wick, or drop in a tea light.' },
  { title: 'Blue flower vase', price: 1499, kind: 'made', days: 8, hours: 9, size: '28 cm tall (11 in)', materials: 'Ceramic, acrylic paint, varnish', pick: ['Colour', 'Blue, Green'], pics: ['vase', 'vasegreen'], for: ['for-her', 'new-home'],
    text: 'White like a clean page, with one flower that took all afternoon. Best with dry or crocheted stems.' },
  { title: 'Dot-painted planter', price: 649, kind: 'made', days: 5, hours: 5, size: '15 cm tall (6 in)', materials: 'Terracotta, outdoor acrylic paint', pick: ['Colour', 'Terracotta, Blue'], pics: ['planter', 'planterblue'], for: ['new-home', 'birthday'],
    text: 'A clay pot with a sun of dots on the front. The plant is not included, but the hole at the bottom is.' },
  { title: 'Stained glass jar lantern', price: 749, stock: 3, days: 2, hours: 6, size: '18 cm tall (7 in)', materials: 'Glass jar, glass paint, wire handle', pics: ['lantern'], for: ['new-home', 'birthday'],
    text: 'Put a tea light inside and the wall turns into a window.' },
  { title: 'Dancers on a bottle', price: 849, kind: 'made', days: 5, hours: 6, size: '30 cm tall (12 in)', materials: GLASS, pick: ['Colour', 'Brown, Black'], pics: ['warli', 'warliblack'], for: ['new-home', 'just-because'],
    text: 'Two rows of dancers in white, after the Warli wall paintings of Maharashtra.' },
  { title: 'Sleepy face pots, set of three', price: 799, stock: 3, days: 3, hours: 5, size: '9 cm tall each (3.5 in)', materials: 'Ceramic, acrylic paint', pics: ['faces'], for: ['new-home', 'birthday', 'just-because'],
    text: 'Three pots having a nap. They come without plants, so you choose the hair.' },
  { title: 'Painted wall plate', price: 899, kind: 'made', days: 6, hours: 7, size: '25 cm across (10 in)', materials: 'Ceramic plate, acrylic paint, hook on the back', pick: ['Colour', 'Blue, Red'], pics: ['plate', 'platered'], for: ['new-home', 'for-her'],
    text: 'A plate for the wall, not for dinner. One looks good, three look like a plan.' },
  { title: 'Painted tea kettle', price: 1299, kind: 'made', days: 7, hours: 8, size: '1 litre, 20 cm tall (8 in)', materials: 'Enamelled metal, enamel paint', pick: ['Colour', 'Teal, Red'], pics: ['kettle', 'kettlered'], for: ['new-home', 'for-her'],
    text: 'Painted all the way round, for a shelf or a table of flowers. For show, not for the stove.' },
  { title: 'Flower wall clock', price: 1399, kind: 'made', days: 7, hours: 9, size: '30 cm across (12 in)', materials: 'Acrylic on wood, quiet clock movement', pics: ['clock'], for: ['new-home', 'birthday'],
    text: 'Twelve flowers for twelve hours. It does not tick, so it can live in a bedroom.' },
  { title: 'Lotus tray', price: 1199, kind: 'one', stock: 1, days: 3, hours: 10, size: '30 x 40 cm (12 x 16 in)', materials: 'Mango wood, acrylic paint, clear varnish', pics: ['tray'], for: ['new-home', 'for-her'],
    text: 'A pond you can carry tea on.' },
  { title: 'Dot coasters, set of four', price: 599, stock: 4, days: 2, hours: 6, size: '10 cm across (4 in)', materials: 'Wood, acrylic paint, heat-proof varnish', pics: ['coasters'], for: ['new-home', 'just-because'],
    text: 'Blue, pink, green and purple. No more arguing about whose cup is whose.' },
  { title: 'Hanging clay bells', price: 549, stock: 5, days: 2, hours: 5, size: '60 cm long (24 in)', materials: 'Terracotta, acrylic paint, jute cord', pics: ['bells'], for: ['new-home', 'just-because'],
    text: 'Three bells on one cord for a balcony or a doorway. They sound soft and low, not sharp.' },
  { title: 'House key holder', price: 749, stock: 2, days: 3, hours: 6, size: '20 x 25 cm (8 x 10 in)', materials: 'Wood, acrylic paint, four metal hooks', pics: ['keys'], for: ['new-home'],
    text: 'Four hooks under a pink roof. The first thing to hang up in a new home.' },
  { title: 'Painted pebbles, set of six', price: 399, stock: 5, days: 2, hours: 4, size: '5 to 7 cm each (2 to 3 in)', materials: 'River stones, acrylic paint, varnish', pics: ['stones'], for: ['birthday', 'just-because'],
    text: 'A ladybird, a bee, a cat, the moon, the sea and a small garden. Good for paper, plant pots and pockets.' },
  { title: 'Fridge magnets, set of six', price: 299, stock: 10, days: 2, hours: 3, size: '4 cm each (1.6 in)', materials: 'Wood, acrylic paint, magnet', pics: ['magnets'], for: ['new-home', 'just-because'],
    text: 'Six small paintings for the most visited wall in the house.' },
  { title: 'Sunflower cotton bag', price: 499, stock: 6, days: 2, hours: 4, size: '36 x 40 cm (14 x 16 in)', materials: 'Thick cotton, fabric paint', care: 'Wash inside out in cold water', pics: ['cottonbag'], for: ['for-her', 'birthday'],
    text: 'Painted by hand, washed by hand. Room for vegetables, books or both.' },
  { title: 'Flower jewellery box', price: 999, kind: 'one', stock: 0, days: 3, hours: 8, size: '20 x 12 x 10 cm (8 x 5 x 4 in)', materials: 'Wood, acrylic paint, brass latch', pics: ['box'], for: ['for-her', 'birthday'],
    text: 'A pink lid, a green garden, and a small latch that clicks.' },
]

const shelves = Object.entries({ crochet, painting: paintings, decor }).map(([craft, list]) => list.map((p) => ({ craft, ...p })))
/** One from each shelf in turn, so "Everything" is a mix. */
export const samples = shelves[0].flatMap((_, i) => shelves.flatMap((list) => list[i] ?? [])).map((p) => ({ slug: slugify(p.title), ...p }))

const text = (v) => `'${String(v).replaceAll("'", "''")}'`
const row = (p) => {
  const kind = p.kind ?? 'stock'
  const [option, values] = p.pick ?? ['', '']
  return `(${[p.slug, p.title, p.craft, p.price, kind, kind === 'made' ? 0 : p.stock, p.days, p.hours, p.size, p.materials, p.care ?? CARE[p.craft], p.text, option, values, 1, p.featured ?? 0, 1].map((v) => (typeof v === 'number' ? v : text(v))).join(', ')})`
}
const lists = (key) => text(JSON.stringify(Object.fromEntries(samples.map((p) => [p.slug, p[key]]))))
// The shop shows the newest first, so the list goes in backwards.
export const sql = `INSERT INTO products (slug, title, craft, price, kind, stock, days, hours, size, materials, care, description, option_name, option_values, live, featured, sample) VALUES
${samples.map(row).reverse().join(',\n')}
ON CONFLICT (slug) DO NOTHING;
INSERT INTO product_images (product_id, src, sort)
SELECT p.id, '/samples/' || i.value || '.webp', i.key FROM json_each(${lists('pics')}) s JOIN products p ON p.slug = s.key JOIN json_each(s.value) i
WHERE p.sample = 1 AND NOT EXISTS (SELECT 1 FROM product_images m WHERE m.product_id = p.id);
INSERT OR IGNORE INTO product_occasions (product_id, occasion_id)
SELECT p.id, o.id FROM json_each(${lists('for')}) s JOIN products p ON p.slug = s.key JOIN json_each(s.value) i JOIN occasions o ON o.slug = i.value
WHERE p.sample = 1;
`

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync('.wrangler', { recursive: true })
  writeFileSync('.wrangler/samples.sql', sql)
  console.log(`${samples.length} sample pieces: ${shelves.map((list) => `${list.length} ${list[0].craft}`).join(', ')}`)
}
