import { action } from './_generated/server'
import { internal } from './_generated/api'
import { v } from 'convex/values'

const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const BATCH_SIZE = 5

type SendResult = { configured: boolean; total: number; sent: number; failed: string[] }

// Sends a plain-text email to selected waitlist members (or everyone).
// Requires RESEND_API_KEY (and optionally EMAIL_FROM) as env vars
// on the Convex deployment: npx convex env set RESEND_API_KEY re_...
export const sendBulk = action({
  args: {
    token: v.string(),
    recipients: v.union(v.literal('all'), v.array(v.string())),
    subject: v.string(),
    message: v.string(),
  },
  handler: async (ctx, args): Promise<SendResult> => {
    const authorized = await ctx.runQuery(internal.admin.validateSession, { token: args.token })
    if (!authorized) throw new Error('Unauthorized')

    const subject = args.subject.trim()
    const message = args.message.trim()
    if (!subject || !message) throw new Error('Subject and message are required.')

    const targetEmails: string[] =
      args.recipients === 'all'
        ? await ctx.runQuery(internal.admin.listEmails)
        : args.recipients
    const emails: string[] = [...new Set(targetEmails.map((email) => email.trim().toLowerCase()).filter(Boolean))]

    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) {
      return { configured: false as const, total: emails.length, sent: 0, failed: [] as string[] }
    }

    const from = process.env.EMAIL_FROM ?? 'Taku <onboarding@resend.dev>'
    const failed: string[] = []
    let sent = 0
    for (let i = 0; i < emails.length; i += BATCH_SIZE) {
      const batch = emails.slice(i, i + BATCH_SIZE)
      await Promise.all(
        batch.map(async (email) => {
          try {
            const res = await fetch(RESEND_ENDPOINT, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ from, to: [email], subject, text: message }),
            })
            if (res.ok) sent++
            else failed.push(email)
          } catch {
            failed.push(email)
          }
        }),
      )
    }
    return { configured: true as const, total: emails.length, sent, failed }
  },
})
