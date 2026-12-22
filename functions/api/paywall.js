import { current } from '../_lib/members.js'
import { TOOLS, day, randomId, status } from '../_lib/downloads.js'

// Someone hit the download paywall in a tool. The tools send this at most once per tool per browser session per day.
export async function onRequestPost({ request, env }) {
  let body = {}
  try { body = await request.json() } catch {}
  if (!TOOLS.includes(body.tool)) return status({ ok: false }, 400)
  const { session } = await current(env, request)
  if (env.MEMBERS) await env.MEMBERS.put(`pw:${day()}:${body.tool}:${randomId()}`, '', { metadata: { p: session?.plan || 'none', at: Date.now() } })
  return status({ ok: true }, 200)
}
