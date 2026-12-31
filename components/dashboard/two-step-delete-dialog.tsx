'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2, ShieldAlert, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface TwoStepDeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmSummary: string
  busy?: boolean
  onConfirm: () => Promise<void> | void
}

export function TwoStepDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmSummary,
  busy = false,
  onConfirm,
}: TwoStepDeleteDialogProps) {
  const [step, setStep] = useState<1 | 2>(1)

  useEffect(() => {
    if (open) setStep(1)
  }, [open])

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!busy) {
          onOpenChange(nextOpen)
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        {step === 1 ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="size-4.5 text-warning" aria-hidden="true" />
                Step 1 of 2: {title}
              </DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>

            <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
              Customer names, phone numbers, order records, and payment history are{' '}
              <strong className="text-foreground">never deleted</strong> — only the
              uploaded customer files will be erased from storage.
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => setStep(2)}
              >
                Continue to final check
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <ShieldAlert className="size-4.5 shrink-0" aria-hidden="true" />
                Step 2 of 2: Final Confirmation
              </DialogTitle>
              <DialogDescription>{confirmSummary}</DialogDescription>
            </DialogHeader>

            <p className="rounded-lg border border-destructive/25 bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed font-medium text-destructive">
              Are you completely sure? Once deleted, these files cannot be recovered from
              storage.
            </p>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setStep(1)}
              >
                Go back
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => void onConfirm()}
                className="gap-1.5"
              >
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Deleting permanently…
                  </>
                ) : (
                  <>
                    <Trash2 className="size-4" aria-hidden="true" />
                    Yes, Delete Permanently
                  </>
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
