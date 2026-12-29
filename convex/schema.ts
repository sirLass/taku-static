import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
  waitlist: defineTable({
    email: v.string(),
    name: v.optional(v.string()),
    student: v.optional(v.boolean()),
    createdAt: v.number(),
  }).index('by_email', ['email']),
  adminSessions: defineTable({
    createdAt: v.number(),
    expiresAt: v.number(),
  }),
  loginThrottle: defineTable({
    attempts: v.number(),
    windowStart: v.number(),
  }),
})
