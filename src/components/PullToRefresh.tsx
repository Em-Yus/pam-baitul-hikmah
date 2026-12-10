import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';

const TRIGGER_THRESHOLD = 64;
const MAX_PULL = 104;

function hasScrolledAncestor(target: EventTarget | null): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const isScrollable =
      (overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight;
    if (isScrollable && node.scrollTop > 0) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function PullToRefresh({ children }: { children: React.ReactNode }) {
  const { refreshData, isOnline } = useApp();

  const [pullDistance, setPullDistance] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'pulling' | 'ready' | 'refreshing' | 'done'>('idle');

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullRef = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (phaseRef.current === 'refreshing' || e.touches.length !== 1) return;
      // Jangan aktifkan pull-to-refresh saat dialog modal sedang terbuka atau halaman tidak di puncak
      if (document.querySelector('dialog[open]')) return;
      if (window.scrollY > 1) return;
      if (hasScrolledAncestor(e.target)) return;

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      pullRef.current = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || startXRef.current === null) return;
      if (phaseRef.current === 'refreshing') return;

      const currentY = e.touches[0].clientY;
      const currentX = e.touches[0].clientX;
      const dy = currentY - startYRef.current;
      const dx = Math.abs(currentX - startXRef.current);

      if (dy <= 0 || window.scrollY > 1 || (pullRef.current === 0 && dx > dy)) {
        if (pullRef.current > 0) {
          pullRef.current = 0;
          setPullDistance(0);
          setPhase('idle');
        }
        if (dy < -8) {
          startYRef.current = null;
          startXRef.current = null;
        }
        return;
      }

      // Hanya mulai visual tarik setelah gerakan vertikal melebihi 8px
      if (dy > 8) {
        if (e.cancelable) e.preventDefault();
        const damped = Math.min(MAX_PULL, (dy - 8) * 0.48);
        pullRef.current = damped;
        setPullDistance(damped);

        const nextPhase = damped >= TRIGGER_THRESHOLD ? 'ready' : 'pulling';
        if (nextPhase === 'ready' && phaseRef.current !== 'ready') {
          try {
            navigator.vibrate?.(12);
          } catch {
            // abaikan jika perangkat tidak mendukung vibrate
          }
        }
        setPhase(nextPhase);
      }
    };

    const onTouchEnd = () => {
      if (startYRef.current === null) return;
      startYRef.current = null;
      startXRef.current = null;

      if (pullRef.current >= TRIGGER_THRESHOLD && phaseRef.current !== 'refreshing') {
        setPhase('refreshing');
        setPullDistance(58);
        void refreshData()
          .catch(() => undefined)
          .finally(() => {
            setPhase('done');
            setTimeout(() => {
              pullRef.current = 0;
              setPullDistance(0);
              setPhase('idle');
            }, 650);
          });
      } else {
        pullRef.current = 0;
        setPullDistance(0);
        setPhase('idle');
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [refreshData]);

  const visible = pullDistance > 2 || phase === 'refreshing' || phase === 'done';
  const progress = Math.min(1, pullDistance / TRIGGER_THRESHOLD);

  return (
    <div className="relative min-h-dvh">
      {/* Indikator Pull-to-Refresh */}
      <div
        aria-live="polite"
        className={`no-print pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center transition-opacity duration-200 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          transform: `translateY(${Math.max(8, pullDistance - 16)}px)`,
          transition: phase === 'pulling' || phase === 'ready' ? 'none' : 'transform 220ms ease, opacity 220ms ease',
        }}
      >
        <div
          className={`inline-flex items-center gap-[var(--space-xs)] rounded-full border px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold shadow-lg backdrop-blur ${
            phase === 'ready' || phase === 'refreshing'
              ? 'border-accent bg-accent text-accent-contrast'
              : phase === 'done'
                ? 'border-accent-border bg-accent-soft text-accent'
                : 'border-[var(--border-subtle)] bg-surface/95 text-ink'
          }`}
        >
          {phase === 'done' ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-accent" />
              <span>{isOnline ? 'Data diperbarui' : 'Data lokal siap (Offline)'}</span>
            </>
          ) : (
            <>
              <RefreshCw
                className={`h-4 w-4 ${phase === 'refreshing' ? 'animate-spin' : ''}`}
                style={
                  phase === 'refreshing'
                    ? undefined
                    : { transform: `rotate(${Math.round(progress * 270)}deg)` }
                }
              />
              <span>
                {phase === 'refreshing'
                  ? 'Menyegarkan data...'
                  : phase === 'ready'
                    ? 'Lepaskan untuk menyegarkan'
                    : 'Tarik ke bawah untuk refresh'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Konten halaman ikut turun elastis ringan saat ditarik */}
      <div
        style={{
          transform: pullDistance > 0 ? `translateY(${Math.round(pullDistance * 0.45)}px)` : undefined,
          transition: phase === 'pulling' || phase === 'ready' ? 'none' : 'transform 240ms ease',
        }}
      >
        {children}
      </div>
    </div>
  );
}
