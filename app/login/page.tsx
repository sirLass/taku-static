'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useConvex } from 'convex/react'
import { Loader2, LockKeyhole } from 'lucide-react'
import { api } from '@/convex/_generated/api'
import { readAdminSession, saveAdminSession } from '@/lib/admin-session'

export default function LoginPage() {
  const convex = useConvex()
  const router = useRouter()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Already signed in? Skip the form.
  useEffect(() => {
    if (readAdminSession()) router.replace('/admin/waitlist')
  }, [router])

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!password || loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await convex.mutation(api.admin.login, { username, key: password })
      if (res.ok) {
        saveAdminSession({ token: res.token, expiresAt: res.expiresAt })
        router.replace('/admin/waitlist')
      } else {
        setError(res.error === 'too-many-attempts' ? 'Too many attempts. Try again in 10 minutes.' : 'Wrong username or password.')
      }
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-24">
      <p className="eyebrow">Taku admin</p>
      <h1 className="mt-3 font-sora text-2xl font-semibold tracking-tight sm:text-3xl">Sign in</h1>
      <p className="mt-3 text-sm leading-6 text-foreground/60">
        Enter the admin password to open the waitlist dashboard.
      </p>
      <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
        <label className="flex flex-col gap-2 text-xs font-medium">
          Username
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="admin"
            className="field"
            autoComplete="username"
          />
        </label>
        <label className="flex flex-col gap-2 text-xs font-medium">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Admin password"
            className="field"
            autoComplete="current-password"
            autoFocus
          />
        </label>
        <button
          type="submit"
          disabled={loading || !password || !username}
          className="flex items-center justify-center gap-2 rounded-full bg-[#4CAF70] px-5 py-3.5 text-sm font-semibold text-[#0F1114] transition hover:bg-[#2E7D54] disabled:opacity-60"
        >
          {loading ? <Loader2 className="animate-spin" size={16} /> : <LockKeyhole size={16} />}
          Sign in
        </button>
        {error && (
          <p role="alert" className="text-xs text-foreground/65">
            {error}
          </p>
        )}
      </form>
      <p className="mt-8 text-xs text-foreground/35">
        Sessions expire after 12 hours. The admin password is the <code className="rounded bg-foreground/5 px-1.5 py-0.5 text-accent">ADMIN_KEY</code> on your Convex deployment.
      </p>
    </main>
  )
}
