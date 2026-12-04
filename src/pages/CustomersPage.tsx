import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Edit3,
  Gauge,
  Plus,
  QrCode,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canDeleteCustomer, canManageCustomers } from '../utils/permissions';
import { formatPeriod, formatRupiah, parseQrPayload } from '../utils/format';
import { ModalDialog } from '../components/ModalDialog';
import { CustomerCardModal } from '../components/CustomerCardModal';
import { QrScannerModal } from '../components/QrScannerModal';
import type { Customer } from '../types';

export function CustomersPage() {
  const { session, settings, customers, bills, saveCustomer, deleteCustomer } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'arrears' | 'clear'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<Customer | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [cardCustomer, setCardCustomer] = useState<Customer | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [initialMeter, setInitialMeter] = useState('0');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const canEdit = session ? canManageCustomers(session.role) : false;
  const canDelete = session ? canDeleteCustomer(session.role) : false;

  const nextAutoCode = useMemo(() => {
    const maxNum = customers.reduce((max, c) => {
      const match = c.customerCode.match(/(\d+)$/);
      const n = match ? Number(match[1]) : 0;
      return Math.max(max, n);
    }, 0);
    return `BH-${String(maxNum + 1).padStart(3, '0')}`;
  }, [customers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter === 'arrears' && c.totalArrears <= 0) return false;
      if (filter === 'clear' && c.totalArrears > 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.phone.includes(q)
      );
    });
  }, [customers, filter, query]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setAddress('');
    setPhone('');
    setInitialMeter('0');
    setActive(true);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setAddress(c.address);
    setPhone(c.phone);
    setInitialMeter(String(c.initialMeter));
    setActive(c.active);
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await saveCustomer(
        {
          customerCode: editing ? editing.customerCode : undefined,
          name,
          address,
          phone,
          initialMeter: Number(initialMeter) || 0,
          active,
        },
        Boolean(editing)
      );
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data pelanggan.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeletingBusy(true);
    setDeleteError('');
    try {
      await deleteCustomer(deletingTarget.customerCode);
      setDeletingTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Gagal menghapus data pelanggan.');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleScanCustomer = (raw: string) => {
    const parsed = parseQrPayload(raw);
    if (parsed.kind === 'customer') {
      setQuery(parsed.customerCode);
      setQrOpen(false);
      return;
    }
    throw new Error('QR tidak cocok dengan format Kartu Pelanggan.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-emerald-950">Data Pelanggan</h1>
          <p className="text-xs text-slate-600">
            Total {customers.length} pelanggan terdaftar • Cetak Kartu QR tersedia untuk Penagih &amp;
            Bendahara.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
          >
            <QrCode className="h-4 w-4" />
            Scan QR
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Pelanggan
            </button>
          )}
        </div>
      </div>

      {/* Pencarian & Filter */}
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200/80 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4.5 w-4.5 -translate-y-1/2 text-emerald-600" />
          <input
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, ID (BH-001), alamat, atau no. HP..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-10 text-sm outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        <div className="flex gap-1.5">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'arrears', label: 'Menunggak' },
              { id: 'clear', label: 'Lunas' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                filter === item.id
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-emerald-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tabel Pelanggan Responsif (Container Query Stacked Cards pada layar sempit) */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="customers-table-caption"
        className="table-wrapper rounded-2xl border border-emerald-200/80 bg-white shadow-xs"
      >
        <table className="responsive-data-table stack-on-narrow text-sm">
          <caption id="customers-table-caption" className="visually-hidden">
            Daftar pelanggan PAM Air Satelit Musholla Baitul Hikmah
          </caption>
          <thead>
            <tr className="bg-emerald-50 text-left text-xs font-bold tracking-wider text-emerald-950 uppercase">
              <th className="border-b border-emerald-200 px-4 py-3">Pelanggan</th>
              <th className="border-b border-emerald-200 px-4 py-3">Alamat / HP</th>
              <th className="border-b border-emerald-200 px-4 py-3 text-right">Kibik Terakhir</th>
              <th className="border-b border-emerald-200 px-4 py-3 text-right">Tunggakan</th>
              <th className="border-b border-emerald-200 px-4 py-3 text-right">Aksi Cepat</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                  Tidak ada pelanggan yang cocok dengan pencarian &ldquo;{query}&rdquo;.
                </td>
              </tr>
            ) : (
              filtered.map((c) => (
                <tr key={c.customerCode} className="hover:bg-emerald-50/30">
                  <th
                    scope="row"
                    className="bg-white px-4 py-3 text-left font-bold text-emerald-950"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-900">
                        {c.customerCode}
                      </span>
                      <span>{c.name}</span>
                      {!c.active && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          Nonaktif
                        </span>
                      )}
                    </div>
                  </th>
                  <td data-label="Alamat / HP" className="px-4 py-3 text-xs text-slate-600">
                    <div>
                      <p className="font-medium text-slate-700">{c.address || '-'}</p>
                      <p className="text-slate-500">{c.phone || 'Belum ada no. HP'}</p>
                    </div>
                  </td>
                  <td
                    data-label="Kibik Terakhir"
                    className="px-4 py-3 text-right text-xs tabular-nums"
                  >
                    <p className="font-bold text-slate-900">{c.lastMeter} m³</p>
                    <p className="text-[11px] text-slate-500">
                      {c.lastPeriod ? formatPeriod(c.lastPeriod) : 'Meter awal'}
                    </p>
                  </td>
                  <td data-label="Tunggakan" className="px-4 py-3 text-right tabular-nums">
                    <span
                      className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                        c.totalArrears > 0
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {c.totalArrears > 0 ? formatRupiah(c.totalArrears) : 'Lunas'}
                    </span>
                  </td>
                  <td data-label="Aksi" className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Link
                        to={`/meter?customer=${encodeURIComponent(c.customerCode)}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                      >
                        <Gauge className="h-3.5 w-3.5" />
                        Kibik
                      </Link>
                      <Link
                        to={`/payments?customer=${encodeURIComponent(c.customerCode)}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Bayar
                      </Link>
                      <button
                        type="button"
                        onClick={() => setCardCustomer(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Kartu
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          aria-label={`Edit ${c.name}`}
                          title="Edit pelanggan"
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError('');
                            setDeletingTarget(c);
                          }}
                          aria-label={`Hapus ${c.name}`}
                          title="Hapus pelanggan"
                          className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit Pelanggan */}
      <ModalDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Pelanggan ${editing.customerCode}` : 'Tambah Pelanggan Baru'}
        subtitle="Data pelanggan langsung tersinkron & otomatis memiliki Kartu QR."
        maxWidthClass="w-[min(94vw,480px)]"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
            <div>
              <p className="text-[11px] font-semibold text-emerald-800">
                {editing ? 'ID Pelanggan' : 'ID Pelanggan (Dibuat Otomatis)'}
              </p>
              <p className="text-[11px] text-slate-500">
                {editing
                  ? 'Kode unik pelanggan & QR tidak berubah.'
                  : 'Nomor urut otomatis saat disimpan.'}
              </p>
            </div>
            <span className="rounded-lg border border-emerald-300 bg-white px-3 py-1 text-sm font-extrabold tracking-wider text-emerald-950">
              {editing ? editing.customerCode : nextAutoCode}
            </span>
          </div>

          <div>
            <label htmlFor="cust-name" className="block text-xs font-bold text-slate-700">
              Nama Pelanggan *
            </label>
            <input
              id="cust-name"
              type="text"
              required
              autoFocus
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Bpk. Ahmad / Ibu Siti"
              className="field-input mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
            <span className="field-error mt-1 text-xs text-red-600">Nama pelanggan wajib diisi.</span>
          </div>

          <div>
            <label htmlFor="cust-address" className="block text-xs font-bold text-slate-700">
              Alamat / Blok Rumah
            </label>
            <input
              id="cust-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Contoh: Blok A No. 12, Sukaseneng"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cust-phone" className="block text-xs font-bold text-slate-700">
                No. WhatsApp / HP
              </label>
              <input
                id="cust-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="cust-meter" className="block text-xs font-bold text-slate-700">
                Angka Meteran Awal (m³) *
              </label>
              <input
                id="cust-meter"
                type="number"
                min={0}
                required
                inputMode="numeric"
                value={initialMeter}
                onChange={(e) => setInitialMeter(e.target.value)}
                className="field-input mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {editing && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
              />
              Pelanggan berstatus Aktif
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pelanggan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Konfirmasi Hapus Pelanggan (Super Admin & Bendahara) */}
      <ModalDialog
        open={Boolean(deletingTarget)}
        onClose={() => !deletingBusy && setDeletingTarget(null)}
        title="Hapus Data Pelanggan?"
        subtitle="Tindakan ini akan menghapus data pelanggan secara permanen"
        maxWidthClass="w-[min(94vw,440px)]"
      >
        {deletingTarget && (
          <div className="space-y-4">
            {deleteError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-slate-800">
              <p className="font-extrabold text-red-900">
                {deletingTarget.customerCode} — {deletingTarget.name}
              </p>
              <p className="mt-0.5 text-slate-600">{deletingTarget.address || 'Tanpa alamat'}</p>
              {deletingTarget.totalArrears > 0 && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 font-bold text-amber-950">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                  Pelanggan masih memiliki tunggakan {formatRupiah(deletingTarget.totalArrears)}
                </p>
              )}
            </div>

            <p className="text-xs leading-relaxed text-slate-600">
              Data pelanggan dan daftar tagihannya akan dihapus permanen. Riwayat kas pembayaran
              yang sudah tercatat sebelumnya tetap dipertahankan untuk arsip pembukuan bendahara.
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-red-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingBusy ? 'Menghapus...' : 'Ya, Hapus Pelanggan'}
              </button>
              <button
                type="button"
                autoFocus
                disabled={deletingBusy}
                onClick={() => setDeletingTarget(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <CustomerCardModal
        open={Boolean(cardCustomer)}
        onClose={() => setCardCustomer(null)}
        customer={cardCustomer}
        bills={bills}
        settings={settings}
      />

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onScan={handleScanCustomer}
        title="Cari Pelanggan via QR Kartu"
        contextHint="customer"
      />
    </div>
  );
}
