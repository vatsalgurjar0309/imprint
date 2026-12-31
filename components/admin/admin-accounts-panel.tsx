'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Panel, PanelHeader } from '@/components/section'
import { formatDateTime } from '@/lib/format'

export interface SuperAdminRow {
  id: string
  email: string
  fullName: string
  createdAt: string
}

export function AdminAccountsPanel({
  initialAdmins,
  currentUserId,
}: {
  initialAdmins: SuperAdminRow[]
  currentUserId: string
}) {
  const router = useRouter()
  const [admins, setAdmins] = useState<SuperAdminRow[]>(initialAdmins)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  // Add new Super Admin modal state
  const [addOpen, setAddOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [newAdminPassword, setNewAdminPassword] = useState('')
  const [showAddPw, setShowAddPw] = useState(false)
  const [addBusy, setAddBusy] = useState(false)

  // Reset Super Admin password modal state
  const [resetTarget, setResetTarget] = useState<SuperAdminRow | null>(null)
  const [resetPassword, setResetPassword] = useState('')
  const [showResetPw, setShowResetPw] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)

  async function handleCreateAdmin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFeedback(null)
    setAddBusy(true)
    try {
      const res = await fetch('/api/admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          fullName,
          email,
          password: newAdminPassword,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: json.error || 'Unable to add Super Admin.',
        })
        return
      }

      if (json.admin) {
        setAdmins((prev) => [...prev, json.admin as SuperAdminRow])
      }
      setFeedback({
        type: 'success',
        text: `Added backup Super Admin account ${email.trim().toLowerCase()}. Existing admin accounts remain unchanged.`,
      })
      setFullName('')
      setEmail('')
      setNewAdminPassword('')
      setAddOpen(false)
      router.refresh()
    } catch {
      setFeedback({
        type: 'error',
        text: 'Network error while creating Super Admin.',
      })
    } finally {
      setAddBusy(false)
    }
  }

  async function handleResetPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!resetTarget) return
    setFeedback(null)
    setResetBusy(true)
    try {
      const res = await fetch('/api/admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset_password',
          userId: resetTarget.id,
          newPassword: resetPassword,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: json.error || 'Unable to update password.',
        })
        return
      }

      setFeedback({
        type: 'success',
        text: `Password updated for ${resetTarget.email}. Other Super Admin accounts were not affected.`,
      })
      setResetPassword('')
      setResetTarget(null)
      router.refresh()
    } catch {
      setFeedback({
        type: 'error',
        text: 'Network error while resetting password.',
      })
    } finally {
      setResetBusy(false)
    }
  }

  return (
    <>
      <Panel>
        <PanelHeader
          title="Super Admin & Backup Accounts"
          description="Keep a dedicated emergency backup admin login. Resetting one admin password never affects other Super Admin accounts."
          actions={
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => {
                setFeedback(null)
                setAddOpen(true)
              }}
            >
              <UserPlus className="size-3.5" aria-hidden="true" />
              Add Admin User
            </Button>
          }
        />

        {feedback ? (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={
              feedback.type === 'error'
                ? 'mx-4 mt-4 flex items-center gap-2 rounded-lg border border-destructive/20 bg-danger-soft px-3.5 py-2.5 text-sm text-destructive sm:mx-5'
                : 'mx-4 mt-4 flex items-center gap-2 rounded-lg border border-success/25 bg-success-soft px-3.5 py-2.5 text-sm text-success sm:mx-5'
            }
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        ) : null}

        <div className="divide-y divide-border">
          {admins.map((adm) => {
            const isSelf = adm.id === currentUserId
            return (
              <div
                key={adm.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                    <ShieldCheck className="size-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-foreground">
                        {adm.fullName || adm.email}
                      </p>
                      {isSelf ? (
                        <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                          Current Session
                        </span>
                      ) : (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          Backup Admin
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{adm.email}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Created {formatDateTime(new Date(adm.createdAt).getTime())}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0 gap-1.5"
                  onClick={() => {
                    setFeedback(null)
                    setResetPassword('')
                    setShowResetPw(false)
                    setResetTarget(adm)
                  }}
                >
                  <KeyRound className="size-3.5" aria-hidden="true" />
                  Reset Password
                </Button>
              </div>
            )
          })}
        </div>
      </Panel>

      {/* Add new Super Admin dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Super Admin / Backup User</DialogTitle>
            <DialogDescription>
              Create an independent Super Admin account using a separate email. Your
              existing admin credentials stay untouched.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateAdmin} className="flex flex-col gap-3.5 py-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-admin-name" className="text-xs font-medium text-foreground">
                Full Name *
              </label>
              <Input
                id="new-admin-name"
                autoComplete="off"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Emergency Admin"
                className="h-9 bg-card"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-admin-email" className="text-xs font-medium text-foreground">
                Admin Email *
              </label>
              <Input
                id="new-admin-email"
                type="email"
                autoComplete="off"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="backup-admin@yourdomain.com"
                className="h-9 bg-card"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-admin-pw" className="text-xs font-medium text-foreground">
                Password (min 8 characters) *
              </label>
              <div className="relative">
                <Input
                  id="new-admin-pw"
                  type={showAddPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="Enter strong password"
                  className="h-9 bg-card pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowAddPw((prev) => !prev)}
                  aria-label={showAddPw ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showAddPw ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={addBusy || newAdminPassword.length < 8}
              >
                {addBusy ? 'Creating…' : 'Create Admin'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Super Admin password dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Admin Password</DialogTitle>
            <DialogDescription>
              Set a new password for <strong>{resetTarget?.email}</strong>. Other Super
              Admin / backup accounts will keep their existing passwords.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="flex flex-col gap-3.5 py-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reset-admin-pw" className="text-xs font-medium text-foreground">
                New Password (min 8 characters) *
              </label>
              <div className="relative">
                <Input
                  id="reset-admin-pw"
                  type={showResetPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="h-9 bg-card pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPw((prev) => !prev)}
                  aria-label={showResetPw ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showResetPw ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={resetBusy || resetPassword.length < 8}
              >
                {resetBusy ? 'Updating…' : 'Update Password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
