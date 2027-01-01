import { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import type { OrganizationContext } from '../../app/shell';
import { api } from '../../lib/api';
import { OrganizationForm, type OrganizationValues } from './organization-form';
import { ErrorNotice } from '../../components/feedback';
import { useConfirm } from '../../components/confirm';
import { useBusinessList } from '../business/data';
import { AuditLogTab, type AuditEvent } from './audit-log-tab';
export { Dashboard } from '../dashboard/dashboard';

interface Member {
  id: string;
  roleCode: string;
  user: { id: string; displayName: string; email: string };
}

export function OrganizationSettings() {
  const org = useOutletContext<OrganizationContext>();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState(false);

  if (!org.permissions.includes('organization.update'))
    return <h1 className="text-xl font-bold p-6">Akses tidak tersedia</h1>;

  async function save(values: OrganizationValues) {
    setError(undefined);
    setSaved(false);
    try {
      await api('/organizations/' + org.id, 'PATCH', values);
      await client.invalidateQueries({ queryKey: ['session'] });
      navigate('/app/' + values.slug + '/settings/organization', {
        replace: true,
      });
      setSaved(true);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <span>Pengaturan</span>
        <span>›</span>
        <span className="text-[#00897b] font-bold">Profil Toko</span>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Profil Toko
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Identitas, tautan akses, dan mata uang {org.name}.
          </p>
        </div>
      </div>

      <ErrorNotice error={error} />
      {saved && (
        <p role="status" className="notice">
          Perubahan berhasil disimpan.
        </p>
      )}

      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-100 shadow-sm max-w-2xl">
        <OrganizationForm
          key={org.id}
          initial={{
            name: org.name,
            slug: org.slug,
            timezone: org.timezone,
            currencyCode: org.currencyCode,
          }}
          onSave={save}
        />
      </div>
    </div>
  );
}

export function MemberSettings() {
  const org = useOutletContext<OrganizationContext>();
  const client = useQueryClient();
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState<
    'anggota' | 'peran' | 'organisasi' | 'audit'
  >('anggota');
  const [error, setError] = useState<unknown>();
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

  const members = useQuery({
    queryKey: ['members', org.id],
    queryFn: () => api<Member[]>('/organizations/' + org.id + '/members'),
    enabled: org.permissions.includes('member.read'),
    retry: false,
  });

  const canReadAudit = org.permissions.includes('audit.read');
  const auditLogs = useQuery({
    queryKey: ['audit', org.id],
    queryFn: () => api<AuditEvent[]>('/organizations/' + org.id + '/audit'),
    enabled: canReadAudit && activeTab === 'audit',
    retry: false,
  });

  if (!org.permissions.includes('member.read'))
    return <h1 className="text-xl font-bold p-6">Akses tidak tersedia</h1>;

  async function mutate(id: string, roleCode?: string) {
    const isConfirmed = await confirm(
      roleCode
        ? {
            title: 'Ubah Peran Anggota?',
            message: `Peran anggota ini akan diubah menjadi ${roleCode}. Sesi aktif anggota tersebut akan diakhiri agar hak akses baru berlaku.`,
            confirmText: 'Ya, Ubah Peran',
            cancelText: 'Batal',
            variant: 'warning',
          }
        : {
            title: 'Nonaktifkan Akses Anggota?',
            message:
              'Anggota ini akan dicabut aksesnya dari ruang kerja toko dan sesi loginnya segera berakhir. Anda dapat mengundangnya kembali nanti jika diperlukan.',
            confirmText: 'Ya, Cabut Akses',
            cancelText: 'Batal',
            variant: 'danger',
          },
    );
    if (!isConfirmed) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(
        '/organizations/' + org.id + '/members/' + id,
        roleCode ? 'PATCH' : 'DELETE',
        roleCode ? { roleCode } : undefined,
      );
      await client.invalidateQueries();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const stores = useBusinessList(org.id, 'stores', new URLSearchParams());
  const developerCount =
    members.data?.filter((m) => m.roleCode === 'DEVELOPER').length ?? 0;
  const ownerCount =
    members.data?.filter((m) => m.roleCode === 'OWNER').length ?? 0;
  const managerCount =
    members.data?.filter((m) => m.roleCode === 'MANAGER').length ?? 0;
  const staffCount =
    members.data?.filter((m) => m.roleCode === 'STAFF').length ?? 0;
  const totalMembers = members.data?.length ?? 0;
  const totalStores = stores.data?.total ?? 0;
  const searchQuery = memberSearch.trim().toLowerCase();
  const filteredMembers = (members.data ?? []).filter((m) => {
    if (!searchQuery) return true;
    return (
      m.user.displayName.toLowerCase().includes(searchQuery) ||
      m.user.email.toLowerCase().includes(searchQuery) ||
      m.roleCode.toLowerCase().includes(searchQuery)
    );
  });

  const recentActivities = (members.data ?? []).slice(0, 5).map((m) => ({
    name: m.user.displayName,
    action: `sebagai ${
      m.roleCode === 'DEVELOPER'
        ? 'Developer'
        : m.roleCode === 'OWNER'
          ? 'Pemilik'
          : m.roleCode === 'MANAGER'
            ? 'Manajer'
            : 'Staf'
    }`,
    time: m.user.email,
    avatar: (m.user.displayName || 'U').charAt(0).toUpperCase(),
  }));

  const currentDateLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
        <span>Pengaturan</span>
        <span>›</span>
        <span className="text-[#00897b] font-bold">Anggota &amp; Peran</span>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Tim, Peran &amp; Profil Toko
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Atur akun karyawan, batas hak akses peran, dan identitas{' '}
            {org.name}.
          </p>
        </div>

        <span className="text-xs font-semibold text-slate-500 hidden sm:block">
          {currentDateLabel}
        </span>
      </div>

      {/* Tabs matching Anggota, Peran & Pengaturan Organisasi.png */}
      <div className="flex items-center gap-8 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('anggota')}
          className={`pb-3 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
            activeTab === 'anggota'
              ? 'border-[#00897b] text-[#00897b]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span>Anggota</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('peran')}
          className={`pb-3 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
            activeTab === 'peran'
              ? 'border-[#00897b] text-[#00897b]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span>Peran</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('organisasi')}
          className={`pb-3 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
            activeTab === 'organisasi'
              ? 'border-[#00897b] text-[#00897b]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
            <line x1="9" y1="22" x2="9" y2="22.01" />
            <line x1="15" y1="22" x2="15" y2="22.01" />
            <line x1="9" y1="6" x2="9" y2="6.01" />
            <line x1="15" y1="6" x2="15" y2="6.01" />
            <line x1="9" y1="10" x2="9" y2="10.01" />
            <line x1="15" y1="10" x2="15" y2="10.01" />
            <line x1="9" y1="14" x2="9" y2="14.01" />
            <line x1="15" y1="14" x2="15" y2="14.01" />
            <line x1="9" y1="18" x2="9" y2="18.01" />
            <line x1="15" y1="18" x2="15" y2="18.01" />
          </svg>
          <span>Profil Toko</span>
        </button>
        {canReadAudit && (
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`pb-3 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === 'audit'
                ? 'border-[#00897b] text-[#00897b]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            <span>Log Audit</span>
          </button>
        )}
      </div>

      <ErrorNotice error={error ?? members.error ?? auditLogs.error} />

      {/* Main Split Layout matching activeTab */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (col-span-8): Active Tab Primary Content */}
        <div className="lg:col-span-8 space-y-6">
          {/* Card 1: Daftar Anggota */}
          {activeTab === 'anggota' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center font-bold">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Daftar Anggota
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Kelola akun pemilik, manajer, dan staf Toko Ziedan Putra.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                    >
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </span>
                  <input
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    aria-label="Cari anggota berdasarkan nama atau email"
                    placeholder="Cari nama atau email…"
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#00897b]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <span>+</span>
                  <span>Tambah Anggota</span>
                </button>
              </div>
            </div>

            {/* Invite Form Accordion */}
            {inviteOpen && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const data = new FormData(form);
                  setError(undefined);
                  setToken('');
                  setBusy(true);
                  try {
                    const result = await api<{ token: string }>(
                      '/organizations/' + org.id + '/members',
                      'POST',
                      {
                        email: data.get('email'),
                        roleCode: data.get('roleCode'),
                      },
                    );
                    setToken(result.token);
                    form.reset();
                  } catch (err) {
                    setError(err);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-3"
              >
                <div className="flex items-center justify-between">
                  <strong className="text-xs font-bold text-slate-800">
                    Undang Anggota Baru
                  </strong>
                  <button
                    type="button"
                    onClick={() => setInviteOpen(false)}
                    className="text-slate-400 hover:text-slate-600 text-xs"
                  >
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="invite-email"
                      className="block text-[11px] font-bold text-slate-600 mb-1"
                    >
                      Email anggota
                    </label>
                    <input
                      id="invite-email"
                      name="email"
                      type="email"
                      required
                      placeholder="nama@email.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="invite-role"
                      className="block text-[11px] font-bold text-slate-600 mb-1"
                    >
                      Peran awal
                    </label>
                    <select
                      name="roleCode"
                      id="invite-role"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                    >
                      <option value="STAFF">Staf</option>
                      <option value="MANAGER">Manajer</option>
                      <option value="OWNER">Pemilik</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-[#00897b] text-white text-xs font-bold"
                >
                  {busy ? 'Mengundang…' : 'Kirim Undangan'}
                </button>
                {token && (
                  <div
                    className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900"
                    role="status"
                  >
                    <label
                      htmlFor="invitation-code"
                      className="block font-bold mb-1"
                    >
                      Kode undangan (berlaku 24 jam):
                    </label>
                    <input
                      id="invitation-code"
                      readOnly
                      value={token}
                      className="w-full p-2 bg-white rounded border border-emerald-300 font-mono text-xs"
                    />
                  </div>
                )}
              </form>
            )}

            {/* Members Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Nama</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Peran</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 text-center text-xs text-slate-400"
                      >
                        Tidak ada anggota yang cocok dengan pencarian &ldquo;
                        {memberSearch}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                  filteredMembers.map((m) => {
                    const isDeveloper = m.roleCode === 'DEVELOPER';
                    const isOwner = m.roleCode === 'OWNER';
                    const isManager = m.roleCode === 'MANAGER';
                    return (
                      <tr
                        key={m.id}
                        className="hover:bg-slate-50/60 transition"
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#00897b] to-[#26a69a] text-white flex items-center justify-center font-bold text-xs shrink-0">
                              {m.user.displayName[0]?.toUpperCase() ?? 'U'}
                            </div>
                            <strong className="font-bold text-slate-900">
                              {m.user.displayName}
                            </strong>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-500">
                          {m.user.email}
                        </td>
                        <td className="py-3 px-3">
                          {isDeveloper ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Developer
                            </span>
                          ) : (
                            <select
                              aria-label={'Peran ' + m.user.displayName}
                              value={m.roleCode}
                              disabled={busy}
                              onChange={(e) => void mutate(m.id, e.target.value)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                                isOwner
                                  ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                  : isManager
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              <option value="OWNER">Pemilik</option>
                              <option value="MANAGER">Manajer</option>
                              <option value="STAFF">Staf</option>
                            </select>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            <span>Aktif</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {isDeveloper ? (
                            <span className="text-[11px] font-semibold text-slate-400">
                              Terlindungi
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void mutate(m.id)}
                              className="text-slate-400 hover:text-rose-600 p-1 text-xs cursor-pointer"
                            >
                              Nonaktifkan
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  }))}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* Card 2: Matriks Hak Akses Peran */}
          {(activeTab === 'anggota' || activeTab === 'peran') && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-[#00897b] flex items-center justify-center font-bold">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Matriks Hak Akses Peran
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Perbandingan hak akses menu untuk tiap peran di {org.name}.
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-4">Kemampuan / Menu</th>
                    <th className="py-2.5 px-4 text-center">Developer</th>
                    <th className="py-2.5 px-4 text-center">Pemilik</th>
                    <th className="py-2.5 px-4 text-center">Manajer</th>
                    <th className="py-2.5 px-4 text-center">Staf</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr className="hover:bg-slate-50/50 bg-emerald-50/30">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Melihat rekomendasi restock (SPK TOPSIS)
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Melihat daftar prioritas belanja ulang berdasarkan 7 kriteria
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/50 bg-emerald-50/30">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Mengatur bobot kriteria TOPSIS
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Mengubah persentase bobot penilaian (khusus Developer)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/50 bg-emerald-50/30">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Mengimpor data penjualan lama
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Mengunggah berkas CSV/Excel penjualan historis toko
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Melihat riwayat penjualan
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Membuka daftar nota dan detail transaksi kasir
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Mencatat transaksi kasir baru
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Melayani penjualan dan memotong stok otomatis
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Menyesuaikan jumlah stok
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Menambah atau mengoreksi stok barang di gudang
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Mengelola daftar produk &amp; kategori
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Menambah, mengubah harga, atau menonaktifkan barang
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Mengelola data supplier
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Menyimpan kontak pemasok dan lama pengiriman
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <strong className="text-slate-900 block">
                        Mengelola anggota &amp; peran tim
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Mengundang karyawan baru dan mengatur jabatan akses
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-600 font-bold">
                      ✓
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                    <td className="py-3 px-4 text-center text-rose-500 font-bold">
                      ✕
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          )}

          {activeTab === 'organisasi' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Detail Profil Toko
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Identitas dan pengaturan dasar {org.name}.
                  </p>
                </div>
                {org.permissions.includes('organization.update') && (
                  <Link
                    to={`/app/${org.slug}/settings/organization`}
                    className="px-3.5 py-2 rounded-xl bg-[#00897b] hover:bg-[#00796b] text-white text-xs font-bold transition"
                  >
                    Ubah Profil Toko
                  </Link>
                )}
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <dt className="text-slate-400 font-semibold">Nama Toko</dt>
                  <dd className="text-slate-900 font-bold mt-1">{org.name}</dd>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <dt className="text-slate-400 font-semibold">Alamat Tautan</dt>
                  <dd className="text-slate-900 font-mono font-bold mt-1">{org.slug}</dd>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <dt className="text-slate-400 font-semibold">Zona Waktu</dt>
                  <dd className="text-slate-900 font-bold mt-1">{org.timezone}</dd>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <dt className="text-slate-400 font-semibold">Mata Uang &amp; Lokasi</dt>
                  <dd className="text-slate-900 font-bold mt-1">
                    {org.currencyCode} · {totalStores} lokasi toko
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {activeTab === 'audit' && canReadAudit && (
            <AuditLogTab
              orgName={org.name}
              isPending={auditLogs.isPending}
              events={auditLogs.data ?? []}
            />
          )}
        </div>

        {/* Right Column (col-span-4): Profil Organisasi, Ringkasan Anggota, Aktivitas Terbaru */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card 1: Profil Organisasi matching Anggota, Peran & Pengaturan Organisasi.png */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#00897b] flex items-center justify-center font-bold">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
                    <line x1="9" y1="22" x2="9" y2="22.01" />
                    <line x1="15" y1="22" x2="15" y2="22.01" />
                  </svg>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Profil Toko
                </h3>
              </div>
              <Link
                to={`/app/${org.slug}/settings/organization`}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Ubah
              </Link>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#00897b] flex items-center justify-center text-xl font-bold shrink-0">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
                  <line x1="9" y1="22" x2="9" y2="22.01" />
                  <line x1="15" y1="22" x2="15" y2="22.01" />
                </svg>
              </div>
              <div>
                <strong className="text-sm font-black text-slate-900 block">
                  {org.name}
                </strong>
                <span className="text-xs text-slate-500 block font-mono">
                  /app/{org.slug}
                </span>
                <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                  Toko Aktif
                </span>
              </div>
            </div>

            <div className="space-y-3 pt-2 text-xs divide-y divide-slate-100 text-slate-700">
              <div className="flex items-center justify-between pt-2">
                <span className="text-slate-400">Lokasi Terdaftar</span>
                <strong className="text-slate-800">{totalStores} lokasi</strong>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-slate-400">Zona Waktu</span>
                <strong className="text-slate-800">{org.timezone}</strong>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-slate-500">Status Sistem</span>
                <strong className="text-emerald-700 font-bold">
                  Aktif &amp; Aman
                </strong>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-slate-400">Mata Uang</span>
                <strong className="text-slate-800">{org.currencyCode}</strong>
              </div>
            </div>
          </div>

          {/* Card 2: Ringkasan Anggota (Data-driven) */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Ringkasan Anggota
            </h3>

            <div className="flex items-center justify-center gap-6 py-2">
              <div className="w-24 h-24 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center shrink-0">
                <span className="text-2xl font-black text-slate-900">
                  {totalMembers}
                </span>
                <span className="text-[10px] text-slate-400 font-semibold">
                  Anggota
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-slate-600">
                    Developer ({developerCount})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                  <span className="text-slate-600">Pemilik ({ownerCount})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  <span className="text-slate-600">
                    Manajer ({managerCount})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                  <span className="text-slate-600">Staf ({staffCount})</span>
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Aktivitas Anggota */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-3">
            <div className="border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">
                Aktivitas Anggota
              </h3>
            </div>

            <div className="space-y-3 text-xs">
              {recentActivities.length > 0 ? (
                recentActivities.map((act) => (
                  <div key={act.time} className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center font-bold text-[11px] text-slate-700 shrink-0">
                      {act.avatar}
                    </div>
                    <div className="flex-1">
                      <span className="font-bold text-slate-900">
                        {act.name}
                      </span>{' '}
                      <span className="text-slate-500">{act.action}</span>
                      <span className="text-[10px] text-slate-400 block mt-0.5 font-mono">
                        {act.time}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">
                  Belum ada data anggota.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
