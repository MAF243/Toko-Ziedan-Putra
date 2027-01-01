import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api, safeReturnPath } from '../../lib/api';
import { ErrorNotice } from '../../components/feedback';

const schema = z.object({
  email: z.string().email('Masukkan email yang valid.'),
  password: z
    .string()
    .min(12, 'Gunakan minimal 12 karakter.')
    .max(128, 'Maksimal 128 karakter.'),
  displayName: z.string().max(100).optional(),
});

type Values = z.infer<typeof schema>;

const REMEMBER_KEY = 'ziedan_remember_email';

function readSavedEmail(): string {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function AuthPage({ registering = false }: { registering?: boolean }) {
  const savedEmail = !registering ? readSavedEmail() : '';
  const [error, setError] = useState<unknown>();
  const [show, setShow] = useState(false);
  const [rememberEmail, setRememberEmail] = useState<boolean>(
    savedEmail.length > 0,
  );
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: savedEmail },
  });

  async function submit(values: Values) {
    setError(undefined);
    try {
      await api(
        registering ? '/auth/register' : '/auth/login',
        'POST',
        registering
          ? values
          : { email: values.email, password: values.password },
      );
      if (!registering) {
        try {
          if (rememberEmail) {
            window.localStorage.setItem(REMEMBER_KEY, values.email.trim());
          } else {
            window.localStorage.removeItem(REMEMBER_KEY);
          }
        } catch {
          // Ignore storage restrictions
        }
      }
      client.clear();
      const next = safeReturnPath(params.get('next'));
      navigate(next ?? '/onboarding', { replace: true });
    } catch (e) {
      setError(e);
    }
  }

  return (
    <main className="min-h-screen bg-[#f8fafc] flex flex-col justify-between font-sans selection:bg-[#00897b]/20 selection:text-[#00897b]">
      {/* Top Banner Navigation */}
      <header className="w-full max-w-7xl mx-auto px-6 py-6 flex items-center justify-between">
        <Link to="/login" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#00897b] to-[#26a69a] flex items-center justify-center shadow-md shadow-[#00897b]/20 transition group-hover:scale-105">
            <svg width="24" height="24" viewBox="0 0 36 36" fill="none">
              <path
                d="M18 7L27 12V22L18 27L9 22V12L18 7Z"
                stroke="#ffffff"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="M18 14L23 17V22L18 25L13 22V17L18 14Z" fill="#e0f2f1" />
            </svg>
          </div>
          <div>
            <span className="text-2xl font-black tracking-tight text-gray-900 block leading-tight">
              Toko Ziedan Putra
            </span>
            <span className="text-[11px] font-medium text-[#00897b] block -mt-0.5">
              SPK Optimasi Persediaan &amp; Restock · Metode TOPSIS
            </span>
          </div>
        </Link>

        <span className="text-xs font-semibold text-slate-500">
          Portal Pengelola &amp; Kasir
        </span>
      </header>

      {/* Main 2-Column Split */}
      <div className="w-full max-w-7xl mx-auto px-6 py-4 flex-1 grid lg:grid-cols-12 gap-12 items-center">
        {/* Left Hero Panel */}
        <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
          <h1 className="text-4xl sm:text-5xl lg:text-[48px] font-black tracking-tight text-gray-900 leading-[1.15]">
            Optimasi Persediaan <br />
            Produk &amp; Restock <br />
            <span className="text-[#00897b] underline decoration-[#00897b]/30 underline-offset-8">
              Toko Ziedan Putra
            </span>
          </h1>

          <p className="text-slate-600 text-base leading-relaxed max-w-xl">
            Kelola stok, transaksi kasir, dan prioritas belanja ulang berbasis metode{' '}
            <strong className="text-slate-900">TOPSIS</strong> dalam satu sistem terpadu.
          </p>

          {/* 3 Calm Plain-Indonesian Capabilities */}
          <ul className="space-y-3 pt-2 max-w-lg border-t border-slate-200/80">
            <li className="flex items-start gap-3 pt-3">
              <span className="w-6 h-6 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                1
              </span>
              <div>
                <strong className="text-sm font-bold text-slate-900 block">
                  Prioritas Restock TOPSIS
                </strong>
                <span className="text-xs text-slate-600 leading-relaxed">
                  Menyusun urutan produk yang perlu segera dipesan berdasarkan 7 kriteria toko.
                </span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                2
              </span>
              <div>
                <strong className="text-sm font-bold text-slate-900 block">
                  Kontrol Stok &amp; Mutasi Akurat
                </strong>
                <span className="text-xs text-slate-600 leading-relaxed">
                  Pantau stok menipis, batas minimum per produk, dan riwayat keluar-masuk barang.
                </span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                3
              </span>
              <div>
                <strong className="text-sm font-bold text-slate-900 block">
                  Kasir POS Multi-Satuan
                </strong>
                <span className="text-xs text-slate-600 leading-relaxed">
                  Penjualan eceran maupun kemasan otomatis memotong stok dan mencetak struk.
                </span>
              </div>
            </li>
          </ul>
        </div>

        {/* Right Form Card */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-xl shadow-gray-200/60 border border-gray-100 w-full max-w-md">
            {/* Test-compatible heading without redundant logo repetition */}
            <div className="text-center mb-7">
              <h2 className="text-2xl font-black text-gray-900 tracking-tight">
                {registering ? 'Buat Akun Baru' : 'Selamat datang kembali'}
              </h2>
              <p className="text-sm text-gray-500 mt-1.5">
                {registering
                  ? 'Daftarkan akun pengelola untuk Toko Ziedan Putra.'
                  : 'Masuk dengan akun Anda untuk melanjutkan.'}
              </p>
            </div>

            {params.has('next') && !safeReturnPath(params.get('next')) && (
              <div
                className="mb-4 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800"
                role="status"
              >
                Tujuan tautan tidak valid. Anda akan diarahkan ke ruang kerja.
              </div>
            )}

            <ErrorNotice error={error} />

            <form onSubmit={form.handleSubmit(submit)} className="space-y-4">
              {registering && (
                <div>
                  <label
                    htmlFor="displayName"
                    className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
                  >
                    Nama lengkap
                  </label>
                  <input
                    id="displayName"
                    autoComplete="name"
                    required
                    maxLength={100}
                    placeholder="Nama pemilik atau pengelola"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50/50 text-gray-900 text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00897b] focus:border-[#00897b] transition"
                    {...form.register('displayName')}
                  />
                  {form.formState.errors.displayName?.message && (
                    <span className="text-xs text-rose-600 mt-1 block">
                      {form.formState.errors.displayName.message}
                    </span>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                  </div>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    placeholder="nama@email.com"
                    aria-invalid={!!form.formState.errors.email}
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 bg-gray-50/50 text-gray-900 text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00897b] focus:border-[#00897b] transition"
                    {...form.register('email')}
                  />
                </div>
                {form.formState.errors.email?.message && (
                  <span className="text-xs text-rose-600 mt-1 block">
                    {form.formState.errors.email.message}
                  </span>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
                >
                  Kata sandi
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </div>
                  <input
                    id="password"
                    type={show ? 'text' : 'password'}
                    autoComplete={
                      registering ? 'new-password' : 'current-password'
                    }
                    required
                    minLength={12}
                    maxLength={128}
                    placeholder="Minimal 12 karakter"
                    aria-invalid={!!form.formState.errors.password}
                    className="w-full pl-10 pr-16 py-3 rounded-xl border border-gray-200 bg-gray-50/50 text-gray-900 text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#00897b] focus:border-[#00897b] transition"
                    {...form.register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShow(!show)}
                    aria-label={
                      show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
                    }
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-xs font-semibold text-[#00897b] hover:text-[#00796b]"
                  >
                    {show ? 'Sembunyi' : 'Lihat'}
                  </button>
                </div>
                <small className="text-[11px] text-gray-500 mt-1 block">
                  Gunakan minimal 12 karakter demi keamanan akun.
                </small>
                {form.formState.errors.password?.message && (
                  <span className="text-xs text-rose-600 mt-1 block">
                    {form.formState.errors.password.message}
                  </span>
                )}
              </div>

              {!registering && (
                <div className="flex items-center justify-between text-xs pt-1">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-600">
                    <input
                      type="checkbox"
                      checked={rememberEmail}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRememberEmail(checked);
                        if (!checked) {
                          try {
                            window.localStorage.removeItem(REMEMBER_KEY);
                          } catch {
                            // Ignore storage restrictions
                          }
                        }
                      }}
                      className="rounded text-[#00897b] focus:ring-[#00897b]"
                    />
                    <span>Ingat email di perangkat ini</span>
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="w-full bg-[#00897b] hover:bg-[#00796b] text-white font-bold py-3.5 px-4 rounded-xl shadow-lg shadow-[#00897b]/25 transition duration-150 flex items-center justify-center gap-2 text-sm disabled:opacity-60 cursor-pointer mt-2"
              >
                {form.formState.isSubmitting
                  ? 'Memproses…'
                  : registering
                    ? 'Buat akun'
                    : 'Masuk'}
              </button>
            </form>
          </div>
        </div>
      </div>

      <footer className="w-full max-w-7xl mx-auto px-6 py-5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <span>Akses khusus akun terdaftar Toko Ziedan Putra.</span>
        <span>Hak akses terpisah: Developer, Pemilik, Manajer, dan Staf.</span>
        <span>Pencatatan stok dan penjualan tersinkron otomatis.</span>
      </footer>
    </main>
  );
}
