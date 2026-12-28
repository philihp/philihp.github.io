// Checks the nightly deploy job (app/api/cron/redeploy).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { plan } from '../app/api/cron/redeploy/redeploy.js'

const HOOK = 'https://api.vercel.com/v1/integrations/deploy/prj_x/abc'
const good = { authorization: 'Bearer s3', cronSecret: 's3', hookUrl: HOOK }

test('a request from the Vercel scheduler starts a deploy', () => {
  assert.deepEqual(plan(good), { hook: HOOK })
})

test('all other requests start nothing', () => {
  assert.equal(plan({ ...good, authorization: null }).status, 401)
  assert.equal(plan({ ...good, authorization: 'Bearer wrong' }).status, 401)
  // Without a secret, the address is open to all, so the job refuses.
  assert.equal(plan({ ...good, cronSecret: undefined, authorization: 'Bearer undefined' }).status, 503)
  assert.equal(plan({ ...good, hookUrl: undefined }).status, 503)
  assert.equal(plan({ ...good, hookUrl: 'https://example.com/hook' }).status, 503)
})

test('vercel.json starts the job one time each day', () => {
  const { crons } = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  assert.deepEqual(crons.map(c => c.path), ['/api/cron/redeploy'])
  assert.match(crons[0].schedule, /^\d+ \d+ \* \* \*$/)
})
