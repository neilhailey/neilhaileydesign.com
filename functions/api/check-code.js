import { current } from '../_lib/members.js'
import { isCreator, readCode, status } from '../_lib/downloads.js'

// Neil pastes a download code (or the text found in a file): was it made by this site, and who downloaded it?
export async function onRequestGet({ request, env }) {
  const { session } = await current(env, request)
  if (!isCreator(session)) return status({ error: 'Only Neil can check codes.' }, 403)
  const found = await readCode(env, new URL(request.url).searchParams.get('code'))
  if (!found) return status({ found: false }, 200)
  if (!found.valid) return status({ found: true, valid: false, code: found.code }, 200)
  const rec = env.MEMBERS ? await env.MEMBERS.getWithMetadata(`dl:${found.date}:${found.id}`) : null
  const m = rec?.metadata
  return status({ found: true, valid: true, code: found.code, recorded: !!m, name: m?.n, uid: m?.u, plan: m?.p, tool: m?.t, item: m?.i, at: m?.at }, 200)
}
