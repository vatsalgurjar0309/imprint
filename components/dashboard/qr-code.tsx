'use client'

import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import { Check, Copy, Download, Printer } from 'lucide-react'
import { LogoMark } from '@/components/logo'
import { useStore } from '@/components/store-provider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { PageHeader, Panel, PanelHeader } from '@/components/section'

export function QrCodePage() {
  const { shop, settings } = useStore()
  const [origin, setOrigin] = useState('')
  const [copied, setCopied] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const [posterOpen, setPosterOpen] = useState(false)
  const qrCanvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const shopUrl = `${origin || 'https://printflow.app'}/shop/${shop.slug}`
  const displayUrl = shopUrl.replace(/^https?:\/\//, '')

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shopUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function downloadQr() {
    const canvas = qrCanvasRef.current
    if (!canvas) return
    const link = document.createElement('a')
    link.href = canvas.toDataURL('image/png')
    link.download = `${shop.slug}-qr-code.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setDownloaded(true)
    window.setTimeout(() => setDownloaded(false), 2000)
  }

  function printPoster() {
    document.body.classList.add('printing-poster')
    const cleanup = () => {
      document.body.classList.remove('printing-poster')
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    window.print()
    window.setTimeout(cleanup, 3000)
  }

  function PosterPreview({ printable }: { printable?: boolean }) {
    return (
      <div
        id={printable ? 'qr-poster' : undefined}
        className="mx-auto w-full max-w-[320px] overflow-hidden rounded-xl border border-border bg-[#132542] text-center text-white shadow-md"
      >
        <div className="h-1.5 w-full bg-brand-gold" aria-hidden="true" />
        <div className="px-6 py-7">
          <div className="flex justify-center">
            <LogoMark inverted className="size-9" />
          </div>
          <h3 className="mt-3 text-xl leading-snug font-semibold tracking-tight text-balance text-white">
            Scan to Upload &amp; Print
          </h3>
          <p className="mt-1 text-xs text-slate-300">
            Use your phone camera. No app needed.
          </p>

          <div className="mt-4 flex justify-center">
            <div className="rounded-xl bg-white p-3.5 shadow-sm">
              <QRCodeSVG
                value={shopUrl}
                size={156}
                level="M"
                fgColor="#132542"
                bgColor="#ffffff"
                marginSize={0}
                title={`QR code to order prints from ${shop.name}`}
              />
            </div>
          </div>

          <p className="mt-4 text-sm font-semibold text-brand-gold">{shop.name}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
            {shop.address}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/12 pt-3 text-[11px] leading-snug text-slate-300">
            <p>
              <span className="block font-mono text-xs font-semibold text-white">1</span>
              Scan QR
            </p>
            <p>
              <span className="block font-mono text-xs font-semibold text-white">2</span>
              Upload file
            </p>
            <p>
              <span className="block font-mono text-xs font-semibold text-white">3</span>
              Collect prints
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="QR Code"
        description="Your shop’s unique QR code opens the customer ordering page. Download it, share the link, or print the counter poster."
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Panel>
          <PanelHeader
            title="Your shop QR code"
            description="Customers scan this code to open your ordering page and upload documents."
          />
          <div className="flex flex-col gap-6 p-4 sm:flex-row sm:p-5">
            <div className="flex shrink-0 justify-center sm:justify-start">
              <div className="inline-flex rounded-xl border border-border bg-background p-4">
                <QRCodeCanvas
                  ref={qrCanvasRef}
                  value={shopUrl}
                  size={512}
                  level="M"
                  fgColor="#1f2328"
                  bgColor="#ffffff"
                  marginSize={2}
                  style={{ width: 200, height: 200 }}
                  aria-label={`QR code linking to ${shop.name}`}
                />
              </div>
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Shop name</p>
                <p className="mt-0.5 text-base font-semibold text-foreground">{shop.name}</p>
              </div>

              <div>
                <p className="text-xs font-medium text-muted-foreground">Shop URL</p>
                <p className="mt-1 rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-xs break-all text-foreground">
                  {displayUrl}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  className="h-9 gap-1.5 px-3.5"
                  onClick={downloadQr}
                >
                  {downloaded ? (
                    <Check className="size-4" aria-hidden="true" />
                  ) : (
                    <Download className="size-4" aria-hidden="true" />
                  )}
                  {downloaded ? 'Downloaded' : 'Download QR Code'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1.5 px-3.5"
                  onClick={copyLink}
                >
                  {copied ? (
                    <Check className="size-4 text-success" aria-hidden="true" />
                  ) : (
                    <Copy className="size-4" aria-hidden="true" />
                  )}
                  {copied ? 'Link copied' : 'Copy Shop Link'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1.5 px-3.5"
                  onClick={() => setPosterOpen(true)}
                >
                  <Printer className="size-4" aria-hidden="true" />
                  Print QR Code
                </Button>
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">
                Place the poster where customers can see it before they reach the counter.
                Scanning opens your shop page directly — no app or login required.
              </p>

              {settings.requirePresenceCheck && settings.counterPin ? (
                <div className="rounded-lg border border-primary/25 bg-info-soft px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-foreground">
                    Today&apos;s Counter Code:{' '}
                  </span>
                  <span className="font-mono text-sm font-bold tracking-widest text-primary">
                    {settings.counterPin}
                  </span>
                  <p className="mt-0.5 text-muted-foreground">
                    Customers whose GPS is unavailable indoors can enter this 4-digit code.
                  </p>
                </div>
              ) : null}
              <p role="status" aria-live="polite" className="sr-only">
                {copied ? 'Shop link copied to clipboard' : ''}
              </p>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Counter poster preview"
            description="A minimal poster with your QR code, ready to print and display."
          />
          <div className="p-4 sm:p-5">
            <PosterPreview />
            <Button
              type="button"
              variant="outline"
              className="mt-4 h-10 w-full gap-1.5"
              onClick={() => setPosterOpen(true)}
            >
              <Printer className="size-4" aria-hidden="true" />
              Print QR Code
            </Button>
          </div>
        </Panel>
      </div>

      <Dialog open={posterOpen} onOpenChange={setPosterOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Print QR poster</DialogTitle>
            <DialogDescription>
              Only the poster below is sent to the printer. Choose A4 paper and 100% scale
              for best results.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-muted p-4">
            <PosterPreview printable />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-9 px-3.5"
              onClick={() => setPosterOpen(false)}
            >
              Close
            </Button>
            <Button type="button" className="h-9 gap-1.5 px-3.5" onClick={printPoster}>
              <Printer className="size-4" aria-hidden="true" />
              Print poster
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
