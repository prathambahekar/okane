import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, Scale, Calendar, CheckCircle2, Info, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useStore } from '../store';
import { walletBalance, todayISO } from '../db';
import { fmtMoney, currencySymbol, ADJUSTMENT_CATEGORY } from '../utils';
import type { Wallet } from '../types';
import { renderWalletIcon } from './WalletIconRenderer';
import { MathAmountInput } from './common/MathAmountInput';
import { evaluateMathExpression } from '../utils/mathEvaluator';
import { useBackButtonModal, BackPriority } from '../utils/backHandler';
import { showSoftKeyboard } from '../utils/keyboard';

interface ReconcileWalletModalProps {
  isOpen: boolean;
  wallet: Wallet | null;
  onClose: () => void;
}

const REASON_PRESETS = [
  'Unlogged gap',
  'Forgot small spends',
  'Cash recount',
  'Fresh start',
];

export default function ReconcileWalletModal({
  isOpen,
  wallet,
  onClose,
}: ReconcileWalletModalProps) {
  useBackButtonModal(isOpen && Boolean(wallet), onClose, { priority: BackPriority.MODAL });

  const [isMobileScreen, setIsMobileScreen] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 640
  );
  useEffect(() => {
    const handleResize = () => setIsMobileScreen(window.innerWidth <= 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return createPortal(
    <AnimatePresence>
      {isOpen && wallet && (
        <div className="modal-backdrop-motion" style={{ zIndex: 100080 }}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="modal-backdrop-overlay"
            onClick={onClose}
          />
          <ReconcileWalletForm key={wallet.id} wallet={wallet} isMobileScreen={isMobileScreen} onClose={onClose} />
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface ReconcileWalletFormProps {
  wallet: Wallet;
  isMobileScreen: boolean;
  onClose: () => void;
}

function ReconcileWalletForm({ wallet, isMobileScreen, onClose }: ReconcileWalletFormProps) {
  const { db, addExpense, showToast } = useStore();
  const currency = db.settings?.currency || 'INR';

  const trackedBalance = useMemo(() => {
    return Math.round(walletBalance(db, wallet.id) * 100) / 100;
  }, [db, wallet.id]);

  const [actualBalanceInput, setActualBalanceInput] = useState(() => String(trackedBalance));
  const [reason, setReason] = useState('Unlogged gap');
  const [date, setDate] = useState(() => todayISO());
  const [error, setError] = useState('');
  const amountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (amountInputRef.current) {
        showSoftKeyboard(amountInputRef.current, { placeCursorAtEnd: true, scroll: true });
      }
    }, 90);
    return () => clearTimeout(timer);
  }, []);

  const parsedActual = useMemo(() => {
    const trimmed = actualBalanceInput.trim();
    if (!trimmed) return null;
    const evaluated = evaluateMathExpression(trimmed);
    if (evaluated.isValid && evaluated.result !== null && Number.isFinite(evaluated.result)) {
      return Math.round(evaluated.result * 100) / 100;
    }
    const direct = Number(trimmed);
    return Number.isFinite(direct) ? Math.round(direct * 100) / 100 : null;
  }, [actualBalanceInput]);

  const delta = useMemo(() => {
    if (parsedActual === null) return 0;
    return Math.round((parsedActual - trackedBalance) * 100) / 100;
  }, [parsedActual, trackedBalance]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (parsedActual === null) {
      setError('Enter the real balance currently in this wallet.');
      return;
    }

    if (Math.abs(delta) < 0.01) {
      showToast(`${wallet.name} already matches ${fmtMoney(parsedActual, currency)}`);
      onClose();
      return;
    }

    const cleanReason = reason.trim() || 'Unlogged gap';
    const flow = delta > 0 ? 'in' : 'out';
    const absDelta = Math.round(Math.abs(delta) * 100) / 100;

    addExpense({
      description: `Balance Adjustment · ${cleanReason}`,
      amount: absDelta,
      category: ADJUSTMENT_CATEGORY,
      date: date || todayISO(),
      type: 'personal',
      flow,
      friendId: null,
      walletId: wallet.id,
      status: 'paid',
      settled: false,
      settlementId: null,
      notes: `Reconciled from ${fmtMoney(trackedBalance, currency)} to ${fmtMoney(parsedActual, currency)} (${cleanReason}). Excluded from analytics and budgets.`,
    });

    showToast(
      `${wallet.name} updated to ${fmtMoney(parsedActual, currency)} (${delta > 0 ? '+' : '-'}${fmtMoney(absDelta, currency)})`
    );
    onClose();
  };

  return (

          <motion.div
            initial={isMobileScreen ? { y: '100%' } : { opacity: 0, scale: 0.95, y: 16 }}
            animate={isMobileScreen ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMobileScreen ? { y: '100%' } : { opacity: 0, scale: 0.95, y: 16 }}
            transition={{ duration: isMobileScreen ? 0.3 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="modal modal-dialog-panel"
            style={{ maxWidth: 440, width: '100%' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-drag-handle" />

            {/* Header */}
            <div className="modal-header" style={{ padding: '16px 20px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--surface2)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text)',
                    flexShrink: 0,
                  }}
                >
                  <Scale size={18} />
                </div>
                <div>
                  <span className="modal-title" style={{ fontSize: 'var(--fs-lg)', fontWeight: 700, display: 'block', lineHeight: 1.2 }}>
                    Reconcile Balance
                  </span>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-3)' }}>
                    Fresh start without backfilling old entries
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={onClose}
                title="Close"
                aria-label="Close"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface2)',
                  color: 'var(--text)',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              style={{
                padding: '4px 20px calc(22px + env(safe-area-inset-bottom, 0px))',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              {/* Wallet Summary */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--surface2)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <div style={{ flexShrink: 0 }}>
                    {renderWalletIcon(wallet.icon || wallet.name, 34, wallet.color)}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 'var(--fs-base)', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {wallet.name}
                    </div>
                    <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>
                      Current tracked balance
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 'var(--fs-md)',
                    color: trackedBalance < 0 ? 'var(--debit)' : 'var(--text)',
                    fontVariantNumeric: 'tabular-nums',
                    flexShrink: 0,
                  }}
                >
                  {fmtMoney(trackedBalance, currency)}
                </div>
              </div>

              {/* Actual Balance Input */}
              <div>
                <label
                  htmlFor="reconcile-actual-balance"
                  style={{
                    display: 'block',
                    fontSize: 'var(--fs-caption)',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    color: 'var(--text-3)',
                    marginBottom: 6,
                  }}
                >
                  Actual Balance Today
                </label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-lg)',
                    background: 'var(--surface2)',
                    border: '1px solid var(--border2)',
                  }}
                >
                  <span style={{ fontSize: 'var(--fs-hero-sm)', fontWeight: 700, color: 'var(--text-3)' }}>
                    {currencySymbol(currency)}
                  </span>
                  <MathAmountInput
                    id="reconcile-actual-balance"
                    ref={amountInputRef}
                    value={actualBalanceInput}
                    onChange={(val) => {
                      setActualBalanceInput(val);
                      setError('');
                    }}
                    placeholder="0.00"
                    style={{
                      flex: 1,
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      fontSize: 'var(--fs-hero-sm)',
                      fontWeight: 700,
                      color: 'var(--text)',
                      fontVariantNumeric: 'tabular-nums',
                      padding: 0,
                    }}
                  />
                </div>
              </div>

              {/* Live Difference Preview */}
              {parsedActual !== null && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '11px 14px',
                    borderRadius: 'var(--radius-md)',
                    background:
                      Math.abs(delta) < 0.01
                        ? 'rgba(16, 185, 129, 0.1)'
                        : delta < 0
                          ? 'rgba(239, 68, 68, 0.1)'
                          : 'rgba(16, 185, 129, 0.1)',
                    border: `1px solid ${
                      Math.abs(delta) < 0.01
                        ? 'rgba(16, 185, 129, 0.25)'
                        : delta < 0
                          ? 'rgba(239, 68, 68, 0.25)'
                          : 'rgba(16, 185, 129, 0.25)'
                    }`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {Math.abs(delta) < 0.01 ? (
                      <CheckCircle2 size={16} style={{ color: 'var(--credit)', flexShrink: 0 }} />
                    ) : delta < 0 ? (
                      <ArrowUpRight size={16} style={{ color: 'var(--debit)', flexShrink: 0 }} />
                    ) : (
                      <ArrowDownLeft size={16} style={{ color: 'var(--credit)', flexShrink: 0 }} />
                    )}
                    <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--text)' }}>
                      {Math.abs(delta) < 0.01
                        ? 'Balance already matches'
                        : delta < 0
                          ? 'Logs one outflow adjustment'
                          : 'Logs one inflow adjustment'}
                    </span>
                  </div>
                  {Math.abs(delta) >= 0.01 && (
                    <span
                      style={{
                        fontSize: 'var(--fs-base)',
                        fontWeight: 700,
                        color: delta < 0 ? 'var(--debit)' : 'var(--credit)',
                        fontVariantNumeric: 'tabular-nums',
                        flexShrink: 0,
                      }}
                    >
                      {delta > 0 ? '+' : '-'}
                      {fmtMoney(Math.abs(delta), currency)}
                    </span>
                  )}
                </div>
              )}

              {/* Reason Presets + Input */}
              <div>
                <label
                  htmlFor="reconcile-reason"
                  style={{
                    display: 'block',
                    fontSize: 'var(--fs-caption)',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    color: 'var(--text-3)',
                    marginBottom: 6,
                  }}
                >
                  Reason
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {REASON_PRESETS.map(preset => {
                    const active = reason.trim().toLowerCase() === preset.toLowerCase();
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setReason(preset)}
                        style={{
                          padding: '5px 11px',
                          borderRadius: 'var(--radius-full)',
                          fontSize: 'var(--fs-caption)',
                          fontWeight: active ? 700 : 500,
                          border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                          background: active ? 'var(--accent)' : 'var(--surface2)',
                          color: active ? 'var(--accent-contrast)' : 'var(--text-2)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
                  <input
                    id="reconcile-reason"
                    type="text"
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="e.g. Oct-Nov gap"
                    maxLength={80}
                    style={{
                      height: 40,
                      padding: '0 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border)',
                      background: 'var(--surface2)',
                      color: 'var(--text)',
                      fontSize: 'var(--fs-sm)',
                      outline: 'none',
                    }}
                  />
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Calendar
                      size={14}
                      style={{
                        position: 'absolute',
                        left: 10,
                        color: 'var(--text-3)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      type="date"
                      value={date}
                      onChange={e => setDate(e.target.value)}
                      aria-label="Adjustment date"
                      style={{
                        height: 40,
                        paddingLeft: 30,
                        paddingRight: 8,
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border)',
                        background: 'var(--surface2)',
                        color: 'var(--text)',
                        fontSize: 'var(--fs-xs)',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Info note */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--surface2)',
                  border: '1px solid var(--border)',
                  fontSize: 'var(--fs-caption)',
                  color: 'var(--text-3)',
                  lineHeight: 1.45,
                }}
              >
                <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  Saved as an <strong style={{ color: 'var(--text-2)' }}>Adjustment</strong> entry so your spending charts, budgets, and monthly averages stay accurate.
                </span>
              </div>

              {error && (
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--debit)', fontWeight: 600 }}>
                  {error}
                </div>
              )}

              {/* Actions */}
              <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onClose}
                  style={{ flex: 1, justifyContent: 'center', borderRadius: 'var(--radius-full)', padding: '11px 16px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1.4, justifyContent: 'center', borderRadius: 'var(--radius-full)', padding: '11px 16px' }}
                >
                  <Scale size={15} />
                  <span>{Math.abs(delta) < 0.01 ? 'Done' : 'Apply Adjustment'}</span>
                </button>
              </div>
            </form>
          </motion.div>
  );
}
