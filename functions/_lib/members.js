// Shared membership logic for the Cloudflare Pages Functions.
//
// Environment (set in Cloudflare, never in this repo):
//   PATREON_CLIENT_ID, PATREON_CLIENT_SECRET  OAuth client from patreon.com/portal
//   PATREON_CAMPAIGN_ID                        the 3DPrintyBoy campaign id
//   SESSION_SECRET                             any long random string
//   CREATOR_USER_IDS                           optional, comma separated Patreon user ids with full access (Neil)
// Bindings: MEMBERS (KV, keeps refresh tokens so access stays in sync), LIBRARY (R2, the model files)

export const PLANS = ['none', 'free', 'maker', 'seller', 'farm']

// What each plan unlocks. "legacy" members keep what they signed up for: the full library and the commercial license.
export const FEATURES = {
  none: {},
  free: {},
  maker: { library: true, premiumTools: true },
  seller: { library: true, premiumTools: true, commercial: true },
  farm: { library: true, premiumTools: true, commercial: true, earlyAccess: true, farm: true },
}

// Tier titles on Patreon -> plan. Any other paid tier is an older plan and is treated as "legacy" (seller access).
export const TIER_PLANS = {
  free: 'free',
  maker: 'maker',
  seller: 'seller',
  'print farm': 'farm',
}

const RECHECK_MS = 6 * 3600e3 // re-ask Patreon at most every 6 hours
const SESSION_MS = 30 * 24 * 3600e3

export const rank = plan => PLANS.indexOf(plan === 'legacy' ? 'seller' : plan)
export const features = plan => FEATURES[plan === 'legacy' ? 'seller' : plan] || {}

const patreon = env => env.PATREON_BASE || 'https://www.patreon.com'
// Values pasted into the dashboard often carry a trailing newline; Patreon rejects them, so trim.
export const clean = v => String(v ?? '').trim()
const enc = new TextEncoder()
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

export async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(clean(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(text)))
}

export async function sign(env, data) {
  const body = b64(enc.encode(JSON.stringify(data)))
  return body + '.' + (await hmac(env.SESSION_SECRET, body))
}

export async function unsign(env, token) {
  if (!token || !clean(env.SESSION_SECRET)) return null
  const [body, sig] = token.split('.')
  if (!body || !sig || (await hmac(env.SESSION_SECRET, body)) !== sig) return null
  try { return JSON.parse(new TextDecoder().decode(unb64(body))) } catch { return null }
}

export function cookie(request, name) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp('(?:^|; )' + name + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : null
}

export const setCookie = (name, value, maxAge) =>
  `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`

export function redirectUri(request) {
  return new URL('/api/callback', request.url).toString()
}

export async function tokens(env, params) {
  const res = await fetch(patreon(env) + '/api/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clean(env.PATREON_CLIENT_ID), client_secret: clean(env.PATREON_CLIENT_SECRET), ...params }),
  })
  if (!res.ok) throw new Error('Patreon token request failed: ' + res.status)
  return res.json()
}

// Ask Patreon who this is and which of Neil's tiers they are paying for right now.
export async function identify(env, accessToken) {
  const q = new URLSearchParams({
    include: 'memberships,memberships.currently_entitled_tiers,memberships.campaign',
    'fields[user]': 'full_name,email',
    'fields[member]': 'patron_status,currently_entitled_amount_cents,last_charge_status',
    'fields[tier]': 'title,amount_cents',
  })
  const res = await fetch(patreon(env) + '/api/oauth2/v2/identity?' + q, { headers: { Authorization: 'Bearer ' + accessToken } })
  if (!res.ok) throw new Error('Patreon identity request failed: ' + res.status)
  return planFrom(env, await res.json())
}

export function planFrom(env, doc) {
  const user = doc.data
  const included = doc.included || []
  const find = (type, id) => included.find(x => x.type === type && x.id === id)
  const creators = (env.CREATOR_USER_IDS || '').split(',').map(s => s.trim()).filter(Boolean)
  const base = { uid: user.id, name: user.attributes?.full_name || 'Patron' }
  if (creators.includes(user.id)) return { ...base, plan: 'farm', tiers: ['creator'] }

  const membership = (user.relationships?.memberships?.data || [])
    .map(r => find('member', r.id))
    .find(m => m && m.relationships?.campaign?.data?.id === String(env.PATREON_CAMPAIGN_ID))
  if (!membership) return { ...base, plan: 'none', tiers: [] }

  const active = membership.attributes?.patron_status === 'active_patron'
  const tiers = (membership.relationships?.currently_entitled_tiers?.data || []).map(r => find('tier', r.id)).filter(Boolean)
  if (!active || !tiers.length) return { ...base, plan: 'free', tiers: [] }

  let best = 'free'
  for (const t of tiers) {
    const title = (t.attributes?.title || '').trim().toLowerCase()
    const plan = TIER_PLANS[title] || ((t.attributes?.amount_cents || 0) > 0 ? 'legacy' : 'free')
    if (rank(plan) > rank(best)) best = plan
  }
  return { ...base, plan: best, tiers: tiers.map(t => t.attributes?.title || t.id) }
}

// The signed-in visitor, re-checked against Patreon every few hours so cancellations and upgrades follow quickly.
export async function current(env, request) {
  const s = await unsign(env, cookie(request, 'nhd_s'))
  if (!s || s.exp < Date.now()) return { session: null, refreshed: null }
  if (Date.now() - s.chk < RECHECK_MS || !env.MEMBERS) return { session: s, refreshed: null }
  try {
    const stored = await env.MEMBERS.get('rt:' + s.uid)
    if (!stored) return { session: s, refreshed: null }
    const t = await tokens(env, { grant_type: 'refresh_token', refresh_token: stored })
    await env.MEMBERS.put('rt:' + s.uid, t.refresh_token)
    const who = await identify(env, t.access_token)
    const next = { ...s, ...who, chk: Date.now() }
    return { session: next, refreshed: setCookie('nhd_s', await sign(env, next), SESSION_MS / 1000) }
  } catch {
    // Patreon unreachable or access revoked: keep the old answer for now, but no longer than a day past the last check.
    if (Date.now() - s.chk > 24 * 3600e3) return { session: { ...s, plan: 'none' }, refreshed: null }
    return { session: s, refreshed: null }
  }
}

export async function startSession(env, who, refreshToken) {
  if (env.MEMBERS && refreshToken) await env.MEMBERS.put('rt:' + who.uid, refreshToken)
  const s = { ...who, chk: Date.now(), exp: Date.now() + SESSION_MS }
  return setCookie('nhd_s', await sign(env, s), SESSION_MS / 1000)
}

export const json = (data, headers = {}) =>
  new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
