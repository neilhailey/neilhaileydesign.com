// Run: node tests/members.test.mjs  (from website/). Uses a fake Patreon, no network.
import assert from 'node:assert/strict'
import { planFrom, sign, unsign } from '../functions/_lib/members.js'
import * as login from '../functions/api/login.js'
import * as callback from '../functions/api/callback.js'
import * as me from '../functions/api/me.js'
import * as files from '../functions/files/[[path]].js'
import { readFileSync } from 'node:fs'

const kv = new Map()
const env = {
  PATREON_CLIENT_ID: 'cid\n', PATREON_CLIENT_SECRET: 'secret\n', PATREON_CAMPAIGN_ID: '777', SESSION_SECRET: 'test-secret',
  CREATOR_USER_IDS: 'neil', PATREON_BASE: 'https://patreon.test',
  MEMBERS: { get: async k => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v) },
  LIBRARY: { get: async k => (k.endsWith('.zip') ? { body: 'ZIPDATA', httpMetadata: { contentType: 'application/zip' } } : null) },
  ASSETS: { fetch: async () => new Response(readFileSync(new URL('../library.json', import.meta.url))) },
}

// A Patreon identity document for a user with one membership.
function identity(uid, { campaign = '777', status = 'active_patron', tiers = [] } = {}) {
  return {
    data: { id: uid, type: 'user', attributes: { full_name: 'Pat ' + uid }, relationships: { memberships: { data: [{ id: 'm1', type: 'member' }] } } },
    included: [
      { id: 'm1', type: 'member', attributes: { patron_status: status }, relationships: { campaign: { data: { id: campaign } }, currently_entitled_tiers: { data: tiers.map((t, i) => ({ id: 't' + i, type: 'tier' })) } } },
      ...tiers.map((t, i) => ({ id: 't' + i, type: 'tier', attributes: { title: t[0], amount_cents: t[1] } })),
    ],
  }
}

// Plan mapping
assert.equal(planFrom(env, identity('a', { tiers: [['Maker', 500]] })).plan, 'maker')
assert.equal(planFrom(env, identity('a', { tiers: [['Seller', 1200]] })).plan, 'seller')
assert.equal(planFrom(env, identity('a', { tiers: [['Print Farm', 3000]] })).plan, 'farm')
assert.equal(planFrom(env, identity('a', { tiers: [['Supporter', 1000]] })).plan, 'legacy', 'old paid tiers keep seller access')
assert.equal(planFrom(env, identity('a', { tiers: [['Supporter', 1000], ['Print Farm', 3000]] })).plan, 'farm')
assert.equal(planFrom(env, identity('a', { tiers: [['Free', 0]] })).plan, 'free')
assert.equal(planFrom(env, identity('a', { status: 'former_patron', tiers: [['Seller', 1200]] })).plan, 'free', 'cancelled loses access')
assert.equal(planFrom(env, identity('a', { campaign: '999', tiers: [['Seller', 1200]] })).plan, 'none', 'other creators do not count')
assert.equal(planFrom(env, identity('neil')).plan, 'farm', 'creator has full access')

// Signed sessions cannot be forged
const tok = await sign(env, { uid: 'x', plan: 'farm' })
assert.equal((await unsign(env, tok)).plan, 'farm')
assert.equal(await unsign(env, tok.replace(/^./, c => (c === 'a' ? 'b' : 'a'))), null)
assert.equal(await unsign({ ...env, SESSION_SECRET: 'other' }, tok), null)

// Fake Patreon for the full login flow
let who = identity('u1', { tiers: [['Maker', 500]] })
globalThis.fetch = async (url, opts = {}) => {
  url = String(url)
  if (url === 'https://patreon.test/api/oauth2/token') {
    const p = new URLSearchParams(opts.body)
    assert.equal(p.get('client_secret'), 'secret')
    return Response.json({ access_token: 'AT', refresh_token: 'RT-' + (p.get('code') || p.get('refresh_token')) })
  }
  if (url.startsWith('https://patreon.test/api/oauth2/v2/identity')) return Response.json(who)
  throw new Error('unexpected fetch ' + url)
}
const cookies = res => res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')

// 1. login redirects to Patreon with state
let res = await login.onRequestGet({ request: new Request('https://nhd.test/api/login?next=/fidget-studio/'), env })
assert.equal(res.status, 302)
const auth = new URL(res.headers.get('Location'))
assert.equal(auth.origin + auth.pathname, 'https://patreon.test/oauth2/authorize')
assert.equal(auth.searchParams.get('redirect_uri'), 'https://nhd.test/api/callback')
const state = auth.searchParams.get('state')

