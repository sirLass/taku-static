'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useConvex } from 'convex/react'
import { AlertCircle, CheckCircle2, Loader2, LogOut, Mail, RefreshCw } from 'lucide-react'
import { api } from '@/convex/_generated/api'
import { clearAdminSession, readAdminSession, type AdminSession } from '@/lib/admin-session'

type Entry = { _id: string; email: string; name?: string; student?: boolean; createdAt?: number }
type SendResult = { configured: boolean; total: number; sent: number; failed: string[] }

const fmtDate = (t: number | undefined) =>
  t ? new Date(t).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'

export default function AdminWaitlistPage() {
  const convex = useConvex()
  const router = useRouter()
  const [session, setSession] = useState<AdminSession | null>(null)
  const [rows, setRows] = useState<Entry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [sendResult, setSendResult] = useState<SendResult | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)

  useEffect(() => {
    const current = readAdminSession()
    if (!current) {
      router.replace('/login')
      return
    }
    setSession(current)
  }, [router])

  const signOut = useCallback(async () => {
    if (session) {
      try {
        await convex.mutation(api.admin.logout, { token: session.token })
      } catch {
        // Session may already be gone; clearing locally is enough.
      }
    }
    clearAdminSession()
    router.replace('/login')
  }, [convex, router, session])

  const load = useCallback(async () => {
    if (!session) return
    setLoading(true)
    setError(null)
    try {
      const data = await convex.query(api.admin.list, { token: session.token })
      setRows(data)
      setSelected(new Set())
    } catch (e) {
      const text = e instanceof Error ? e.message : ''
      if (text.includes('Unauthorized')) {
        clearAdminSession()
        router.replace('/login')
        return
      }
      setError('Could not load entries. Is the Convex deployment pushed?')
    } finally {
      setLoading(false)
    }
  }, [convex, router, session])

  useEffect(() => {
    if (session) void load()
  }, [session, load])

  const allSelected = rows !== null && rows.length > 0 && selected.size === rows.length

  const toggleAll = () => {
    if (!rows) return
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.email)))
  }

  const toggleOne = (email: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(email)) next.delete(email)
      else next.add(email)
      return next
    })
  }

  const stats = useMemo(() => {
    const now = Date.now()
    const week = rows?.filter((r) => r.createdAt && now - r.createdAt < 7 * 24 * 60 * 60 * 1000).length ?? 0
    const students = rows?.filter((r) => r.student).length ?? 0
    return { total: rows?.length ?? 0, week, students }
  }, [rows])

  const recipientCount = allSelected ? (rows?.length ?? 0) : selected.size

  const send = async () => {
    if (!session || sending) return
    if (recipientCount === 0) {
      setSendError('Select at least one recipient.')
      return
    }
    if (!subject.trim() || !message.trim()) {
      setSendError('Add a subject and a message.')
      return
    }
    setSending(true)
    setSendError(null)
    setSendResult(null)
    try {
      const recipients = allSelected ? ('all' as const) : [...selected]
      const res = await convex.action(api.email.sendBulk, {
        token: session.token,
        recipients,
        subject,
        message,
      })
      setSendResult(res)
    } catch (e) {
      const text = e instanceof Error ? e.message : ''
      if (text.includes('Unauthorized')) {
        clearAdminSession()
        router.replace('/login')
        return
      }
      setSendError(text || 'Could not send the email.')
    } finally {
      setSending(false)
    }
  }

  if (!session) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-5">
        <Loader2 className="animate-spin text-accent" size={20} />
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-4xl px-5 pt-28 pb-28 sm:pt-32">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Taku admin</p>
          <h1 className="mt-3 font-sora text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Waitlist</h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 rounded-full border border-foreground/15 px-4 py-2 text-xs font-semibold text-foreground/80 transition hover:border-[#4CAF70]/50 hover:text-accent disabled:opacity-60"
          >
            {loading ? <Loader2 className="animate-spin" size={14} /> : <RefreshCw size={14} />} Refresh
          </button>
          <button
            onClick={() => void signOut()}
            className="flex items-center gap-2 rounded-full border border-foreground/15 px-4 py-2 text-xs font-semibold text-foreground/80 transition hover:border-red-400/60 hover:text-red-400"
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <span className="rounded-full border border-[#4CAF70]/25 bg-[#4CAF70]/10 px-3 py-1.5 text-xs font-medium text-accent">{stats.total} joined</span>
        <span className="rounded-full border border-foreground/10 px-3 py-1.5 text-xs font-medium text-foreground/60">{stats.students} students</span>
        <span className="rounded-full border border-foreground/10 px-3 py-1.5 text-xs font-medium text-foreground/60">{stats.week} in the last 7 days</span>
      </div>

      {error && (
        <p role="alert" className="mt-6 flex items-center gap-2 text-xs text-foreground/65">
          <AlertCircle size={14} /> {error}
        </p>
      )}

      <div className="mt-8 overflow-x-auto rounded-3xl border border-foreground/10 bg-surface">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead>
            <tr className="border-b border-foreground/10 text-[11px] font-semibold uppercase tracking-[.18em] text-foreground/45">
              <th className="w-12 px-5 py-4">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={!rows || rows.length === 0}
                  className="size-4 accent-[#4CAF70]"
                />
              </th>
              <th className="px-5 py-4 font-semibold">Email</th>
              <th className="px-5 py-4 font-semibold">Name</th>
              <th className="px-5 py-4 font-semibold">Student</th>
              <th className="px-5 py-4 font-semibold">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/8">
            {rows === null ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-foreground/45">
                  {loading ? 'Loading…' : 'Nothing loaded yet.'}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-foreground/45">
                  Nobody has joined yet.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r._id} className="transition hover:bg-foreground/[.03]">
                  <td className="px-5 py-4">
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.email}`}
                      checked={selected.has(r.email)}
                      onChange={() => toggleOne(r.email)}
                      className="size-4 accent-[#4CAF70]"
                    />
                  </td>
                  <td className="px-5 py-4 font-medium text-foreground">{r.email}</td>
                  <td className="px-5 py-4 text-foreground/65">{r.name?.trim() ? r.name : <span className="text-foreground/30">—</span>}</td>
                  <td className="px-5 py-4">
                    {r.student ? (
                      <span className="rounded-full bg-[#4CAF70]/15 px-2.5 py-1 text-[11px] font-semibold text-accent">Student</span>
                    ) : (
                      <span className="text-foreground/30">—</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-foreground/55">{fmtDate(r.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-foreground/40">Served straight from your Convex deployment. Refresh to see new signups.</p>

      <section className="mt-10 rounded-3xl border border-foreground/10 bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Email</p>
            <h2 className="mt-2 flex items-center gap-2 font-sora text-lg font-semibold tracking-tight">
              <Mail size={18} className="text-accent" /> Send to waitlist
            </h2>
          </div>
          <span className="rounded-full border border-foreground/10 px-3 py-1.5 text-xs font-medium text-foreground/60">
            {recipientCount === 0
              ? 'No recipients selected'
              : allSelected
                ? `All ${recipientCount} members`
                : `${recipientCount} selected`}
          </span>
        </div>

        <div className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-xs font-medium">
            Subject
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Your Taku beta invite"
              className="field"
              maxLength={200}
            />
          </label>
          <label className="flex flex-col gap-2 text-xs font-medium">
            Message
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Hi! You're in the Taku closed beta…"
              className="field min-h-32 resize-y"
              maxLength={5000}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => void send()}
              disabled={sending || recipientCount === 0}
              className="flex items-center justify-center gap-2 rounded-full bg-[#4CAF70] px-5 py-3 text-sm font-semibold text-[#0F1114] transition hover:bg-[#2E7D54] disabled:opacity-60"
            >
              {sending ? <Loader2 className="animate-spin" size={16} /> : <Mail size={16} />}
              {allSelected ? `Send to all ${recipientCount}` : `Send to ${recipientCount} selected`}
            </button>
            <p className="text-xs text-foreground/40">Plain text. Recipients get one email each.</p>
          </div>

          {sendError && (
            <p role="alert" className="flex items-start gap-2 text-xs text-foreground/65">
              <AlertCircle size={14} className="mt-0.5 shrink-0" /> {sendError}
            </p>
          )}
          {sendResult && !sendResult.configured && (
            <div role="status" className="flex items-start gap-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs text-foreground/70">
              <AlertCircle size={14} className="mt-0.5 shrink-0 text-amber-500" />
              <span>
                Email service isn’t configured yet, so nothing was sent. Set <code className="rounded bg-foreground/5 px-1.5 py-0.5 text-accent">RESEND_API_KEY</code> on your Convex deployment (<code className="rounded bg-foreground/5 px-1.5 py-0.5 text-accent">npx convex env set RESEND_API_KEY re_…</code>) and try again.
              </span>
            </div>
          )}
          {sendResult && sendResult.configured && (
            <div role="status" className="flex items-start gap-2 rounded-2xl border border-[#4CAF70]/30 bg-[#4CAF70]/10 p-4 text-xs text-foreground/70">
              <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-accent" />
              <span>
                Sent to {sendResult.sent} of {sendResult.total}.
                {sendResult.failed.length > 0 && ` Failed for: ${sendResult.failed.join(', ')}.`}
              </span>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
