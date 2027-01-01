import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorNotice } from '../../components/feedback';
import { useOverlayDismiss } from '../../components/use-overlay-dismiss';
import { OverlayPortal } from '../../components/portal';
import type { SaleDetailData, SaleIntent } from '../sales/data';
import { formatRupiah, type PosPaymentMethod } from './types';

interface PosPaymentModalProps {
  orgName: string;
  orgSlug: string;
  grandTotal: number;
  initialStep?: 'SELECT' | 'INPUT_CASH';
  initialCashValue?: string;
  busy: boolean;
  error: unknown;
  statusMessage: string;
  pendingIntent: SaleIntent | null;
  completedSale: SaleDetailData | null;
  completedPaymentMethod: PosPaymentMethod;
  completedCashPaid: number;
  onConfirmPayment: (method: PosPaymentMethod, cashPaid: number) => Promise<void>;
  onRetryPending: () => Promise<void>;
  onNewTransaction: () => void;
  onClose: () => void;
}

const QUICK_CASH_DENOMINATIONS = [10000, 20000, 50000, 100000];

export function PosPaymentModal({
  orgName,
  orgSlug,
  grandTotal,
  initialStep = 'SELECT',
  initialCashValue = '',
  busy,
  error,
  statusMessage,
  pendingIntent,
  completedSale,
  completedPaymentMethod,
  completedCashPaid,
  onConfirmPayment,
  onRetryPending,
  onNewTransaction,
  onClose,
}: PosPaymentModalProps) {
  const [step, setStep] = useState<'SELECT' | 'INPUT_CASH'>(initialStep);
  const [cashInput, setCashInput] = useState<string>(initialCashValue);

  const parsedCash = Number(cashInput.replace(/\D/g, '')) || 0;
  const changeAmount = parsedCash - grandTotal;
  const completedTotal = Number(completedSale?.totalAmount ?? grandTotal);
  const completedChange = Math.max(0, completedCashPaid - completedTotal);

  const isSuccess = !!completedSale;
  const dismissLocked = busy || isSuccess || !!pendingIntent;
  const {
    onBackdropMouseDown,
    requestClose,
    backdropMotionClass,
    sheetMotionClass,
    sheetDragStyle,
    dragHandleProps,
  } = useOverlayDismiss(true, onClose, dismissLocked);

  return (
    <OverlayPortal>
      <div
        style={{ margin: 0 }}
        onMouseDown={onBackdropMouseDown}
        className={`fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 ${backdropMotionClass}`}
      >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pembayaran Kasir POS"
        style={sheetDragStyle}
        className={`bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl border border-slate-200/80 pb-safe ${sheetMotionClass}`}
      >
        <div {...dragHandleProps} className="touch-none sm:touch-auto">
          <div className="sm:hidden pt-3 pb-1 flex justify-center">
            <span className="w-10 h-1.5 rounded-full bg-slate-300" />
          </div>
          {/* Modal Header */}
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900 text-base">
                {isSuccess
                  ? 'Transaksi Berhasil'
                  : step === 'INPUT_CASH'
                    ? 'Pembayaran Tunai'
                    : 'Pilih Metode Pembayaran'}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isSuccess
                  ? 'Stok toko telah dikurangi otomatis.'
                  : 'Total dihitung otomatis sesuai harga barang aktif.'}
              </p>
            </div>
            {!busy && !isSuccess && !pendingIntent && (
              <button
                type="button"
                onClick={requestClose}
                aria-label="Tutup jendela pembayaran"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="p-6 space-y-5">
          <ErrorNotice error={error} />

          {statusMessage && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed"
            >
              {statusMessage}
            </div>
          )}

          {/* Idempotent Recovery State */}
          {pendingIntent && !isSuccess ? (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
              <h3 className="text-sm font-bold text-amber-900">
                Permintaan Menunggu Kepastian
              </h3>
              <p className="text-xs text-amber-800 leading-relaxed">
                Transaksi untuk {pendingIntent.body.items.length} produk sedang
                dipastikan agar tidak tercatat ganda saat dikirim ulang.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onRetryPending()}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Memeriksa status transaksi...' : 'Periksa / Kirim Ulang'}
              </button>
            </div>
          ) : isSuccess && completedSale ? (
            /* STEP 3: SUCCESS & RECEIPT */
            <div className="space-y-5">
              <div className="text-center">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-3">
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  >
                    <polyline
                      className="checkmark-draw"
                      points="20 6 9 17 4 12"
                    />
                  </svg>
                </div>
                <p className="text-xs font-semibold text-slate-500">
                  No. Referensi Nota
                </p>
                <p className="text-lg font-black text-slate-900 font-mono mt-0.5">
                  {completedSale.reference}
                </p>
              </div>

              <div className="bg-slate-50 rounded-2xl border border-slate-200/80 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Metode Pembayaran</span>
                  <strong className="text-slate-800">
                    {completedPaymentMethod === 'CASH'
                      ? 'Tunai (Cash)'
                      : 'QRIS / Transfer'}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Tagihan</span>
                  <strong className="text-slate-900 tabular-nums">
                    {formatRupiah(completedTotal)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Uang Diterima</span>
                  <strong className="text-slate-800 tabular-nums">
                    {formatRupiah(completedCashPaid)}
                  </strong>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200">
                  <span className="font-bold text-slate-700">Kembalian</span>
                  <strong className="text-sm font-black text-emerald-700 tabular-nums">
                    {formatRupiah(completedChange)}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-3 px-4 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <polyline points="6 9 6 2 18 2 18 9" />
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                    <rect x="6" y="14" width="12" height="8" />
                  </svg>
                  <span>Cetak Struk</span>
                </button>

                <Link
                  to={`/app/${orgSlug}/sales/${completedSale.id}`}
                  className="py-3 px-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-bold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <span>Lihat Faktur</span>
                </Link>
              </div>

              <button
                type="button"
                onClick={onNewTransaction}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition cursor-pointer shadow-sm"
              >
                Transaksi Baru
              </button>

              {/* Printable 80mm Thermal Receipt */}
              <div id="pos-receipt-print" className="hidden print:block font-mono text-black">
                <div className="text-center pb-2 border-b border-dashed border-black">
                  <p className="font-bold text-sm">{orgName}</p>
                  <p className="text-[11px]">{completedSale.storeNameSnapshot}</p>
                  <p className="text-[10px]">
                    {new Date(completedSale.soldAt).toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="py-2 border-b border-dashed border-black text-[11px] space-y-0.5">
                  <p>No: {completedSale.reference}</p>
                  <p>Kasir: {completedSale.actorNameSnapshot}</p>
                </div>
                <div className="py-2 border-b border-dashed border-black text-[11px] space-y-1.5">
                  {completedSale.items.map((item) => {
                    const soldQty = item.soldQuantity ?? item.quantity;
                    return (
                      <div key={item.id}>
                        <p className="font-bold">{item.nameSnapshot}</p>
                        <div className="flex justify-between">
                          <span>
                            {soldQty} {item.unitSnapshot} x{' '}
                            {formatRupiah(item.unitPrice)}
                          </span>
                          <span>{formatRupiah(item.lineTotal)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="py-2 text-[11px] space-y-0.5">
                  <div className="flex justify-between font-bold text-xs">
                    <span>TOTAL</span>
                    <span>{formatRupiah(completedTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      Bayar ({completedPaymentMethod === 'CASH' ? 'Tunai' : 'Non-Tunai'})
                    </span>
                    <span>{formatRupiah(completedCashPaid)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Kembalian</span>
                    <span>{formatRupiah(completedChange)}</span>
                  </div>
                </div>
                <p className="text-center text-[10px] pt-2 border-t border-dashed border-black">
                  Terima kasih telah berbelanja di {orgName}
                </p>
              </div>
            </div>
          ) : step === 'SELECT' ? (
            /* STEP 1: SELECT PAYMENT METHOD */
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-center">
                <span className="text-xs font-semibold text-slate-500">
                  Total Tagihan
                </span>
                <p className="text-3xl font-black text-slate-900 mt-1 tabular-nums">
                  {formatRupiah(grandTotal)}
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setCashInput(String(Math.round(grandTotal)));
                    setStep('INPUT_CASH');
                  }}
                  className="w-full p-4 rounded-2xl border-2 border-emerald-500 bg-emerald-50/50 hover:bg-emerald-50 text-left flex items-center justify-between transition cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <rect x="2" y="6" width="20" height="12" rx="2" />
                        <circle cx="12" cy="12" r="2" />
                        <path d="M6 12h.01M18 12h.01" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-sm">
                        Tunai (Cash)
                      </p>
                      <p className="text-xs text-slate-500">
                        Hitung uang diterima dan kembalian otomatis
                      </p>
                    </div>
                  </div>
                  <span className="text-emerald-700 font-bold text-sm">›</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onConfirmPayment('NON_CASH', grandTotal)}
                  className="w-full p-4 rounded-2xl border border-slate-200 hover:border-emerald-400 hover:bg-slate-50 text-left flex items-center justify-between transition cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center shrink-0">
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <rect x="3" y="3" width="7" height="7" />
                        <rect x="14" y="3" width="7" height="7" />
                        <rect x="3" y="14" width="7" height="7" />
                        <path d="M14 14h3v3h-3z" />
                        <path d="M20 14v3h-3" />
                        <path d="M14 20h6" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-sm">
                        QRIS / Transfer (Konfirmasi Kasir)
                      </p>
                      <p className="text-xs text-slate-500">
                        Catat langsung setelah kasir memverifikasi transfer
                      </p>
                    </div>
                  </div>
                  <span className="text-slate-400 font-bold text-sm">›</span>
                </button>
              </div>
            </div>
          ) : (
            /* STEP 2: INPUT CASH & CHANGE CALCULATOR */
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  Total Tagihan
                </span>
                <strong className="text-lg font-black text-slate-900 tabular-nums">
                  {formatRupiah(grandTotal)}
                </strong>
              </div>

              <div>
                <label
                  htmlFor="pos-cash-input"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Uang Diterima (Rp)
                </label>
                <input
                  id="pos-cash-input"
                  type="number"
                  min={0}
                  step={500}
                  value={cashInput}
                  disabled={busy}
                  onChange={(e) => setCashInput(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-lg font-black text-slate-900 tabular-nums focus:outline-hidden focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>

              {/* Quick Cash Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCashInput(String(Math.round(grandTotal)))}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition cursor-pointer"
                >
                  Uang Pas
                </button>
                {QUICK_CASH_DENOMINATIONS.map((nominal) => (
                  <button
                    key={nominal}
                    type="button"
                    disabled={busy}
                    onClick={() => setCashInput(String(nominal))}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer tabular-nums"
                  >
                    {formatRupiah(nominal)}
                  </button>
                ))}
              </div>

              {/* Change / Shortage Preview */}
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between ${
                  changeAmount >= 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <span className="text-xs font-bold">
                  {changeAmount >= 0 ? 'Kembalian' : 'Kurang Bayar'}
                </span>
                <strong className="text-base font-black tabular-nums">
                  {formatRupiah(Math.abs(changeAmount))}
                </strong>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStep('SELECT')}
                  className="px-4 py-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  disabled={busy || parsedCash < grandTotal}
                  onClick={() => void onConfirmPayment('CASH', parsedCash)}
                  className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Memproses transaksi...' : 'Konfirmasi Tunai'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    </OverlayPortal>
  );
}
