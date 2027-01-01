import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Field } from '../../components/feedback';
const schema = z.object({
  name: z.string().min(1, 'Nama wajib diisi.').max(100),
  slug: z
    .string()
    .min(3, 'Minimal 3 karakter.')
    .max(63)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Gunakan huruf kecil, angka, dan tanda hubung.',
    ),
  timezone: z.string().min(1),
  currencyCode: z.enum(['IDR', 'USD', 'SGD', 'MYR', 'EUR']),
});
export type OrganizationValues = z.infer<typeof schema>;
export function OrganizationForm({
  initial,
  onSave,
  label = 'Simpan Perubahan',
}: {
  initial?: OrganizationValues;
  onSave: (values: OrganizationValues) => Promise<void>;
  label?: string;
}) {
  const form = useForm<OrganizationValues>({
    resolver: zodResolver(schema),
    defaultValues: initial ?? {
      name: '',
      slug: '',
      timezone: 'Asia/Jakarta',
      currencyCode: 'IDR',
    },
  });
  return (
    <form
      className="settings-form space-y-4"
      onSubmit={form.handleSubmit(onSave)}
    >
      <Field
        id="name"
        label="Nama Toko"
        error={form.formState.errors.name?.message}
      >
        <input
          id="name"
          required
          maxLength={100}
          placeholder="Contoh: Toko Ziedan Putra"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#00897b] transition"
          {...form.register('name')}
        />
      </Field>
      <Field
        id="slug"
        label="Alamat Tautan Toko"
        error={form.formState.errors.slug?.message}
      >
        <input
          id="slug"
          required
          minLength={3}
          maxLength={63}
          placeholder="Contoh: toko-ziedan-putra"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 font-mono focus:outline-hidden focus:ring-2 focus:ring-[#00897b] transition"
          {...form.register('slug')}
        />
        <small className="text-[10px] text-slate-400 block mt-1">
          Gunakan huruf kecil dan tanda hubung, misalnya toko-ziedan-putra.
        </small>
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field id="timezone" label="Zona Waktu">
          <select
            id="timezone"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00897b] transition"
            {...form.register('timezone')}
          >
            {[
              'Asia/Jakarta',
              'Asia/Makassar',
              'Asia/Jayapura',
              'Asia/Singapore',
              'UTC',
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field id="currencyCode" label="Mata Uang">
          <select
            id="currencyCode"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00897b] transition"
            {...form.register('currencyCode')}
          >
            {['IDR', 'USD', 'SGD', 'MYR', 'EUR'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      <button
        className="primary px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-[#00897b] to-[#00796b] shadow-xs hover:shadow transition disabled:opacity-50 cursor-pointer"
        disabled={form.formState.isSubmitting}
      >
        {form.formState.isSubmitting ? 'Menyimpan…' : label}
      </button>
    </form>
  );
}
