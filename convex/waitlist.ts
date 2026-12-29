import { mutation } from './_generated/server'
import { v } from 'convex/values'

// Public mutation called anonymously from the waitlist form.
// The client references it by string path: 'waitlist:submit'.
// Returns 'joined' | 'email-taken'.
export const submit = mutation({
  args: {
    email: v.string(),
    name: v.optional(v.string()),
    student: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    // One signup per email.
    const emailTaken = await ctx.db
      .query('waitlist')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .first()
    if (emailTaken) return 'email-taken'
    await ctx.db.insert('waitlist', {
      email: args.email,
      name: args.name,
      student: args.student,
      createdAt: Date.now(),
    })
    return 'joined'
  },
})
