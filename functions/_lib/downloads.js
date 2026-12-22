// Download codes and paywall counts, so Neil can see who downloads what and spot files that skipped the paywall.
//
// Every paid download gets a code such as NHD1-20261222-k7m2qp-Ab3xY9 (date, random id, signature).
// The tools write it into the file (STL header, 3MF metadata, a text file in ZIPs). A file found online
// with no code, or a code that fails the signature, did not come through a paid download.
// Storage (KV "MEMBERS"): dl:<date>:<id> and pw:<date>:<tool>:<id>, with the details kept as key metadata
// so the report can list a day with one call and no extra reads.
import { hmac, json } from './members.js'

export const TOOLS = ['fidget-studio', 'spiral-studio']
export const CODE_RE = /NHD1-(\d{8})-([a-z2-9]{6})-([A-Za-z0-9]{6})/
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export const FLAG_PER_DAY = 15 // more downloads than this by one member in one day looks like sharing
export const FLAG_PER_MONTH = 60

export const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')
export const isCreator = session => !!session?.tiers?.includes('creator')
export const clip = (v, n = 60) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n)

export function randomId() {
  const b = crypto.getRandomValues(new Uint8Array(6))
  return [...b].map(x => ALPHABET[x % ALPHABET.length]).join('')
}

export const signature = async (env, date, id) => (await hmac(env.SESSION_SECRET, 'dl:' + date + '-' + id)).replace(/[^A-Za-z0-9]/g, '').slice(0, 6)

export async function makeCode(env) {
  const date = day(), id = randomId()
  return { date, id, code: `NHD1-${date}-${id}-${await signature(env, date, id)}` }
}

// { valid, date, id } — valid means the signature matches, so the code came from this site.
export async function readCode(env, text) {
  const m = String(text || '').match(CODE_RE)
  if (!m) return null
  const [, date, id, sig] = m
  return { code: m[0], date, id, valid: sig === (await signature(env, date, id)) }
}

export const status = (data, code) =>
  new Response(JSON.stringify(data), { status: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function listAll(kv, prefix) {
  const keys = []
  let cursor
  do {
    const page = await kv.list({ prefix, cursor })
    keys.push(...page.keys)
    cursor = page.list_complete ? null : page.cursor
  } while (cursor)
  return keys
}

export { json }
