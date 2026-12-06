import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Gauge,
  Gift,
  LayoutGrid,
  MapPin,
  Phone,
  Plus,
  QrCode,
  Search,
  Table2,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canDeleteCustomer, canManageCustomers } from '../utils/permissions';
import {
  OPENING_ARREARS_PERIOD,
  formatPeriod,
  formatRupiah,
  getCurrentPeriod,
  parseQrPayload,
} from '../utils/format';
import { ModalDialog } from '../components/ModalDialog';
import { CustomerCardModal } from '../components/CustomerCardModal';
import { MeterInputModal } from '../components/MeterInputModal';
import { PaymentModal } from '../components/PaymentModal';
import { ReceiptModal } from '../components/ReceiptModal';
import { QrScannerModal } from '../components/QrScannerModal';
import type { Customer, Payment } from '../types';

export function CustomersPage() {
  const { session, settings, customers, bills, saveCustomer, deleteCustomer } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [meterPeriod, setMeterPeriod] = useState<string>(getCurrentPeriod());
  const [filter, setFilter] = useState<'all' | 'unrecorded' | 'arrears' | 'clear'>(() => {
    const param = searchParams.get('filter');
    if (param === 'unrecorded' || param === 'arrears' || param === 'clear') return param;
    return 'all';
  });
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<Customer | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Popup operasional langsung di halaman Pelanggan (Kibik, Bayar, Kartu, Struk)
  const [meterCustomer, setMeterCustomer] = useState<Customer | null>(null);
  const [payCustomer, setPayCustomer] = useState<Customer | null>(null);
  const [cardCustomer, setCardCustomer] = useState<Customer | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<Payment | null>(null);
  const [actionToast, setActionToast] = useState('');
  const [qrOpen, setQrOpen] = useState(false);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [initialMeter, setInitialMeter] = useState('0');
  const [openingArrears, setOpeningArrears] = useState('0');
  const [freeFirstMonth, setFreeFirstMonth] = useState(false);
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

  // Dukung pintasan query param (contoh: /customers?filter=unrecorded atau ?customer=BH-001&action=pay)
  useEffect(() => {
    const paramFilter = searchParams.get('filter');
    const paramCustomer = searchParams.get('customer');
    const paramAction = searchParams.get('action');

    if (paramFilter === 'unrecorded' || paramFilter === 'arrears' || paramFilter === 'clear') {
      setFilter(paramFilter);
    }

    if (paramCustomer && customers.length > 0) {
      const target = customers.find(
        (c) => c.customerCode.toUpperCase() === paramCustomer.toUpperCase()
      );
      if (target) {
        if (paramAction === 'meter') setMeterCustomer(target);
        else if (paramAction === 'pay') setPayCustomer(target);
        else if (paramAction === 'card') setCardCustomer(target);
        else setQuery(target.customerCode);
        setSearchParams({}, { replace: true });
      }
    } else if (paramFilter) {
      setSearchParams({}, { replace: true });
    }
  }, [customers, searchParams, setSearchParams]);

  const periodBillMap = useMemo(() => {
    const map = new Map<string, (typeof bills)[number]>();
    bills.filter((b) => b.period === meterPeriod).forEach((b) => map.set(b.customerCode, b));
    return map;
  }, [bills, meterPeriod]);

  const counts = useMemo(() => {
    const activeCustomers = customers.filter((c) => c.active);
    const recorded = activeCustomers.filter((c) => periodBillMap.has(c.customerCode)).length;
    const unrecorded = activeCustomers.length - recorded;
    const arrears = customers.filter((c) => c.totalArrears > 0).length;
    return {
      all: customers.length,
      active: activeCustomers.length,
      recorded,
      unrecorded,
      arrears,
      clear: customers.length - arrears,
    };
  }, [customers, periodBillMap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter === 'unrecorded' && (!c.active || periodBillMap.has(c.customerCode))) return false;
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
  }, [customers, filter, periodBillMap, query]);

  const editingFreeMeta = useMemo(() => {
    if (!editing) {
      return {
        usedPeriod: '',
        hasLockedHistory: false,
        singleUnpaidPeriod: '',
      };
    }
    const monthlyBills = bills.filter(
      (b) => b.customerCode === editing.customerCode && b.period !== OPENING_ARREARS_PERIOD
    );
    const usedPeriod =
      editing.freeFirstMonthPeriod || monthlyBills.find((b) => b.isFreeFirstMonth)?.period || '';
    const hasLockedHistory =
      !usedPeriod && (monthlyBills.length > 1 || monthlyBills.some((b) => b.paidAmount > 0));
    const singleUnpaidPeriod =
      !usedPeriod && monthlyBills.length === 1 && monthlyBills[0].paidAmount === 0
        ? monthlyBills[0].period
        : '';
    return { usedPeriod, hasLockedHistory, singleUnpaidPeriod };
  }, [bills, editing]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setAddress('');
    setPhone('');
    setInitialMeter('0');
    setOpeningArrears('0');
    setFreeFirstMonth(false);
    setActive(true);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    const existingOpening = bills.find(
      (b) => b.customerCode === c.customerCode && b.period === OPENING_ARREARS_PERIOD
    );
    const usedFreeBill = bills.find(
      (b) =>
        b.customerCode === c.customerCode &&
        b.period !== OPENING_ARREARS_PERIOD &&
        b.isFreeFirstMonth
    );
    setEditing(c);
    setName(c.name);
    setAddress(c.address);
    setPhone(c.phone);
    setInitialMeter(String(c.initialMeter));
    setOpeningArrears(String(existingOpening ? existingOpening.totalBill : 0));
    setFreeFirstMonth(Boolean(c.freeFirstMonth || c.freeFirstMonthPeriod || usedFreeBill));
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
          openingArrears: Number(openingArrears) || 0,
          freeFirstMonth,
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

  const receiptCustomer = activeReceipt
    ? customers.find((c) => c.customerCode === activeReceipt.customerCode) || null
    : null;
  const receiptBill = activeReceipt
    ? bills.find((b) => b.billId === activeReceipt.billId)
    : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-emerald-950">Data Pelanggan</h1>
          <p className="text-xs text-slate-600">
            Total {customers.length} pelanggan • Progres {formatPeriod(meterPeriod)}:{' '}
            <strong className="text-emerald-800">
              {counts.recorded} / {counts.active} rumah
            </strong>{' '}
            sudah dicatat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Pilih bulan pencatatan kibik"
            value={meterPeriod}
            onChange={(e) => setMeterPeriod(e.target.value)}
            className="rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-xs font-bold text-emerald-950 shadow-xs"
          />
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

      {actionToast && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950 shadow-xs"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{actionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionToast('')}
            aria-label="Tutup pemberitahuan"
            className="rounded-lg p-0.5 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `Semua (${counts.all})` },
                { id: 'unrecorded', label: `Belum Catat (${counts.unrecorded})` },
                { id: 'arrears', label: `Menunggak (${counts.arrears})` },
                { id: 'clear', label: `Lunas (${counts.clear})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                  filter === item.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-emerald-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Toggle Kartu / Tabel khusus layar tablet & desktop */}
          <div
            role="group"
            aria-label="Mode tampilan daftar pelanggan"
            className="hidden items-center rounded-xl border border-emerald-200 bg-emerald-50/70 p-0.5 md:inline-flex"
          >
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                viewMode === 'cards'
                  ? 'bg-white text-emerald-900 shadow-xs'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kartu
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                viewMode === 'table'
                  ? 'bg-white text-emerald-900 shadow-xs'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Tabel
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-300 bg-white px-6 py-12 text-center shadow-xs">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Users className="h-6 w-6" />
          </span>
          <p className="text-sm font-bold text-emerald-950">Data pelanggan tidak ditemukan</p>
          <p className="mt-1 text-xs text-slate-500">
            {query
              ? `Tidak ada pelanggan yang cocok dengan kata kunci "${query}".`
              : 'Belum ada pelanggan pada kategori ini.'}
          </p>
        </div>
      ) : (
        <>
          {/* Tampilan Kartu Pelanggan (Selalu tampil di Mobile; pilihan default di Desktop) */}
          <div
            className={`grid grid-cols-1 gap-3.5 md:grid-cols-2 ${
              viewMode === 'table' ? 'md:hidden' : ''
            }`}
          >
            {filtered.map((c) => {
              const hasArrears = c.totalArrears > 0;
              const recordedBill = periodBillMap.get(c.customerCode);
              const hasPendingFreeMonth = Boolean(
                c.freeFirstMonth &&
                  !c.freeFirstMonthPeriod &&
                  !bills.some((b) => b.customerCode === c.customerCode && b.isFreeFirstMonth)
              );
              return (
                <article
                  key={c.customerCode}
                  className={`group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition hover:shadow-md ${
                    hasArrears ? 'border-amber-200/90' : 'border-emerald-200/90'
                  }`}
                >
                  {/* Garis Aksen Status di Atas Kartu */}
                  <div
                    className={`h-1.5 w-full ${
                      !c.active
                        ? 'bg-slate-300'
                        : hasArrears
                          ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400'
                          : 'bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400'
                    }`}
                  />

                  <div className="flex flex-1 flex-col p-4">
                    {/* Header: ID + Nama + Lencana Status */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-emerald-900">
                            {c.customerCode}
                          </span>
                          {hasPendingFreeMonth && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-extrabold text-teal-900">
                              <Gift className="h-3 w-3 text-teal-700" />
                              Gratis Bln 1
                            </span>
                          )}
                          {!c.active && (
                            <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <h2 className="mt-1.5 truncate text-base font-extrabold text-emerald-950">
                          {c.name}
                        </h2>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
                          hasArrears
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {hasArrears ? (
                          <>
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                            Menunggak
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Lunas
                          </>
                        )}
                      </span>
                    </div>

                    {/* Alamat & Nomor HP */}
                    <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                      <p className="flex items-start gap-1.5">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span className="line-clamp-1">{c.address || 'Alamat belum diisi'}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span>{c.phone || 'Belum ada nomor HP / WA'}</span>
                      </p>
                    </div>

                    {/* Ringkasan 2 Kolom Sejajar: Kibik Terakhir & Total Tunggakan */}
                    <div className="mt-3.5 grid grid-cols-2 divide-x divide-emerald-200/70 rounded-xl border border-emerald-100 bg-brand-bg px-3 py-2.5">
                      <div className="pr-3">
                        <p className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                          Kibik Terakhir
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-slate-900 tabular-nums">
                          {c.lastMeter} <span className="text-xs font-semibold text-slate-500">m³</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {recordedBill
                            ? `✓ ${formatPeriod(meterPeriod)}${recordedBill.isFreeFirstMonth ? ' (Gratis)' : ''}`
                            : c.lastPeriod
                              ? `${formatPeriod(c.lastPeriod)} • Belum catat`
                              : 'Meter awal • Belum catat'}
                        </p>
                      </div>

                      <div className="pl-3">
                        <p className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                          Total Tunggakan
                        </p>
                        <p
                          className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                            hasArrears ? 'text-amber-800' : 'text-emerald-700'
                          }`}
                        >
                          {hasArrears ? formatRupiah(c.totalArrears) : 'Rp 0'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {hasArrears ? 'Belum lunas' : 'Tidak ada tunggakan'}
                        </p>
                      </div>
                    </div>

                    {/* Tombol Aksi Utama: Popup Kibik, Popup Bayar, Popup Kartu */}
                    <div className="mt-3.5 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setMeterCustomer(c)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2.5 text-xs font-bold text-emerald-950 transition hover:bg-emerald-100"
                      >
                        <Gauge className="h-4 w-4 text-emerald-700" />
                        <span>Kibik</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayCustomer(c)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700"
                      >
                        <Wallet className="h-4 w-4" />
                        <span>Bayar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCardCustomer(c)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
                      >
                        <QrCode className="h-4 w-4 text-amber-700" />
                        <span>Kartu</span>
                      </button>
                    </div>

                    {/* Baris Kelola Khusus Super Admin & Bendahara */}
                    {(canEdit || canDelete) && (
                      <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-900"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit Data
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError('');
                              setDeletingTarget(c);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/80 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Tampilan Tabel Khusus Desktop (jika user memilih mode Tabel) */}
          {viewMode === 'table' && (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="customers-table-caption"
              className="table-wrapper hidden rounded-2xl border border-emerald-200/80 bg-white shadow-xs md:block"
            >
              <table className="responsive-data-table text-sm">
                <caption id="customers-table-caption" className="visually-hidden">
                  Daftar pelanggan PAM Air Satelit Musholla Baitul Hikmah
                </caption>
                <thead>
                  <tr className="bg-emerald-50 text-left text-xs font-bold tracking-wider text-emerald-950 uppercase">
                    <th className="border-b border-emerald-200 px-4 py-3">Pelanggan</th>
                    <th className="border-b border-emerald-200 px-4 py-3">Alamat / HP</th>
                    <th className="border-b border-emerald-200 px-4 py-3 text-right">
                      Kibik Terakhir
                    </th>
                    <th className="border-b border-emerald-200 px-4 py-3 text-right">Tunggakan</th>
                    <th className="border-b border-emerald-200 px-4 py-3 text-right">Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((c) => (
                    <tr key={c.customerCode} className="hover:bg-emerald-50/30">
                      <th
                        scope="row"
                        className="bg-white px-4 py-3 text-left font-bold text-emerald-950"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-900">
                            {c.customerCode}
                          </span>
                          <span>{c.name}</span>
                          {c.freeFirstMonth &&
                            !c.freeFirstMonthPeriod &&
                            !bills.some(
                              (b) => b.customerCode === c.customerCode && b.isFreeFirstMonth
                            ) && (
                              <span className="inline-flex items-center gap-1 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-900">
                                <Gift className="h-3 w-3" />
                                Gratis Bln 1
                              </span>
                            )}
                          {!c.active && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              Nonaktif
                            </span>
                          )}
                        </div>
                      </th>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p className="font-medium text-slate-700">{c.address || '-'}</p>
                        <p className="text-slate-500">{c.phone || 'Belum ada no. HP'}</p>
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums">
                        <p className="font-bold text-slate-900">{c.lastMeter} m³</p>
                        <p className="text-[11px] text-slate-500">
                          {c.lastPeriod ? formatPeriod(c.lastPeriod) : 'Meter awal'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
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
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMeterCustomer(c)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                          >
                            <Gauge className="h-3.5 w-3.5" />
                            Kibik
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayCustomer(c)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            <Wallet className="h-3.5 w-3.5" />
                            Bayar
                          </button>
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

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

          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
            <label htmlFor="cust-opening-arrears" className="block text-xs font-bold text-amber-950">
              Tunggakan Lama / Saldo Awal (Rp) — Opsional
            </label>
            <p id="cust-arrears-hint" className="mt-0.5 mb-1.5 text-[11px] text-amber-900/80">
              Isi jika pelanggan masih punya sisa tunggakan dari catatan buku lama (isi 0 jika tidak
              ada). Otomatis masuk ke tagihan &amp; bisa dicicil/dilunasi di menu Bayar.
            </p>
            <input
              id="cust-opening-arrears"
              type="number"
              min={0}
              inputMode="numeric"
              aria-describedby="cust-arrears-hint"
              value={openingArrears}
              onChange={(e) => setOpeningArrears(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm font-extrabold text-amber-950 tabular-nums outline-none focus:border-amber-500"
            />
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5">
            <label
              htmlFor="cust-free-first-month"
              className={`flex min-h-[44px] items-start gap-3 ${
                editingFreeMeta.usedPeriod || editingFreeMeta.hasLockedHistory
                  ? 'cursor-not-allowed'
                  : 'cursor-pointer'
              }`}
            >
              <input
                id="cust-free-first-month"
                name="freeFirstMonth"
                type="checkbox"
                checked={editingFreeMeta.usedPeriod ? true : freeFirstMonth}
                disabled={Boolean(editingFreeMeta.usedPeriod || editingFreeMeta.hasLockedHistory)}
                aria-describedby="cust-free-month-hint"
                onChange={(e) => setFreeFirstMonth(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-teal-400 accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-teal-950">
                  <Gift className="h-3.5 w-3.5 text-teal-700" />
                  <span>Gratis 1 Bulan Pertama (Khusus Pelanggan Baru)</span>
                </span>
                <span
                  id="cust-free-month-hint"
                  className="mt-1 block text-[11px] leading-relaxed text-teal-900/80"
                >
                  {editingFreeMeta.usedPeriod
                    ? `Promo sudah terpakai pada tagihan ${formatPeriod(editingFreeMeta.usedPeriod)} (terkunci demi akurasi pembukuan).`
                    : editingFreeMeta.hasLockedHistory
                      ? 'Pelanggan sudah memiliki riwayat tagihan/pembayaran bulanan sehingga tidak berlaku untuk promo pelanggan baru.'
                      : 'Centang hanya untuk pelanggan baru pasang: pemakaian air & biaya admin bulan pertama otomatis Rp 0 (Lunas) saat meteran dicatat. Biarkan kosong untuk pelanggan lama dari 2026.'}
                </span>
                {editingFreeMeta.singleUnpaidPeriod && freeFirstMonth && (
                  <span className="mt-1.5 block rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900">
                    Tip: Tagihan {formatPeriod(editingFreeMeta.singleUnpaidPeriod)} sudah tercatat
                    sebelumnya. Setelah disimpan, buka Input Kibik bulan tersebut lalu klik Simpan
                    untuk mengubahnya jadi Gratis Rp 0.
                  </span>
                )}
              </span>
            </label>
          </div>

          {editing && (
            <label
              htmlFor="cust-active"
              className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700"
            >
              <input
                id="cust-active"
                name="active"
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4.5 w-4.5 cursor-pointer rounded border-slate-300 accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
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

      <MeterInputModal
        open={Boolean(meterCustomer)}
        onClose={() => setMeterCustomer(null)}
        customer={meterCustomer}
        initialPeriod={meterPeriod}
        onSaved={(savedBill, cust) => {
          setActionToast(
            savedBill.isFreeFirstMonth
              ? `Meteran ${cust.name} (${formatPeriod(savedBill.period)}) tersimpan: ${savedBill.usage} m³ — Tagihan Rp 0 (Lunas, Gratis 1 Bulan Pertama).`
              : `Tagihan ${cust.name} (${formatPeriod(savedBill.period)}) tersimpan: pemakaian ${savedBill.usage} m³, total ${formatRupiah(savedBill.totalBill)}.`
          );
        }}
        onSavedAndPay={(cust) => {
          setMeterCustomer(null);
          setPayCustomer(cust);
        }}
        onDeleted={(deletedBill, cust) => {
          setActionToast(
            `Tagihan ${cust.name} (${formatPeriod(deletedBill.period)}) dibatalkan. Meteran & tunggakan pelanggan sudah dirapikan otomatis.`
          );
        }}
      />

      <PaymentModal
        open={Boolean(payCustomer)}
        onClose={() => setPayCustomer(null)}
        customer={payCustomer}
        onOpenReceipt={(payment) => {
          setPayCustomer(null);
          setActiveReceipt(payment);
        }}
        onOpenMeter={(cust) => {
          setPayCustomer(null);
          setMeterCustomer(cust);
        }}
        onOpenCard={(cust) => {
          setPayCustomer(null);
          setCardCustomer(cust);
        }}
      />

      <ReceiptModal
        open={Boolean(activeReceipt && receiptCustomer)}
        onClose={() => setActiveReceipt(null)}
        data={
          activeReceipt && receiptCustomer
            ? {
                settings,
                customer: receiptCustomer,
                bill: receiptBill,
                payment: activeReceipt,
                remainingTotalArrears: receiptCustomer.totalArrears,
              }
            : null
        }
      />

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
