import type { ChangeEvent } from 'react';

export async function compressProductImage(file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Format foto harus JPG, PNG, atau WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran file foto maksimal 5 MB.');
  }
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 480;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (width <= 0 || height <= 0) {
        reject(new Error('File gambar tidak valid.'));
        return;
      }
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      let out = canvas.toDataURL('image/webp', 0.82);
      if (!out.startsWith('data:image/webp')) {
        out = canvas.toDataURL('image/jpeg', 0.82);
      }
      if (out.length > 260000) {
        out = canvas.toDataURL('image/jpeg', 0.65);
      }
      if (out.length > 260000) {
        reject(
          new Error(
            'Ukuran foto terlalu besar setelah dikompresi. Gunakan foto lain yang lebih ringan.',
          ),
        );
        return;
      }
      resolve(out);
    };
    img.onerror = () =>
      reject(new Error('File tidak dapat dibaca sebagai gambar.'));
    img.src = rawDataUrl;
  });
}

interface ProductPhotoUploaderProps {
  currentPhotoUrl: string | null;
  busy: boolean;
  error: string;
  onSelectFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onClearPhoto: () => void;
}

export function ProductPhotoUploader({
  currentPhotoUrl,
  busy,
  error,
  onSelectFile,
  onClearPhoto,
}: ProductPhotoUploaderProps) {
  return (
    <div className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 space-y-2.5">
      <div className="flex items-center justify-between">
        <label
          htmlFor="product-photo-input"
          className="block text-xs font-bold text-slate-700"
        >
          Foto Produk
        </label>
        <span className="text-[10px] font-semibold text-slate-400">
          JPG / PNG / WebP · Opsional
        </span>
      </div>
      <div className="flex items-center gap-3.5">
        {currentPhotoUrl ? (
          <img
            src={currentPhotoUrl}
            alt="Pratinjau foto produk"
            className="w-16 h-16 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-xl border border-dashed border-slate-300 bg-white text-slate-400 flex flex-col items-center justify-center shrink-0">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            <span className="text-[9px] font-semibold mt-0.5">Kosong</span>
          </div>
        )}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="product-photo-input"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#00897b] text-xs font-bold text-slate-700 hover:text-[#00897b] transition cursor-pointer shadow-2xs"
            >
              <span>
                {busy
                  ? 'Memproses...'
                  : currentPhotoUrl
                    ? 'Ganti Foto'
                    : 'Unggah Foto'}
              </span>
            </label>
            {currentPhotoUrl && (
              <button
                type="button"
                onClick={onClearPhoto}
                className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition cursor-pointer"
              >
                Hapus
              </button>
            )}
          </div>
          <input
            id="product-photo-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Foto Produk"
            disabled={busy}
            onChange={onSelectFile}
            className="sr-only"
          />
          <p className="text-[11px] text-slate-500 leading-snug">
            Otomatis diperkecil agar cepat dimuat di katalog &amp; Kasir POS.
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-[11px] font-semibold text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
