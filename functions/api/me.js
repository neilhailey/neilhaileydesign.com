import { current, features, json } from '../_lib/members.js'

// What the visitor can use. Tools and the members page call this.
export async function onRequestGet({ request, env }) {
  const { session, refreshed } = await current(env, request)
  const plan = session?.plan || 'none'
  const body = { loggedIn: !!session, name: session?.name || null, plan, tiers: session?.tiers || [], features: features(plan) }
  return json(body, refreshed ? { 'Set-Cookie': refreshed } : {})
}
