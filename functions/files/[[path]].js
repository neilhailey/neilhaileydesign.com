import { current, rank } from '../_lib/members.js'

// Members-only downloads. library.json says which plan each file needs; the files live in the private R2 bucket.
export async function onRequestGet({ request, env, params }) {
  const key = [].concat(params.path || []).join('/')
  const lib = await (await env.ASSETS.fetch(new URL('/library.json', request.url))).json()
  const item = lib.models.find(m => (m.files || []).some(f => f.key === key))
  if (!item) return new Response('Not found', { status: 404 })

  const { session, refreshed } = await current(env, request)
  // Early access: until early_until (YYYY-MM-DD), only Print Farm members can download the model.
  const today = new Date().toISOString().slice(0, 10)
  const need = item.early_until && today < item.early_until ? 'farm' : item.plan || 'maker'
  if (need !== 'public' && (!session || rank(session.plan) < rank(need))) {
    const back = '/members/?need=' + need + '&model=' + encodeURIComponent(item.id)
    return new Response(null, { status: 302, headers: { Location: session ? back : '/api/login?next=' + encodeURIComponent(back) } })
  }
  const obj = await env.LIBRARY.get(key)
  if (!obj) return new Response('File missing, Neil has been told.', { status: 404 })
  const headers = new Headers({
    'Content-Disposition': `attachment; filename="${key.split('/').pop()}"`,
    'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
    'Cache-Control': 'private, no-store',
  })
  if (refreshed) headers.append('Set-Cookie', refreshed)
  return new Response(obj.body, { headers })
}
