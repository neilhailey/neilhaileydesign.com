// Who is using the site, for the tools and the members page.
// Works anywhere on neilhaileydesign.com; returns a "not logged in" answer if the members service is unreachable.
const NONE = { loggedIn: false, name: null, plan: 'none', tiers: [], features: {} }
let cached

export function membership() {
  cached ||= fetch('/api/me', { credentials: 'same-origin' })
    .then(r => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : NONE))
    .catch(() => NONE)
  return cached
}

export const PLAN_NAMES = { none: 'Guest', free: 'Free member', maker: 'Maker', seller: 'Seller', farm: 'Print Farm', legacy: 'Founding member' }

export const loginUrl = (next = location.pathname + location.search) => '/api/login?next=' + encodeURIComponent(next)
export const JOIN_URL = '/patreon/'

// A small "Log in with Patreon" / "Name · Plan" badge for a tool header.
export function badge(me) {
  const a = document.createElement('a')
  a.className = 'nhd-badge'
  a.style.cssText = 'display:inline-flex;align-items:center;gap:6px;font:600 13px -apple-system,BlinkMacSystemFont,sans-serif;text-decoration:none;padding:8px 12px;border-radius:999px;border:1px solid #e3e2eb;color:#211e32;white-space:nowrap'
  if (me.loggedIn) {
    a.href = '/members/'
    a.textContent = (me.name || 'Member').split(' ')[0] + ' · ' + (PLAN_NAMES[me.plan] || me.plan)
  } else {
    a.href = loginUrl()
    a.textContent = 'Log in with Patreon'
  }
  return a
}

// Ask for a download code before saving a model file. { code } for paid members, { denied: true } if the
// server says no paid plan, {} if the service is unreachable (the download goes ahead without a code).
export async function downloadCode(tool, item) {
  try {
    const r = await fetch('/api/download', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool, item }) })
    if (r.status === 403) return { denied: true }
    return r.ok ? await r.json() : {}
  } catch { return {} }
}

// Count a paywall hit, at most once per tool per browser session per day.
export function paywallHit(tool) {
  try {
    const key = 'nhd-pw-' + tool + '-' + new Date().toISOString().slice(0, 10)
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
    fetch('/api/paywall', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool }) }).catch(() => {})
  } catch {}
}
