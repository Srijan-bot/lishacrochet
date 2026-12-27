// The bag lives in this browser as [{ id, choice, qty }]. Prices always come from the server.
const $ = (q, root = document) => root.querySelector(q)
const read = () => {
  try {
    return JSON.parse(localStorage.getItem('bag')) || []
  } catch {
    return []
  }
}
const badge = $('[data-count]')
const showCount = () => {
  const n = read().reduce((sum, i) => sum + i.qty, 0)
  badge.textContent = n
  badge.hidden = !n
}
const write = (bag) => {
  localStorage.setItem('bag', JSON.stringify(bag))
  showCount()
}
const setQty = (id, choice, change) => {
  const bag = read()
  let line = bag.find((i) => i.id === id && i.choice === choice)
  if (!line) bag.push((line = { id, choice, qty: 0 }))
  line.qty = Math.min(10, change(line.qty))
  write(bag.filter((i) => i.qty > 0))
}

// ---------- Adding ----------

const sheet = $('#added')
const added = ({ title, image }, choice) => {
  $('p', sheet).textContent = choice ? `${title}, ${choice}` : title
  const img = $('img', sheet)
  img.hidden = !image
  if (image) img.src = image
  sheet.showModal()
  badge.classList.remove('bump')
  void badge.offsetWidth
  badge.classList.add('bump')
}
// A tap outside, on a close button or on a link shuts the menu and the sheet.
for (const box of document.querySelectorAll('dialog')) {
  box.addEventListener('click', (e) => (e.target === box || e.target.closest('[data-close], a')) && box.close())
}

document.addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]')
  if (open) $(open.dataset.open).showModal()
  const add = e.target.closest('[data-add]')
  if (add) {
    setQty(Number(add.dataset.add), '', (n) => n + 1)
    added(add.dataset, '')
  }
  const copy = e.target.closest('[data-copy]')
  if (copy) copyText(copy, $(copy.dataset.copy))
})

const copyText = async (button, source) => {
  const label = button.lastChild
  button.dataset.label ??= label.textContent
  try {
    await navigator.clipboard.writeText(source.textContent)
    label.textContent = ' Copied'
  } catch {
    // Some in-app browsers block the clipboard, so select the text instead.
    getSelection().selectAllChildren(source)
    label.textContent = ' Press and hold the text to copy it'
  }
  setTimeout(() => (label.textContent = button.dataset.label), 3000)
}

// Moves the photo strip without jumping the page.
const showPic = (id) => {
  const pic = $(id)
  pic?.parentElement.scrollTo({ left: pic.offsetLeft - pic.parentElement.offsetLeft })
}
$('.gallery nav')?.addEventListener('click', (e) => {
  const link = e.target.closest('a')
  if (!link) return
  e.preventDefault()
  showPic(link.getAttribute('href'))
})

const buy = $('[data-buy]')
if (buy) {
  buy.addEventListener('change', (e) => e.target.dataset.pic && showPic(e.target.dataset.pic))
  buy.addEventListener('submit', (e) => {
    e.preventDefault()
    const choice = new FormData(buy).get('choice') || ''
    setQty(Number(buy.dataset.buy), choice, (n) => n + 1)
    const thumb = $(`.gallery nav a[href="${$('[name=choice]:checked', buy)?.dataset.pic}"] img`)
    added({ title: buy.dataset.title, image: thumb?.src ?? buy.dataset.image }, choice)
  })
  const bar = $('.buybar')
  $('[data-buybar]').addEventListener('click', () => buy.requestSubmit())
  new IntersectionObserver(([x]) => (bar.hidden = x.isIntersecting || x.boundingClientRect.top > 0)).observe($('.buy', buy))
}

// The chosen filter can sit off screen in the row of chips.
const chips = $('.chips')
const chosen = $('.chips [aria-current]')
if (chosen) chips.scrollLeft = chosen.offsetLeft - (chips.clientWidth - chosen.clientWidth) / 2

// ---------- Bag page ----------

const lines = $('#lines')
if (lines) {
  const form = $('#order')
  const refresh = async () => {
    const bag = read()
    try {
      const res = await fetch('/bag/lines', { method: 'POST', body: JSON.stringify(bag) })
      if (!res.ok) throw new Error(res.status)
      lines.innerHTML = await res.text()
    } catch {
      lines.innerHTML = '<p class="alert">I could not open your bag. Check your connection and reload the page.</p>'
      return
    }
    // The server lowers quantities that are no longer available. Keep the saved bag in step.
    const shown = [...lines.querySelectorAll('[data-line]')]
    write(shown.map((l) => ({ id: Number(l.dataset.line), choice: l.dataset.choice, qty: Number(l.dataset.qty) })))
    form.hidden = !$('[data-ready]', lines)
  }
  lines.addEventListener('click', async (e) => {
    const button = e.target.closest('[data-step]')
    if (!button) return
    const { line, choice } = button.closest('[data-line]').dataset
    const step = Number(button.dataset.step)
    setQty(Number(line), choice, (n) => (step ? n + step : 0))
    await refresh()
    const same = step && $(`[data-line="${line}"][data-choice="${CSS.escape(choice)}"] [data-step="${step}"]:not(:disabled)`, lines)
    if (same) same.focus()
  })
  form.addEventListener('submit', () => $('.buy', form).setAttribute('aria-busy', 'true'))
  await refresh()
  $('.bad input', form)?.focus()
}
// ---------- Custom order page ----------

