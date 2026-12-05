import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Droplets,
  Gift,
  QrCode,
  Search,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  OPENING_ARREARS_PERIOD,
  formatNumber,
  formatPeriod,
  formatRupiah,
  getCurrentPeriod,
  isBillFreeFirstMonth,
  parseQrPayload,
} from '../utils/format';
import { QrScannerModal } from '../components/QrScannerModal';

export function MeterInputPage() {
  const { settings, customers, bills, recordMeterReading } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [period, setPeriod] = useState<string>(getCurrentPeriod());
  const [query, setQuery] = useState('');
  const [onlyUnrecorded, setOnlyUnrecorded] = useState(false);
  const [selectedCode, setSelectedCode] = useState<string>(searchParams.get('customer') || '');
  const [currMeterInput, setCurrMeterInput] = useState('');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [qrOpen, setQrOpen] = useState(false);

  const periodBillMap = useMemo(() => {
    const map = new Map<string, (typeof bills)[number]>();
    bills.filter((b) => b.period === period).forEach((b) => map.set(b.customerCode, b));
    return map;
  }, [bills, period]);

  const activeCustomers = useMemo(() => customers.filter((c) => c.active), [customers]);

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeCustomers.filter((c) => {
      if (onlyUnrecorded && periodBillMap.has(c.customerCode)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [activeCustomers, onlyUnrecorded, periodBillMap, query]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.customerCode === selectedCode) || null,
    [customers, selectedCode]
  );

  // Hitung angka meteran sebelumnya secara akurat berdasarkan periode yang dipilih
  const prevMeter = useMemo(() => {
    if (!selectedCustomer) return 0;
    const existingForPeriod = periodBillMap.get(selectedCustomer.customerCode);
    const earlier = bills
      .filter(
        (b) =>
          b.customerCode === selectedCustomer.customerCode &&
          b.period !== OPENING_ARREARS_PERIOD &&
          b.period < period
      )
      .sort((a, b) => b.period.localeCompare(a.period));
    if (earlier.length > 0) return earlier[0].currMeter;
    if (existingForPeriod) return existingForPeriod.prevMeter;
    return selectedCustomer.initialMeter;
  }, [bills, period, periodBillMap, selectedCustomer]);

  const existingBill = selectedCustomer ? periodBillMap.get(selectedCustomer.customerCode) : undefined;
  const isFreeMonth = useMemo(
    () => (selectedCustomer ? isBillFreeFirstMonth(selectedCustomer, bills, period) : false),
    [bills, period, selectedCustomer]
  );

  useEffect(() => {
    if (!selectedCustomer) return;
    if (existingBill) {
      setCurrMeterInput(String(existingBill.currMeter));
      setNotes(existingBill.notes || '');
    } else {
      setCurrMeterInput('');
      setNotes('');
    }
    setErrorMsg('');
    setSuccessMsg('');
  }, [selectedCustomer, existingBill, period]);

  const parsedCurr = currMeterInput === '' ? null : Number(currMeterInput);
  const usagePreview = parsedCurr !== null && !Number.isNaN(parsedCurr) ? parsedCurr - prevMeter : null;
  const tarifUsed = isFreeMonth
    ? 0
    : existingBill && !existingBill.isFreeFirstMonth
      ? existingBill.tarifPerKibik
      : settings.tarifPerKibik;
  const adminUsed = isFreeMonth
    ? 0
    : existingBill && !existingBill.isFreeFirstMonth
      ? existingBill.adminFee
      : settings.biayaAdmin;
  const usageChargePreview =
    usagePreview !== null && usagePreview >= 0 ? (isFreeMonth ? 0 : usagePreview * tarifUsed) : 0;
  const totalBillPreview =
    usagePreview !== null && usagePreview >= 0 ? (isFreeMonth ? 0 : usageChargePreview + adminUsed) : 0;

  const selectCustomer = (code: string) => {
    setSelectedCode(code);
    setSearchParams({ customer: code });
  };

  const handleSave = async (goToPayment = false) => {
    if (!selectedCustomer) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (currMeterInput.trim() === '') {
      setErrorMsg('Masukkan angka kibik meteran bulan ini terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const savedBill = await recordMeterReading({
        customerCode: selectedCustomer.customerCode,
        period,
        currMeter: Number(currMeterInput),
        notes,
      });
      if (goToPayment) {
        navigate(`/payments?customer=${encodeURIComponent(selectedCustomer.customerCode)}`);
        return;
      }
      setSuccessMsg(
        savedBill.isFreeFirstMonth
          ? `Meteran ${selectedCustomer.name} (${formatPeriod(period)}) tersimpan: pemakaian ${savedBill.usage} m³, tagihan Rp 0 — Lunas (Gratis 1 Bulan Pertama).`
          : `Tagihan ${selectedCustomer.name} (${formatPeriod(period)}) tersimpan: pemakaian ${savedBill.usage} m³, total ${formatRupiah(savedBill.totalBill)}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pencatatan meteran.');
    } finally {
      setSaving(false);
    }
  };

  const handleScanQr = (raw: string) => {
    const parsed = parseQrPayload(raw);
    if (parsed.kind === 'customer') {
      const found = customers.find((c) => c.customerCode === parsed.customerCode);
      if (!found) throw new Error(`Pelanggan ${parsed.customerCode} tidak ditemukan.`);
      selectCustomer(found.customerCode);
      setQrOpen(false);
      return;
    }
    throw new Error('Pindai QR pada Kartu Pelanggan untuk langsung mencatat meteran.');
  };

  const recordedCount = activeCustomers.filter((c) => periodBillMap.has(c.customerCode)).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-emerald-950">Catat Meteran (Jumlah Kibik)</h1>
          <p className="text-xs text-slate-600">
            Progres {formatPeriod(period)}:{' '}
            <strong className="text-emerald-800">
              {recordedCount} / {activeCustomers.length} rumah
            </strong>{' '}
            sudah dicatat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Pilih bulan pencatatan"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-xl border border-emerald-300 bg-white px-3 py-2 text-sm font-bold text-emerald-950 shadow-xs"
          />
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100"
          >
            <QrCode className="h-4 w-4" />
            Scan Kartu QR
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Kolom Kiri: Daftar Pelanggan Cepat */}
        <section className="space-y-3 rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs lg:col-span-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-emerald-600" />
            <input
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama / ID pelanggan..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={onlyUnrecorded}
              onChange={(e) => setOnlyUnrecorded(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-600"
            />
            Tampilkan yang belum dicatat bulan ini saja
          </label>

          <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
            {filteredCustomers.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Tidak ada pelanggan ditemukan.
              </p>
            ) : (
              filteredCustomers.map((c) => {
                const recorded = periodBillMap.get(c.customerCode);
                const isSelected = c.customerCode === selectedCode;
                const willBeFree = isBillFreeFirstMonth(c, bills, period);
                return (
                  <button
                    key={c.customerCode}
                    type="button"
                    onClick={() => selectCustomer(c.customerCode)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                        : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-emerald-950">
                        <span className="mr-1.5 text-xs text-emerald-700">{c.customerCode}</span>
                        {c.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Meter terakhir: {c.lastMeter} m³
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      {willBeFree && !recorded && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-900">
                          <Gift className="h-3 w-3" />
                          Gratis Bln 1
                        </span>
                      )}
                      {recorded ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          ✓ {recorded.currMeter} m³{recorded.isFreeFirstMonth ? ' • Gratis' : ''}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Belum
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Kolom Kanan: Form Input Kibik + Kalkulasi Otomatis */}
        <section className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-xs lg:col-span-7">
          {!selectedCustomer ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <Droplets className="h-7 w-7" />
              </div>
              <h2 className="text-base font-bold text-emerald-950">
                Pilih Pelanggan atau Scan Kartu QR
              </h2>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Pilih nama pelanggan di daftar atau tekan tombol &ldquo;Scan Kartu QR&rdquo; di atas
                untuk mulai menginput angka kibik bulan {formatPeriod(period)}.
              </p>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSave(false);
              }}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-amber-50/70 p-4">
                <div>
                  <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-extrabold text-white">
                    {selectedCustomer.customerCode}
                  </span>
                  <h2 className="mt-1 text-lg font-extrabold text-emerald-950">
                    {selectedCustomer.name}
                  </h2>
                  <p className="text-xs text-slate-600">{selectedCustomer.address || '-'}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-semibold text-slate-500">Periode Tagihan</p>
                  <p className="text-sm font-extrabold text-emerald-900">{formatPeriod(period)}</p>
                  {existingBill && (
                    <span className="mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      Mode Edit Tagihan
                    </span>
                  )}
                </div>
              </div>

              {isFreeMonth && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-teal-300 bg-teal-50 p-3.5 text-xs text-teal-950">
                  <Gift className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <div>
                    <p className="font-extrabold">Promo Gratis 1 Bulan Pertama Aktif</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-teal-900/90">
                      Angka kibik tetap dicatat sebagai patokan meteran bulan ke-2, namun{' '}
                      <strong>pemakaian air &amp; biaya admin otomatis Rp 0 (Lunas)</strong>.
                    </p>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs font-semibold text-slate-500">Jumlah Kibik Bulan Lalu</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                    {formatNumber(prevMeter)} <span className="text-sm font-semibold">m³</span>
                  </p>
                </div>

                <div>
                  <label htmlFor="curr-meter" className="block text-xs font-bold text-emerald-950">
                    Jumlah Kibik Bulan Ini (m³) *
                  </label>
                  <p id="curr-meter-hint" className="mb-1 text-[11px] text-slate-500">
                    Minimal {prevMeter} m³ (jika tidak dipakai, isi sama: {prevMeter}).
                  </p>
                  <input
                    id="curr-meter"
                    type="number"
                    min={prevMeter}
                    required
                    inputMode="numeric"
                    aria-describedby="curr-meter-hint"
                    value={currMeterInput}
                    onChange={(e) => setCurrMeterInput(e.target.value)}
                    placeholder={`>= ${prevMeter}`}
                    className="field-input w-full rounded-xl border-2 border-emerald-300 bg-white px-4 py-2.5 text-xl font-extrabold text-emerald-950 tabular-nums outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
              </div>

              {/* Kalkulasi Otomatis Persis Rumus Spreadsheet */}
              <div
                className={`rounded-2xl border p-4 ${
                  isFreeMonth
                    ? 'border-teal-200 bg-teal-50/60'
                    : 'border-amber-200 bg-amber-50/60'
                }`}
              >
                <p
                  className={`mb-2 text-xs font-extrabold tracking-wide uppercase ${
                    isFreeMonth ? 'text-teal-900' : 'text-amber-900'
                  }`}
                >
                  Rincian Perhitungan Otomatis{isFreeMonth ? ' • Promo Gratis Bln 1' : ''}
                </p>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Pemakaian Bulan Ini</span>
                    <span
                      className={`font-bold tabular-nums ${
                        usagePreview !== null && usagePreview < 0
                          ? 'text-red-600'
                          : 'text-emerald-950'
                      }`}
                    >
                      {usagePreview === null
                        ? '-'
                        : usagePreview < 0
                          ? 'Angka meteran lebih kecil!'
                          : `${formatNumber(usagePreview)} m³`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      {isFreeMonth
                        ? 'Tagihan Pakai (Gratis Bulan Pertama)'
                        : `Tagihan Pakai (${usagePreview && usagePreview > 0 ? usagePreview : 0} m³ × ${formatRupiah(tarifUsed)})`}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {isFreeMonth ? (
                        <span className="font-bold text-teal-800">Rp 0 (Gratis)</span>
                      ) : (
                        formatRupiah(usageChargePreview)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      {isFreeMonth ? 'Biaya Admin Bulanan (Gratis)' : 'Biaya Admin Bulanan (wajib)'}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {isFreeMonth ? (
                        <span className="font-bold text-teal-800">Rp 0 (Gratis)</span>
                      ) : (
                        formatRupiah(adminUsed)
                      )}
                    </span>
                  </div>
                  <div
                    className={`flex justify-between border-t pt-2 text-base font-extrabold text-emerald-950 ${
                      isFreeMonth ? 'border-teal-300' : 'border-amber-300'
                    }`}
                  >
                    <span>Total Tagihan {formatPeriod(period)}</span>
                    <span className="tabular-nums">
                      {usagePreview !== null && usagePreview >= 0
                        ? isFreeMonth
                          ? 'Rp 0 (Lunas)'
                          : formatRupiah(totalBillPreview)
                        : '-'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="meter-note" className="block text-xs font-bold text-slate-700">
                  Keterangan (Opsional — muncul di kolom KET. Kartu)
                </label>
                <input
                  id="meter-note"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Rumah kosong / meteran lancar"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div
                className={`grid grid-cols-1 gap-2.5 pt-1 ${
                  isFreeMonth && selectedCustomer.totalArrears === 0 ? '' : 'sm:grid-cols-2'
                }`}
              >
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving
                    ? 'Menyimpan...'
                    : isFreeMonth
                      ? 'Simpan Meteran (Gratis Rp 0 • Lunas)'
                      : 'Simpan Tagihan'}
                </button>
                {(!isFreeMonth || selectedCustomer.totalArrears > 0) && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-sm font-extrabold text-amber-950 transition hover:bg-amber-100 disabled:opacity-60"
                  >
                    <Wallet className="h-4 w-4" />
                    Simpan &amp; Langsung Bayar
                  </button>
                )}
              </div>
            </form>
          )}
        </section>
      </div>

      <QrScannerModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onScan={handleScanQr}
        title="Scan QR Kartu Pelanggan"
        subtitle="Langsung pilih pelanggan untuk input angka kibik bulan ini."
        contextHint="customer"
      />
    </div>
  );
}
