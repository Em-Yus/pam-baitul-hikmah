import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { getApiUrl } from '../lib/api';

export interface OtaManifest {
  version: string;
  appVersion: string;
  entryAsset?: string;
  url: string;
  sha256?: string;
  sizeBytes?: number;
  releasedAt?: string;
  notes?: string;
}

export interface OtaCheckResult {
  status: 'up_to_date' | 'ready' | 'offline' | 'web_only' | 'error';
  message: string;
  version?: string;
  bundleId?: string;
  notes?: string;
  sizeKb?: number;
}

export interface CurrentAppVersionInfo {
  appVersion: string;
  bundleId: string;
  bundleVersion: string;
  isNative: boolean;
}

/**
 * WAJIB dipanggil segera saat JS mulai berjalan agar plugin @capgo/capacitor-updater
 * tahu bundel OTA berhasil berjalan normal (jika gagal, otomatis rollback ke versi sebelumnya).
 */
export function notifyOtaAppReady(): void {
  if (!Capacitor.isNativePlatform()) return;
  void CapacitorUpdater.notifyAppReady().catch(() => {
    // Abaikan jika dipanggil di lingkungan non-native
  });
}

function getRunningEntryAsset(): string {
  if (typeof document === 'undefined') return '';
  const scripts = document.querySelectorAll('script[type="module"][src]');
  for (const el of scripts) {
    const src = el.getAttribute('src') || '';
    if (src.includes('/assets/')) {
      try {
        return new URL(src, window.location.origin).pathname;
      } catch {
        return src;
      }
    }
  }
  return '';
}

export async function getCurrentOtaInfo(): Promise<CurrentAppVersionInfo> {
  const isNative = Capacitor.isNativePlatform();
  if (!isNative) {
    return {
      appVersion: __APP_VERSION__,
      bundleId: 'web',
      bundleVersion: __APP_VERSION__,
      isNative: false,
    };
  }

  try {
    const current = await CapacitorUpdater.current();
    return {
      appVersion: current.native || __APP_VERSION__,
      bundleId: current.bundle.id || 'builtin',
      bundleVersion:
        current.bundle.id === 'builtin'
          ? `${current.native || __APP_VERSION__} (Bawaan APK)`
          : current.bundle.version || __APP_VERSION__,
      isNative: true,
    };
  } catch {
    return {
      appVersion: __APP_VERSION__,
      bundleId: 'builtin',
      bundleVersion: __APP_VERSION__,
      isNative: true,
    };
  }
}

export async function checkAndDownloadOtaUpdate(): Promise<OtaCheckResult> {
  if (!Capacitor.isNativePlatform()) {
    return {
      status: 'web_only',
      message:
        'Anda menggunakan versi Web/PWA. Pembaruan otomatis diterapkan langsung saat halaman dimuat ulang.',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      status: 'offline',
      message: 'Perangkat sedang offline. Pembaruan OTA akan dicek otomatis saat kembali online.',
    };
  }

  try {
    const manifestUrl = `${getApiUrl('/ota/version.json')}?t=${Date.now()}`;
    const res = await fetch(manifestUrl, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Server update merespons status ${res.status}.`);
    }

    const remote = (await res.json()) as OtaManifest;
    if (!remote?.version || !remote?.url) {
      throw new Error('Format manifest OTA tidak valid.');
    }

    const current = await CapacitorUpdater.current();
    const runningAsset = getRunningEntryAsset();

    // 1. Jika bundel OTA aktif sudah sama versinya
    if (current.bundle.id !== 'builtin' && current.bundle.version === remote.version) {
      return {
        status: 'up_to_date',
        version: remote.version,
        message: `Aplikasi sudah menggunakan versi terbaru (${remote.version}).`,
      };
    }

    // 2. Jika masih bundel bawaan APK tetapi aset JS-nya sudah identik dengan Netlify
    if (
      current.bundle.id === 'builtin' &&
      remote.entryAsset &&
      runningAsset &&
      remote.entryAsset === runningAsset
    ) {
      return {
        status: 'up_to_date',
        version: remote.version,
        message: `Aplikasi sudah menggunakan versi terbaru (v${remote.appVersion}).`,
      };
    }

    // 3. Cek apakah versi tersebut sudah pernah terunduh secara lokal
    const existingList = await CapacitorUpdater.list();
    let targetBundle = existingList.bundles.find(
      (b) => b.version === remote.version && b.status === 'success'
    );

    if (!targetBundle) {
      if (!remote.sha256) {
        throw new Error('Manifest OTA belum memiliki checksum SHA-256.');
      }
      const downloadUrl = `${remote.url}${remote.url.includes('?') ? '&' : '?'}v=${encodeURIComponent(remote.version)}`;
      targetBundle = await CapacitorUpdater.download({
        url: downloadUrl,
        version: remote.version,
        checksum: remote.sha256.toLowerCase(),
      });
    }

    // Antrekan otomatis untuk diterapkan saat aplikasi ditutup/dibuka ulang
    await CapacitorUpdater.next({ id: targetBundle.id });

    return {
      status: 'ready',
      bundleId: targetBundle.id,
      version: remote.version,
      notes: remote.notes || `Pembaruan v${remote.appVersion}`,
      sizeKb: remote.sizeBytes ? Math.round(remote.sizeBytes / 1024) : undefined,
      message: `Pembaruan versi ${remote.version} berhasil diunduh dan siap diterapkan!`,
    };
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `Gagal mengecek pembaruan OTA: ${err.message}`
          : 'Gagal mengecek pembaruan OTA.',
    };
  }
}

export async function applyOtaUpdateNow(bundleId: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await CapacitorUpdater.set({ id: bundleId });
}
