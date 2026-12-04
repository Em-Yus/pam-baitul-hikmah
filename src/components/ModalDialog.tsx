import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  closeOnBackdrop?: boolean;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Native <dialog> modal mengikuti standar modern-web-guidance:
 * - Dibuka dengan showModal() (top-layer, inert background, focus containment, Esc bawaan)
 * - Tidak memakai role="dialog" atau aria-modal secara manual
 * - Mendukung closedby="any" + fallback pointerdown/pointerup koordinat untuk browser lama
 * - Menggunakan <h1> untuk judul dialog yang dihubungkan via aria-labelledby
 */
export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  closeOnBackdrop = true,
  maxWidthClass = 'w-[min(94vw,640px)]',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);

    // Fallback light-dismiss ketika browser belum mendukung HTMLDialogElement.prototype.closedBy
    let cleanupBackdrop: (() => void) | undefined;
    if (closeOnBackdrop && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupBackdrop = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupBackdrop?.();
    };
  }, [closeOnBackdrop, onClose]);

  const closedByAttr = {
    closedby: closeOnBackdrop ? 'any' : 'closerequest',
  } as Record<string, string>;

  const modalContent = (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="app-modal"
      {...closedByAttr}
    >
      <div
        className={`${maxWidthClass} modal-shell flex max-h-[92dvh] flex-col overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-2xl`}
      >
        <div className="no-print flex items-start justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-amber-50 px-5 py-4">
          <div className="min-w-0">
            <h1 id={titleId} className="truncate text-lg font-bold text-emerald-950">
              {title}
            </h1>
            {subtitle && <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Tutup dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="modal-body-scroll overflow-y-auto p-5">{children}</div>
      </div>
    </dialog>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
}
