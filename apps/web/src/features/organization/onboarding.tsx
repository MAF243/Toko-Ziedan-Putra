import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import {
  sessionQueryOptions,
  useSession,
  type Organization,
} from '../auth/session';
import { OrganizationForm, type OrganizationValues } from './organization-form';
import { ErrorNotice } from '../../components/feedback';

export function Onboarding() {
  const session = useSession();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [inviteToken, setInviteToken] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const autoEntered = useRef(false);

  const organizations = session.data?.organizations ?? [];
  const primaryOrg =
    organizations.find((o) => o.slug === 'toko-ziedan-putra') ??
    organizations[0];

  useEffect(() => {
    if (!session.data || !primaryOrg || autoEntered.current) return;
    autoEntered.current = true;

    if (session.data.activeOrganizationId === primaryOrg.id) {
      navigate('/app/' + primaryOrg.slug + '/dashboard', { replace: true });
      return;
    }

    setBusy(true);
    void (async () => {
      try {
        await api('/organizations/switch', 'POST', {
          organizationId: primaryOrg.id,
        });
        await client.fetchQuery(sessionQueryOptions);
        navigate('/app/' + primaryOrg.slug + '/dashboard', { replace: true });
      } catch (e) {
        autoEntered.current = false;
        setError(e);
      } finally {
        setBusy(false);
      }
    })();
  }, [session.data, primaryOrg, client, navigate]);

  async function create(values: OrganizationValues) {
    setError(undefined);
    try {
      const org = await api<Organization>('/organizations', 'POST', values);
      client.clear();
      navigate('/app/' + org.slug + '/dashboard', { replace: true });
    } catch (e) {
      setError(e);
    }
  }

  async function acceptInvite(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = inviteToken.trim();
    if (!trimmed) return;
    setError(undefined);
    setInviteMessage('');
    setBusy(true);
    try {
      await api('/organizations/invitations/accept', 'POST', {
        token: trimmed,
      });
      setInviteMessage(
        'Undangan berhasil diterima. Silakan masuk kembali untuk memuat peran baru Anda.',
      );
      setInviteToken('');
      client.clear();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (session.isPending || busy || primaryOrg) {
    return (
      <main
        className="min-h-screen flex flex-col items-center justify-center bg-[#f4f7fa] p-6 text-center font-sans"
        role="status"
      >
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-xs max-w-md w-full space-y-4">
          <div className="w-10 h-10 mx-auto border-3 border-[#00897b] border-t-transparent rounded-full animate-spin" />
          <h1 className="text-lg font-black text-slate-900">
            Menyiapkan Dashboard Toko…
          </h1>
          <p className="text-xs text-slate-500">
            Memuat data operasional Toko Ziedan Putra.
          </p>
          <ErrorNotice error={error} />
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f7fa] font-sans antialiased text-slate-800 p-6 sm:p-10 flex flex-col justify-between">
      <header className="max-w-3xl mx-auto w-full flex items-center justify-between pb-6 border-b border-slate-200/80 mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#00897b] to-[#26a69a] flex items-center justify-center shadow-md shadow-[#00897b]/30">
            <svg width="22" height="22" viewBox="0 0 36 36" fill="none">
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
            <span className="text-xl font-black text-slate-900 tracking-tight block leading-tight">
              Toko Ziedan Putra
            </span>
            <span className="text-[10px] font-medium text-[#00897b] block">
              SPK Optimasi Persediaan &amp; Restock · Metode TOPSIS
            </span>
          </div>
        </div>

        <button
          onClick={async () => {
            try {
              await api('/auth/logout', 'POST');
              client.clear();
              navigate('/login');
            } catch (e) {
              setError(e);
            }
          }}
          className="text-xs font-bold text-slate-500 hover:text-rose-600 transition cursor-pointer px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white"
        >
          Keluar akun
        </button>
      </header>

      <main className="max-w-3xl mx-auto w-full flex-1 space-y-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Pengaturan Awal Toko Ziedan Putra
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Profil toko belum tersedia. Terima undangan dari Pemilik toko atau
            lengkapi profil usaha di bawah ini untuk memulai.
          </p>
        </div>

        <ErrorNotice error={error} />
        {inviteMessage && (
          <p role="status" className="notice">
            {inviteMessage}
          </p>
        )}

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-100 shadow-xs space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Punya Kode Undangan Anggota?
          </h2>
          <p className="text-xs text-slate-500">
            Masukkan kode undangan yang diberikan oleh Pemilik toko untuk bergabung.
          </p>
          <form
            onSubmit={(e) => void acceptInvite(e)}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
              placeholder="Tempel kode undangan di sini..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
            />
            <button
              type="submit"
              disabled={busy || inviteToken.trim().length < 32}
              className="px-4 py-2.5 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              Terima Undangan
            </button>
          </form>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-100 shadow-xs">
          <OrganizationForm
            initial={{
              name: 'Toko Ziedan Putra',
              slug: 'toko-ziedan-putra',
              timezone: 'Asia/Jakarta',
              currencyCode: 'IDR',
            }}
            onSave={create}
            label="Simpan & Buka Dashboard Toko Ziedan Putra"
          />
        </div>
      </main>
    </div>
  );
}
