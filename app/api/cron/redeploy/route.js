// The nightly job that starts a production deploy. A deploy runs the build, and the
// build gets new street tree data (scripts/build-trees.mjs), so the Nearby Trees app
// has data that is at most one day old. vercel.json starts the job.
//
// Vercel sends `Authorization: Bearer <CRON_SECRET>`. The job starts the deploy with
// a Vercel deploy hook, whose address is in DEPLOY_HOOK_URL. See README.md.

import { plan } from './redeploy.js'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request) {
  const { status, body, hook } = plan({
    authorization: request.headers.get('authorization'),
    cronSecret: process.env.CRON_SECRET,
    hookUrl: process.env.DEPLOY_HOOK_URL,
  })
  if (!hook) {
    if (status !== 401) console.error('redeploy:', body.error)
    return Response.json(body, { status })
  }
  try {
    const res = await fetch(hook, { method: 'POST', cache: 'no-store' })
    if (!res.ok) throw new Error(`The deploy hook answered ${res.status}.`)
    const { job } = await res.json()
    console.log('redeploy: started', job?.id)
    return Response.json({ ok: true, job: job?.id ?? null })
  } catch (err) {
    console.error('redeploy:', err)
    return Response.json({ ok: false, error: err.message }, { status: 502 })
  }
}
