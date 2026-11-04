import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import { ChevronLeft, ShieldCheck, Smartphone, Lock, RotateCw, AlertTriangle, Loader2, CheckCircle2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { isWithinThirtyMinutePaymentCutoff } from '@/utils/maintenance';

// Static demo GCash reference code — locked to downpayment amount
function generateRef(amount) {
  return `DEMO-${amount}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
}

export default function GCashPayment({ total, selectedDate, fulfillment, onPaid, onBack, onPaymentComplete, onBusyChange }) {
  const downpayment = Math.ceil(total / 2);
  const remainingBalance = total - downpayment;
  const isPickup = fulfillment?.type !== 'delivery';
  const [ref] = useState(() => generateRef(downpayment));
  const [paying, setPaying] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submissionError, setSubmissionError] = useState('');
  const [processingStage, setProcessingStage] = useState(1);
  const [progressPercent, setProgressPercent] = useState(0);
  const isCutoff = isWithinThirtyMinutePaymentCutoff();

  const isProcessing = paying || (submitting && !submitted && !submissionError);

  const submitOrder = async () => {
    setSubmitting(true);
    onBusyChange?.(true);
    setSubmissionError('');
    setProgressPercent(88);
    setProcessingStage(3);
    try {
      if (fulfillment !== undefined) {
        await onPaymentComplete?.(selectedDate, fulfillment);
      } else {
        await onPaymentComplete?.(selectedDate);
      }
      setProgressPercent(100);
      setSubmitted(true);
    } catch (error) {
      setSubmissionError(error.message || 'Could not send your order. Please retry.');
    } finally {
      setSubmitting(false);
      onBusyChange?.(false);
    }
  };

  const handlePay = () => {
    setPaying(true);
    onBusyChange?.(true);
    setProgressPercent(25);
    setProcessingStage(1);

    const t1 = setTimeout(() => {
      setProgressPercent(55);
      setProcessingStage(2);
    }, 550);

    const t2 = setTimeout(() => {
      setProgressPercent(80);
      setProcessingStage(3);
    }, 1150);

    const t3 = setTimeout(() => {
      setDone(true);
      setPaying(false);
      void submitOrder();
    }, 1750);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  };

  const openBakeryChat = async () => {
    setOpeningChat(true);
    setSubmissionError('');
    try {
      await onPaid?.();
    } catch (error) {
      setSubmissionError(error.message || 'Your order was submitted, but the bakery chat could not be opened. Please retry.');
    } finally {
      setOpeningChat(false);
    }
  };

  return (
    <div>
      <button onClick={onBack} disabled={paying || done} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-4 transition-colors disabled:opacity-40">
        <ChevronLeft className="w-3.5 h-3.5" /> Back to date selection
      </button>

      <p className="font-heading font-bold text-base mb-1">GCash demo</p>
      <p className="text-xs text-muted-foreground mb-4">
        This demo does not charge money. Pay the 50% reservation down payment to lock your date. Preparation time depends on how long the cake is set to be made (not constrained by 48 hours) — paying the remaining 50% balance 48 hours ahead keeps your selected schedule on time, while paying later still works as normal but will delay the schedule.
      </p>

      {/* Order summary */}
      <div className="bg-muted/40 rounded-xl p-4 mb-4 space-y-2">
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">Reservation date</span>
          <span className="font-medium">{selectedDate ? format(selectedDate, 'MMM d, yyyy') : '—'}</span>
        </div>
        <div className="flex justify-between text-xs pt-1 border-t border-border/40">
          <span className="text-muted-foreground">Total cake price</span>
          <span className="font-medium">₱{total}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">Remaining balance (48h ahead keeps schedule; later delays)</span>
          <span className="font-medium text-muted-foreground">₱{remainingBalance}</span>
        </div>
        <Separator className="opacity-40" />
        <div className="flex justify-between gap-3 text-sm font-bold">
          <div>
            <span>Down payment (50%)</span>
            <p className="text-[10px] text-muted-foreground font-normal">Locks calendar slot today</p>
          </div>
          <span className="shrink-0 text-primary">₱{downpayment}</span>
        </div>
      </div>

      {/* PayMongo / GCash UI */}
      {!isProcessing && !done && (
        <div className="border border-border rounded-2xl overflow-hidden mb-4">
          {/* PayMongo header */}
          <div className="bg-[#0040C1] px-4 py-3 flex items-center justify-between">
            <span className="text-white font-bold text-sm tracking-tight">PayMongo demo</span>
            <Lock className="w-3.5 h-3.5 text-white/70" />
          </div>

          <div className="p-4">
            {/* GCash option */}
            <div className="border-2 border-[#007DFF] bg-[#007DFF]/5 rounded-xl p-3 flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-[#007DFF] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-[#007DFF]">GCash</p>
                <p className="text-[10px] text-muted-foreground">Demo only · No GCash redirect or charge</p>
              </div>
              <div className="w-4 h-4 shrink-0 rounded-full border-2 border-[#007DFF] flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-[#007DFF]" />
              </div>
            </div>

            {/* Reference code */}
            <div className="bg-muted/50 rounded-lg px-3 py-2 mb-3">
              <p className="text-[10px] text-muted-foreground mb-0.5">Demo reference · Not a payment receipt</p>
              <p className="font-mono text-xs font-bold tracking-widest text-foreground break-all">{ref}</p>
            </div>

            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground mb-3">
              <ShieldCheck className="w-3 h-3 text-green-500 shrink-0" />
              Simulated payment • No money will be collected
            </div>

            {/* Payment terms & liability disclosure */}
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5 text-[10.5px] text-amber-900 dark:text-amber-200 leading-snug">
              <p className="font-semibold mb-0.5">⚠️ Fulfillment &amp; Payment Rules</p>
              <p>
                Paying this 50% down payment confirms your order slot. Preparation time depends on how long the cake is set to be made and is not constrained by 48 hours — you can pay the remaining balance (₱{total - downpayment}) 48 hours ahead to keep your selected schedule on time, or if paid later, the order will still proceed as the system does once paid, but the schedule will be delayed. The bakery will not release or deliver the cake without complete payment, and neither the platform nor the bakery is liable for non-fulfillment or delays due to unpaid balances.
              </p>
            </div>
          </div>
        </div>
      )}

      {isProcessing ? (
        <div
          role="status"
          aria-label="Processing simulated GCash payment"
          aria-live="polite"
          className="border border-[#007DFF]/30 bg-gradient-to-b from-[#007DFF]/10 via-[#007DFF]/5 to-transparent rounded-2xl p-5 mb-4 space-y-4 animate-in fade-in zoom-in-95 duration-200"
        >
          <div className="flex flex-col items-center text-center space-y-2.5">
            {/* Animated glowing spinner */}
            <div className="relative w-16 h-16 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-[#007DFF]/20 animate-ping opacity-60" />
              <div className="absolute inset-0 rounded-full border-4 border-dashed border-[#007DFF]/40 animate-spin [animation-duration:5s]" />
              <div className="w-12 h-12 rounded-full bg-[#007DFF] text-white flex items-center justify-center shadow-lg shadow-[#007DFF]/30">
                <Loader2 className="w-6 h-6 animate-spin text-white" />
              </div>
            </div>

            <div className="space-y-1">
              <h3 className="font-heading font-bold text-base text-foreground">
                {processingStage === 1
                  ? 'Connecting to GCash Gateway…'
                  : processingStage === 2
                  ? `Verifying Down Payment (₱${downpayment})…`
                  : 'Securing Cake Slot with Bakery…'}
              </h3>
              <p className="text-xs text-muted-foreground">
                Simulated GCash authorization in progress
              </p>
            </div>
          </div>

          {/* Visual Progress Bar */}
          <div className="space-y-1.5 bg-background/80 rounded-xl p-3 border border-border/50">
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#007DFF]" />
                <span>Processing Payment</span>
              </span>
              <span className="text-[#007DFF] font-bold">{progressPercent}%</span>
            </div>
            <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden p-0.5 border border-border/50">
              <div
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="bg-gradient-to-r from-[#007DFF] via-blue-500 to-emerald-500 h-full rounded-full transition-all duration-300 relative overflow-hidden"
                style={{ width: `${Math.max(10, progressPercent)}%` }}
              >
                <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent_0%,rgba(255,255,255,0.4)_50%,transparent_100%)] animate-pulse" />
              </div>
            </div>
          </div>

          {/* Micro-steps status */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className={`p-2 rounded-xl text-[10px] font-medium border transition-colors ${
              processingStage >= 1
                ? 'bg-[#007DFF]/10 border-[#007DFF]/30 text-[#007DFF]'
                : 'bg-muted/40 border-border/30 text-muted-foreground'
            }`}>
              <span className="block font-bold">1. Gateway</span>
              <span>Connected</span>
            </div>
            <div className={`p-2 rounded-xl text-[10px] font-medium border transition-colors ${
              processingStage >= 2
                ? 'bg-[#007DFF]/10 border-[#007DFF]/30 text-[#007DFF]'
                : 'bg-muted/40 border-border/30 text-muted-foreground'
            }`}>
              <span className="block font-bold">2. Payment</span>
              <span>{processingStage >= 2 ? 'Verified' : 'Pending'}</span>
            </div>
            <div className={`p-2 rounded-xl text-[10px] font-medium border transition-colors ${
              processingStage >= 3
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
                : 'bg-muted/40 border-border/30 text-muted-foreground'
            }`}>
              <span className="block font-bold">3. Booking</span>
              <span>{submitted ? 'Confirmed' : processingStage >= 3 ? 'Securing' : 'Queued'}</span>
            </div>
          </div>

          <p className="text-[11px] text-center text-muted-foreground flex items-center justify-center gap-1.5 pt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span>Please keep this window open while we secure your booking…</span>
          </p>
        </div>
      ) : done ? (
        <div className="text-center py-2">
          <p className="text-2xl mb-1">🎉</p>
          <p className="font-heading font-bold text-sm text-green-600">{submitted ? 'Order submitted!' : 'Payment Verified'}</p>
          <p className="text-xs text-muted-foreground mb-4">
            {submitted
              ? 'Your order has been sent to the bakery.'
              : submitting
              ? 'Sending your order to the bakery…'
              : submissionError
              ? 'Payment was successful! However, sending your order details to the bakery encountered an interruption. Your payment is safe — please click below to resend your order.'
              : 'Payment confirmed. Sending order to the bakery…'}
          </p>
          {submissionError && (
            <div role="alert" className="p-2.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs mb-3 text-left">
              <p className="font-semibold mb-0.5">Order Transmission Pending</p>
              <p className="text-[11px] leading-relaxed">{submissionError}</p>
            </div>
          )}
          {!submitted && !submitting && (
            <Button
              aria-label="Retry sending order"
              className="w-full mb-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center justify-center gap-2"
              onClick={submitOrder}
            >
              <RotateCw className="w-4 h-4" />
              Resend Order to Bakery
            </Button>
          )}
          <Button className="w-full" onClick={openBakeryChat} disabled={!submitted || submitting || openingChat}>
            {openingChat ? 'Opening Bakery Chat…' : 'Open Bakery Chat'}
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {isCutoff && (
            <div role="alert" className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-950 dark:text-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Payment Cutoff Active (9:30 PM - 10:05 PM)</span>
              </div>
              <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                No payments are available 30 minutes before the scheduled 10:00 PM update. Please complete your order after the update finishes.
              </p>
            </div>
          )}
          <Button
            className="w-full bg-[#007DFF] hover:bg-[#0068D9] disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => setShowConfirmModal(true)}
            disabled={paying || isCutoff}
          >
            {isCutoff
              ? 'Payments unavailable during 9:30 PM cutoff'
              : paying
              ? 'Processing...'
              : 'Continue GCash demo'}
          </Button>
        </div>
      )}

      {/* Elaborate Final Confirmation & Rules Modal */}
      {showConfirmModal && createPortal(
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4 animate-in fade-in duration-200" onClick={event => event.stopPropagation()}>
          <div role="dialog" aria-modal="true" aria-label="Confirm demo order" className="bg-card border border-border/60 rounded-2xl shadow-2xl w-full max-w-[380px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain p-4 sm:p-5 text-left space-y-4">
            <div className="flex items-center gap-2.5 text-primary">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h3 className="font-heading font-bold text-base text-foreground leading-tight">Confirm demo order</h3>
                <p className="text-[11px] text-muted-foreground">Please review these essential terms</p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-muted-foreground bg-muted/30 border border-border/40 rounded-xl p-3">
              <div className="flex items-start gap-2">
                <span className="font-bold text-foreground shrink-0">•</span>
                <p>
                  <strong className="text-foreground">50% Down Payment (₱{downpayment}):</strong> Arrange payment with the bakery after submission. This demo does not charge your account.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-bold text-foreground shrink-0">•</span>
                <p>
                  <strong className="text-foreground">Remaining Balance (₱{total - downpayment}) &amp; Schedule:</strong> Preparation time depends on how long the cake is set to be made and is not constrained by 48 hours. Paying 48 hours ahead keeps your selected schedule on time; if paid later, the system still works to start production, but your schedule will be delayed.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-bold text-foreground shrink-0">•</span>
                <p>
                  <strong className="text-foreground">Permanent Design Lock:</strong> Once submitted, this design is permanently finalized for viewing only and cannot be edited.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-bold text-foreground shrink-0">•</span>
                <p>
                  <strong className="text-foreground">Fulfillment Policy:</strong> Baking begins once the remaining balance is paid, and unsettled cakes will not be released. The bakery and platform are not liable for delays or non-fulfillment due to unpaid balances.
                </p>
              </div>
            </div>

            <p className="text-xs font-semibold text-foreground text-center pt-1">
              Are you sure you want to proceed and finalize this order?
            </p>

            <div className="flex gap-2 pt-1">
              <Button
                variant="outline"
                className="flex-1 rounded-xl text-xs"
                onClick={() => setShowConfirmModal(false)}
              >
                Go Back
              </Button>
              <Button
                className="flex-1 rounded-xl text-xs font-bold bg-[#007DFF] hover:bg-[#0068D9] text-white"
                onClick={() => {
                  setShowConfirmModal(false);
                  handlePay();
                }}
              >
                Submit demo order
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
