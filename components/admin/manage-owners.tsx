'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertCircle, CheckCircle2, KeyRound, Search, Users } from 'lucide-react'
import { EmptyState, PageHeader, Panel, PanelHeader } from '@/components/section'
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
import { cn } from '@/lib/utils'

export interface OwnerRow {
  userId: string
  fullName: string
  email: string | null
  phoneNumber: string | null
  shopId: string
  shopName: string
  shopCode: string
  shopStatus: 'active' | 'suspended' | 'deleted'
}

export function ManageOwners({ owners }: { owners: OwnerRow[] }) {
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<OwnerRow | null>(null)
  const [tempPassword, setTempPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [recoveryLink, setRecoveryLink] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )

  const query = search.trim().toLowerCase()
  const filtered = owners.filter(
    (o) =>
      query.length === 0 ||
      o.fullName.toLowerCase().includes(query) ||
      (o.email ?? '').toLowerCase().includes(query) ||
      o.shopName.toLowerCase().includes(query) ||
      o.shopCode.toLowerCase().includes(query),
  )

  async function triggerReset(mode: 'recovery_link' | 'temporary_password') {
    if (!target || !target.email) return
    setBusy(true)
    setFeedback(null)
    setRecoveryLink(null)
    try {
      const res = await fetch('/api/admin/owners/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerUserId: target.userId,
          ownerEmail: target.email,
          mode,
          temporaryPassword: mode === 'temporary_password' ? tempPassword : undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Password reset failed.' })
        return
      }
      if (mode === 'temporary_password') {
        setTempPassword('')
        setFeedback({
          type: 'success',
          text: `Password updated for ${target.email}.`,
        })
        setTarget(null)
      } else {
        setRecoveryLink(json.actionLink ?? null)
        setFeedback({
          type: 'success',
          text: `Recovery link generated for ${target.email}.`,
        })
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error resetting password.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Manage Shop Owners"
        description="View shop owner accounts and initiate secure password resets."
      />

      {feedback ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-sm font-medium',
            feedback.type === 'success'
              ? 'border-success/25 bg-success-soft text-success'
              : 'border-destructive/20 bg-danger-soft text-destructive',
          )}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <Panel>
        <PanelHeader
          title={`${filtered.length} shop ${filtered.length === 1 ? 'owner' : 'owners'}`}
          description="Each owner is authenticated via Supabase Auth and isolated to their assigned shop."
          actions={
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search owner or shop"
                aria-label="Search shop owners"
                className="h-9 bg-card pl-8"
              />
            </div>
          }
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="size-5" aria-hidden="true" />}
            title="No shop owners found"
            description="Shop owners appear here automatically when you create a new shop."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium sm:pl-5">Owner</th>
                  <th className="px-3 py-2.5 font-medium">Assigned Shop</th>
                  <th className="hidden px-3 py-2.5 font-medium md:table-cell">Mobile</th>
                  <th className="px-3 py-2.5 font-medium">Shop Status</th>
                  <th className="px-4 py-2.5 text-right font-medium sm:pr-5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((owner) => (
                  <tr key={`${owner.userId}-${owner.shopId}`} className="hover:bg-muted/40">
                    <td className="px-4 py-3 sm:pl-5">
                      <p className="font-medium text-foreground">{owner.fullName}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {owner.email ?? '—'}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/shops/${owner.shopId}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {owner.shopName}
                      </Link>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                        {owner.shopCode}
                      </p>
                    </td>
                    <td className="tabular hidden px-3 py-3 text-xs text-muted-foreground md:table-cell">
                      {owner.phoneNumber || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          'inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium',
                          owner.shopStatus === 'active'
                            ? 'border-success/25 bg-success-soft text-success'
                            : 'border-destructive/20 bg-danger-soft text-destructive',
                        )}
                      >
                        {owner.shopStatus === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right sm:pr-5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 px-3"
                        onClick={() => {
                          setTarget(owner)
                          setRecoveryLink(null)
                          setTempPassword('')
                        }}
                      >
                        <KeyRound className="size-3.5" aria-hidden="true" />
                        Reset password
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) setTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset password for {target?.fullName}</DialogTitle>
            <DialogDescription>
              Account: {target?.email} ({target?.shopName})
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => triggerReset('recovery_link')}
              className="h-10 gap-1.5"
            >
              <KeyRound className="size-4" aria-hidden="true" />
              Generate one-time recovery link
            </Button>

            {recoveryLink ? (
              <div className="rounded-lg border border-primary/20 bg-info-soft p-3">
                <p className="text-xs font-medium text-accent-foreground">
                  Share this one-time link with the shop owner:
                </p>
                <code className="mt-1 block truncate font-mono text-[11px] text-foreground">
                  {recoveryLink}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="mt-2"
                  onClick={() => navigator.clipboard.writeText(recoveryLink)}
                >
                  Copy link
                </Button>
              </div>
            ) : null}

            <div className="border-t border-border pt-3">
              <label htmlFor="owner-temp-pw" className="text-xs font-medium text-foreground">
                Or set a temporary password (min 8 characters)
              </label>
              <Input
                id="owner-temp-pw"
                type="password"
                autoComplete="new-password"
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                placeholder="Temporary password"
                className="mt-1.5 h-10 bg-card"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 px-3.5"
              onClick={() => setTarget(null)}
            >
              Close
            </Button>
            <Button
              type="button"
              disabled={busy || tempPassword.length < 8}
              className="h-9 px-3.5"
              onClick={() => triggerReset('temporary_password')}
            >
              Set temporary password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
