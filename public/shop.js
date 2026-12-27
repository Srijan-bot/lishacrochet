// The bag lives in this browser as [{ id, choice, qty }]. Prices always come from the server.
const $ = (q, root = document) => root.querySelector(q)
const stored = (name) => {
  try {
    const list = JSON.parse(localStorage.getItem(name))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
const store = (name, list) => localStorage.setItem(name, JSON.stringify(list))
const read = () => stored('bag')
const badge = $('[data-count]')
const showCount = () => {
  const n = read().reduce((sum, i) => sum + i.qty, 0)
  badge.textContent = n
  badge.hidden = !n
}
const write = (bag) => {
  store('bag', bag)
  showCount()
}
const setQty = (id, choice, change) => {
  const bag = read()
  let line = bag.find((i) => i.id === id && i.choice === choice)
  if (!line) bag.push((line = { id, choice, qty: 0 }))
  line.qty = Math.min(10, change(line.qty))
  write(bag.filter((i) => i.qty > 0))
}

// ---------- Saved pieces and orders ----------

// With an account the server keeps them. Without one, this phone does.
const mine = document.body.dataset.me ? JSON.parse(document.body.dataset.me) : null
const wishes = new Set(mine ?? stored('wishes'))
const showHearts = () => {
  for (const heart of document.querySelectorAll('[data-wish]')) heart.ariaPressed = String(wishes.has(Number(heart.dataset.wish)))
}
const wish = async (id) => {
  const on = !wishes.has(id)
  const flip = (to) => {
    if (to) wishes.add(id)
    else wishes.delete(id)
    showHearts()
  }
  flip(on)
  if (!mine) return store('wishes', [...wishes])
  const res = await fetch(`/me/wish/${id}/${on ? 'on' : 'off'}`, { method: 'POST' }).catch(() => null)
  if (!res?.ok || res.redirected) flip(!on)
}
showHearts()

const fresh = $('[data-order]')?.dataset.order
if (fresh) store('orders', [fresh, ...stored('orders').filter((t) => t !== fresh)].slice(0, 30))

const sendMine = (path) => fetch(path, { method: 'POST', body: JSON.stringify({ wishes: stored('wishes'), orders: stored('orders') }) })
if (mine && (stored('wishes').length || stored('orders').length)) {
  // Just signed in, so what this phone remembers moves into the account.
  sendMine('/me/bring').then((res) => {
    if (!res.ok || res.redirected) return
    localStorage.removeItem('wishes')
    localStorage.removeItem('orders')
    if (location.pathname === '/me') location.reload()
  }, () => {})
}
const here = $('[data-here]')
if (here) {
  sendMine('/me/here').then(async (res) => {
    if (!res.ok) throw new Error(res.status)
    here.innerHTML = await res.text()
    showHearts()
  }).catch(() => (here.innerHTML = '<p class="alert">I could not load them. Check your connection and reload the page.</p>'))
}
document.addEventListener('submit', (e) => e.target.dataset.confirm && !confirm(e.target.dataset.confirm) && e.preventDefault())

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
  const heart = e.target.closest('[data-wish]')
  if (heart) wish(Number(heart.dataset.wish))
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
  $('.bad input, .bad textarea', form)?.focus()
}

// ---------- Custom order page ----------

const idea = $('#idea')
const DRAFT = 'idea'
if (idea) {
  const { shrink } = await import('./photos.js')

  // What they typed stays on this phone until it is sent, so leaving the page loses nothing.
  // A draft from the account is a different idea, so the two never mix.
  const saved = idea.elements.draft
  if (!saved) {
    for (const [name, value] of stored(DRAFT)) {
      const field = idea.elements[name]
      if (field && !field.value) field.value = value
    }
  }
  const keep = () => saved || store(DRAFT, [...new FormData(idea)].filter(([name, v]) => typeof v === 'string' && v && name !== 'like' && name !== 'website'))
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
  // Photos already in the draft carry their address. New ones carry the picture itself.
  let shots = JSON.parse(box.dataset.kept).map((kept) => ({ kept, url: kept.replace(/\.(\w+)$/, '-s.$1') }))
  box.hidden = false
  const show = () => {
    $('ul', box).replaceChildren(
      ...shots.map((shot, i) => {
        const li = document.createElement('li')
        const remove = Object.assign(document.createElement('button'), { type: 'button', className: 'round', textContent: '×', ariaLabel: `Remove photo ${i + 1}` })
        remove.onclick = () => {
          if (!shot.kept) URL.revokeObjectURL(shot.url)
          shots = shots.filter((x) => x !== shot)
          show()
        }
        li.append(Object.assign(new Image(), { src: shot.url, alt: `Photo ${i + 1}` }), remove)
        return li
      }),
    )
    $('label', box).hidden = shots.length >= max
  }
  show()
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
    const button = e.submitter ?? $('.buy', idea)
    const to = button.getAttribute('formaction') ?? '/custom'
    button.setAttribute('aria-busy', 'true')
    const body = new FormData(idea)
    shots.forEach((shot, i) => {
      if (shot.kept) return body.append('kept', shot.kept)
      body.append('large', shot.large, `large${i}`)
      body.append('small', shot.small, `small${i}`)
    })
    const sent = $('[data-part=form]')
    try {
      const res = await fetch(to, { method: 'POST', body })
      if (res.ok && res.redirected) {
        // The words leave this phone only once the account really has them.
        if (!saved && to !== '/custom' && new URL(res.url).searchParams.has('note')) localStorage.removeItem(DRAFT)
        return location.assign(res.url)
      }
      // Swap in the parts with messages and leave the photos alone.
      const page = new DOMParser().parseFromString(await res.text(), 'text/html')
      const parts = page.querySelectorAll('[data-part]')
      if (!parts.length) throw new Error(res.status)
      for (const part of parts) $(`[data-part="${part.dataset.part}"]`)?.replaceWith(part)
      const wrong = $('.bad input, .bad textarea', idea)
      if (wrong) wrong.focus()
      else $('[data-part=form]').scrollIntoView({ block: 'center' })
    } catch {
      sent.innerHTML = '<p class="alert" role="alert">That did not go through. Nothing is lost. Check your connection and try again.</p>'
      sent.scrollIntoView({ block: 'center' })
    }
    button.removeAttribute('aria-busy')
  })
}
if ($('[data-sent]')) localStorage.removeItem(DRAFT)

// Coming back with the browser's Back button must not show an old bag or a stuck button.
addEventListener('pageshow', (e) => e.persisted && (lines ? location.reload() : showCount()))

if ($('[data-placed]')) write([])
// A message about the last tap should not come back when the page is opened again.
if (location.search && /^\/(me$|o\/)/.test(location.pathname)) history.replaceState(null, '', location.pathname)
showCount()
