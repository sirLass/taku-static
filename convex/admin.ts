import { internalQuery, mutation, query } from './_generated/server'
import type { QueryCtx } from './_generated/server'
import type { Doc } from './_generated/dataModel'
import { v } from 'convex/values'

const SESSION_TTL_MS = 12 * 60 * 60 * 1000 // 12 hours
const MAX_LOGIN_ATTEMPTS = 5
const LOGIN_WINDOW_MS = 10 * 60 * 1000

// Resolves a session token (an adminSessions document id) to a live session.
async function sessionFor(ctx: QueryCtx, token: string): Promise<Doc<'adminSessions'> | null> {
  const id = ctx.db.normalizeId('adminSessions', token)
  if (!id) return null
  const session = await ctx.db.get(id)
  if (!session || session.expiresAt <= Date.now()) return null
  return session
}

// Admin sign-in. The username defaults to "admin" (ADMIN_USERNAME to override)
// and the password is the ADMIN_KEY env var on the deployment.
// Returns a short-lived session token instead of exposing the key to the client.
export const login = mutation({
  args: { username: v.string(), key: v.string() },
  handler: async (ctx, args) => {
    const adminKey = process.env.ADMIN_KEY
    if (!adminKey) throw new Error('ADMIN_KEY is not configured on this deployment.')
    const adminUsername = process.env.ADMIN_USERNAME ?? 'admin'
    const now = Date.now()
    const throttle = await ctx.db.query('loginThrottle').first()
    const inWindow = throttle !== null && throttle.windowStart + LOGIN_WINDOW_MS > now
    if (inWindow && throttle.attempts >= MAX_LOGIN_ATTEMPTS) {
      return { ok: false as const, error: 'too-many-attempts' as const }
    }
    if (args.username !== adminUsername || args.key !== adminKey) {
      if (throttle) {
        await ctx.db.patch(
          throttle._id,
          inWindow ? { attempts: throttle.attempts + 1 } : { attempts: 1, windowStart: now },
        )
      } else {
        await ctx.db.insert('loginThrottle', { attempts: 1, windowStart: now })
      }
      return { ok: false as const, error: 'invalid-key' as const }
    }
    if (throttle) await ctx.db.delete(throttle._id)
    // Housekeeping: drop expired sessions.
    const expired = await ctx.db
      .query('adminSessions')
      .filter((q) => q.lte(q.field('expiresAt'), now))
      .collect()
    for (const session of expired) await ctx.db.delete(session._id)
    const token = await ctx.db.insert('adminSessions', { createdAt: now, expiresAt: now + SESSION_TTL_MS })
    return { ok: true as const, token, expiresAt: now + SESSION_TTL_MS }
  },
})

export const logout = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId('adminSessions', args.token)
    if (id && (await ctx.db.get(id))) await ctx.db.delete(id)
    return null
  },
})

// Internal check used by actions (which can't touch the database directly).
export const validateSession = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, args) => (await sessionFor(ctx, args.token)) !== null,
})

// Admin-only waitlist listing, unlocked by a valid session token.
export const list = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    if (!(await sessionFor(ctx, args.token))) throw new Error('Unauthorized')
    return await ctx.db.query('waitlist').order('desc').collect()
  },
})

export const listEmails = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('waitlist').collect()
    return rows.map((row) => row.email)
  },
})
