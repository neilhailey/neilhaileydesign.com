// Run: node tests/downloads.test.mjs  (from website/). Download codes, paywall counts, report and code check.
import assert from 'node:assert/strict'
import { sign } from '../functions/_lib/members.js'
import { readCode, CODE_RE } from '../functions/_lib/downloads.js'
import * as download from '../functions/api/download.js'
import * as paywall from '../functions/api/paywall.js'
import * as report from '../functions/api/downloads.js'
import * as check from '../functions/api/check-code.js'

const store = new Map()
const MEMBERS = {
  get: async k => store.get(k)?.value ?? null,
  put: async (k, value, o = {}) => void store.set(k, { value, metadata: o.metadata }),
  getWithMetadata: async k => (store.has(k) ? { value: store.get(k).value, metadata: store.get(k).metadata } : { value: null, metadata: null }),
  list: async ({ prefix, cursor }) => {
    const all = [...store.keys()].filter(k => k.startsWith(prefix)).sort()
    const start = Number(cursor || 0), page = all.slice(start, start + 2) // tiny pages to exercise the cursor loop
    const done = start + 2 >= all.length
    return { keys: page.map(name => ({ name, metadata: store.get(name).metadata })), list_complete: done, cursor: done ? undefined : String(start + 2) }
  },
}
const env = { SESSION_SECRET: 'test-secret', MEMBERS }
const now = Date.now()
const session = async who => 'nhd_s=' + encodeURIComponent(await sign(env, { chk: now, exp: now + 864e5, ...who }))
const req = (path, { cookie, body, method = body ? 'POST' : 'GET' } = {}) =>
  new Request('https://neilhaileydesign.com' + path, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })

const maker = await session({ uid: 'm1', name: 'Mia Maker', plan: 'maker', tiers: ['Maker'] })
const free = await session({ uid: 'f1', name: 'Fred Free', plan: 'free', tiers: [] })
const neil = await session({ uid: 'neil', name: 'Neil', plan: 'farm', tiers: ['creator'] })

// Only paid plans get a code
assert.equal((await download.onRequestPost({ request: req('/api/download', { body: { tool: 'fidget-studio' } }), env })).status, 403, 'guest refused')
assert.equal((await download.onRequestPost({ request: req('/api/download', { cookie: free, body: { tool: 'fidget-studio' } }), env })).status, 403, 'free member refused')
const r = await download.onRequestPost({ request: req('/api/download', { cookie: maker, body: { tool: 'fidget-studio', item: 'Star 16 rings' } }), env })
assert.equal(r.status, 200)
const { code } = await r.json()
assert.match(code, CODE_RE)
assert.equal((await readCode(env, 'header ' + code + ' rest')).valid, true)
assert.equal((await readCode(env, code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A'))).valid, false, 'edited code fails')
assert.equal((await readCode({ SESSION_SECRET: 'other' }, code)).valid, false, 'code from another secret fails')
assert.equal(await readCode(env, 'no code here'), null)

// 20 downloads in a day flags the member
for (let i = 0; i < 19; i++) await download.onRequestPost({ request: req('/api/download', { cookie: maker, body: { tool: 'spiral-studio', item: 'file ' + i } }), env })

// Paywall hits: anyone, known tools only
assert.equal((await paywall.onRequestPost({ request: req('/api/paywall', { body: { tool: 'spiral-studio' } }), env })).status, 200)
assert.equal((await paywall.onRequestPost({ request: req('/api/paywall', { cookie: free, body: { tool: 'fidget-studio' } }), env })).status, 200)
assert.equal((await paywall.onRequestPost({ request: req('/api/paywall', { body: { tool: 'evil' } }), env })).status, 400)

// Report: Neil only
assert.equal((await report.onRequestGet({ request: req('/api/downloads', { cookie: maker }), env })).status, 403)
const rep = await (await report.onRequestGet({ request: req('/api/downloads?days=3', { cookie: neil }), env })).json()
assert.equal(rep.daily.length, 3)
assert.equal(rep.daily[0].downloads, 20)
assert.equal(rep.daily[0].paywall, 2)
assert.equal(rep.daily[0].byTool['spiral-studio'].downloads, 19)
assert.equal(rep.members.length, 1)
assert.equal(rep.members[0].name, 'Mia Maker')
assert.match(rep.members[0].flag, /20 downloads in one day/)
assert.equal(rep.recent.length, 20)

// Code check: Neil only, says who downloaded it
assert.equal((await check.onRequestGet({ request: req('/api/check-code?code=' + code, { cookie: maker }), env })).status, 403)
const c = await (await check.onRequestGet({ request: req('/api/check-code?code=' + encodeURIComponent('xx ' + code), { cookie: neil }), env })).json()
assert.deepEqual([c.valid, c.recorded, c.name, c.tool, c.item], [true, true, 'Mia Maker', 'fidget-studio', 'Star 16 rings'])
const bad = await (await check.onRequestGet({ request: req('/api/check-code?code=NHD1-20261222-abcdef-ZZZZZZ', { cookie: neil }), env })).json()
assert.equal(bad.valid, false)
assert.equal((await (await check.onRequestGet({ request: req('/api/check-code?code=hello', { cookie: neil }), env })).json()).found, false)

console.log('downloads: all tests passed')
