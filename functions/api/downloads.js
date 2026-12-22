import { current } from '../_lib/members.js'
import { FLAG_PER_DAY, FLAG_PER_MONTH, day, isCreator, listAll, status } from '../_lib/downloads.js'

// Neil's download report: daily downloads and paywall hits, downloads per member, and members who look like they share files.
export async function onRequestGet({ request, env }) {
  const { session } = await current(env, request)
  if (!isCreator(session)) return status({ error: 'Only Neil can see this report.', loggedIn: !!session }, 403)
  const days = Math.min(90, Math.max(1, Number(new URL(request.url).searchParams.get('days')) || 30))
  const dates = Array.from({ length: days }, (_, i) => day(Date.now() - i * 864e5))
  const daily = [], members = new Map(), recent = []
  for (const date of dates) {
    const [dl, pw] = await Promise.all([listAll(env.MEMBERS, `dl:${date}:`), listAll(env.MEMBERS, `pw:${date}:`)])
    const row = { date, downloads: dl.length, paywall: pw.length, byTool: {} }
    for (const k of pw) { const t = k.name.split(':')[2]; row.byTool[t] = row.byTool[t] || { downloads: 0, paywall: 0 }; row.byTool[t].paywall++ }
    for (const k of dl) {
      const m = k.metadata || {}
      row.byTool[m.t] = row.byTool[m.t] || { downloads: 0, paywall: 0 }; row.byTool[m.t].downloads++
      const who = members.get(m.u) || { uid: m.u, name: m.n, plan: m.p, downloads: 0, days: {}, tools: {} }
      who.downloads++; who.days[date] = (who.days[date] || 0) + 1; who.tools[m.t] = (who.tools[m.t] || 0) + 1; who.name = who.name || m.n
      members.set(m.u, who)
      recent.push({ date, id: k.name.split(':')[2], name: m.n, plan: m.p, tool: m.t, item: m.i, at: m.at })
    }
    daily.push(row)
  }
  const list = [...members.values()].map(w => {
    const maxDay = Math.max(...Object.values(w.days))
    const flag = maxDay > FLAG_PER_DAY ? `${maxDay} downloads in one day` : w.downloads > FLAG_PER_MONTH ? `${w.downloads} downloads in ${days} days` : ''
    return { uid: w.uid, name: w.name, plan: w.plan, downloads: w.downloads, maxDay, tools: w.tools, flag }
  }).sort((a, b) => !!b.flag - !!a.flag || b.downloads - a.downloads)
  recent.sort((a, b) => (b.at || 0) - (a.at || 0))
  return status({ days, daily, members: list, recent: recent.slice(0, 100), limits: { perDay: FLAG_PER_DAY, perPeriod: FLAG_PER_MONTH } }, 200)
}
