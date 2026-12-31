import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  IndianRupee,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { buildUpiPaymentUri, fromPaise } from '@life-os/shared';
import { useCreateSplitSettlement } from '../../hooks/useSplitQueries.js';
import { formatINR } from '../../lib/utils.js';
import { Button, Input, Label, ResponsiveSheet, Skeleton } from '../ui/primitives.jsx';

const UPI_ID_RE = /^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$/;

export default function UpiSettleSheet({
  open,
  onOpenChange,
  groupId,
  debt,
  fromMember,
  toMember,
  onSettled,
}) {
  const createSettlement = useCreateSplitSettlement();

  const amountPaise = useMemo(() => {
    if (debt?.amount_paise !== undefined && debt?.amount_paise !== null) {
      return Math.max(0, Math.round(Number(debt.amount_paise) || 0));
    }
    if (debt?.amountPaise !== undefined && debt?.amountPaise !== null) {
      return Math.max(0, Math.round(Number(debt.amountPaise) || 0));
    }
    if (debt?.amount !== undefined && debt?.amount !== null) {
      return Math.max(0, Math.round((Number(debt.amount) || 0) * 100));
    }
    return 0;
  }, [debt]);

  const amountRupees = useMemo(() => {
    if (amountPaise > 0) {
      return fromPaise(amountPaise);
    }
    if (debt?.amount !== undefined && debt?.amount !== null) {
      return Number((Number(debt.amount) || 0).toFixed(2));
    }
    return 0;
  }, [debt, amountPaise]);

  const fromMemberId =
    fromMember?.id || debt?.from_member_id || debt?.fromMemberId || debt?.from || '';
  const toMemberId = toMember?.id || debt?.to_member_id || debt?.toMemberId || debt?.to || '';
  const fromName =
    fromMember?.display_name ||
    fromMember?.name ||
    debt?.from_name ||
    debt?.fromDisplayName ||
    'Member';
  const toName =
    toMember?.display_name || toMember?.name || debt?.to_name || debt?.toDisplayName || 'Payee';
  const savedUpiId = String(toMember?.upi_id || debt?.to_upi_id || debt?.toUpiId || '').trim();

  const [manualUpiId, setManualUpiId] = useState(savedUpiId);
  const [note, setNote] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState('');

  useEffect(() => {
    if (open) {
      setManualUpiId(savedUpiId);
      setNote(`SplitMoney: ${fromName} to ${toName}`);
      setQrDataUrl('');
      setQrError('');
    }
  }, [open, savedUpiId, fromName, toName]);

  const activeUpiId = manualUpiId.trim();
  const hasValidUpiId = UPI_ID_RE.test(activeUpiId);

  const upiUri = useMemo(() => {
    if (!hasValidUpiId || amountRupees <= 0) return '';
    const txNote = note.trim() || `SplitMoney: ${fromName} to ${toName}`;
    try {
      return buildUpiPaymentUri({
        upiId: activeUpiId,
        payeeName: toName,
        amountRupees,
        note: txNote,
      });
    } catch {
      return '';
    }
  }, [hasValidUpiId, amountRupees, activeUpiId, toName, fromName, note]);

  useEffect(() => {
    if (!open || !upiUri) {
      setQrDataUrl('');
      setQrError('');
      setQrLoading(false);
      return undefined;
    }

    let cancelled = false;
    setQrLoading(true);
    setQrError('');

    (async () => {
      try {
        const mod = await import('qrcode');
        const QRCode = mod.default || mod;
        const dataUrl = await QRCode.toDataURL(upiUri, { width: 220, margin: 2 });
        if (!cancelled) {
          setQrDataUrl(dataUrl);
        }
      } catch {
        if (!cancelled) {
          setQrError('Could not render QR code on this device.');
          setQrDataUrl('');
        }
      } finally {
        if (!cancelled) {
          setQrLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, upiUri]);

  async function handleCopy(text, label) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error(`Could not copy ${label.toLowerCase()}`);
    }
  }

  async function handleMarkSettled() {
    if (!groupId || !fromMemberId || !toMemberId || amountPaise <= 0) {
      toast.error('Missing settlement details.');
      return;
    }
    try {
      await createSettlement.mutateAsync({
        groupId,
        from_member_id: fromMemberId,
        to_member_id: toMemberId,
        amount_paise: amountPaise,
        amount: Number(amountRupees.toFixed(2)),
        note: note.trim() || `UPI settlement to ${toName}`,
      });
      toast.success(`Marked ${formatINR(amountRupees)} settled`);
      onOpenChange(false);
      if (typeof onSettled === 'function') {
        onSettled();
      }
    } catch (err) {
      toast.error(err?.message || 'Could not record settlement');
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Settle via UPI"
      description={`${fromName} pays ${toName}`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Settlement amount</p>
            <p
              data-testid="upi-settle-amount"
              className="mt-0.5 font-display text-2xl font-bold tabular-nums text-[var(--text)]"
            >
              {formatINR(amountRupees)}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2.5 py-1 text-[11px] font-semibold text-[var(--leaf-text)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Direct UPI · 0% Fee</span>
          </span>
        </div>

        {!savedUpiId && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[#F2A61D]/45 bg-[#F2A61D]/12 px-3.5 py-3 text-xs text-[var(--text)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#925E04] dark:text-[#FFD27D]"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">{toName} has no UPI ID saved yet</p>
              <p className="mt-0.5 text-[var(--text-muted)]">
                Enter their UPI ID below to generate a scannable QR &amp; deep-link, or click{' '}
                <strong>Mark Settled</strong> after paying manually.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="upi-settle-vpa">Payee UPI ID</Label>
            <Input
              id="upi-settle-vpa"
              value={manualUpiId}
              onChange={(e) => setManualUpiId(e.target.value)}
              placeholder="name@okaxis"
              autoComplete="off"
              spellCheck={false}
            />
            {activeUpiId && !hasValidUpiId && (
              <p className="mt-1 text-xs text-[var(--rose-text)]">
                Enter a valid UPI ID (e.g. friend@okicici)
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="upi-settle-note">Payment note</Label>
            <Input
              id="upi-settle-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Dinner split"
              maxLength={80}
            />
          </div>
        </div>

        {/* QR Code Display */}
        {upiUri ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
            {qrLoading ? (
              <Skeleton className="h-[220px] w-[220px] rounded-xl" />
            ) : qrError ? (
              <p className="text-xs text-[var(--rose-text)]">{qrError}</p>
            ) : qrDataUrl ? (
              <div className="rounded-xl bg-white p-2 shadow-sm">
                <img
                  src={qrDataUrl}
                  alt={`UPI QR code to pay ${toName} ${formatINR(amountRupees)}`}
                  width={220}
                  height={220}
                  className="h-[220px] w-[220px] rounded-lg"
                />
              </div>
            ) : null}
            <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Scan with GPay, PhonePe, Paytm, or BHIM</span>
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/40 px-4 py-6 text-center">
            <IndianRupee className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Add a valid UPI ID above to display a UPI QR code and open your UPI app.
            </p>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {upiUri && (
              <Button asChild variant="outline">
                <a href={upiUri}>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Open UPI App</span>
                </a>
              </Button>
            )}

            {activeUpiId && (
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCopy(activeUpiId, 'UPI ID')}
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy UPI ID</span>
              </Button>
            )}

            {upiUri && (
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCopy(upiUri, 'UPI Link')}
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy UPI Link</span>
              </Button>
            )}
          </div>

          <Button
            type="button"
            variant="leaf"
            disabled={createSettlement.isPending || amountPaise <= 0}
            onClick={handleMarkSettled}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{createSettlement.isPending ? 'Recording…' : 'Mark Settled'}</span>
          </Button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
