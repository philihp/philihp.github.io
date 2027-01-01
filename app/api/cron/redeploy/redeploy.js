// Pure part of the nightly deploy job: the decision about one request.

const HOOK_PREFIX = 'https://api.vercel.com/v1/integrations/deploy/'

// -> { status, body } when the job must not start a deploy, or { hook } when it can.
export const plan = ({ authorization, cronSecret, hookUrl }) =>
  !cronSecret
    ? { status: 503, body: { ok: false, error: 'CRON_SECRET is not set.' } }
    : authorization !== `Bearer ${cronSecret}`
      ? { status: 401, body: { ok: false, error: 'Unauthorized' } }
      : !hookUrl
        ? { status: 503, body: { ok: false, error: 'DEPLOY_HOOK_URL is not set.' } }
        : !hookUrl.startsWith(HOOK_PREFIX)
          ? { status: 503, body: { ok: false, error: 'DEPLOY_HOOK_URL is not a Vercel deploy hook.' } }
          : { hook: hookUrl }
