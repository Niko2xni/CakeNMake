import React, { useEffect, useState } from 'react';
import { Palette, Search, X } from 'lucide-react';
import { bakeryApi } from '@/services/api';
import { getChatSocket } from '@/lib/chat-socket';
import { safeExternalUrl } from '@/lib/safe-url';
import CustomScrollbar from '@/components/shared/CustomScrollbar';
import { AdminRowsSkeleton } from '@/components/shared/PageLoadingSkeleton';
import SidePatternsGalleryModal from '@/components/bakery/SidePatternsGalleryModal';

const STATUS_CONFIG = {
  ready: { label: 'Ready', className: 'text-pink-600' },
  in_production: { label: 'In Production', className: 'text-purple-600 font-medium' },
  completed: { label: 'Completed', className: 'text-emerald-600 font-medium' },
  complete: { label: 'Completed', className: 'text-emerald-600 font-medium' },
  uploading: { label: 'Uploading', className: 'text-amber-600' },
  failed: { label: 'Failed', className: 'text-red-600' },
};

const ACCESSIBLE_STATUSES = ['ready', 'in_production', 'completed', 'complete'];

export default function BakeryBlueprints() {
  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState('');
  const [displayLimit, setDisplayLimit] = useState(30);

  useEffect(() => {
    setDisplayLimit(30);
  }, [search]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(null);
  const [preview, setPreview] = useState(null);
  const [sideGalleryOpen, setSideGalleryOpen] = useState(false);
  useEffect(() => {
    let active = true;
    let socket;
    async function load() {
      try {
        const result = await bakeryApi.getBlueprints();
        if (active) { setRecords(result); setError(''); }
      } catch (err) { if (active) setError(err.message); }
      finally { if (active) setLoading(false); }
    }
    void load();
    Promise.resolve()
      .then(() => getChatSocket?.())
      .then((s) => {
        if (active && s) {
          socket = s;
          socket.on('blueprint:created', load);
          socket.on('blueprint:updated', load);
        }
      })
      .catch(() => {});
    const timer = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(timer);
      socket?.off('blueprint:created', load);
      socket?.off('blueprint:updated', load);
    };
  }, [refresh]);
  async function access(record, download) {
    setBusy(record.id);
    setError('');
    try {
      const result = await bakeryApi.getBlueprintAccess(record.id, download);
      const url = safeExternalUrl(result.url);
      if (!url) throw new Error('Invalid PDF access link.');
      if (download) {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${record.id}.pdf`;
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } else setPreview({ url, title: record.designName });
    } catch (err) { setError(err.message); }
    finally { setBusy(null); }
  }

  const filteredRecords = records.filter((record) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    const customer = (record.customerName || '').toLowerCase();
    const design = (record.designName || '').toLowerCase();
    const status = (record.status || '').toLowerCase();
    const statusLabel = (STATUS_CONFIG[record.status]?.label || '').toLowerCase();
    const id = (record.id || '').toLowerCase();
    const dateStr = record.deliveryDate ? new Date(record.deliveryDate).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).toLowerCase() : '';
    return customer.includes(q) || design.includes(q) || status.includes(q) || statusLabel.includes(q) || id.includes(q) || dateStr.includes(q);
  });

  return (
    <div className="w-full bg-white flex flex-col pb-36 sm:pb-44">
      <header className="border-b border-gray-100 pb-6 mb-2 flex flex-wrap gap-5 justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Blueprints</h1>
          <p className="text-sm text-gray-500">Production PDFs submitted after simulated payment confirmation</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-80 md:w-96">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search blueprints"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, cake, or status..."
              className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50/50 pl-10 pr-10 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-pink-400 focus:bg-white transition-all"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear blueprint search"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSideGalleryOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Palette className="w-4 h-4" />
            Preview 2D Patterns
          </button>
          <button onClick={() => setRefresh((n) => n + 1)} className="text-sm font-semibold text-pink-600 hover:text-pink-700 px-3 py-2 rounded-lg hover:bg-pink-50 transition-colors">Refresh</button>
        </div>
      </header>
      <div className="py-4 space-y-2 w-full">
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {loading && <div role="status" aria-label="Loading blueprints"><AdminRowsSkeleton count={6} /></div>}
        {!loading && !error && !records.length && <p className="text-sm text-gray-500 py-8 text-center">No blueprints submitted yet.</p>}
        {!loading && !error && records.length > 0 && !filteredRecords.length && (
          <div className="py-12 text-center">
            <p className="text-sm font-semibold text-gray-700">No blueprints matching "{search}".</p>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="mt-3 inline-flex items-center gap-1.5 text-xs text-pink-600 font-semibold hover:underline"
            >
              Clear search
            </button>
          </div>
        )}
        {filteredRecords.slice(0, displayLimit).map((record) => {
          const statusInfo = STATUS_CONFIG[record.status] || { label: record.status, className: 'text-pink-600' };
          const canAccess = ACCESSIBLE_STATUSES.includes(record.status);
          return (
            <div key={record.id} className="flex flex-wrap items-center gap-5 border-b border-gray-100 hover:bg-gray-50/60 py-4 px-3 bg-white transition-colors">
              <div className="flex-1 min-w-0">
                <div className="flex gap-2 items-center">
                  <p className="text-base font-bold text-gray-900">{record.customerName}</p>
                  <span className={`text-xs ${statusInfo.className}`}>{statusInfo.label}</span>
                </div>
                <p className="text-sm text-gray-600 truncate">{record.designName}</p>
                <p className="text-xs text-gray-500 mt-1">Delivery {new Date(record.deliveryDate).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} · {record.totalMinor == null ? 'Estimate unavailable' : new Intl.NumberFormat('en-PH', { style: 'currency', currency: record.currency }).format(record.totalMinor / 100)}</p>
                {record.status === 'failed' && <p className="text-xs text-red-600">{record.failureReason || 'PDF upload failed.'}</p>}
              </div>
              {canAccess && (
                <div className="flex gap-2">
                  <button disabled={busy === record.id} onClick={() => access(record, false)} className="text-sm font-semibold px-4 py-2 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50">View</button>
                  <button disabled={busy === record.id} onClick={() => access(record, true)} className="text-sm font-semibold px-4 py-2 rounded-xl bg-pink-500 hover:bg-pink-600 text-white shadow-xs transition-colors disabled:opacity-50">Download</button>
                </div>
              )}
            </div>
          );
        })}
        {filteredRecords.length > displayLimit && (
          <div className="pt-4 pb-8 text-center">
            <button
              type="button"
              onClick={() => setDisplayLimit((prev) => prev + 30)}
              className="w-full py-3 px-5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-semibold transition-colors shadow-2xs"
            >
              Show more
            </button>
          </div>
        )}
      </div>
      {preview && <div role="dialog" aria-modal="true" aria-label="Blueprint PDF preview" className="fixed inset-0 z-50 bg-black/50 p-6 flex flex-col">
        <div className="bg-white px-4 py-3 flex justify-between rounded-t-xl"><p>{preview.title}</p><button onClick={() => setPreview(null)}>Close preview</button></div>
        <iframe title="Blueprint PDF" src={preview.url} className="flex-1 w-full bg-white rounded-b-xl" />
      </div>}
      <SidePatternsGalleryModal isOpen={sideGalleryOpen} onClose={() => setSideGalleryOpen(false)} />
    </div>
  );
}
