import { cookie, identify, setCookie, startSession, tokens, redirectUri } from '../_lib/members.js'

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url)
  const [state, back = '/members/'] = (cookie(request, 'nhd_state') || '').split('|')
  if (!state || url.searchParams.get('state') !== state || !url.searchParams.get('code'))
    return new Response('Login expired. Please try again from the members page.', { status: 400 })
  try {
    const t = await tokens(env, { grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: redirectUri(request) })
    const who = await identify(env, t.access_token)
    const headers = new Headers({ Location: back })
    headers.append('Set-Cookie', await startSession(env, who, t.refresh_token))
    headers.append('Set-Cookie', setCookie('nhd_state', '', 0))
    return new Response(null, { status: 302, headers })
  } catch (e) {
    return new Response('Could not reach Patreon. Please try again in a minute.', { status: 502 })
  }
}
