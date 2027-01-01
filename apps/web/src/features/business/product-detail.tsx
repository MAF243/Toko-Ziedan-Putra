import { useState, type FormEvent } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import { api } from '../../lib/api';
import { ErrorNotice } from '../../components/feedback';
import { display, useBusinessList, type BusinessRecord } from './data';
import { Pagination, RelationSelect } from './components';
import { refreshBusinessQueries } from './refresh';

interface SupplierLink {
  id: string;
  supplierId: string;
  supplier: { name: string };
  leadTimeDays: number;
  unitCost: string | null;
  minimumOrderQuantity: number | null;
  supplierSku: string | null;
  isPreferred: boolean;
}

export function ProductDetail() {
  const org = useOutletContext<OrganizationContext>(),
    { productId } = useParams(),
    client = useQueryClient();
  const [page, setPage] = useState(1),
    [editing, setEditing] = useState<SupplierLink | null | undefined>(),
    [error, setError] = useState<unknown>(),
    [busy, setBusy] = useState(false);
  const read = org.permissions.includes('product.read'),
    manage = org.permissions.includes('product.manage');
  const product = useQuery({
    queryKey: ['business', org.id, 'product', productId],
    queryFn: ({ signal }) =>
      api<BusinessRecord>(
        `/organizations/${org.id}/products/${productId}`,
        'GET',
        undefined,
        signal,
      ),
    enabled: read && !!productId,
  });
  const links = useBusinessList<SupplierLink>(
    org.id,
    `products/${productId}/suppliers`,
    new URLSearchParams({ page: String(page), pageSize: '25' }),
    read && !!productId,
  );

  if (!read) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center max-w-lg mx-auto mt-12">
        <h1 className="text-xl font-bold text-slate-900">Akses tidak tersedia</h1>
        <p className="text-sm text-slate-500 mt-2">
          Anda tidak memiliki izin untuk melihat detail produk ini.
        </p>
      </div>
    );
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      await api(
        `/organizations/${org.id}/products/${productId}/suppliers${editing ? '/' + editing.id : ''}`,
        editing ? 'PATCH' : 'POST',
        {
          supplierId: f.get('supplierId'),
          leadTimeDays: Number(f.get('leadTimeDays')),
          unitCost: f.get('unitCost') || null,
          minimumOrderQuantity: f.get('minimumOrderQuantity')
            ? Number(f.get('minimumOrderQuantity'))
            : null,
          supplierSku: f.get('supplierSku') || null,
          isPreferred: f.get('isPreferred') === 'on',
        },
      );
      setEditing(undefined);
      await refreshBusinessQueries(client, org.id, [
        `products/${productId}/suppliers`,
      ]);
    } catch (ex) {
      setError(ex);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
        <Link
          to={`/app/${org.slug}/products`}
          className="text-[#00897b] hover:underline font-bold"
        >
          ← Produk
        </Link>
        <span>›</span>
        <span className="text-slate-700">Detail Produk</span>
      </div>

      {/* Product Summary Header Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {typeof product.data?.imageUrl === 'string' &&
          product.data.imageUrl.startsWith('data:image/') ? (
            <img
              src={product.data.imageUrl}
              alt={`Foto ${product.data.name}`}
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-slate-50 shrink-0"
            />
          ) : null}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {product.data?.name ?? 'Detail produk'}
              </h1>
              {product.data && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    product.data.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {product.data.isActive ? 'Aktif' : 'Nonaktif'}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 tabular-nums">
              SKU: <strong className="text-slate-700">{display(product.data?.sku)}</strong> · Harga dasar:{' '}
              <strong className="text-slate-900">
                Rp {Number(product.data?.sellingPrice || 0).toLocaleString('id-ID')}/{display(product.data?.unit)}
              </strong>{' '}
              · {product.data?.isActive ? 'Aktif' : 'Nonaktif'}
            </p>
            {Array.isArray(product.data?.unitPrices) &&
              product.data.unitPrices.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Multi-satuan:
                  </span>
                  {(
                    product.data.unitPrices as {
                      id: string;
                      unitName: string;
                      conversionQty: number;
                      sellingPrice: string;
                    }[]
                  ).map((u) => (
                    <span
                      key={u.id}
                      className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-bold tabular-nums"
                    >
                      1 {u.unitName} = {u.conversionQty}{' '}
                      {display(product.data?.unit)} (Rp{' '}
                      {Number(u.sellingPrice || 0).toLocaleString('id-ID')})
                    </span>
                  ))}
                </div>
              )}
          </div>
        </div>

        {manage && product.data?.isActive && (
          <button
            type="button"
            className="primary bg-[#00897b] hover:bg-[#00796b] text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
            onClick={() => setEditing(null)}
          >
            Hubungkan supplier
          </button>
        )}
      </div>

      <ErrorNotice error={error ?? product.error ?? links.error} />

      {editing !== undefined && manage && (
        <section className="surface bg-white rounded-2xl p-6 border border-emerald-200 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">
              {editing ? 'Edit hubungan supplier' : 'Hubungkan supplier'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Lead time supplier pilihan dipakai langsung sebagai input kriteria C6 pada SPK TOPSIS.
            </p>
          </div>
          <form key={editing?.id ?? 'new'} onSubmit={(e) => void save(e)} className="space-y-4">
            <div className="business-form-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <RelationSelect
                orgId={org.id}
                resource="suppliers"
                name="supplierId"
                label="Supplier"
                selected={editing?.supplierId}
              />
              <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">
                Lead time (hari)
                <input
                  name="leadTimeDays"
                  type="number"
                  min={0}
                  max={3650}
                  step={1}
                  required
                  defaultValue={editing?.leadTimeDays ?? 0}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:bg-white focus:border-[#00897b] transition"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">
                Biaya supplier ({org.currencyCode})
                <input
                  name="unitCost"
                  inputMode="decimal"
                  pattern="[0-9]{1,16}([.][0-9]{1,2})?"
                  maxLength={19}
                  defaultValue={editing?.unitCost ?? ''}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:bg-white focus:border-[#00897b] transition"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">
                Minimum pemesanan
                <input
                  name="minimumOrderQuantity"
                  type="number"
                  min={1}
                  max={1000000000}
                  step={1}
                  defaultValue={editing?.minimumOrderQuantity ?? ''}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:bg-white focus:border-[#00897b] transition"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-700">
                SKU supplier
                <input
                  name="supplierSku"
                  maxLength={64}
                  defaultValue={editing?.supplierSku ?? ''}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:bg-white focus:border-[#00897b] transition"
                />
              </label>
            </div>
            <label className="checkbox-field inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                name="isPreferred"
                defaultChecked={editing?.isPreferred ?? false}
                className="rounded text-[#00897b]"
              />
              Supplier pilihan (maksimal satu per produk)
            </label>
            <div className="business-actions flex items-center gap-3 pt-2">
              <button
                className="primary px-4 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                disabled={busy}
              >
                Simpan hubungan
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditing(undefined)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Linked Suppliers Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="business-heading px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Supplier produk</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar pemasok yang terhubung dengan produk ini beserta estimasi lead time.
            </p>
          </div>
        </div>

        {links.isPending ? (
          <p role="status" className="p-8 text-center text-xs text-slate-500">
            Memuat supplier…
          </p>
        ) : links.isError ? (
          <div className="p-8 text-center">
            <button
              onClick={() => void links.refetch()}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Coba lagi
            </button>
          </div>
        ) : (
          <div className="table-scroll overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Supplier yang terhubung</caption>
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-5">Supplier</th>
                  <th className="py-3 px-4">Lead time</th>
                  <th className="py-3 px-4">Biaya</th>
                  <th className="py-3 px-4">Minimum</th>
                  <th className="py-3 px-4">Pilihan</th>
                  {manage && <th className="py-3 px-5 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {links.data?.items.length ? (
                  links.data.items.map((link) => (
                    <tr key={link.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-5">
                        <strong className="font-bold text-slate-900 block">
                          {link.supplier.name}
                        </strong>
                        {link.supplierSku && (
                          <small className="text-[11px] text-slate-500 block">
                            {link.supplierSku}
                          </small>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-semibold tabular-nums">
                        {link.leadTimeDays} hari
                      </td>
                      <td className="py-3.5 px-4 tabular-nums">
                        {display(link.unitCost)}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums">
                        {display(link.minimumOrderQuantity)}
                      </td>
                      <td className="py-3.5 px-4">
                        {link.isPreferred ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Ya
                          </span>
                        ) : (
                          <span className="text-slate-500">Tidak</span>
                        )}
                      </td>
                      {manage && (
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setEditing(link)}
                            className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
                          >
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={manage ? 6 : 5}
                      className="py-8 text-center text-xs text-slate-500"
                    >
                      Belum ada supplier yang dihubungkan ke produk ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {links.data && (
        <Pagination
          page={page}
          total={links.data.total}
          onChange={setPage}
        />
      )}
    </div>
  );
}
