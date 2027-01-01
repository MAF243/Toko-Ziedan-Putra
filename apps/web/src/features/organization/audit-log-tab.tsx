export interface AuditEvent {
  id: string;
  action: string;
  actorUserId: string | null;
  entityId: string | null;
  createdAt: string;
}

interface AuditLogTabProps {
  orgName: string;
  isPending: boolean;
  events: AuditEvent[];
}

export function AuditLogTab({ orgName, isPending, events }: AuditLogTabProps) {
  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs space-y-4">
      <div>
        <h3 className="text-base font-bold text-slate-900">
          Log Audit Aktivitas Sistem
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Menampilkan 100 catatan aktivitas keamanan dan operasional terbaru
          pada {orgName} secara permanen.
        </p>
      </div>

      {isPending ? (
        <p role="status" className="text-xs text-slate-500 py-4">
          Memuat catatan audit...
        </p>
      ) : events.length === 0 ? (
        <p className="text-xs text-slate-400 py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
          Belum ada catatan aktivitas untuk toko ini.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">Aktivitas</th>
                <th className="py-2.5 px-3">Referensi Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 tabular-nums">
                    {new Date(ev.createdAt).toLocaleString('id-ID')}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                    {ev.action}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                    {ev.entityId ? ev.entityId.slice(0, 12) + '...' : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
