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
    <div className="space-y-[var(--space-lg)]">
      {/* Header Halaman */}
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-md)]">
        <div>
          <h1 className="phi-h1">Data Pelanggan</h1>
          <p className="phi-meta mt-[var(--space-2xs)]">
            Total {customers.length} pelanggan • Progres {formatPeriod(meterPeriod)}:{' '}
            <strong className="text-accent">
              {counts.recorded} / {counts.active} rumah
            </strong>{' '}
            sudah dicatat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-[var(--space-sm)]">
          <input
            type="month"
            aria-label="Pilih bulan pencatatan kibik"
            value={meterPeriod}
            onChange={(e) => setMeterPeriod(e.target.value)}
            className="phi-input !w-auto !text-[13px] font-semibold"
          />
          <button type="button" onClick={() => setQrOpen(true)} className="btn-phi-gold">
            <QrCode className="h-4 w-4" />
            Scan QR
          </button>
          {canEdit && (
            <button type="button" onClick={openAdd} className="btn-phi-primary">
              <Plus className="h-4 w-4" />
              Tambah Pelanggan
            </button>
          )}
        </div>
      </div>

      {actionToast && (
        <div
          role="status"
          className="flex items-start justify-between gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-accent-border bg-accent-soft px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold text-ink"
        >
          <div className="flex items-start gap-[var(--space-sm)]">
            <CheckCircle2 className="mt-[2px] h-4 w-4 shrink-0 text-accent" />
            <span>{actionToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionToast('')}
            aria-label="Tutup pemberitahuan"
            className="rounded-[var(--phi-radius-sm)] p-[4px] text-accent hover:bg-teal-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pencarian & Filter */}
      <div className="surface-card flex flex-col gap-[var(--space-md)] p-[var(--space-md)] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-[14px] h-4 w-4 -translate-y-1/2 text-accent" />
          <input
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, ID (BH-001), alamat, atau no. HP..."
            className="phi-input !bg-canvas !pl-[40px]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-[var(--space-sm)]">
          <div className="flex flex-wrap gap-[var(--space-xs)]">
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
                className={`btn-phi-chip ${
                  filter === item.id
                    ? 'bg-accent text-accent-contrast'
                    : 'border border-[var(--border-subtle)] bg-surface text-ink-secondary hover:bg-subtle hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Toggle Kartu / Tabel khusus tablet & desktop */}
          <div
            role="group"
            aria-label="Mode tampilan daftar pelanggan"
            className="hidden items-center rounded-full border border-[var(--border-subtle)] bg-subtle p-[4px] md:inline-flex"
          >
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-[4px] rounded-full px-[10px] py-[6px] text-[13px] font-semibold transition ${
                viewMode === 'cards'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kartu
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-[4px] rounded-full px-[10px] py-[6px] text-[13px] font-semibold transition ${
                viewMode === 'table'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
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
        <div className="surface-card flex flex-col items-center justify-center border-dashed px-[var(--space-lg)] py-[var(--space-2xl)] text-center">
          <span className="mb-[var(--space-md)] flex h-[54px] w-[54px] items-center justify-center rounded-[var(--phi-radius-lg)] bg-accent-soft text-accent">
            <Users className="h-[26px] w-[26px]" />
          </span>
          <p className="phi-h3">Data pelanggan tidak ditemukan</p>
          <p className="phi-meta mt-[var(--space-2xs)]">
            {query
              ? `Tidak ada pelanggan yang cocok dengan kata kunci "${query}".`
              : 'Belum ada pelanggan pada kategori ini.'}
          </p>
        </div>
      ) : (
        <>
          {/* Daftar Kartu Pelanggan — Golden Grid Gap 26px, Tonal Elevation #FFFFFF */}
          <div
            className={`grid grid-cols-1 gap-[var(--space-md)] md:grid-cols-2 lg:gap-[var(--space-lg)] ${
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
                  className="surface-card flex flex-col justify-between p-[var(--space-md)] transition hover:shadow-[0_6px_18px_rgba(15,23,42,0.06)] sm:p-[var(--space-lg)]"
                >
                  <div>
                    {/* Header: ID + Nama + Badge Status */}
                    <div className="flex items-start justify-between gap-[var(--space-sm)]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-[var(--space-xs)]">
                          <span className="phi-overline rounded-[var(--phi-radius-sm)] border border-accent-border bg-accent-soft px-[10px] py-[4px] text-accent">
                            {c.customerCode}
                          </span>
                          {hasPendingFreeMonth && (
                            <span className="phi-overline inline-flex items-center gap-[4px] rounded-[var(--phi-radius-sm)] border border-accent-border bg-accent-soft px-[10px] py-[4px] text-accent">
                              <Gift className="h-3 w-3" />
                              Gratis Bln 1
                            </span>
                          )}
                          {!c.active && (
                            <span className="phi-overline rounded-[var(--phi-radius-sm)] bg-subtle px-[10px] py-[4px] text-ink-muted">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <h2 className="phi-h2 mt-[var(--space-xs)] truncate">{c.name}</h2>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-[4px] rounded-full border px-[10px] py-[4px] text-[13px] font-semibold ${
                          hasArrears
                            ? 'border-gold-border bg-gold-bg text-gold-strong'
                            : 'border-accent-border bg-accent-soft text-accent'
                        }`}
                      >
                        {hasArrears ? (
                          <>
                            <AlertTriangle className="h-3.5 w-3.5 text-gold" />
                            Menunggak
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
                            Lunas
                          </>
                        )}
                      </span>
                    </div>

                    {/* Alamat & Nomor HP */}
                    <div className="mt-[var(--space-sm)] space-y-[var(--space-2xs)] text-[13px] text-ink-secondary">
                      <p className="flex items-start gap-[var(--space-xs)]">
                        <MapPin className="mt-[2px] h-4 w-4 shrink-0 text-accent" />
                        <span className="line-clamp-1">{c.address || 'Alamat belum diisi'}</span>
                      </p>
                      <p className="flex items-center gap-[var(--space-xs)]">
                        <Phone className="h-4 w-4 shrink-0 text-ink-muted" />
                        <span>{c.phone || 'Belum ada nomor HP / WA'}</span>
                      </p>
                    </div>

                    {/* Ringkasan 2 Kolom: Kibik Terakhir & Total Tunggakan */}
                    <div className="surface-subtle mt-[var(--space-md)] grid grid-cols-2 divide-x divide-[var(--border-subtle)] px-[var(--space-md)] py-[var(--space-sm)]">
                      <div className="pr-[var(--space-sm)]">
                        <p className="phi-overline text-ink-muted">Kibik Terakhir</p>
                        <p className="mt-[2px] text-[16px] font-bold text-ink tabular-nums">
                          {c.lastMeter}{' '}
                          <span className="text-[13px] font-medium text-ink-secondary">m³</span>
                        </p>
                        <p className="mt-[2px] text-[13px] leading-[18px] text-ink-secondary">
                          {recordedBill
                            ? `✓ ${formatPeriod(meterPeriod)}${recordedBill.isFreeFirstMonth ? ' (Gratis)' : ''}`
                            : c.lastPeriod
                              ? `${formatPeriod(c.lastPeriod)} • Belum catat`
                              : 'Meter awal • Belum catat'}
                        </p>
                      </div>

                      <div className="pl-[var(--space-md)]">
                        <p className="phi-overline text-ink-muted">Total Tunggakan</p>
                        <p
                          className={`mt-[2px] text-[16px] font-bold tabular-nums ${
                            hasArrears ? 'text-gold-strong' : 'text-accent'
                          }`}
                        >
                          {hasArrears ? formatRupiah(c.totalArrears) : 'Rp 0'}
                        </p>
                        <p className="mt-[2px] text-[13px] leading-[18px] text-ink-secondary">
                          {hasArrears ? 'Belum lunas' : 'Tidak ada tunggakan'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Hierarki Aksi (1 Solid Primary CTA: Bayar, 2 Secondary: Kibik & Kartu) */}
                  <div className="mt-[var(--space-md)]">
                    <div className="grid grid-cols-3 gap-[var(--space-sm)]">
                      <button
                        type="button"
                        onClick={() => setMeterCustomer(c)}
                        className="btn-phi-secondary !px-[10px]"
                      >
                        <Gauge className="h-4 w-4 text-accent" />
                        <span>Kibik</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayCustomer(c)}
                        className="btn-phi-primary !px-[10px]"
                      >
                        <Wallet className="h-4 w-4" />
                        <span>Bayar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCardCustomer(c)}
                        className="btn-phi-gold !px-[10px]"
                      >
                        <QrCode className="h-4 w-4" />
                        <span>Kartu</span>
                      </button>
                    </div>

                    {/* Aksi Tersier Kelola (Admin & Bendahara) */}
                    {(canEdit || canDelete) && (
                      <div className="mt-[var(--space-sm)] flex items-center justify-end gap-[var(--space-sm)] border-t border-[var(--border-subtle)] pt-[var(--space-sm)]">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="btn-phi-ghost !min-h-[34px] !px-[10px] !py-[6px]"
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
                            className="inline-flex min-h-[34px] items-center gap-[4px] rounded-[var(--phi-radius-md)] px-[10px] py-[6px] text-[13px] font-semibold text-red-700 transition hover:bg-red-50"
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

          {/* Mode Tabel Khusus Desktop */}
          {viewMode === 'table' && (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="customers-table-caption"
              className="surface-card table-wrapper hidden md:block"
            >
              <table className="responsive-data-table text-[13px]">
                <caption id="customers-table-caption" className="visually-hidden">
                  Daftar pelanggan PAM Air Satelit Musholla Baitul Hikmah
                </caption>
                <thead>
                  <tr className="bg-subtle text-left text-[13px] font-semibold text-ink">
                    <th className="border-b border-[var(--border-subtle)] px-[var(--space-md)] py-[var(--space-sm)]">
                      Pelanggan
                    </th>
                    <th className="border-b border-[var(--border-subtle)] px-[var(--space-md)] py-[var(--space-sm)]">
                      Alamat / HP
                    </th>
                    <th className="border-b border-[var(--border-subtle)] px-[var(--space-md)] py-[var(--space-sm)] text-right">
                      Kibik Terakhir
                    </th>
                    <th className="border-b border-[var(--border-subtle)] px-[var(--space-md)] py-[var(--space-sm)] text-right">
                      Tunggakan
                    </th>
                    <th className="border-b border-[var(--border-subtle)] px-[var(--space-md)] py-[var(--space-sm)] text-right">
                      Aksi Cepat
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filtered.map((c) => (
                    <tr key={c.customerCode} className="hover:bg-canvas">
                      <th
                        scope="row"
                        className="bg-surface px-[var(--space-md)] py-[var(--space-sm)] text-left font-semibold text-ink"
                      >
                        <div className="flex flex-wrap items-center gap-[var(--space-xs)]">
                          <span className="phi-overline rounded-[var(--phi-radius-sm)] bg-accent-soft px-[6px] py-[2px] text-accent">
                            {c.customerCode}
                          </span>
                          <span className="text-[16px] font-semibold">{c.name}</span>
                          {c.freeFirstMonth &&
                            !c.freeFirstMonthPeriod &&
                            !bills.some(
                              (b) => b.customerCode === c.customerCode && b.isFreeFirstMonth
                            ) && (
                              <span className="phi-overline inline-flex items-center gap-[4px] rounded-[var(--phi-radius-sm)] bg-accent-soft px-[6px] py-[2px] text-accent">
                                <Gift className="h-3 w-3" />
                                Gratis Bln 1
                              </span>
                            )}
                          {!c.active && (
                            <span className="phi-overline rounded-[var(--phi-radius-sm)] bg-subtle px-[6px] py-[2px] text-ink-muted">
                              Nonaktif
                            </span>
                          )}
                        </div>
                      </th>
                      <td className="px-[var(--space-md)] py-[var(--space-sm)] text-ink-secondary">
                        <p className="font-medium text-ink">{c.address || '-'}</p>
                        <p className="text-ink-muted">{c.phone || 'Belum ada no. HP'}</p>
                      </td>
                      <td className="px-[var(--space-md)] py-[var(--space-sm)] text-right tabular-nums">
                        <p className="font-bold text-ink">{c.lastMeter} m³</p>
                        <p className="text-ink-muted">
                          {c.lastPeriod ? formatPeriod(c.lastPeriod) : 'Meter awal'}
                        </p>
                      </td>
                      <td className="px-[var(--space-md)] py-[var(--space-sm)] text-right tabular-nums">
                        <span
                          className={`inline-block rounded-[var(--phi-radius-sm)] border px-[10px] py-[4px] font-bold ${
                            c.totalArrears > 0
                              ? 'border-gold-border bg-gold-bg text-gold-strong'
                              : 'border-accent-border bg-accent-soft text-accent'
                          }`}
                        >
                          {c.totalArrears > 0 ? formatRupiah(c.totalArrears) : 'Lunas'}
                        </span>
                      </td>
                      <td className="px-[var(--space-md)] py-[var(--space-sm)]">
                        <div className="flex flex-wrap justify-end gap-[var(--space-xs)]">
                          <button
                            type="button"
                            onClick={() => setMeterCustomer(c)}
                            className="btn-phi-secondary !min-h-[36px] !px-[10px] !py-[6px]"
                          >
                            <Gauge className="h-3.5 w-3.5 text-accent" />
                            Kibik
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayCustomer(c)}
                            className="btn-phi-primary !min-h-[36px] !px-[10px] !py-[6px]"
                          >
                            <Wallet className="h-3.5 w-3.5" />
                            Bayar
                          </button>
                          <button
                            type="button"
                            onClick={() => setCardCustomer(c)}
                            className="btn-phi-gold !min-h-[36px] !px-[10px] !py-[6px]"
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
                              className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[var(--phi-radius-md)] border border-[var(--border-subtle)] bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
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
                              className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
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
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-[var(--space-md)]">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] text-red-800"
            >
              <AlertCircle className="mt-[2px] h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="surface-subtle flex items-center justify-between px-[var(--space-md)] py-[var(--space-sm)]">
            <div>
              <p className="phi-overline text-accent">
                {editing ? 'ID Pelanggan' : 'ID Pelanggan (Otomatis)'}
              </p>
              <p className="phi-meta">
                {editing
                  ? 'Kode unik pelanggan & QR tidak berubah.'
                  : 'Nomor urut otomatis saat disimpan.'}
              </p>
            </div>
            <span className="rounded-[var(--phi-radius-sm)] border border-accent-border bg-surface px-[10px] py-[6px] text-[16px] font-bold tracking-wider text-ink">
              {editing ? editing.customerCode : nextAutoCode}
            </span>
          </div>

          <div>
            <label htmlFor="cust-name" className="block text-[13px] font-semibold text-ink">
              Nama Pelanggan *
            </label>
            <input
              id="cust-name"
              name="name"
              type="text"
              required
              autoFocus
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Bpk. Ahmad / Ibu Siti"
              className="phi-input field-input mt-[var(--space-xs)]"
            />
            <span className="field-error mt-[var(--space-xs)] text-[13px] text-red-600">
              Nama pelanggan wajib diisi.
            </span>
          </div>

          <div>
            <label htmlFor="cust-address" className="block text-[13px] font-semibold text-ink">
              Alamat / Blok Rumah
            </label>
            <input
              id="cust-address"
              name="address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Contoh: Blok A No. 12, Sukaseneng"
              className="phi-input mt-[var(--space-xs)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-[var(--space-md)] sm:grid-cols-2">
            <div>
              <label htmlFor="cust-phone" className="block text-[13px] font-semibold text-ink">
                No. WhatsApp / HP
              </label>
              <input
                id="cust-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="phi-input mt-[var(--space-xs)]"
              />
            </div>

            <div>
              <label htmlFor="cust-meter" className="block text-[13px] font-semibold text-ink">
                Angka Meteran Awal (m³) *
              </label>
              <input
                id="cust-meter"
                name="initialMeter"
                type="number"
                min={0}
                required
                inputMode="numeric"
                value={initialMeter}
                onChange={(e) => setInitialMeter(e.target.value)}
                className="phi-input field-input mt-[var(--space-xs)] font-bold tabular-nums"
              />
            </div>
          </div>

          <div className="rounded-[var(--phi-radius-md)] border border-gold-border bg-gold-bg p-[var(--space-md)]">
            <label
              htmlFor="cust-opening-arrears"
              className="block text-[13px] font-semibold text-gold-strong"
            >
              Tunggakan Lama / Saldo Awal (Rp) — Opsional
            </label>
            <p id="cust-arrears-hint" className="mt-[2px] mb-[var(--space-sm)] text-[13px] leading-[20px] text-ink-secondary">
              Isi jika pelanggan masih punya sisa tunggakan dari catatan buku lama (isi 0 jika tidak
              ada). Otomatis masuk ke tagihan &amp; bisa dicicil/dilunasi di popup Bayar.
            </p>
            <input
              id="cust-opening-arrears"
              name="openingArrears"
              type="number"
              min={0}
              inputMode="numeric"
              aria-describedby="cust-arrears-hint"
              value={openingArrears}
              onChange={(e) => setOpeningArrears(e.target.value)}
              placeholder="0"
              className="phi-input font-bold text-gold-strong tabular-nums"
            />
          </div>

          <div className="rounded-[var(--phi-radius-md)] border border-accent-border bg-accent-soft p-[var(--space-md)]">
            <label
              htmlFor="cust-free-first-month"
              className={`flex min-h-[44px] items-start gap-[var(--space-sm)] ${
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
                className="mt-[2px] h-5 w-5 shrink-0 cursor-pointer rounded border-accent-border accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-[var(--space-xs)] text-[13px] font-bold text-ink">
                  <Gift className="h-4 w-4 text-accent" />
                  <span>Gratis 1 Bulan Pertama (Khusus Pelanggan Baru)</span>
                </span>
                <span
                  id="cust-free-month-hint"
                  className="mt-[var(--space-2xs)] block text-[13px] leading-[20px] text-ink-secondary"
                >
                  {editingFreeMeta.usedPeriod
                    ? `Promo sudah terpakai pada tagihan ${formatPeriod(editingFreeMeta.usedPeriod)} (terkunci demi akurasi pembukuan).`
                    : editingFreeMeta.hasLockedHistory
                      ? 'Pelanggan sudah memiliki riwayat tagihan/pembayaran bulanan sehingga tidak berlaku untuk promo pelanggan baru.'
                      : 'Centang hanya untuk pelanggan baru pasang: pemakaian air & biaya admin bulan pertama otomatis Rp 0 (Lunas) saat meteran dicatat. Biarkan kosong untuk pelanggan lama dari 2026.'}
                </span>
                {editingFreeMeta.singleUnpaidPeriod && freeFirstMonth && (
                  <span className="mt-[var(--space-xs)] block rounded-[var(--phi-radius-sm)] bg-surface px-[10px] py-[6px] text-[13px] font-medium text-accent">
                    Tip: Tagihan {formatPeriod(editingFreeMeta.singleUnpaidPeriod)} sudah tercatat
                    sebelumnya. Setelah disimpan, buka popup Kibik bulan tersebut lalu klik Simpan
                    untuk mengubahnya jadi Gratis Rp 0.
                  </span>
                )}
              </span>
            </label>
          </div>

          {editing && (
            <label
              htmlFor="cust-active"
              className="flex min-h-[44px] cursor-pointer items-center gap-[var(--space-sm)] text-[13px] font-semibold text-ink"
            >
              <input
                id="cust-active"
                name="active"
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4.5 w-4.5 cursor-pointer rounded border-[var(--border-control)] accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              />
              Pelanggan berstatus Aktif
            </label>
          )}

          <div className="flex justify-end gap-[var(--space-sm)] pt-[var(--space-xs)]">
            <button type="button" onClick={() => setFormOpen(false)} className="btn-phi-secondary">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-phi-primary">
              {saving ? 'Menyimpan...' : 'Simpan Pelanggan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Konfirmasi Hapus Pelanggan */}
      <ModalDialog
        open={Boolean(deletingTarget)}
        onClose={() => !deletingBusy && setDeletingTarget(null)}
        title="Hapus Data Pelanggan?"
        subtitle="Tindakan ini akan menghapus data pelanggan secara permanen"
        maxWidthClass="w-[min(94vw,440px)]"
      >
        {deletingTarget && (
          <div className="space-y-[var(--space-md)]">
            {deleteError && (
              <div
                role="alert"
                className="flex items-start gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px] text-red-800"
              >
                <AlertCircle className="mt-[2px] h-4 w-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="rounded-[var(--phi-radius-md)] border border-red-200 bg-red-50 p-[var(--space-md)] text-[13px]">
              <p className="font-bold text-red-900">
                {deletingTarget.customerCode} — {deletingTarget.name}
              </p>
              <p className="phi-meta mt-[2px]">{deletingTarget.address || 'Tanpa alamat'}</p>
              {deletingTarget.totalArrears > 0 && (
                <p className="mt-[var(--space-sm)] inline-flex items-center gap-[var(--space-xs)] rounded-[var(--phi-radius-sm)] border border-gold-border bg-gold-bg px-[10px] py-[4px] font-semibold text-gold-strong">
                  <AlertTriangle className="h-3.5 w-3.5 text-gold" />
                  Masih memiliki tunggakan {formatRupiah(deletingTarget.totalArrears)}
                </p>
              )}
            </div>

            <p className="phi-meta">
              Data pelanggan dan daftar tagihannya akan dihapus permanen. Riwayat kas pembayaran
              yang sudah tercatat sebelumnya tetap dipertahankan untuk arsip pembukuan bendahara.
            </p>

            <div className="flex justify-end gap-[var(--space-sm)]">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[42px] items-center gap-[var(--space-xs)] rounded-[var(--phi-radius-md)] bg-red-600 px-[var(--space-md)] py-[var(--space-sm)] text-[13px] font-semibold text-white transition hover:bg-red-700 disabled:opacity-55"
              >
                <Trash2 className="h-4 w-4" />
                {deletingBusy ? 'Menghapus...' : 'Ya, Hapus Pelanggan'}
              </button>
              <button
                type="button"
                autoFocus
                disabled={deletingBusy}
                onClick={() => setDeletingTarget(null)}
                className="btn-phi-secondary"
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
