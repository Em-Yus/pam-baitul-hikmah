import { useMemo, useState } from 'react';
import { CheckCheck, CheckCircle2, Clock, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateTimeId, formatPeriod, formatRupiah } from '../utils/format';

export function DepositsPage() {
  const { payments, verifyDeposits } = useApp();
  const [verifyingKey, setVerifyingKey] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const pendingPayments = useMemo(
    () =>
      payments
        .filter((p) => p.depositStatus === 'pending')
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
    [payments]
  );

  const verifiedPayments = useMemo(
    () =>
      payments
        .filter((p) => p.depositStatus === 'verified')
        .sort((a, b) => (b.verifiedAt || b.paidAt).localeCompare(a.verifiedAt || a.paidAt))
        .slice(0, 30),
    [payments]
  );

  const groupedByCollector = useMemo(() => {
    const groups = new Map<
      string,
      { collectorUid: string; collectorName: string; total: number; items: typeof pendingPayments }
    >();
    for (const p of pendingPayments) {
      const curr = groups.get(p.collectorUid) || {
        collectorUid: p.collectorUid,
        collectorName: p.collectorName,
        total: 0,
        items: [],
      };
      curr.total += p.amount;
      curr.items.push(p);
      groups.set(p.collectorUid, curr);
    }
    return Array.from(groups.values());
  }, [pendingPayments]);

  const totalPendingAmount = pendingPayments.reduce((s, p) => s + p.amount, 0);

  const handleVerify = async (ids: string[], key: string, label: string) => {
    setVerifyingKey(key);
    setMessage('');
    try {
      await verifyDeposits(ids);
      setMessage(`Berhasil memverifikasi ${ids.length} transaksi setoran (${label}).`);
    } finally {
      setVerifyingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-emerald-950">Verifikasi Setoran Penagih</h1>
          <p className="text-xs text-slate-600">
            Konfirmasi uang tunai yang diserahkan penagih agar masuk ke kas terverifikasi Bendahara
            Musholla.
          </p>
        </div>

        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-right">
          <p className="text-[11px] font-bold text-amber-800">Total Menunggu Verifikasi</p>
          <p className="text-lg font-extrabold text-amber-950 tabular-nums">
            {formatRupiah(totalPendingAmount)}
          </p>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-bold text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}

      {/* Setoran Menunggu Verifikasi per Penagih */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-emerald-950">
          <Clock className="h-4 w-4 text-amber-600" />
          Menunggu Setoran ({pendingPayments.length} transaksi)
        </h2>

        {groupedByCollector.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center">
            <Wallet className="mx-auto mb-2 h-8 w-8 text-emerald-500" />
            <p className="text-sm font-bold text-emerald-950">Semua Setoran Sudah Terverifikasi</p>
            <p className="mt-1 text-xs text-slate-500">
              Tidak ada uang tagihan yang masih tertahan di penagih saat ini.
            </p>
          </div>
        ) : (
          groupedByCollector.map((group) => (
            <div
              key={group.collectorUid}
              className="overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50/70 px-4 py-3">
                <div>
                  <p className="text-sm font-extrabold text-emerald-950">{group.collectorName}</p>
                  <p className="text-xs text-slate-600">
                    {group.items.length} pembayaran • Total siap setor:{' '}
                    <strong className="text-amber-900">{formatRupiah(group.total)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={verifyingKey === group.collectorUid}
                  onClick={() =>
                    void handleVerify(
                      group.items.map((i) => i.paymentId),
                      group.collectorUid,
                      group.collectorName
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCheck className="h-4 w-4" />
                  {verifyingKey === group.collectorUid
                    ? 'Memverifikasi...'
                    : `Verifikasi Semua (${formatRupiah(group.total)})`}
                </button>
              </div>

              <ul className="divide-y divide-slate-100">
                {group.items.map((p) => (
                  <li
                    key={p.paymentId}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {p.customerCode} — {p.customerName}
                      </p>
                      <p className="text-slate-500">
                        {p.receiptNo} • {formatPeriod(p.period)} • {formatDateTimeId(p.paidAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-emerald-800 tabular-nums">
                        {formatRupiah(p.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={verifyingKey === p.paymentId}
                        onClick={() =>
                          void handleVerify([p.paymentId], p.paymentId, p.customerName)
                        }
                        className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-900 hover:bg-emerald-100"
                      >
                        Verifikasi
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      {/* Riwayat Terverifikasi */}
      <section className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-sm font-extrabold text-emerald-950">
          Riwayat Kas Terverifikasi Terbaru
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="verified-deposits-caption"
          className="table-wrapper"
        >
          <table className="responsive-data-table stack-on-narrow text-xs">
            <caption id="verified-deposits-caption" className="visually-hidden">
              Daftar setoran kas yang sudah diverifikasi Bendahara Musholla
            </caption>
            <thead>
              <tr className="bg-emerald-50 text-left font-bold text-emerald-950">
                <th className="px-3 py-2.5">Pelanggan</th>
                <th className="px-3 py-2.5">Periode / Struk</th>
                <th className="px-3 py-2.5">Penagih</th>
                <th className="px-3 py-2.5">Diverifikasi Oleh</th>
                <th className="px-3 py-2.5 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {verifiedPayments.map((p) => (
                <tr key={p.paymentId}>
                  <th scope="row" className="bg-white px-3 py-2.5 text-left font-bold text-slate-900">
                    {p.customerCode} — {p.customerName}
                  </th>
                  <td data-label="Periode / Struk" className="px-3 py-2.5 text-slate-600">
                    {formatPeriod(p.period)} ({p.receiptNo})
                  </td>
                  <td data-label="Penagih" className="px-3 py-2.5 text-slate-600">
                    {p.collectorName}
                  </td>
                  <td data-label="Verifikasi" className="px-3 py-2.5 text-emerald-700">
                    {p.verifiedByName || '-'} • {formatDateTimeId(p.verifiedAt || p.paidAt)}
                  </td>
                  <td
                    data-label="Nominal"
                    className="px-3 py-2.5 text-right font-extrabold text-emerald-800 tabular-nums"
                  >
                    {formatRupiah(p.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
