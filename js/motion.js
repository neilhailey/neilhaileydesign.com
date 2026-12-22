// Model cards: an <img data-video="..."> becomes a short looping, silent video once it scrolls into view,
// and pauses when it scrolls away. Visitors who ask for reduced motion keep the still photo.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const io = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
  for (const e of entries) {
    const el = e.target
    if (e.isIntersecting) el.tagName === 'IMG' ? swap(el) : el.play().catch(() => {})
    else if (el.tagName === 'VIDEO') el.pause()
  }
}, { rootMargin: '150px' })

function swap(img) {
  const v = document.createElement('video')
  v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-label', img.alt || '')
  v.poster = img.currentSrc || img.src
  v.className = img.className
  v.src = img.dataset.video
  io.unobserve(img); img.replaceWith(v); io.observe(v)
  v.play().catch(() => {})
}

export function motion(root = document) {
  if (still || !io) return
  for (const img of root.querySelectorAll('img[data-video]')) io.observe(img)
}
