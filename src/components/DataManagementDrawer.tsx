import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Database,
  Download,
  Upload,
  Sparkles,
  Trash2,
  X,
  UploadCloud,
  HardDrive,
} from 'lucide-react';
import { useStore } from '../store';
import { generateSQLDumpString, downloadFile, parseBackupContent } from '../db';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import ConfirmDialog from './ConfirmDialog';

interface DataManagementDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenDummyModal?: () => void;
}

export default function DataManagementDrawer({
  isOpen,
  onClose,
  onOpenDummyModal,
}: DataManagementDrawerProps) {
  const { db, restoreDB, resetDB, showToast } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  if (!isOpen) return null;

  // Local File Backup
  const getExportContent = () => {
    return {
      content: generateSQLDumpString(db),
      contentType: 'text/plain;charset=utf-8',
      fileName: `okane-backup-${new Date().toISOString().slice(0, 10)}.db`,
    };
  };

  const handleExportClick = () => {
    const isMobile = window.innerWidth <= 768 || Capacitor.isNativePlatform() || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isMobile) {
      setExportModalOpen(true);
    } else {
      handleSaveToStorage();
    }
  };

  const handleSaveToStorage = async () => {
    const { content, contentType, fileName } = getExportContent();
    try {
      if (Capacitor.isNativePlatform()) {
        try {
          await Filesystem.requestPermissions();
        } catch {
          // ignore
        }
        await Filesystem.writeFile({
          path: `Download/Okane/${fileName}`,
          data: content,
          directory: Directory.ExternalStorage,
          encoding: Encoding.UTF8,
          recursive: true,
        }).catch(async () => {
          await Filesystem.writeFile({
            path: `Okane/${fileName}`,
            data: content,
            directory: Directory.Documents,
            encoding: Encoding.UTF8,
            recursive: true,
          });
        });
        showToast('Saved backup to device storage');
      } else {
        downloadFile(content, fileName, contentType);
        showToast('Backup downloaded');
      }
    } catch {
      downloadFile(content, fileName, contentType);
      showToast('Backup downloaded');
    }
    setExportModalOpen(false);
  };

  const handleShareFile = async () => {
    const { content, fileName } = getExportContent();
    try {
      if (Capacitor.isNativePlatform()) {
        const res = await Filesystem.writeFile({
          path: fileName,
          data: content,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({
          title: 'Okane Backup',
          text: `Okane Ledger Backup (${new Date().toLocaleDateString()})`,
          url: res.uri,
          dialogTitle: 'Share Okane Backup',
        });
      } else if (navigator.share && navigator.canShare) {
        const file = new File([content], fileName, { type: 'text/plain' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'Okane Backup',
            text: 'Okane Ledger Backup',
            files: [file],
          });
        } else {
          downloadFile(content, fileName, 'text/plain;charset=utf-8');
        }
      } else {
        downloadFile(content, fileName, 'text/plain;charset=utf-8');
      }
    } catch (e) {
      console.warn('Share error:', e);
    }
    setExportModalOpen(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      let text = '';

      // Method 1: Modern Blob.prototype.text() Promise API
      if (typeof file.text === 'function') {
        try {
          text = await file.text();
        } catch (textErr) {
          console.warn('file.text() failed, trying FileReader fallback...', textErr);
        }
      }

      // Method 2: FileReader readAsText fallback
      if (!text) {
        text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve((ev.target?.result as string) || '');
          reader.onerror = (err) => reject(err);
          reader.readAsText(file);
        });
      }

      // Method 3: FileReader readAsArrayBuffer + TextDecoder fallback
      if (!text) {
        const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve((ev.target?.result as ArrayBuffer) || new ArrayBuffer(0));
          reader.onerror = (err) => reject(err);
          reader.readAsArrayBuffer(file);
        });
        if (buf && buf.byteLength > 0) {
          text = new TextDecoder('utf-8').decode(buf);
        }
      }

      const restored = parseBackupContent(text);
      restoreDB(restored);
      showToast('Backup restored successfully!');
    } catch (err) {
      console.error('Import error:', err);
      showToast('Import failed: ' + (err instanceof Error ? err.message : 'Invalid backup file'));
    } finally {
      if (fileRef.current) {
        fileRef.current.value = '';
      }
      if (e.target) {
        e.target.value = '';
      }
    }
  };

  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 420,
          margin: '0 auto',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '18px 18px calc(20px + env(safe-area-inset-bottom, 0px)) 18px',
        }}
      >
        {/* Hidden file input without restrictive accept so Android does not gray out .db files */}
        <input
          ref={fileRef}
          type="file"
          style={{
            position: 'fixed',
            top: -10000,
            left: -10000,
            opacity: 0,
            width: 1,
            height: 1,
            pointerEvents: 'none',
          }}
          onChange={handleImportFile}
        />

        {/* Drag Handle */}
        <div className="sheet-drag-handle" />

        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="drawer-header-icon">
              <Database size={19} />
            </div>
            <div>
              <h3
                style={{
                  fontSize: 'var(--fs-lg)',
                  fontWeight: 700,
                  margin: 0,
                  color: 'var(--text)',
                  letterSpacing: '-0.02em',
                }}
              >
                Data & Storage
              </h3>
              <p className="drawer-header-sub" style={{ margin: '1px 0 0', fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>
                Local storage & cloud sync
              </p>
            </div>
          </div>

          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            title="Close"
          >
            <X size={17} />
          </button>
        </div>



        {/* Section 1: Local Storage */}
        <div style={{ marginBottom: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 'var(--fs-caption)',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: 'var(--text-3)',
              marginBottom: 8,
              paddingLeft: 2,
            }}
          >
            <HardDrive size={12} />
            <span>Local Storage</span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: (db.settings?.enableDummyData ?? false) ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)',
              gap: 8,
            }}
          >
            <button
              type="button"
              className="data-action-card"
              onClick={handleExportClick}
            >
              <div className="data-action-icon-wrap">
                <Download size={20} strokeWidth={2.2} />
              </div>
              <span className="data-action-label">Export</span>
              <span className="data-action-sub">Save .db</span>
            </button>

            <button
              type="button"
              className="data-action-card"
              onClick={() => {
                if (fileRef.current) {
                  fileRef.current.value = '';
                  fileRef.current.click();
                }
              }}
            >
              <div className="data-action-icon-wrap">
                <Upload size={20} strokeWidth={2.2} />
              </div>
              <span className="data-action-label">Import</span>
              <span className="data-action-sub">Restore .db</span>
            </button>

            {(db.settings?.enableDummyData ?? false) && (
              <button
                type="button"
                className="data-action-card"
                onClick={() => {
                  onClose();
                  onOpenDummyModal?.();
                }}
              >
                <div className="data-action-icon-wrap">
                  <Sparkles size={20} strokeWidth={2.2} />
                </div>
                <span className="data-action-label">Dummy Data</span>
                <span className="data-action-sub">Sample records</span>
              </button>
            )}
          </div>
        </div>

        {/* Section 2: Reset Local Data */}
        <div
          className="data-reset-row"
          onClick={() => setShowResetConfirm(true)}
          role="button"
          tabIndex={0}
        >
          <div className="data-reset-left">
            <div className="data-reset-icon-wrap">
              <Trash2 size={14} />
            </div>
            <div className="data-reset-title">Reset all local data</div>
          </div>
        </div>

        {/* Confirm Reset Dialog */}
        {showResetConfirm && (
          <ConfirmDialog
            title="Reset All Data?"
            message="This will delete all expenses, wallets, friends, and settlements on this device. This cannot be undone."
            confirmLabel="Reset Everything"
            danger={true}
            onConfirm={() => {
              resetDB();
              showToast('All local data cleared');
            }}
            onClose={() => setShowResetConfirm(false)}
          />
        )}



        {/* Mobile Export Share / Save Modal */}
        {exportModalOpen && createPortal(
          <div className="sheet-backdrop" onClick={() => setExportModalOpen(false)}>
            <div className="sheet-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380, margin: '0 auto' }}>
              <div className="sheet-drag-handle" />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <h4 style={{ margin: 0, fontSize: 'var(--fs-base)', fontWeight: 700, color: 'var(--text)' }}>
                  Export Backup File
                </h4>
                <button
                  type="button"
                  className="drawer-close-btn"
                  onClick={() => setExportModalOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  className="data-action-card"
                  onClick={handleSaveToStorage}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: '12px 14px', minHeight: 'auto' }}
                >
                  <Download size={18} />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 650, fontSize: 'var(--fs-sm)' }}>Download Backup</div>
                    <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>Save .db to Downloads</div>
                  </div>
                </button>

                <button
                  type="button"
                  className="data-action-card"
                  onClick={handleShareFile}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: '12px 14px', minHeight: 'auto' }}
                >
                  <UploadCloud size={18} />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 650, fontSize: 'var(--fs-sm)' }}>Share Backup</div>
                    <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>Send via Apps or Drive</div>
                  </div>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    </div>,
    document.body
  );
}
