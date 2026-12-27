const $ = (q, root = document) => root.querySelector(q)

// ---------- Photos: resized here, because phones take 5 MB pictures and buyers are on mobile data ----------

const toBlob = (canvas, type) => new Promise((ok) => canvas.toBlob(ok, type, 0.82))
const resize = async (bitmap, longest, type) => {
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return toBlob(canvas, type)
}
const upload = async (file) => {
  const bitmap = await createImageBitmap(file)
  let large = await resize(bitmap, 1600, 'image/webp')
  // Safari cannot write WebP and quietly returns a PNG, so ask it for a JPEG.
  const type = large.type === 'image/webp' ? 'image/webp' : 'image/jpeg'
  if (type === 'image/jpeg') large = await resize(bitmap, 1600, type)
  const body = new FormData()
  body.append('large', large, 'large')
  body.append('small', await resize(bitmap, 640, type), 'small')
  const res = await fetch('/admin/photos', { method: 'POST', body })
  if (res.status === 401) throw new Error('Please sign in again in another tab, then retry.')
  const { src, error } = await res.json().catch(() => ({}))
  if (!src) throw new Error(error ?? 'The upload did not go through. Try again.')
  return src
}

for (const box of document.querySelectorAll('[data-photos]')) {
  const field = $('input[type=hidden]', box)
  const status = $('[role=status]', box)
  const max = Number(box.dataset.max)
  let list = JSON.parse(field.value)
  const draw = () => {
    field.value = JSON.stringify(list)
    $('ul', box).replaceChildren(
      ...list.map((src, i) => {
        const li = document.createElement('li')
        const img = Object.assign(new Image(), { src: src.replace(/\.(\w+)$/, '-s.$1'), alt: `Photo ${i + 1}` })
        const row = document.createElement('div')
        const button = (text, label, act) => {
          const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text, ariaLabel: label })
          b.onclick = () => (act(), draw())
          row.append(b)
        }
        if (i) button('Earlier', `Move photo ${i + 1} earlier`, () => list.splice(i - 1, 0, ...list.splice(i, 1)))
        button('Remove', `Remove photo ${i + 1}`, () => list.splice(i, 1))
        li.append(img, row)
        return li
      }),
    )
  }
  $('input[type=file]', box).addEventListener('change', async (e) => {
    const files = [...e.target.files].slice(0, max === 1 ? 1 : max - list.length)
    e.target.value = ''
    if (!files.length) return (status.textContent = `You can add up to ${max} photos.`)
    const save = box.closest('form')?.querySelectorAll('button:not([type=button])') ?? []
    save.forEach((b) => (b.disabled = true))
    try {
      for (const [i, file] of files.entries()) {
        status.textContent = `Adding photo ${i + 1} of ${files.length}…`
        const src = await upload(file)
        list = max === 1 ? [src] : [...list, src]
        draw()
      }
      status.textContent = 'Added. Remember to save.'
    } catch (err) {
      status.textContent = err.name === 'InvalidStateError' ? 'This photo type cannot be opened here. Try a JPG or PNG.' : err.message
    } finally {
      save.forEach((b) => (b.disabled = false))
    }
  })
  draw()
}

// ---------- Small helpers ----------

document.addEventListener('submit', async (e) => {
  const form = e.target
  if (form.dataset.confirm && !confirm(form.dataset.confirm)) return e.preventDefault()
  // Removing one row from a list leaves the rest of the page where it is.
  const row = form.closest('.rows li')
  if (!row) return
  e.preventDefault()
  const res = await fetch(form.action, { method: 'POST', body: new FormData(form) }).catch(() => null)
  if (res?.ok) row.remove()
  else location.reload()
})
document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-copy]')
  if (!button) return
  await navigator.clipboard.writeText($(button.dataset.copy).textContent)
  button.textContent = 'Copied'
  setTimeout(() => (button.textContent = 'Copy'), 2000)
})

// Show only the questions that fit "How many are there?"
const kinds = document.querySelectorAll('[name=kind]')
const fit = () => {
  const kind = $('[name=kind]:checked').value
  for (const part of document.querySelectorAll('[data-for]')) part.hidden = part.dataset.for !== kind
}
if (kinds.length) {
  kinds.forEach((k) => k.addEventListener('change', fit))
  fit()
}
// Clear "Saved" from the address so a reload does not repeat it.
if (new URLSearchParams(location.search).has('said')) history.replaceState(null, '', location.pathname)
