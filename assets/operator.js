// The release register is the source of ordering, access and destinations.
const menu = document.querySelector('.site-menu')
const desktop = matchMedia('(min-width:960px)')
function syncMenu() { menu.open = desktop.matches }
desktop.addEventListener('change', syncMenu)
syncMenu()
menu.addEventListener('click', event => {
  if (!desktop.matches && event.target.closest('a')) menu.open = false
})
document.addEventListener('keydown', event => {
  if (!desktop.matches && event.key === 'Escape' && menu.open) {
    menu.open = false
    menu.querySelector('summary').focus()
  }
})
document.addEventListener('click', event => {
  if (!desktop.matches && !menu.contains(event.target)) menu.open = false
})

const feature = document.querySelector('.feature')
// Use the original cover when a new release has no optimized image yet.
if (feature) {
  const cover = feature.querySelector('img')
  const id = cover.src.match(/cases\/(\d+)\//)?.[1]
  if (!cover.srcset.includes('file-' + id + '-')) cover.removeAttribute('srcset')
}
const library = document.querySelector('.library')
const folder = document.querySelector('.folder')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const cache = new Map()

async function readPage(path) {
  const response = await fetch(path)
  if (!response.ok) throw Error(response.status)
  // Template contents stay inert, including media and third-party scripts.
  const template = document.createElement('template')
  template.innerHTML = await response.text()
  return template.content
}

function footage(path) {
  if (!cache.has(path)) {
    cache.set(path, readPage(path).then(page => page.querySelector('video')?.getAttribute('src')))
  }
  return cache.get(path)
}

function preview(container, path, automatic) {
  let video, timer
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = '▷ Preview'
  function stop() {
    clearTimeout(timer)
    container.classList.remove('loading')
    video?.pause()
    video?.remove()
    video = null
    button.textContent = '▷ Preview'
  }
  async function start() {
    if (video) return
    const clip = video = document.createElement('video')
    clip.muted = clip.playsInline = clip.loop = true
    clip.setAttribute('aria-hidden', 'true')
    container.classList.add('loading')
    button.textContent = 'Cancel preview'
    try {
      const src = await footage(path)
      if (video !== clip) return
      if (!src) return stop()
      clip.src = src
      container.append(clip)
      await clip.play()
      if (clip === video) {
        container.classList.remove('loading')
        clip.className = 'playing'
        button.textContent = 'Ⅱ Stop preview'
      }
    } catch {
      if (clip === video) stop()
    }
  }
  if (automatic) {
    const card = container.parentElement
    card.onmouseenter = () => {
      if (!reduced.matches && matchMedia('(hover:hover)').matches && !navigator.connection?.saveData)
        timer = setTimeout(start, 450)
    }
    card.onmouseleave = stop
  } else {
    container.append(button)
    button.onclick = () => video ? stop() : start()
  }
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) stop()
  }).observe(container)
}

function describe(card) {
  const link = card.querySelector('a')
  const id = card.querySelector('.file-number').textContent.match(/\d+/)[0]
  const status = card.querySelector('.metadata-pill').textContent
  const url = new URL(link.getAttribute('href'), location.href)
  const locked = url.origin !== location.origin
  const playable = !locked && !/video sealed/i.test(status)
  return {card, link, url, id, status, locked, playable}
}

function decorate({card,link,url,id,status,locked,playable}) {
  const frame = document.createElement('div')
  frame.className = 'frame'
  const img = new Image()
  img.loading = 'lazy'
  img.alt = ''
  const number = Number(id)
  const original = '/cases/' + number + '/images/cover.png'
  if (number >= 10 && number <= 25) {
    const base = '/assets/file-' + number
    img.srcset = base + '-520.webp 520w, ' + base + '-1100.webp 1100w'
    img.sizes = '(max-width:620px) 95vw, (max-width:940px) 46vw, 390px'
  }
  img.onerror = () => {
    img.onerror = null
    img.removeAttribute('srcset')
    img.src = original
  }
  img.src = original
  const badge = document.createElement('span')
  const seconds = card.dataset.seconds
  badge.textContent = locked ? 'Locked · Patreon' : playable ?
    '▶ Free' + (seconds ? '  /  0:' + seconds : '') : 'Public stills'
  frame.append(img,badge)
  card.prepend(frame)
  card.dataset.access = locked ? 'locked' : 'free'
  if (playable) preview(frame,url.pathname,true)
  link.setAttribute('aria-label', badge.textContent + ' · File ' + id + ' · ' + card.querySelector('h3').textContent)
  if (locked) link.textContent = 'Open on Patreon ↗'
  if (status === 'FRAGMENT') card.querySelector('.metadata-pill').hidden = true
}

function addFilters() {
  const bar = document.createElement('div')
  bar.className = 'filters'
  bar.setAttribute('role','group')
  bar.setAttribute('aria-label','Filter by access')
  for (const [key,label] of [['all','All files'],['free','Free fragments'],['locked','Investigators']]) {
    const button = document.createElement('button')
    button.textContent = label
    button.setAttribute('aria-pressed', key === 'all')
    button.onclick = () => {
      for (const item of bar.children) item.setAttribute('aria-pressed',item === button)
      for (const card of library.children) card.hidden = key !== 'all' && card.dataset.access !== key
    }
    bar.append(button)
  }
  library.before(bar)
}

async function init() {
  const source = document.querySelector('.case-grid') || await readPage('/archive.html')
  const files = Array.from(source.querySelectorAll('.case-card'),describe)
  const active = files.filter(file => !file.locked)
  if (folder) {
    const current = active.findIndex(file => file.url.pathname === location.pathname.replace(/index.html$/, ''))
    if (current < 0) return
    const nav = document.createElement('nav')
    nav.className = 'neighbors'
    nav.setAttribute('aria-label','Adjacent public cases')
    for (const [file,direction] of [[active[current+1],'← Older'],[active[current-1],'Newer →']]) {
      if (!file) continue
      const link = document.createElement('a')
      link.href = file.url.href
      link.textContent = direction + ' · FILE ' + file.id + ' / ' + file.card.querySelector('h3').textContent
      nav.append(link)
    }
    folder.querySelector('footer').before(nav)
  } else if (feature) {
    const path = feature.querySelector('.watch').pathname
    const latest = active.find(file => file.url.pathname === path)
    if (latest) {
      feature.querySelector('.featured-title').textContent = latest.card.querySelector('h3').textContent
      feature.querySelector('.hook').textContent = latest.card.querySelector('.case-desc').textContent
      if (latest.playable) preview(feature.querySelector('figure'),path,false)
    }
    for (const file of active.slice(0,6)) {
      library.append(file.card)
      decorate(file)
    }
  } else {
    files.forEach(decorate)
    addFilters()
  }
}
init().catch(error => console.warn('Archive enhancements unavailable',error))
