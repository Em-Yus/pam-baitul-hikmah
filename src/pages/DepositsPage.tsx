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
    <div className="space-y-[var(--space-lg)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-md)]">
        <div>
          <h1 className="phi-h1">Verifikasi Setoran Penagih</h1>
          <p className="phi-meta mt-[var(--space-2xs)]">
            Konfirmasi uang tunai yang diserahkan penagih agar masuk ke kas terverifikasi Bendahara
            Musholla.
          </p>
        </div>

        <div className="rounded-[var(--phi-radius-lg)] border border-gold-border bg-gold-bg px-[var(--space-lg)] py-[var(--space-md)] text-right">
          <p className="phi-overline text-gold-strong">Total Menunggu Verifikasi</p>
          <p className="phi-kpi-value mt-[2px] text-gold-strong">
            {formatRupiah(totalPendingAmount)}
          </p>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="flex items-center gap-[var(--space-sm)] rounded-[var(--phi-radius-md)] border border-accent-border bg-accent-soft p-[var(--space-md)] text-[13px] font-semibold text-ink"
        >
          <CheckCircle2 className="h-4 w-4 text-accent" />
          <span>{message}</span>
        </div>
      )}

      {/* Setoran Menunggu Verifikasi per Penagih */}
      <section className="space-y-[var(--space-md)]">
        <h2 className="phi-h2 flex items-center gap-[var(--space-xs)]">
          <Clock className="h-4 w-4 text-gold" />
          Menunggu Setoran ({pendingPayments.length} transaksi)
        </h2>

        {groupedByCollector.length === 0 ? (
          <div className="surface-card-padded py-[var(--space-xl)] text-center">
            <Wallet className="mx-auto mb-[var(--space-sm)] h-[26px] w-[26px] text-accent" />
            <p className="phi-h3">Semua Setoran Sudah Terverifikasi</p>
            <p className="phi-meta mt-[var(--space-2xs)]">
              Tidak ada uang tagihan yang masih tertahan di penagih saat ini.
            </p>
          </div>
        ) : (
          groupedByCollector.map((group) => (
            <div key={group.collectorUid} className="surface-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-[var(--space-md)] border-b border-gold-border bg-gold-bg/70 px-[var(--space-lg)] py-[var(--space-md)]">
                <div>
                  <p className="text-[16px] font-bold text-ink">{group.collectorName}</p>
                  <p className="phi-meta">
                    {group.items.length} pembayaran • Total siap setor:{' '}
                    <strong className="text-gold-strong">{formatRupiah(group.total)}</strong>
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
                  className="btn-phi-primary"
                >
                  <CheckCheck className="h-4 w-4" />
                  {verifyingKey === group.collectorUid
                    ? 'Memverifikasi...'
                    : `Verifikasi Semua (${formatRupiah(group.total)})`}
                </button>
              </div>

              <ul className="divide-y divide-[var(--border-subtle)]">
                {group.items.map((p) => (
                  <li
                    key={p.paymentId}
                    className="flex flex-wrap items-center justify-between gap-[var(--space-sm)] px-[var(--space-lg)] py-[var(--space-md)] text-[13px]"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {p.customerCode} — {p.customerName}
                      </p>
                      <p className="phi-meta">
                        {p.receiptNo} • {formatPeriod(p.period)} • {formatDateTimeId(p.paidAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-[var(--space-sm)]">
                      <span className="font-bold text-accent tabular-nums">
                        {formatRupiah(p.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={verifyingKey === p.paymentId}
                        onClick={() =>
                          void handleVerify([p.paymentId], p.paymentId, p.customerName)
                        }
                        className="btn-phi-secondary !min-h-[36px] !py-[6px]"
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
      <section className="surface-card-padded">
        <h2 className="phi-h2 mb-[var(--space-md)]">Riwayat Kas Terverifikasi Terbaru</h2>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="verified-deposits-caption"
          className="table-wrapper"
        >
          <table className="responsive-data-table stack-on-narrow text-[13px]">
            <caption id="verified-deposits-caption" className="visually-hidden">
              Daftar setoran kas yang sudah diverifikasi Bendahara Musholla
            </caption>
            <thead>
              <tr className="bg-subtle text-left text-[13px] font-semibold text-ink">
                <th className="px-[var(--space-md)] py-[var(--space-sm)]">Pelanggan</th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)]">Periode / Struk</th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)]">Penagih</th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)]">Diverifikasi Oleh</th>
                <th className="px-[var(--space-md)] py-[var(--space-sm)] text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {verifiedPayments.map((p) => (
                <tr key={p.paymentId} className="hover:bg-canvas">
                  <th
                    scope="row"
                    className="bg-surface px-[var(--space-md)] py-[var(--space-sm)] text-left font-semibold text-ink"
                  >
                    {p.customerCode} — {p.customerName}
                  </th>
                  <td
                    data-label="Periode / Struk"
                    className="px-[var(--space-md)] py-[var(--space-sm)] text-ink-secondary"
                  >
                    {formatPeriod(p.period)} ({p.receiptNo})
                  </td>
                  <td
                    data-label="Penagih"
                    className="px-[var(--space-md)] py-[var(--space-sm)] text-ink-secondary"
                  >
                    {p.collectorName}
                  </td>
                  <td
                    data-label="Verifikasi"
                    className="px-[var(--space-md)] py-[var(--space-sm)] text-accent"
                  >
                    {p.verifiedByName || '-'} • {formatDateTimeId(p.verifiedAt || p.paidAt)}
                  </td>
                  <td
                    data-label="Nominal"
                    className="px-[var(--space-md)] py-[var(--space-sm)] text-right font-bold text-accent tabular-nums"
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
