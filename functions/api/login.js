import { clean, redirectUri, setCookie } from '../_lib/members.js'

// Send the visitor to Patreon to approve "Log in with Patreon", then back to /api/callback.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url)
  const back = url.searchParams.get('next') || '/members/'
  const state = crypto.randomUUID()
  const auth = new URL((env.PATREON_BASE || 'https://www.patreon.com') + '/oauth2/authorize')
  auth.search = new URLSearchParams({
    response_type: 'code',
    client_id: clean(env.PATREON_CLIENT_ID),
    redirect_uri: redirectUri(request),
    scope: 'identity identity.memberships',
    state,
  })
  const headers = new Headers({ Location: auth.toString() })
  headers.append('Set-Cookie', setCookie('nhd_state', state + '|' + (back.startsWith('/') && !back.startsWith('//') ? back : '/members/'), 600))
  return new Response(null, { status: 302, headers })
}
