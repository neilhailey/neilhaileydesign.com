import { current, features } from '../_lib/members.js'
import { TOOLS, clip, makeCode, status } from '../_lib/downloads.js'

// A paid member is about to download a file from a tool: record it and hand back the code to write into the file.
export async function onRequestPost({ request, env }) {
  const { session, refreshed } = await current(env, request)
  const extra = refreshed ? { 'Set-Cookie': refreshed } : {}
  if (!session || !features(session.plan).library) return status({ error: 'A paid plan is needed to download files.' }, 403)
  let body = {}
  try { body = await request.json() } catch {}
  const tool = TOOLS.includes(body.tool) ? body.tool : 'other'
  const { date, id, code } = await makeCode(env)
  const meta = { u: clip(session.uid, 20), n: clip(session.name, 40), p: session.plan, t: tool, i: clip(body.item, 80), at: Date.now() }
  if (env.MEMBERS) await env.MEMBERS.put(`dl:${date}:${id}`, '', { metadata: meta })
  const res = status({ code }, 200)
  for (const [k, v] of Object.entries(extra)) res.headers.append(k, v)
  return res
}
