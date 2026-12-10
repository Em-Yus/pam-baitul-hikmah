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
 * Native <dialog> modal mengikuti standar DESAIN.md (Golden Ratio) & modern-web-guidance:
 * - Dibuka dengan showModal() (top-layer, inert background, focus containment, Esc bawaan)
 * - Permukaan bersih --bg-surface dengan border halus --border-subtle & radius --phi-radius-lg (16px)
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
        className={`${maxWidthClass} modal-shell flex max-h-[92dvh] flex-col overflow-hidden rounded-[var(--phi-radius-lg)] border border-[var(--border-subtle)] bg-surface shadow-[0_20px_50px_rgba(15,23,42,0.16)]`}
      >
        <div className="no-print flex items-start justify-between gap-[var(--space-md)] border-b border-[var(--border-subtle)] bg-surface px-[var(--space-lg)] py-[var(--space-md)]">
          <div className="min-w-0">
            <h1 id={titleId} className="phi-h2 truncate">
              {title}
            </h1>
            {subtitle && <p className="phi-meta mt-[var(--space-2xs)]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Tutup dialog"
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-subtle text-ink-secondary transition hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="modal-body-scroll overflow-y-auto px-[var(--space-md)] py-[var(--space-md)] sm:p-[var(--space-lg)]">
          {children}
        </div>
      </div>
    </dialog>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
}
