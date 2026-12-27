import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, Inbox, ArrowUpRight, ArrowDownLeft, Check } from 'lucide-react';
import { useStore } from '../store';
import { todayISO } from '../db';
import { currencySymbol, fmtMoney, UNSORTED_CATEGORY } from '../utils';
import { renderWalletIcon } from './WalletIconRenderer';
import { MathAmountInput } from './common/MathAmountInput';
import { evaluateMathExpression } from '../utils/mathEvaluator';
import { useBackButtonModal, BackPriority } from '../utils/backHandler';
import { showSoftKeyboard } from '../utils/keyboard';

interface QuickCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function QuickCaptureModal({ isOpen, onClose }: QuickCaptureModalProps) {
  useBackButtonModal(isOpen, onClose, { priority: BackPriority.MODAL });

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
      {isOpen && (
        <div className="modal-backdrop-motion" style={{ zIndex: 100080 }}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="modal-backdrop-overlay"
            onClick={onClose}
          />
          <QuickCaptureForm isMobileScreen={isMobileScreen} onClose={onClose} />
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

interface QuickCaptureFormProps {
  isMobileScreen: boolean;
  onClose: () => void;
}

function QuickCaptureForm({ isMobileScreen, onClose }: QuickCaptureFormProps) {
  const { db, addExpense, showToast } = useStore();
  const { wallets, settings } = db;
  const currency = settings?.currency || 'INR';
  const defaultWalletId =
    settings?.defaultWalletId && wallets.some(w => w.id === settings.defaultWalletId)
      ? settings.defaultWalletId
      : wallets[0]?.id || '';

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [flow, setFlow] = useState<'out' | 'in'>('out');
  const [walletId, setWalletId] = useState(defaultWalletId);
  const [error, setError] = useState('');
  const amountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (amountInputRef.current) {
        showSoftKeyboard(amountInputRef.current, { placeCursorAtEnd: true, scroll: true });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const evaluated = evaluateMathExpression(amount);
    const numAmount = Math.round(
      (evaluated.isValid && evaluated.result !== null ? evaluated.result : Number(amount) || 0) * 100
    ) / 100;

    if (!numAmount || numAmount <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }

    const cleanNote = note.trim();
    const activeWalletId = walletId || defaultWalletId;

    addExpense({
      description: cleanNote || (flow === 'in' ? 'Quick inflow' : 'Quick capture'),
      amount: numAmount,
      category: UNSORTED_CATEGORY,
      date: todayISO(),
      type: 'personal',
      flow,
      friendId: null,
      walletId: activeWalletId,
      status: 'paid',
      settled: false,
      settlementId: null,
      notes: 'Captured quickly — sort category and details whenever you have time.',
    });

    showToast(`Saved ${fmtMoney(numAmount, currency)} to Unsorted inbox`);
    onClose();
  };

  return (

          <motion.div
            initial={isMobileScreen ? { y: '100%' } : { opacity: 0, scale: 0.95, y: 16 }}
            animate={isMobileScreen ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMobileScreen ? { y: '100%' } : { opacity: 0, scale: 0.95, y: 16 }}
            transition={{ duration: isMobileScreen ? 0.28 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="modal modal-dialog-panel"
            style={{ maxWidth: 400, width: '100%' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-drag-handle" />

            {/* Header */}
            <div className="modal-header" style={{ padding: '16px 20px 10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(245, 158, 11, 0.28)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#F59E0B',
                    flexShrink: 0,
                  }}
                >
                  <Inbox size={17} />
                </div>
                <div>
                  <span className="modal-title" style={{ fontSize: 'var(--fs-lg)', fontWeight: 700, display: 'block', lineHeight: 1.2 }}>
                    Quick Capture
                  </span>
                  <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>
                    Save now, sort later in Unsorted inbox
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
                padding: '6px 20px calc(22px + env(safe-area-inset-bottom, 0px))',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              {/* Out / In Switch */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 6,
                  padding: 4,
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--surface2)',
                  border: '1px solid var(--border)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setFlow('out')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-full)',
                    border: 'none',
                    fontSize: 'var(--fs-xs)',
                    fontWeight: flow === 'out' ? 700 : 500,
                    background: flow === 'out' ? 'var(--debit-bg)' : 'transparent',
                    color: flow === 'out' ? 'var(--debit)' : 'var(--text-2)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <ArrowUpRight size={14} />
                  <span>Spent</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlow('in')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-full)',
                    border: 'none',
                    fontSize: 'var(--fs-xs)',
                    fontWeight: flow === 'in' ? 700 : 500,
                    background: flow === 'in' ? 'var(--credit-bg)' : 'transparent',
                    color: flow === 'in' ? 'var(--credit)' : 'var(--text-2)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <ArrowDownLeft size={14} />
                  <span>Received</span>
                </button>
              </div>

              {/* Big Amount Input */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '12px 16px',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--surface2)',
                  border: '1px solid var(--border2)',
                }}
              >
                <span style={{ fontSize: 'var(--fs-hero-sm)', fontWeight: 700, color: flow === 'in' ? 'var(--credit)' : 'var(--text-3)' }}>
                  {currencySymbol(currency)}
                </span>
                <MathAmountInput
                  id="quick-capture-amount"
                  ref={amountInputRef}
                  value={amount}
                  onChange={val => {
                    setAmount(val);
                    setError('');
                  }}
                  placeholder="0"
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

              {/* Optional 1-word Note */}
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Optional word or hint (e.g. tea, auto, cab)"
                maxLength={80}
                style={{
                  width: '100%',
                  height: 42,
                  padding: '0 14px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface2)',
                  color: 'var(--text)',
                  fontSize: 'var(--fs-sm)',
                  outline: 'none',
                }}
              />

              {/* Compact Wallet Picker */}
              {wallets.length > 0 && (
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                  {wallets.map(w => {
                    const selected = w.id === walletId;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setWalletId(w.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '6px 10px',
                          borderRadius: 'var(--radius-full)',
                          border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                          background: selected ? 'var(--accent-soft)' : 'var(--surface2)',
                          color: selected ? 'var(--text)' : 'var(--text-2)',
                          fontSize: 'var(--fs-caption)',
                          fontWeight: selected ? 700 : 500,
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                          cursor: 'pointer',
                        }}
                      >
                        {renderWalletIcon(w.icon || w.name, 16, w.color)}
                        <span>{w.name}</span>
                        {selected && <Check size={12} />}
                      </button>
                    );
                  })}
                </div>
              )}

              {error && (
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--debit)', fontWeight: 600 }}>
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  borderRadius: 'var(--radius-full)',
                  padding: '12px 16px',
                  fontSize: 'var(--fs-base)',
                  fontWeight: 700,
                  marginTop: 2,
                }}
              >
                <Inbox size={16} />
                <span>Save to Inbox</span>
              </button>
            </form>
          </motion.div>
  );
}