// 2. callback with a wrong state is refused
res = await callback.onRequestGet({ request: new Request(`https://nhd.test/api/callback?code=C&state=bad`, { headers: { Cookie: cookies(res) } }), env })
assert.equal(res.status, 400)

// 3. callback with the right state signs in and returns to the tool
res = await login.onRequestGet({ request: new Request('https://nhd.test/api/login?next=/fidget-studio/'), env })
const st = new URL(res.headers.get('Location')).searchParams.get('state')
res = await callback.onRequestGet({ request: new Request(`https://nhd.test/api/callback?code=C&state=${st}`, { headers: { Cookie: cookies(res) } }), env })
assert.equal(res.status, 302)
assert.equal(res.headers.get('Location'), '/fidget-studio/')
const session = cookies(res).split('; ').find(c => c.startsWith('nhd_s='))
assert.equal(kv.get('rt:u1'), 'RT-C')

// 4. /api/me reports the plan
let body = await (await me.onRequestGet({ request: new Request('https://nhd.test/api/me', { headers: { Cookie: session } }), env })).json()
assert.deepEqual([body.loggedIn, body.plan, body.features.premiumTools, !!body.features.commercial], [true, 'maker', true, false])
body = await (await me.onRequestGet({ request: new Request('https://nhd.test/api/me'), env })).json()
assert.equal(body.loggedIn, false)

// 5. downloads: guests go to login, members get the file
const file = 'traffic-cone-spiral-passthrough-fidget/traffic-cone-spiral-passthrough-fidget.zip'
const get = c => files.onRequestGet({ request: new Request('https://nhd.test/files/' + file, { headers: c ? { Cookie: c } : {} }), env, params: { path: file.split('/') } })
res = await get()
assert.equal(res.status, 302); assert.match(res.headers.get('Location'), /^\/api\/login/)
res = await get(session)
assert.equal(res.status, 200); assert.equal(await res.text(), 'ZIPDATA')
res = await files.onRequestGet({ request: new Request('https://nhd.test/files/nope.zip', { headers: { Cookie: session } }), env, params: { path: ['nope.zip'] } })
assert.equal(res.status, 404)

// 5b. early access: before early_until only Print Farm can download, then everyone on the plan
{
  const early = { models: [{ id: 'e', plan: 'maker', early_until: '2999-01-01', files: [{ key: 'e/e.zip' }] }, { id: 'o', plan: 'maker', early_until: '2000-01-01', files: [{ key: 'o/o.zip' }] }] }
  const envE = { ...env, ASSETS: { fetch: async () => new Response(JSON.stringify(early)) }, LIBRARY: { get: async () => ({ body: 'ZIPDATA', httpMetadata: {} }) } }
  const dl = (key, c) => files.onRequestGet({ request: new Request('https://nhd.test/files/' + key, { headers: { Cookie: c } }), env: envE, params: { path: key.split('/') } })
  assert.equal((await dl('e/e.zip', session)).status, 302, 'maker waits for early access to end')
  assert.equal((await dl('o/o.zip', session)).status, 200, 'after early_until the maker can download')
  const farm = 'nhd_s=' + encodeURIComponent(await sign(env, { uid: 'f', plan: 'farm', tiers: ['Print Farm'], chk: Date.now(), exp: Date.now() + 864e5 }))
  assert.equal((await dl('e/e.zip', farm)).status, 200, 'Print Farm downloads early')
}

// 6. after 6 hours the plan is re-checked with Patreon: a cancellation removes access
const [, value] = session.split('=')
const old = await unsign(env, decodeURIComponent(value))
const stale = 'nhd_s=' + encodeURIComponent(await sign(env, { ...old, chk: Date.now() - 7 * 3600e3 }))
who = identity('u1', { status: 'former_patron', tiers: [] })
res = await me.onRequestGet({ request: new Request('https://nhd.test/api/me', { headers: { Cookie: stale } }), env })
body = await res.json()
assert.equal(body.plan, 'free')
assert.ok(res.headers.get('Set-Cookie').startsWith('nhd_s='), 'refreshed session saved')
res = await get(stale)
assert.equal(res.status, 302, 'cancelled member cannot download')

// 7. an upgrade shows up on the next re-check
who = identity('u1', { tiers: [['Seller', 1200]] })
body = await (await me.onRequestGet({ request: new Request('https://nhd.test/api/me', { headers: { Cookie: stale } }), env })).json()
assert.deepEqual([body.plan, body.features.commercial], ['seller', true])

console.log('members: all tests passed')
// Keys pasted with a trailing newline still work
res = await login.onRequestGet({ request: new Request('https://nhd.test/api/login'), env })
assert.equal(new URL(res.headers.get('Location')).searchParams.get('client_id'), 'cid')
console.log('trim: ok')
