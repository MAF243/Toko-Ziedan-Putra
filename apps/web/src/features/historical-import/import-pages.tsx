import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Link,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import { api, ApiError } from '../../lib/api';
import { Pagination, RelationSelect } from '../business/components';
import type { Page } from '../business/data';
import {
  canManageImports,
  duplicateLabels,
  fieldLabels,
  fieldsFor,
  importError,
  importKey,
  importPath,
  issueText,
  statusLabels,
  useImportQuery,
  type Assignment,
  type Batch,
  type CanonicalField,
  type Issue,
  type PreviewRow,
} from './data';

function ImportError({ error }: { error: unknown }) {
  return error ? (
    <div className="notice error" role="alert">
      {typeof error === 'string' ? error : importError(error)}
    </div>
  ) : null;
}
function useImportAction() {
  const current = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      current.current?.abort();
    };
  }, []);
  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      await action(controller.signal);
    } catch (e) {
      if (mounted.current && !controller.signal.aborted) setError(e);
    } finally {
      if (current.current === controller) current.current = null;
      if (mounted.current) setBusy(false);
    }
  }
  return { run, busy, error, setError };
}
export function HistoricalImportsPage() {
  const org = useOutletContext<OrganizationContext>();
  return canManageImports(org) ? (
    <ImportHistory key={org.id} org={org} />
  ) : (
    <h1>Akses tidak tersedia</h1>
  );
}
function ImportHistory({ org }: { org: OrganizationContext }) {
  const navigate = useNavigate(),
    client = useQueryClient();
  const [page, setPage] = useState(1),
    [store, setStore] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [retry, setRetry] = useState<{ body: FormData; key: string } | null>(
    null,
  );
  const action = useImportAction();
  const query = new URLSearchParams({
    page: String(page),
    pageSize: '25',
    ...(store ? { storeId: store } : {}),
  });
  const list = useImportQuery<Page<Batch>>(org.id, '?' + query);
  const base = `/app/${org.slug}/historical-imports`;
  async function send(payload: { body: FormData; key: string }) {
    await action.run(async (signal) => {
      const batch = await api<Batch>(
        importPath(org.id),
        'POST',
        payload.body,
        signal,
        payload.key,
      );
      if (signal.aborted) return;
      void client.invalidateQueries({ queryKey: importKey(org.id) });
      navigate(base + '/' + encodeURIComponent(batch.id));
    });
  }
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    const fileInput = event.currentTarget.elements.namedItem(
      'file',
    ) as HTMLInputElement | null;
    const file = fileInput?.files?.[0] ?? body.get('file');
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > 5 * 1024 * 1024 ||
      !/\.(csv|xlsx)$/i.test(file.name)
    ) {
      action.setError(
        'Pilih berkas CSV atau XLSX yang tidak kosong, maksimal 5 MiB.',
      );
      return;
    }
    const payload = { body, key: crypto.randomUUID() };
    setRetry(payload);
    void send(payload);
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <span>Impor Data</span>
            <span>›</span>
            <span className="text-[#00897b]">Dataset Historis</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Impor historis
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Siapkan data penjualan lama, petakan kolom, lalu periksa
            kualitasnya.
          </p>
        </div>
        <button
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-[#00897b] to-[#00796b] shadow-sm hover:shadow transition disabled:opacity-50 cursor-pointer"
          onClick={() => setUploadOpen(true)}
          disabled={uploadOpen}
          aria-label="Unggah dataset"
        >
          <span aria-hidden="true">+</span>
          <span>Unggah dataset</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl font-bold">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
              Total Batch
            </span>
            <strong className="text-2xl font-black text-slate-900">
              {list.data?.total ?? 0}
            </strong>
            <span className="text-[10px] text-emerald-600 block font-semibold mt-0.5">
              Dataset terdaftar
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center text-xl font-bold">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
              Baris Valid
            </span>
            <strong className="text-2xl font-black text-slate-900">
              {Number(
                list.data?.items?.reduce(
                  (acc, b) => acc + (b.validRowCount || 0),
                  0,
                ) ?? 0,
              ).toLocaleString('id-ID')}
            </strong>
            <span className="text-[10px] text-emerald-600 block font-semibold mt-0.5">
              Siap diimpor
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center text-xl font-bold">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
              Perlu Perbaikan
            </span>
            <strong className="text-2xl font-black text-slate-900">
              {Number(
                list.data?.items?.reduce(
                  (acc, b) => acc + (b.invalidRowCount || 0),
                  0,
                ) ?? 0,
              ).toLocaleString('id-ID')}
            </strong>
            <span className="text-[10px] text-amber-600 block font-semibold mt-0.5">
              Anomali & duplikat
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-xl font-bold">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
              Tingkat Validitas
            </span>
            <strong className="text-2xl font-black text-slate-900">
              {(() => {
                const valid =
                  list.data?.items?.reduce(
                    (acc, b) => acc + (b.validRowCount || 0),
                    0,
                  ) ?? 0;
                const invalid =
                  list.data?.items?.reduce(
                    (acc, b) => acc + (b.invalidRowCount || 0),
                    0,
                  ) ?? 0;
                const total = valid + invalid;
                if (!total) return '-';
                return `${((valid / total) * 100).toFixed(1)}%`;
              })()}
            </strong>
            <span className="text-[10px] text-blue-600 block font-semibold mt-0.5">
              Rasio baris valid
            </span>
          </div>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-100/80 flex items-center gap-3">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="text-teal-700 shrink-0"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
        <p className="text-xs text-teal-800 font-medium">
          <strong>Mode pratinjau aman.</strong> Data unggahan tidak mengubah
          stok atau penjualan sebelum Anda konfirmasi.
        </p>
      </div>

      {uploadOpen && (
        <section
          className="bg-white p-6 rounded-2xl border-2 border-emerald-100 shadow-sm space-y-4"
          aria-labelledby="upload-title"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2
                id="upload-title"
                className="text-base font-bold text-slate-900"
              >
                Unggah dataset
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                CSV UTF-8 atau XLSX · maksimal 5 MiB, 10.000 baris dan 32 kolom.
                Pratinjau tersedia selama 24 jam. Berkas disimpan secara privat.
              </p>
            </div>
            <button
              type="button"
              className="text-slate-400 hover:text-slate-600 text-lg px-2"
              onClick={() => {
                setRetry(null);
                action.setError(undefined);
                setUploadOpen(false);
              }}
            >
              ✕
            </button>
          </div>

          <form onSubmit={upload} noValidate className="space-y-4">
            <fieldset
              disabled={action.busy || !!retry}
              className="border-0 p-0 m-0"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <RelationSelect
                    orgId={org.id}
                    resource="stores"
                    name="storeId"
                    label="Toko sumber"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Identitas sumber
                    <input
                      name="sourceIdentifier"
                      required
                      maxLength={100}
                      pattern="[A-Za-z0-9][A-Za-z0-9_.:\-]*"
                      placeholder="misalnya: kasir-toko-pusat"
                      className="mt-1 block w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-[#00897b] focus:outline-none"
                    />
                    <small className="block text-[10px] text-slate-400 mt-1">
                      Gunakan huruf, angka, titik, garis bawah, titik dua, atau
                      tanda hubung.
                    </small>
                  </label>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Asal dataset
                    <select
                      name="sourceType"
                      required
                      defaultValue=""
                      className="mt-1 block w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-[#00897b] focus:outline-none bg-white"
                    >
                      <option value="" disabled>
                        Pilih asal data
                      </option>
                      <option value="REAL">REAL: data usaha nyata</option>
                      <option value="SYNTHETIC">
                        SYNTHETIC: data uji buatan
                      </option>
                      <option value="UNKNOWN">
                        UNKNOWN: asal belum diketahui
                      </option>
                    </select>
                    <small className="block text-[10px] text-slate-400 mt-1">
                      REAL adalah deklarasi pengunggah, bukan verifikasi
                      independen.
                    </small>
                  </label>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Profil data
                    <select
                      name="granularity"
                      required
                      defaultValue=""
                      className="mt-1 block w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-[#00897b] focus:outline-none bg-white"
                    >
                      <option value="" disabled>
                        Pilih profil data
                      </option>
                      <option value="TRANSACTION_ITEM">
                        Baris item transaksi
                      </option>
                      <option value="DAILY_PRODUCT_AGGREGATE">
                        Agregat produk per hari
                      </option>
                    </select>
                    <small className="block text-[10px] text-slate-400 mt-1">
                      Agregat harian tidak dianggap sebagai transaksi
                      individual.
                    </small>
                  </label>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Zona waktu sumber
                    <input
                      name="timezone"
                      required
                      maxLength={64}
                      defaultValue={org.timezone}
                      className="mt-1 block w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-[#00897b] focus:outline-none"
                    />
                  </label>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Berkas dataset
                    <input
                      name="file"
                      type="file"
                      required
                      className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-[#00897b] hover:file:bg-emerald-100"
                    />
                  </label>
                </div>
              </div>
            </fieldset>
            <ImportError error={action.error} />
            <div className="flex items-center gap-3 pt-2">
              {!retry ? (
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-[#00897b] to-[#00796b] shadow-xs hover:shadow transition disabled:opacity-50 cursor-pointer"
                  disabled={action.busy}
                >
                  Unggah dan periksa berkas
                </button>
              ) : (
                <button
                  type="button"
                  className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-[#00897b] to-[#00796b] shadow-xs hover:shadow transition disabled:opacity-50 cursor-pointer"
                  disabled={action.busy}
                  onClick={() => void send(retry)}
                >
                  Coba ulang unggahan yang sama
                </button>
              )}
              <button
                type="button"
                className="px-4 py-2.5 rounded-xl font-bold text-xs text-slate-600 border border-slate-200 hover:bg-slate-50 transition disabled:opacity-50 cursor-pointer"
                disabled={action.busy}
                onClick={() => {
                  setRetry(null);
                  action.setError(undefined);
                  setUploadOpen(false);
                }}
              >
                Tutup unggahan
              </button>
            </div>
            {action.busy && (
              <p
                role="status"
                className="text-xs font-bold text-[#00897b] flex items-center gap-2"
              >
                <span
                  aria-hidden="true"
                  className="inline-block w-3.5 h-3.5 border-2 border-[#00897b] border-t-transparent rounded-full animate-spin"
                />{' '}
                Mengunggah dan memeriksa struktur berkas…
              </p>
            )}
            {retry && !action.busy && (
              <p className="text-xs text-amber-600 bg-amber-50 p-2.5 rounded-xl">
                Jika koneksi terputus, coba ulang dengan kunci yang sama untuk
                mencegah batch ganda. Periksa riwayat sebelum memulai unggahan
                baru.
              </p>
            )}
          </form>
        </section>
      )}

      <section
        className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4"
        aria-labelledby="history-title"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2
              id="history-title"
              className="text-base font-bold text-slate-900"
            >
              Riwayat dataset
            </h2>
            <p className="text-xs text-slate-400">
              Daftar berkas dataset yang pernah diunggah untuk dievaluasi
              kualitasnya
            </p>
          </div>
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setStore(
                String(
                  new FormData(event.currentTarget).get('historyStore') ?? '',
                ),
              );
              setPage(1);
            }}
          >
            <RelationSelect
              orgId={org.id}
              resource="stores"
              name="historyStore"
              label="Toko"
              required={false}
              activeOnly={false}
            />
            <button className="px-3 py-2 rounded-xl text-xs font-bold text-slate-700 border border-slate-200 hover:bg-slate-50">
              Terapkan filter
            </button>
          </form>
        </div>

        <ImportError error={list.error} />
        {list.isPending && (
          <p role="status" className="text-xs text-slate-400">
            Memuat riwayat…
          </p>
        )}
        {list.isError && (
          <button
            onClick={() => void list.refetch()}
            className="px-3 py-1.5 rounded-xl text-xs text-red-600 border border-red-200"
          >
            Muat ulang riwayat
          </button>
        )}
        {list.data &&
          (list.data.total ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <caption className="sr-only">
                    Dataset historis · {org.name}
                  </caption>
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-3 px-3">Berkas / sumber</th>
                      <th className="py-3 px-3">Toko / asal</th>
                      <th className="py-3 px-3">Diunggah</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Hasil</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {list.data.items.map((batch) => (
                      <tr
                        key={batch.id}
                        className="hover:bg-slate-50/70 transition"
                      >
                        <td className="py-3.5 px-3">
                          <Link
                            to={base + '/' + encodeURIComponent(batch.id)}
                            className="font-bold text-slate-900 hover:text-[#00897b] transition block"
                          >
                            {batch.originalFilename}
                          </Link>
                          <small className="text-[10px] text-slate-400 block font-mono mt-0.5">
                            {batch.sourceIdentifier}
                          </small>
                        </td>
                        <td className="py-3.5 px-3">
                          <strong className="text-slate-800 block">
                            {batch.storeName}
                          </strong>
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                            {batch.sourceType}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-slate-500 font-medium">
                          {new Date(batch.createdAt).toLocaleString('id-ID')}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              batch.status === 'CONFIRMED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : batch.status === 'PREVIEW_READY'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {statusLabels[batch.status]}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="font-bold text-emerald-600">
                            {batch.validRowCount} valid
                          </span>
                          {batch.invalidRowCount > 0 && (
                            <span className="text-amber-600 ml-1">
                              · {batch.invalidRowCount} perlu perbaikan
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                total={list.data.total}
                onChange={setPage}
              />
            </>
          ) : (
            <div className="empty-state p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              <h3 className="text-sm font-bold text-slate-700">
                Belum ada dataset
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Unggah data historis pertama atau ubah filter toko.
              </p>
            </div>
          ))}
      </section>
    </div>
  );
}
export function HistoricalImportDetail() {
  const org = useOutletContext<OrganizationContext>(),
    { batchId } = useParams();
  return canManageImports(org) && batchId ? (
    <ImportDetail key={org.id + ':' + batchId} org={org} batchId={batchId} />
  ) : (
    <h1>Akses tidak tersedia</h1>
  );
}
function ImportDetail({
  org,
  batchId,
}: {
  org: OrganizationContext;
  batchId: string;
}) {
  const resource = '/' + encodeURIComponent(batchId);
  const detail = useImportQuery<Batch>(org.id, resource);
  return (
    <div className="space-y-6 max-w-full">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
        <Link
          to={`/app/${org.slug}/historical-imports`}
          className="text-[#00897b] hover:underline font-bold"
        >
          Kembali ke riwayat impor
        </Link>
        <span>›</span>
        <span className="text-slate-700">Tinjau Dataset</span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Tinjau dataset
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Periksa metadata berkas, petakan kolom, validasi kualitas, lalu konfirmasi fakta analitik.
          </p>
        </div>
      </div>

      <ImportError error={detail.error} />
      {detail.isPending && (
        <div
          role="status"
          className="bg-white p-8 rounded-2xl border border-slate-200/80 shadow-xs text-center text-xs font-medium text-slate-500"
        >
          Memuat dataset…
        </div>
      )}
      {detail.isError && (
        <div className="bg-white p-6 rounded-2xl border border-rose-200 shadow-xs flex items-center justify-between">
          <span className="text-xs text-rose-700 font-medium">
            Gagal memuat detail dataset.
          </span>
          <button
            type="button"
            onClick={() => void detail.refetch()}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Muat ulang dataset
          </button>
        </div>
      )}
      {detail.data && (
        <BatchEditor
          key={detail.data.mappingRevision + ':' + detail.data.sheetName}
          org={org}
          batch={detail.data}
          reload={() => detail.refetch()}
        />
      )}
    </div>
  );
}
function BatchEditor({
  org,
  batch,
  reload,
}: {
  org: OrganizationContext;
  batch: Batch;
  reload: () => Promise<unknown>;
}) {
  const client = useQueryClient(),
    action = useImportAction();
  const [assignments, setAssignments] = useState<
    Record<string, { target: string; reason: string }>
  >(() =>
    Object.fromEntries(
      batch.headers.map((header) => {
        const saved = batch.mapping.find(
          (item) => item.sourceHeader === header,
        );
        return [
          header,
          {
            target: saved ? (saved.target ?? 'ignore') : '',
            reason: saved && saved.target === null ? saved.ignoreReason : '',
          },
        ];
      }),
    ),
  );
  const [sheet, setSheet] = useState(batch.sheetName ?? ''),
    [dirty, setDirty] = useState(false);
  const [previewPage, setPreviewPage] = useState(1),
    [issuePage, setIssuePage] = useState(1);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const remaining = Date.parse(batch.expiresAt) - Date.now();
    if (remaining <= 0) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(remaining + 1, 2_147_483_647),
    );
    return () => clearTimeout(timer);
  }, [batch.expiresAt]);
  const resource = '/' + encodeURIComponent(batch.id);
  const expired =
    batch.status === 'EXPIRED' || Date.parse(batch.expiresAt) <= now;
  const locked =
    expired ||
    batch.status === 'VALIDATING' ||
    batch.status === 'FAILED' ||
    action.busy;
  const hasPreview =
    !expired &&
    ['PREVIEW_READY', 'INVALID', 'CONFIRMED'].includes(batch.status) &&
    batch.validationRevision > 0 &&
    batch.validationRevision === batch.mappingRevision;
  const preview = useImportQuery<Page<PreviewRow>>(
    org.id,
    `${resource}/preview?page=${previewPage}&pageSize=25`,
    hasPreview,
    batch.validationRevision,
  );
  const issues = useImportQuery<Page<Issue>>(
    org.id,
    `${resource}/issues?page=${issuePage}&pageSize=25`,
    hasPreview,
    batch.validationRevision,
  );
  useEffect(() => {
    if (batch.status !== 'VALIDATING') return;
    const timer = setInterval(() => void reload(), 2000);
    return () => clearInterval(timer);
  }, [batch.status, reload]);
  async function mutate(suffix: string, body: unknown) {
    await action.run(async (signal) => {
      await api<Batch>(
        importPath(org.id) + resource + suffix,
        suffix === '/mapping' ? 'PATCH' : 'POST',
        body,
        signal,
      );
      if (signal.aborted) return;
      setDirty(false);
      await client.invalidateQueries({ queryKey: importKey(org.id) });
      if (!signal.aborted) await reload();
    });
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mapped: Assignment[] = batch.headers.map((sourceHeader) => {
      const entry = assignments[sourceHeader]!;
      return entry.target === 'ignore'
        ? { sourceHeader, target: null, ignoreReason: entry.reason.trim() }
        : { sourceHeader, target: entry.target as CanonicalField };
    });
    void mutate('/mapping', {
      expectedRevision: batch.mappingRevision,
      assignments: mapped,
    });
  }
  return (
    <>
      <section className="import-section bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">
              {batch.originalFilename}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {batch.storeName} · {batch.sourceIdentifier}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border self-start sm:self-auto ${
              expired
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : batch.status === 'CONFIRMED'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : batch.status === 'FAILED' || batch.status === 'INVALID'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-sky-50 text-sky-700 border-sky-200'
            }`}
          >
            {expired ? 'Kedaluwarsa' : statusLabels[batch.status]}
          </span>
        </div>

        <dl className="import-metadata grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Toko</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">{batch.storeName}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Sumber</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {batch.sourceIdentifier} · {batch.sourceType}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Profil</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {batch.granularity === 'TRANSACTION_ITEM'
                ? 'Baris item transaksi'
                : 'Agregat produk per hari'}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Status</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {expired ? 'Kedaluwarsa' : statusLabels[batch.status]}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Batas pratinjau</dt>
            <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums">
              {new Date(batch.expiresAt).toLocaleString('id-ID')}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Zona waktu</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">{batch.timezone}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Format</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {batch.format}
              {batch.sheetName ? ` · ${batch.sheetName}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Revisi</dt>
            <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums">
              Pemetaan {batch.mappingRevision} · validasi {batch.validationRevision}
            </dd>
          </div>
        </dl>

        <p className="notice text-xs leading-relaxed">
          Data masih dalam tahap pemeriksaan awal (belum masuk ke catatan
          penjualan, pergerakan stok, atau saldo persediaan sebelum Anda
          menekan Konfirmasi Impor).
        </p>
        {batch.fileReplay && (
          <p className="notice text-xs leading-relaxed">
            Berkas identik pernah diunggah pada sumber ini. Tinjau duplikat
            sebelum penggunaan selanjutnya.
          </p>
        )}
        {expired && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900"
          >
            Batch kedaluwarsa. Unggah ulang berkas untuk memulai pratinjau baru.
          </div>
        )}
        {batch.status === 'FAILED' && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
          >
            Pemrosesan gagal. Muat ulang status atau unggah berkas yang sudah
            diperbaiki.
          </div>
        )}
        <ImportError error={action.error} />
        {action.error instanceof ApiError && action.error.status === 409 && (
          <button
            type="button"
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            onClick={() => {
              setDirty(false);
              void reload();
            }}
          >
            Muat versi terbaru
          </button>
        )}
      </section>
      {!expired &&
        batch.status !== 'FAILED' &&
        batch.status !== 'CONFIRMED' && (
          <section
            className="import-section bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4"
            aria-labelledby="mapping-title"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 id="mapping-title" className="text-base font-bold text-slate-900">
                Pemetaan kolom
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Bidang wajib:{' '}
                <strong className="text-slate-900">
                  {fieldsFor(batch.granularity)
                    .filter((field) => field !== 'transaction_id')
                    .map((field) => fieldLabels[field])
                    .join(', ')}
                </strong>
                .
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Petakan setiap header secara eksplisit. Kolom yang tidak dipakai
                memerlukan alasan pengabaian. Waktu transaksi memerlukan offset;
                tanggal agregat menggunakan YYYY-MM-DD.
              </p>
            </div>
            {batch.format === 'XLSX' && (
              <form
                className="import-actions flex flex-wrap items-end gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/70"
                onSubmit={(event) => {
                  event.preventDefault();
                  void mutate('/mapping', {
                    expectedRevision: batch.mappingRevision,
                    sheetName: sheet,
                    assignments: [],
                  });
                }}
              >
                <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                  Lembar kerja
                  <select
                    value={sheet}
                    onChange={(event) => setSheet(event.target.value)}
                    required
                    disabled={locked}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
                  >
                    <option value="">Pilih lembar kerja</option>
                    {batch.sheets.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  disabled={locked || !sheet || sheet === batch.sheetName}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  Gunakan lembar kerja
                </button>
              </form>
            )}
            {batch.headers.length > 0 && (
              <form onSubmit={save} className="space-y-4">
                <fieldset disabled={locked} className="import-fieldset border-0 p-0 m-0 space-y-4">
                  <div className="import-mapping divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                    {batch.headers.map((header, index) => (
                      <div
                        key={header}
                        className="import-mapping-row grid grid-cols-1 md:grid-cols-12 gap-3 items-center p-3.5 bg-white hover:bg-slate-50/60"
                      >
                        <span className="import-source-header md:col-span-4 font-mono text-xs font-bold text-slate-900">
                          {header}
                        </span>
                        <div className="md:col-span-4">
                          <label htmlFor={`map-${header}`} className="sr-only">
                            Bidang untuk {header}
                          </label>
                          <select
                            id={`map-${header}`}
                            aria-label={`Bidang untuk ${header}`}
                            required
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800"
                            value={assignments[header]?.target ?? ''}
                            onChange={(event) => {
                              setAssignments({
                                ...assignments,
                                [header]: {
                                  target: event.target.value,
                                  reason: assignments[header]?.reason ?? '',
                                },
                              });
                              setDirty(true);
                            }}
                          >
                            <option value="">Pilih bidang</option>
                            {fieldsFor(batch.granularity).map((field) => (
                              <option key={field} value={field}>
                                {fieldLabels[field]}
                              </option>
                            ))}
                            <option value="ignore">Abaikan kolom</option>
                          </select>
                        </div>
                        <div className="md:col-span-4">
                          {assignments[header]?.target === 'ignore' && (
                            <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600">
                              Alasan mengabaikan {header}
                              <input
                                id={`ignore-${index}`}
                                required
                                maxLength={200}
                                value={assignments[header]?.reason ?? ''}
                                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
                                onChange={(event) => {
                                  setAssignments({
                                    ...assignments,
                                    [header]: {
                                      target: 'ignore',
                                      reason: event.target.value,
                                    },
                                  });
                                  setDirty(true);
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="import-actions flex flex-wrap items-center gap-3">
                    <button
                      className="primary px-4 py-2.5 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                      type="submit"
                    >
                      Simpan pemetaan
                    </button>
                    <button
                      type="button"
                      disabled={dirty || batch.mapping.length === 0}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                      onClick={() =>
                        void mutate('/validate', {
                          expectedRevision: batch.mappingRevision,
                        })
                      }
                    >
                      Validasi dataset
                    </button>
                  </div>
                </fieldset>
                {dirty && (
                  <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-2 rounded-xl">
                    Simpan perubahan pemetaan sebelum menjalankan validasi.
                  </p>
                )}
              </form>
            )}
            {(action.busy || batch.status === 'VALIDATING') && (
              <p role="status" className="text-xs font-bold text-[#00897b]">
                Memproses dataset…
              </p>
            )}
            {!hasPreview && batch.issues.length > 0 && (
              <ul className="import-issues space-y-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-4 list-disc pl-8">
                {batch.issues.map((issue, index) => (
                  <li key={index}>{issueText(issue)}</li>
                ))}
              </ul>
            )}
          </section>
        )}
      {hasPreview && (
        <section
          className="import-section bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5"
          aria-labelledby="preview-title"
        >
          <div className="border-b border-slate-100 pb-3">
            <h2 id="preview-title" className="text-base font-bold text-slate-900">
              Pratinjau hasil validasi
            </h2>
            <p className="text-xs font-semibold text-slate-700 mt-1 tabular-nums">
              {batch.validRowCount} baris valid · {batch.invalidRowCount} baris
              perlu perbaikan · {batch.duplicateCount} duplikat ·{' '}
              {batch.conflictCount} konflik
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Pratinjau bukan persetujuan impor. Perbaiki data sumber dan unggah
              ulang jika diperlukan.
            </p>
          </div>
          <ImportError error={preview.error} />
          {preview.isPending && (
            <p role="status" className="text-xs text-slate-500">
              Memuat pratinjau…
            </p>
          )}
          {preview.isError && (
            <button
              type="button"
              onClick={() => void preview.refetch()}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Muat ulang pratinjau
            </button>
          )}
          {preview.data && (
            <>
              <div className="table-scroll overflow-x-auto max-w-full border border-slate-200/80 rounded-xl">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">Baris dataset yang dinormalisasi</caption>
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Baris sumber</th>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">Tanggal / waktu</th>
                      <th className="py-3 px-4 text-right">Jumlah</th>
                      <th className="py-3 px-4">Kualitas</th>
                      <th className="py-3 px-4">Duplikasi</th>
                      <th className="py-3 px-4">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {preview.data.items.map((row) => (
                      <tr key={row.record} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <strong className="font-semibold text-slate-900 block">
                            {row.reference.record}
                          </strong>
                          <small className="text-[11px] text-slate-500 block">
                            Baris fisik {row.reference.lineStart}–
                            {row.reference.lineEnd}
                          </small>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-800">
                          {row.normalized?.productSku ?? '-'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {row.normalized?.soldAt ??
                            row.normalized?.salesDate ??
                            '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {row.normalized?.quantity ?? '-'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              row.classification === 'VALID'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {row.classification === 'VALID'
                              ? 'Valid'
                              : 'Perlu perbaikan'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {duplicateLabels[row.duplicate]}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {row.issues.map(issueText).join(' ') || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={previewPage}
                total={preview.data.total}
                onChange={setPreviewPage}
              />
            </>
          )}
          <div className="pt-2 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Catatan kualitas</h3>
            <ImportError error={issues.error} />
            {issues.isPending && (
              <p role="status" className="text-xs text-slate-500">
                Memuat catatan…
              </p>
            )}
            {issues.isError && (
              <button
                type="button"
                onClick={() => void issues.refetch()}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Muat ulang catatan
              </button>
            )}
            {issues.data && (
              <>
                {issues.data.items.length ? (
                  <ul className="import-issues space-y-2 text-xs">
                    {issues.data.items.map((issue, index) => (
                      <li
                        key={index}
                        className={`p-3 rounded-xl border ${
                          issue.severity === 'ERROR'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        <strong>
                          {issue.severity === 'ERROR'
                            ? 'Kesalahan'
                            : 'Peringatan'}
                          {issue.reference
                            ? ` · baris ${issue.reference.record}`
                            : ''}
                        </strong>{' '}
                        {issueText(issue)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">
                    Tidak ada catatan kualitas pada halaman ini.
                  </p>
                )}
                <Pagination
                  page={issuePage}
                  total={issues.data.total}
                  onChange={setIssuePage}
                />
              </>
            )}
          </div>
          {batch.status === 'PREVIEW_READY' && !expired && (
            <div className="import-confirm-box mt-4 p-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-4">
              <p className="notice text-xs leading-relaxed m-0">
                <strong>
                  Data historis untuk analisis; tidak mengubah penjualan atau
                  stok operasional toko.
                </strong>
                <br />
                Konfirmasi akan menyimpan {batch.validRowCount} baris valid ke
                dalam tabel fakta analitik.
              </p>
              <div className="import-actions">
                <button
                  type="button"
                  className="primary px-5 py-2.5 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                  disabled={action.busy || dirty || batch.validRowCount === 0}
                  onClick={() => {
                    void mutate('/confirm', {});
                  }}
                >
                  Konfirmasi Impor
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}
