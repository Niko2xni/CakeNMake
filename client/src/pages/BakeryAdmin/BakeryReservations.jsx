import React, { useEffect, useState } from 'react';
import { Search, ChevronRight, X, Calendar, Banknote, FileText, MessageCircle, User, Store, Truck, Clock, ShieldCheck, MapPin, Phone, Info, AlertTriangle, CheckCircle2, Download } from 'lucide-react';
import CustomScrollbar from '@/components/shared/CustomScrollbar';
import { AdminRowsSkeleton } from '@/components/shared/PageLoadingSkeleton';
import { safeExternalUrl } from '@/lib/safe-url';
import { downloadInvoiceReceiptPdf, downloadBlackWhiteReceiptPdf } from '@/lib/invoiceReceiptPdf';
import { useNavigate } from 'react-router-dom';
import { chatApi } from '@/services/chat-api';
import { bakeryApi } from '@/services/api';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';




const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'in_production', label: 'In Production' },
  { key: 'completed', label: 'Completed' },
];

const ORDER_STAGES = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'in_production', label: 'In Production' },
  { key: 'completed', label: 'Completed' },
];

const STATUS_META = {
  pending_payment: { label: 'Awaiting Payment', color: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
  confirmed: { label: 'Confirmed', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  in_production: { label: 'In Production', color: 'bg-pink-50 text-pink-700 border-pink-200' },
  completed: { label: 'Completed', color: 'bg-green-50 text-green-700 border-green-200' },
};

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString()}`;
}

export default function BakeryReservations({ reservations, loading, selected, setSelected, onStatusChange, updatingStatus, statusError }) {
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [displayLimit, setDisplayLimit] = useState(30);

  useEffect(() => {
    setDisplayLimit(30);
  }, [search, activeTab]);
  const navigate = useNavigate();
  const [openingChat, setOpeningChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const [blueprintError, setBlueprintError] = useState('');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [completeConfirmOpen, setCompleteConfirmOpen] = useState(false);
  const [completeInputText, setCompleteInputText] = useState('');
  const [revertConfirmOpen, setRevertConfirmOpen] = useState(false);
  const [revertTargetStatus, setRevertTargetStatus] = useState('in_production');
  const [revertInputText, setRevertInputText] = useState('');
  useEffect(() => {
    setChatError('');
    setBlueprintError('');
    setPreviewUrl(null);
    setCompleteConfirmOpen(false);
    setCompleteInputText('');
    setRevertConfirmOpen(false);
    setRevertInputText('');
  }, [selected?._id]);
  useEffect(() => {
    if (!selected || previewUrl) return undefined;
    const close = event => { if (event.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [selected, previewUrl, setSelected]);
  async function openBlueprint() {
    setBlueprintError('');
    try {
      const { url } = await bakeryApi.getBlueprintAccess(selected.blueprint);
      if (!safeExternalUrl(url)) throw new Error('Invalid blueprint link.');
      setPreviewUrl(url);
    } catch (error) { setBlueprintError(error.message || 'Could not access blueprint.'); }
  }
  async function openChat() {
    setOpeningChat(true); setChatError('');
    try {
      const { conversation } = await chatApi.openReservationChat(selected._id);
      navigate(`/bakery/chats?tab=messages&conversation=${encodeURIComponent(conversation.id)}`);
    } catch (error) { setChatError(error.message || 'Could not open customer chat.'); }
    finally { setOpeningChat(false); }
  }

  const filtered = reservations.filter((r) => {
    if (activeTab !== 'all' && r.status !== activeTab) return false;
    if (!search.trim()) return true;
    const raw = search.trim().toLowerCase();
    const clean = raw.replace(/^#/, '').trim();

    const ids = [
      r._id,
      r.design?._id || r.design,
      r.blueprint?._id || r.blueprint,
    ].filter(Boolean).map((v) => String(v).toLowerCase());

    const idMatch = ids.some((idVal) => {
      if (idVal.includes(raw)) return true;
      if (clean) {
        if (idVal.includes(clean)) return true;
        if (idVal.slice(-6).includes(clean)) return true;
        if (idVal.slice(-8).includes(clean)) return true;
      }
      return false;
    });

    const infoMatch = [
      r.user?.displayName,
      r.user?.name,
      r.user?.email,
      r.designName,
      r.fulfillment?.type,
      r.fulfillment?.deliveryAddress,
      r.fulfillment?.timeSlot,
    ].filter(Boolean).join(' ').toLowerCase();

    return idMatch || infoMatch.includes(raw) || (clean && infoMatch.includes(clean));
  });

  return (
    <div className="cn-bakery-reservations flex h-full min-h-0">
      <Dialog open={Boolean(previewUrl)} onOpenChange={(open) => { if (!open) setPreviewUrl(null); }}><DialogContent className="flex h-[85dvh] max-w-5xl flex-col"><DialogHeader><DialogTitle>Blueprint PDF preview</DialogTitle></DialogHeader>{previewUrl && <iframe title="Order blueprint PDF" src={previewUrl} className="min-h-0 w-full flex-1 rounded-lg border" />}</DialogContent></Dialog>
      {/* Main list */}
      <div className="flex-1 min-w-0 bg-white flex flex-col overflow-hidden h-full min-h-0">

        <div className="flex-shrink-0 px-4 pt-3">
          <div className="relative mb-3">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search reservations by customer name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, cake, email or order ID"
              className="w-full pl-9 py-2 rounded-full bg-pink-50/70 border border-pink-100 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
            />
            {search && <button type="button" aria-label="Clear reservation search" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-gray-500"><X className="h-4 w-4" /></button>}
          </div>

          <div className="flex gap-1 overflow-x-auto pb-px">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key}
                aria-pressed={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex-shrink-0 text-sm px-3.5 py-2.5 font-bold border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'border-pink-500 text-pink-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.label}
                <span aria-hidden="true" className="ml-1.5 text-xs opacity-70">{reservations.filter(r => tab.key === 'all' || r.status === tab.key).length}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="px-4 py-2 text-xs font-semibold text-gray-500" role="status">{loading ? 'Loading orders…' : `${filtered.length} of ${reservations.length} reservations`}</div>
        <CustomScrollbar className="flex-1" contentClassName="p-3 pb-36 sm:pb-44">
          {loading ? (
            <div role="status" aria-label="Loading reservations" className="p-1">
              <AdminRowsSkeleton count={6} avatar />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 px-4"><Calendar className="mx-auto mb-3 h-8 w-8 text-pink-300" /><p className="text-sm font-semibold text-gray-700">No reservations found.</p><p className="mt-1 text-xs text-gray-500">{search || activeTab !== 'all' ? 'Try another search or clear your filters.' : 'Customer reservations will appear here.'}</p>{(search || activeTab !== 'all') && <button type="button" onClick={() => { setSearch(''); setActiveTab('all'); }} className="mt-3 rounded-lg border px-3 py-2 text-sm text-pink-600">Clear filters</button>}</div>
          ) : (
            <div className="space-y-2">
              {filtered.slice(0, displayLimit).map((r) => {
                const meta = STATUS_META[r.status] || STATUS_META.pending_payment;
                return (
                  <button
                    key={r._id}
                    aria-pressed={selected?._id === r._id}
                    onClick={() => setSelected(r)}
                    className={`w-full flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                      selected?._id === r._id
                        ? 'border-pink-300 bg-pink-50/60'
                        : 'border-pink-100 hover:bg-pink-50/40'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0">
                      <User className="w-5 h-5 text-gray-500" />
                    </div>

                    <div className="flex-1 min-w-[120px]">
                      <p className="text-sm sm:text-base font-bold text-gray-900 truncate">
                        {r.user?.displayName || r.user?.name || 'Unknown customer'}
                      </p>
                      <p className="mt-1 truncate text-xs sm:text-sm text-gray-700 font-medium">{r.designName || 'Custom cake'} · #{String(r._id).slice(-8).toUpperCase()}</p>
                      <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs text-gray-600 font-medium">
                        {r.fulfillment?.type && (
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-xs font-bold px-2 py-0.5 ${
                            r.fulfillment.type === 'delivery'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}>
                            {r.fulfillment.type === 'delivery' ? '🛵 Courier Delivery' : '🏪 Store Pickup'}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-medium text-gray-700">
                          <Calendar className="w-3 h-3 text-pink-500" />
                          Reservation: {formatDate(r.pickupDate)}
                        </span>
                        <span className="text-gray-300">·</span>
                        <span className="font-semibold text-gray-800">{formatPeso(r.totalPrice)} total</span>
                        <span className="text-gray-300">·</span>
                        {(() => {
                          const downAmount = Number(r.downPayment?.amount || Math.round(Number(r.totalPrice || 0) * 0.5));
                          const rawBal = Math.max(0, Number(r.totalPrice || 0) - downAmount);
                          const isBalPaid = Boolean(r.finalPayment?.isPaid) || r.status === 'completed' || rawBal === 0;

                          if (isBalPaid) {
                            return (
                              <span className="text-green-600 font-medium">
                                Paid in full
                              </span>
                            );
                          }

                          return (
                            <span className="text-gray-600">
                              <span className="text-green-600 font-medium">Downpayment paid</span>
                              {' · '}
                              <span>Balance: <strong>{formatPeso(rawBal)}</strong></span>
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border flex-shrink-0 ${meta.color}`}>
                      {meta.label}
                    </span>

                    <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
                  </button>
                );
              })}
              {filtered.length > displayLimit && (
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
          )}
        </CustomScrollbar>
      </div>

      {/* Detail panel - streamlined modern layout */}
      <div className={`cn-reservation-detail flex-shrink-0 h-full sticky top-0 self-start overflow-hidden ${selected ? 'is-open w-[24rem] lg:w-[28rem] ml-4' : 'w-0 ml-0'}`}>
        {selected && (
          <div className="w-full h-full flex flex-col bg-white rounded-2xl border border-pink-100 shadow-xl overflow-hidden">
            <div className="flex-shrink-0 flex items-center justify-between px-4 py-3 border-b border-pink-100 bg-pink-50/20">
              <h2 className="font-bold text-gray-900 text-sm sm:text-base">Reservation Details</h2>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${STATUS_META[selected.status]?.color || STATUS_META.pending_payment.color}`}>
                  {STATUS_META[selected.status]?.label || selected.status}
                </span>
                <button
                  onClick={() => setSelected(null)}
                  aria-label="Close"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-pink-100/50 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <CustomScrollbar className="flex-1" contentClassName="p-3 space-y-2.5">
              {/* Customer & Cake Header */}
              <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-gray-50/80 border border-gray-100">
                <div className="w-9 h-9 rounded-full bg-pink-500 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                  {(selected.user?.displayName || selected.user?.name || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-gray-900 text-xs sm:text-sm truncate">
                    {selected.user?.displayName || selected.user?.name || 'Unknown customer'}
                  </p>
                  <p className="text-xs text-gray-500 truncate">{selected.user?.email}</p>
                  <p className="text-xs font-semibold text-pink-700 truncate mt-0.5">
                    {selected.designName || 'Custom cake'} <span className="text-gray-400 font-normal">· #{String(selected._id).slice(-8).toUpperCase()}</span>
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={openChat}
                  disabled={openingChat}
                  aria-label="Open chat with customer"
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-pink-200 bg-pink-50/70 hover:bg-pink-100 px-2.5 py-2 text-xs font-semibold text-pink-700 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                  <span className="truncate">Chat with customer</span>
                </button>

                {selected.blueprint ? (
                  <button
                    type="button"
                    onClick={openBlueprint}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 px-2.5 py-2 text-xs font-semibold text-gray-700 transition-colors shadow-2xs"
                  >
                    <FileText className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                    <span className="truncate">View blueprint PDF</span>
                  </button>
                ) : safeExternalUrl(selected.blueprintUrl) ? (
                  <a
                    href={safeExternalUrl(selected.blueprintUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 px-2 py-2 text-xs font-semibold text-gray-700 transition-colors shadow-2xs"
                  >
                    <FileText className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                    <span className="truncate">View blueprint PDF</span>
                  </a>
                ) : (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-gray-100 bg-gray-50 px-2 py-2 text-xs font-medium text-gray-400 cursor-not-allowed">
                    <FileText className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <span className="truncate">Blueprint not ready yet</span>
                  </div>
                )}

                <div className="col-span-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => downloadInvoiceReceiptPdf(selected, { role: 'bakery' })}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-pink-200 bg-pink-50/60 hover:bg-pink-100 text-pink-800 px-2.5 py-2 text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
                    title="Download Official Invoice (PDF)"
                  >
                    <Download className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                    <span className="truncate">Invoice (PDF)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBlackWhiteReceiptPdf(selected, { role: 'bakery' })}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-gray-50 hover:bg-gray-100 text-gray-800 px-2.5 py-2 text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
                    title="Download Official Black & White POS Register Receipt (PDF)"
                  >
                    <FileText className="w-3.5 h-3.5 text-gray-700 shrink-0" />
                    <span className="truncate">B&W Receipt</span>
                  </button>
                </div>
              </div>
              {blueprintError && <p role="alert" className="text-xs text-red-700">{blueprintError}</p>}
              {chatError && <p role="alert" className="text-xs text-red-700">{chatError}</p>}

              {/* Reservation Schedule & Fulfillment Card */}
              <div className="rounded-xl border border-pink-100 bg-pink-50/30 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                    <span>Reservation Schedule</span>
                  </span>
                  {selected.fulfillment?.type && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-white border border-pink-200 text-pink-700">
                      {selected.fulfillment.type === 'delivery' ? 'Courier Delivery' : 'Store Pickup'}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-gray-700 pt-0.5">
                  <span className="text-gray-500">
                    {selected.fulfillment?.type === 'delivery' ? 'Delivery Date:' : 'Reservation Date:'}
                  </span>
                  <span className="font-bold text-gray-900">{formatDate(selected.pickupDate)}</span>
                </div>

                {selected.fulfillment?.type === 'delivery' && (
                  <div className="pt-1.5 border-t border-pink-100/80 text-xs text-gray-600 space-y-1">
                    <p className="font-semibold text-gray-800">Client-Booked Courier Delivery</p>
                    <p className="truncate">Destination: <strong className="text-gray-800">{selected.fulfillment.deliveryAddress || 'Address on file'}</strong></p>
                    {selected.fulfillment.deliveryLandmark && (
                      <p className="text-[11px] text-gray-500">Landmark: {selected.fulfillment.deliveryLandmark}</p>
                    )}
                    {selected.fulfillment.timeSlot && (
                      <p>Dispatch window: <strong className="text-gray-800">{selected.fulfillment.timeSlot}</strong></p>
                    )}
                    {selected.fulfillment.recipientPhone && (
                      <p>Rider contact: <strong className="text-gray-800">{selected.fulfillment.recipientPhone}</strong></p>
                    )}
                  </div>
                )}

                {selected.fulfillment?.type === 'pickup' && (
                  <div className="pt-1.5 border-t border-pink-100/80 text-xs text-gray-600 space-y-1">
                    <p className="font-semibold text-gray-800">Store Pickup</p>
                    <p className="text-[11px] text-gray-500">AH Tinaps Bakeshop, Mandaluyong City</p>
                    {selected.fulfillment.timeSlot && (
                      <p>Pickup slot: <strong className="text-gray-800">{selected.fulfillment.timeSlot}</strong></p>
                    )}
                  </div>
                )}

                {!selected.fulfillment?.type && (
                  <p className="text-[11px] text-gray-500 pt-0.5">
                    Pickup or delivery logistics are coordinated directly in customer chat.
                  </p>
                )}

                {selected.fulfillment?.notes && (
                  <p className="text-[11px] text-gray-600 italic border-t border-pink-100/80 pt-1">
                    "{selected.fulfillment.notes}"
                  </p>
                )}
              </div>

              {/* Financial & Payment Summary */}
              <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-2.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                    <span>Payment Summary</span>
                  </span>
                  <span className="font-bold text-gray-900 text-sm sm:text-base">Total: {formatPeso(selected.totalPrice)}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {/* 1. Downpayment */}
                  <div className="p-2 rounded-lg bg-white border border-gray-200/80 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] text-gray-500 block uppercase font-medium">1. Downpayment (50%)</span>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <span className="font-bold text-gray-900">
                          {formatPeso(selected.downPayment?.amount || Math.round(selected.totalPrice * 0.5))}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-green-100 text-green-700">
                          Paid
                        </span>
                      </div>
                    </div>
                    {(() => {
                      const downAmount = Number(selected.downPayment?.amount || Math.round(selected.totalPrice * 0.5));
                      const downRef = selected.downPayment?.paymentReference === 'simulated_checkout'
                        ? `DEMO-DP-${downAmount}-${String(selected._id).slice(-6).toUpperCase()}`
                        : selected.downPayment?.paymentReference;
                      return (
                        <p className="text-[10px] text-gray-500 mt-1 truncate" title={`${selected.downPayment?.method || 'gcash'}${downRef ? ` · Ref: ${downRef}` : ''}`}>
                          {selected.downPayment?.method || 'gcash'}{downRef ? ` · Ref: ${downRef}` : ''}
                        </p>
                      );
                    })()}
                  </div>

                  {/* 2. Remaining Balance */}
                  {(() => {
                    const downAmount = Number(selected.downPayment?.amount || Math.round(selected.totalPrice * 0.5));
                    const rawBal = Math.max(0, Number(selected.totalPrice || 0) - downAmount);
                    const isBalPaid = Boolean(selected.finalPayment?.isPaid) || selected.status === 'completed' || rawBal === 0;

                    return (
                      <div className="p-2 rounded-lg bg-white border border-gray-200/80 flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] text-gray-500 block uppercase font-medium">2. Remaining Balance</span>
                          <div className="flex items-baseline gap-1.5 mt-0.5">
                            <span className="font-bold text-gray-900">
                              {formatPeso(rawBal)}
                            </span>
                            <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                              isBalPaid ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                            }`}>
                              {isBalPaid ? 'Paid' : 'Unpaid'}
                            </span>
                          </div>
                        </div>
                        {isBalPaid ? (
                          <p className="text-[10px] text-gray-500 mt-1 truncate" title={selected.finalPayment?.paymentReference ? `${selected.finalPayment?.method || 'paid'} · Ref: ${selected.finalPayment.paymentReference}` : 'Paid in full'}>
                            {selected.finalPayment?.method || 'paid'}{selected.finalPayment?.paymentReference ? ` · Ref: ${selected.finalPayment.paymentReference}` : ' · Paid in full'}
                          </p>
                        ) : (
                          <span className="text-[10px] text-gray-500 mt-1 block">
                            48h ahead keeps schedule (later delays)
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Order Stage */}
              <div className="pt-2 border-t border-gray-100">
                {statusError && <p role="alert" className="mb-2 text-xs text-red-600">{statusError}</p>}
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-gray-700">Order Stage</p>
                  <span className="text-[10px] text-gray-400">Stages 1 & 2 are automatic</span>
                </div>
                {(() => {
                  const downAmount = Number(selected.downPayment?.amount || 0);
                  const remBal = Math.max(0, Number(selected.totalPrice || 0) - downAmount);
                  const isBalPaid = remBal === 0 || Boolean(selected.finalPayment?.isPaid) || selected.status === 'completed';
                  const isConfirmed = selected.status === 'confirmed' || selected.status === 'pending_payment';
                  const isInProduction = selected.status === 'in_production';
                  const isCompleted = selected.status === 'completed';

                  return (
                    <>
                      <div className="grid grid-cols-3 gap-1.5">
                        {/* 1. Confirmed - Automated stage */}
                        <div
                          className={`text-xs py-1.5 px-2 rounded-full border text-center truncate select-none transition-colors ${
                            isConfirmed
                              ? 'bg-blue-600 text-white border-blue-600 shadow-xs font-semibold'
                              : 'bg-white border-gray-200 text-gray-700 font-medium'
                          }`}
                          title="Stage 1: Confirmed automatically upon order placement and downpayment"
                        >
                          Confirmed
                        </div>

                        {/* 2. In Production - Automated upon client balance payment */}
                        <div
                          className={`text-xs py-1.5 px-2 rounded-full border text-center truncate select-none transition-colors ${
                            isInProduction
                              ? 'bg-purple-600 text-white border-purple-600 shadow-xs font-semibold'
                              : 'bg-white border-gray-200 text-gray-700 font-medium'
                          }`}
                          title={
                            isInProduction
                              ? 'Stage 2: In Production (Client balance is paid)'
                              : isCompleted
                              ? 'Stage 2: Completed production'
                              : 'Stage 2: Switches to In Production automatically when client pays balance'
                          }
                        >
                          In Production
                        </div>

                        {/* 3. Completed - ONLY manual bakery action */}
                        <button
                          type="button"
                          disabled={updatingStatus || !isInProduction || isCompleted}
                          title={
                            isCompleted
                              ? 'Order has been completed'
                              : !isInProduction
                              ? 'Client must pay the remaining balance to enter In Production before order can be completed'
                              : 'Click to mark this order as Completed'
                          }
                          onClick={() => {
                            setCompleteConfirmOpen(true);
                            setCompleteInputText('');
                          }}
                          className={`text-xs py-1.5 px-2 rounded-full border transition-colors text-center truncate ${
                            isCompleted
                              ? 'bg-green-600 text-white border-green-600 shadow-xs font-semibold cursor-default'
                              : isInProduction
                              ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50 hover:border-gray-300 cursor-pointer shadow-xs font-medium'
                              : 'bg-white border-gray-200 text-gray-700 cursor-not-allowed opacity-60 font-medium'
                          }`}
                        >
                          Completed
                        </button>
                      </div>

                      {/* Helper status text */}
                      {isConfirmed && (
                        <p className="mt-1.5 text-[10px] text-amber-700 leading-tight">
                          * Status automatically switches to <strong>In Production</strong> once the client pays the remaining balance.
                        </p>
                      )}
                      {isInProduction && (
                        <p className="mt-1.5 text-[10px] text-emerald-700 leading-tight font-medium">
                          * Remaining balance is paid! Cake is in production. Click <strong>Completed</strong> when baking and pickup/delivery are finished.
                        </p>
                      )}
                      {isCompleted && (
                        <div className="mt-2 pt-2 border-t border-gray-100 space-y-1.5">
                          <p className="text-[10px] text-gray-500 leading-tight">
                            ✓ This cake reservation is completed.
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-semibold text-gray-500">Admin fallback:</span>
                            <button
                              type="button"
                              disabled={updatingStatus}
                              onClick={() => {
                                setRevertTargetStatus('in_production');
                                setRevertInputText('');
                                setRevertConfirmOpen(true);
                              }}
                              className="px-2 py-0.5 rounded border border-purple-200 bg-white text-[10px] font-semibold text-purple-700 hover:bg-purple-50 transition-colors cursor-pointer"
                              title="Revert back to In-Production"
                            >
                              Revert to In-Production
                            </button>
                            <button
                              type="button"
                              disabled={updatingStatus}
                              onClick={() => {
                                setRevertTargetStatus('confirmed');
                                setRevertInputText('');
                                setRevertConfirmOpen(true);
                              }}
                              className="px-2 py-0.5 rounded border border-blue-200 bg-white text-[10px] font-semibold text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                              title="Revert back to Confirmed"
                            >
                              Revert to Confirmed
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </CustomScrollbar>
          </div>
        )}
      </div>

      {/* Complete Order Confirmation Modal */}
      <Dialog
        open={completeConfirmOpen}
        onOpenChange={(open) => {
          setCompleteConfirmOpen(open);
          if (!open) setCompleteInputText('');
        }}
      >
        <DialogContent className="max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-gray-100">
          <DialogHeader>
            <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center mb-2 mx-auto shadow-xs">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <DialogTitle className="text-center text-lg font-bold text-gray-900">
              Mark Order as Completed?
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 pt-1">
            <div className="p-3 bg-amber-50/90 border border-amber-200/90 rounded-xl text-xs text-amber-900 leading-relaxed">
              <p className="font-bold flex items-center gap-1.5 text-amber-800 mb-1">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Completion notice
              </p>
              This order will be marked completed. If this was done by mistake, bakery administrators can use the admin fallback to revert the status.
            </div>

            <div>
              <label htmlFor="confirm-complete-input" className="block text-xs font-semibold text-gray-700 mb-1">
                Please type <span className="font-bold text-emerald-700">"Complete"</span> to proceed:
              </label>
              <input
                id="confirm-complete-input"
                type="text"
                autoFocus
                placeholder="Complete"
                value={completeInputText}
                onChange={(e) => setCompleteInputText(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 font-medium"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCompleteConfirmOpen(false);
                  setCompleteInputText('');
                }}
                className="flex-1 py-2 px-3 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updatingStatus || completeInputText.trim().toLowerCase() !== 'complete'}
                onClick={async () => {
                  if (completeInputText.trim().toLowerCase() !== 'complete') return;
                  await onStatusChange(selected._id, 'completed');
                  setCompleteConfirmOpen(false);
                  setCompleteInputText('');
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white transition-colors shadow-xs cursor-pointer"
              >
                {updatingStatus ? 'Completing...' : 'Confirm Completed'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Admin Fallback Revert Confirmation Modal */}
      <Dialog
        open={revertConfirmOpen}
        onOpenChange={(open) => {
          setRevertConfirmOpen(open);
          if (!open) setRevertInputText('');
        }}
      >
        <DialogContent className="max-w-md bg-white rounded-2xl p-6 shadow-2xl border border-gray-100">
          <DialogHeader>
            <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center mb-2 mx-auto shadow-xs">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <DialogTitle className="text-center text-lg font-bold text-gray-900">
              Revert Order Status?
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 pt-1">
            <div className="p-3 bg-amber-50/90 border border-amber-200/90 rounded-xl text-xs text-amber-900 leading-relaxed">
              <p className="font-bold flex items-center gap-1.5 text-amber-800 mb-1">
                Admin status fallback
              </p>
              Reverting this completed order back to{' '}
              <strong className="capitalize">{revertTargetStatus === 'in_production' ? 'In-Production' : 'Confirmed'}</strong>.
              This fallback allows corrections in case the completion was made by mistake.
            </div>

            <div>
              <label htmlFor="confirm-revert-input" className="block text-xs font-semibold text-gray-700 mb-1">
                Please type <span className="font-bold text-amber-700">"Confirm"</span> to process:
              </label>
              <input
                id="confirm-revert-input"
                type="text"
                autoFocus
                placeholder="Confirm"
                value={revertInputText}
                onChange={(e) => setRevertInputText(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 font-medium"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRevertConfirmOpen(false);
                  setRevertInputText('');
                }}
                className="flex-1 py-2 px-3 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updatingStatus || revertInputText.trim().toLowerCase() !== 'confirm'}
                onClick={async () => {
                  if (revertInputText.trim().toLowerCase() !== 'confirm') return;
                  await onStatusChange(selected._id, revertTargetStatus);
                  setRevertConfirmOpen(false);
                  setRevertInputText('');
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white transition-colors shadow-xs cursor-pointer"
              >
                {updatingStatus ? 'Updating...' : 'Process Fallback'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
