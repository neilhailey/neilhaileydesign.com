import { setCookie } from '../_lib/members.js'

export async function onRequestGet() {
  return new Response(null, { status: 302, headers: { Location: '/', 'Set-Cookie': setCookie('nhd_s', '', 0) } })
}