const idea = $('#idea')
const DRAFT = 'idea'
if (idea) {
  const { shrink } = await import('./photos.js')

  // What they typed stays on this phone until it is sent, so leaving the page loses nothing.
  try {
    for (const [name, value] of JSON.parse(localStorage.getItem(DRAFT)) ?? []) {
      const field = idea.elements[name]
      if (field && !field.value) field.value = value
    }
  } catch {
    localStorage.removeItem(DRAFT)
  }
  const keep = () => localStorage.setItem(DRAFT, JSON.stringify([...new FormData(idea)].filter(([name, v]) => typeof v === 'string' && v && name !== 'like' && name !== 'website')))
  idea.addEventListener('input', keep)

  // Tapping a chosen answer again clears it, because all of these can be skipped.
  let was
  idea.addEventListener('pointerdown', (e) => (was = e.target.closest('.pick')?.querySelector('[data-clears]:checked')))
  idea.addEventListener('click', (e) => {
    if (e.target !== was) return
    was.checked = false
    was = null
    keep()
  })

  const box = $('[data-ideas]', idea)
  const status = $('[role=status]', box)
  const max = Number(box.dataset.max)
  let shots = []
  box.hidden = false
  const show = () => {
    $('ul', box).replaceChildren(
      ...shots.map((shot, i) => {
        const li = document.createElement('li')
        const remove = Object.assign(document.createElement('button'), { type: 'button', className: 'round', textContent: '×', ariaLabel: `Remove photo ${i + 1}` })
        remove.onclick = () => {
          URL.revokeObjectURL(shot.url)
          shots = shots.filter((x) => x !== shot)
          show()
        }
        li.append(Object.assign(new Image(), { src: shot.url, alt: `Photo ${i + 1}` }), remove)
        return li
      }),
    )
    $('label', box).hidden = shots.length >= max
  }
  $('input', box).addEventListener('change', async (e) => {
    const files = [...e.target.files]
    e.target.value = ''
    status.textContent = files.length ? 'Getting your photos ready…' : ''
    let problem = files.length > max - shots.length ? `Only ${max} photos fit, so I took the first ones.` : ''
    for (const file of files.slice(0, max - shots.length)) {
      try {
        const shot = await shrink(file)
        shots.push({ ...shot, url: URL.createObjectURL(shot.small) })
        show()
      } catch (err) {
        problem = err.message
      }
    }
    status.textContent = problem
  })

  idea.addEventListener('submit', async (e) => {
    e.preventDefault()
    const button = $('.buy', idea)
    button.setAttribute('aria-busy', 'true')
    const body = new FormData(idea)
    shots.forEach((shot, i) => {
      body.append('large', shot.large, `large${i}`)
      body.append('small', shot.small, `small${i}`)
    })
    const sent = $('[data-part=form]')
    try {
      const res = await fetch('/custom', { method: 'POST', body })
      if (res.ok && res.redirected) return location.assign(res.url)
      // Swap in the parts with messages and leave the photos alone.
      const page = new DOMParser().parseFromString(await res.text(), 'text/html')
      const parts = page.querySelectorAll('[data-part]')
      if (!parts.length) throw new Error(res.status)
      for (const part of parts) $(`[data-part="${part.dataset.part}"]`)?.replaceWith(part)
      const wrong = $('.bad input, .bad textarea', idea)
      if (wrong) wrong.focus()
      else $('[data-part=form]').scrollIntoView({ block: 'center' })
    } catch {
      sent.innerHTML = '<p class="alert" role="alert">That did not go through. Nothing is lost. Check your connection and press Send again.</p>'
      sent.scrollIntoView({ block: 'center' })
    }
    button.removeAttribute('aria-busy')
  })
}
if ($('[data-sent]')) {
  localStorage.removeItem(DRAFT)
  history.replaceState(null, '', location.pathname)
}

// Coming back with the browser's Back button must not show an old bag or a stuck button.
addEventListener('pageshow', (e) => e.persisted && (lines ? location.reload() : showCount()))

if ($('[data-placed]')) {
  write([])
  history.replaceState(null, '', location.pathname)
}
showCount()
