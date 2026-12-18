import React, { useRef, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';

/**
 * A product photo with "Add photo" (when there's none) or "Change". Uploads one JPG/PNG/WebP to `uploadPath`,
 * which answers { imageUrl }. Used on supplier bill lines and stock items.
 */
export default function PhotoPicker({ imageUrl, uploadPath, onUploaded, alt = '', size = 'w-14 h-14', disabled }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setError('Up to 8 MB'); return; }
    setBusy(true); setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`${API_BASE_URL}${uploadPath}`, { method: 'POST', headers: { Authorization: `Bearer ${getAuthToken()}` }, body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error([].concat(body.message || 'Upload failed').join(' '));
      onUploaded?.(body.imageUrl);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} aria-label="Choose a photo" />
      {imageUrl ? (
        <>
          <a href={imageUrl} target="_blank" rel="noopener noreferrer" title="Open the photo">
            <img src={imageUrl} alt={alt} loading="lazy" className={`${size} object-contain rounded-lg bg-white`} />
          </a>
          {!disabled && (
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className="text-xs text-white/60 hover:text-white underline">
              {busy ? 'Uploading…' : 'Change'}
            </button>
          )}
        </>
      ) : disabled ? (
        <div className={`${size} rounded-lg bg-white/5`} aria-hidden="true" />
      ) : (
        <button
          type="button" disabled={busy} onClick={() => input.current?.click()}
          className={`${size} rounded-lg border border-dashed border-white/30 text-[11px] leading-tight text-white/70 hover:bg-white/10 hover:text-white`}
        >
          {busy ? 'Uploading…' : '+ Add photo'}
        </button>
      )}
      {error && <span className="text-[11px] text-rose-300 max-w-[7rem] text-center">{error}</span>}
    </div>
  );
}
