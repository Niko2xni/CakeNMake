import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Banknote, TrendingUp, Clock, Palette } from 'lucide-react';
import { bakeryApi, transactionApi } from '@/services/api';
import { getChatSocket } from '@/lib/chat-socket';
import { Skeleton } from '@/components/ui/skeleton';
import BakeryReservations from './BakeryReservations';
import BakeryPaymentHistory from './BakeryPaymentHistory';
import SidePatternsGalleryModal from '@/components/bakery/SidePatternsGalleryModal';

function LoadError({ message, onRetry }) {
  return <div role="alert" className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm text-red-700">
    <span>{message}</span>
    <button type="button" onClick={onRetry} className="rounded-lg border border-red-200 px-3 py-1">Retry</button>
  </div>;
}

export default function BakeryOrders() {
  const [params, setParams] = useSearchParams();
  const activeTab = params.get('tab') === 'payments' ? 'payments' : 'reservations';
  const [reservations, setReservations] = useState([]);
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [reservationsLoading, setReservationsLoading] = useState(true);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [reservationsError, setReservationsError] = useState('');
  const [paymentsError, setPaymentsError] = useState('');
  const [selected, setSelected] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [sideGalleryOpen, setSideGalleryOpen] = useState(false);

  async function loadReservations({ silent = false } = {}) {
    if (!silent) setReservationsLoading(true);
    setReservationsError('');
    try {
      const data = await bakeryApi.getReservations('all');
      const rows = Array.isArray(data) ? data : [];
      setReservations(rows);
      setSelected((current) => current ? rows.find((row) => row._id === current._id) || current : null);
    } catch {
      if (!silent) setReservationsError('Could not load reservations. Please try again.');
    } finally {
      if (!silent) setReservationsLoading(false);
    }
  }

  async function loadPayments({ silent = false } = {}) {
    if (!silent) setPaymentsLoading(true);
    setPaymentsError('');
    try {
      const data = await transactionApi.getTransactions();
      setPayments(data.transactions || []);
      setSummary(data.summary || null);
    } catch {
      if (!silent) setPaymentsError('Could not load payment information. Please try again.');
    } finally {
      if (!silent) setPaymentsLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    let socket;

    void loadReservations();
    void loadPayments();

    const handleCreated = (newReservation) => {
      if (!active) return;
      if (newReservation?._id) {
        setReservations((prev) => {
          if (prev.some((row) => row._id === newReservation._id)) return prev;
          return [newReservation, ...prev];
        });
      }
      void loadReservations({ silent: true });
      void loadPayments({ silent: true });
    };

    const handleUpdated = (updated) => {
      if (!active) return;
      if (updated?._id) {
        const merge = (row) => ({ ...row, ...updated, user: row.user || updated.user, design: row.design || updated.design });
        setReservations((rows) => rows.map((row) => (row._id === updated._id ? merge(row) : row)));
        setPayments((rows) => rows.map((row) => (row._id === updated._id ? merge(row) : row)));
        setSelected((row) => (row?._id === updated._id ? merge(row) : row));
      }
      void loadReservations({ silent: true });
      void loadPayments({ silent: true });
    };

    Promise.resolve()
      .then(() => getChatSocket?.())
      .then((s) => {
        if (active && s) {
          socket = s;
          socket.on('reservation:created', handleCreated);
          socket.on('reservation:updated', handleUpdated);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      socket?.off('reservation:created', handleCreated);
      socket?.off('reservation:updated', handleUpdated);
    };
  }, []);

  function changeTab(tab) {
    const next = new URLSearchParams(params);
    if (tab === 'payments') next.set('tab', 'payments');
    else next.delete('tab');
    setParams(next);
  }

  async function updateStatus(id, status) {
    setUpdatingStatus(true);
    setStatusError('');
    try {
      const updated = await bakeryApi.updateReservationStatus(id, status);
      // PATCH returns raw references; retain populated customer/design details.
      const merge = (row) => ({ ...row, ...updated, user: row.user || updated.user, design: row.design || updated.design });
      setReservations((rows) => rows.map((row) => row._id === id ? merge(row) : row));
      setPayments((rows) => rows.map((row) => row._id === id ? merge(row) : row));
      setSelected((row) => row?._id === id ? merge(row) : row);
      await Promise.all([loadReservations({ silent: true }), loadPayments({ silent: true })]);
    } catch {
      setStatusError('Could not update the order status. Please try again.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function recordPayment(id, payment) {
    await bakeryApi.recordDownPayment(id, payment);
    await Promise.all([loadReservations({ silent: true }), loadPayments({ silent: true })]);
  }

  const [revenuePeriod, setRevenuePeriod] = useState('today');

  const periodStats = useMemo(() => {
    if (!summary && (!payments || payments.length === 0)) {
      return null;
    }

    if (revenuePeriod === 'all' || !payments || payments.length === 0) {
      const down = Number(summary?.totalDownPaymentsCollected || 0);
      const expected = Number(summary?.totalRevenueExpected || 0);
      return {
        downPayments: down,
        expected,
        balance: Math.max(0, expected - down),
        periodLabel: 'All Time',
        count: summary?.totalReservations ?? (payments ? payments.length : 0),
      };
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const currentDate = now.getDate();

    const matchesPeriod = (isoDate) => {
      if (!isoDate) return false;
      const d = new Date(isoDate);
      if (isNaN(d.getTime())) return false;
      if (revenuePeriod === 'today') {
        return (
          d.getFullYear() === currentYear &&
          d.getMonth() === currentMonth &&
          d.getDate() === currentDate
        );
      }
      if (revenuePeriod === 'month') {
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
      }
      if (revenuePeriod === 'year') {
        return d.getFullYear() === currentYear;
      }
      return true;
    };

    const inPeriod = payments.filter((p) => {
      const dateToCheck = p.createdAt || p.downPayment?.paidAt;
      return matchesPeriod(dateToCheck);
    });

    const downPayments = inPeriod.reduce(
      (sum, p) => sum + (p.downPayment?.isPaid ? Number(p.downPayment.amount || 0) : 0),
      0
    );
    const expected = inPeriod.reduce((sum, p) => sum + Number(p.totalPrice || 0), 0);
    const balance = Math.max(0, expected - downPayments);

    const labels = {
      today: 'Today',
      month: 'This Month',
      year: 'This Year',
      all: 'All Time',
    };

    return {
      downPayments,
      expected,
      balance,
      periodLabel: labels[revenuePeriod] || 'Present',
      count: inPeriod.length,
    };
  }, [payments, summary, revenuePeriod]);

  const cards = periodStats ? [
    { label: `Down Payments (${periodStats.periodLabel})`, value: `₱${Number(periodStats.downPayments).toLocaleString()}`, icon: Banknote },
    { label: `Total Order Value (${periodStats.periodLabel})`, value: `₱${Number(periodStats.expected).toLocaleString()}`, icon: TrendingUp },
    { label: `Remaining Balance (${periodStats.periodLabel})`, value: `₱${Number(periodStats.balance).toLocaleString()}`, icon: Clock },
  ] : [];

  return <div className="cn-bakery-orders w-full bg-white flex flex-col pb-36 sm:pb-44">
    <header className="shrink-0 border-b border-gray-100 pb-6 mb-2 flex justify-between items-center">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">Orders</h1>
        <p className="text-sm sm:text-base text-gray-600 font-medium mt-0.5">Manage cake reservations and payments</p>
      </div>
      <button
        type="button"
        onClick={() => setSideGalleryOpen(true)}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-sm font-semibold shadow-xs transition-colors"
      >
        <Palette className="w-4 h-4" />
        Preview 2D Patterns
      </button>
    </header>
    {/* Revenue Period Selector */}
    <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pt-5 pb-2 border-b border-gray-100">
      <div className="flex items-center gap-2">
        <span className="text-xs sm:text-sm font-bold text-gray-700">Revenue Period:</span>
        <div className="inline-flex rounded-xl bg-gray-100/90 p-1 gap-1" role="group" aria-label="Revenue time period">
          {[
            { id: 'today', label: 'Today' },
            { id: 'month', label: 'This Month' },
            { id: 'year', label: 'This Year' },
            { id: 'all', label: 'All Time' },
          ].map((period) => (
            <button
              key={period.id}
              type="button"
              onClick={() => setRevenuePeriod(period.id)}
              className={`px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                revenuePeriod === period.id
                  ? 'bg-white text-pink-600 shadow-2xs font-bold'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/50'
              }`}
            >
              {period.label}
            </button>
          ))}
        </div>
      </div>
      {periodStats && (
        <span className="text-xs text-gray-500">
          Showing {periodStats.periodLabel.toLowerCase()} ({periodStats.count} {periodStats.count === 1 ? 'order' : 'orders'})
        </span>
      )}
    </div>

    <div className="cn-order-summary shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-6 py-6 border-b border-gray-100">
      {paymentsLoading ? [0, 1, 2].map((key) => <div key={key} className="space-y-2 p-1" aria-label="Loading order summary"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-6 w-1/2" /></div>) : paymentsError ? <div className="sm:col-span-3"><LoadError message={paymentsError} onRetry={loadPayments} /></div> : cards.map(({ label, value, icon: Icon }) =>
        <div key={label} className="flex flex-col gap-1.5 py-1">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-gray-600">
            <Icon className="h-4 w-4 text-pink-600" />
            <span>{label}</span>
          </div>
          <p className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-gray-900">{value}</p>
        </div>)}
    </div>
    <div className="shrink-0 flex gap-8 border-b border-gray-100 mb-4" role="tablist" aria-label="Order views">
      {[['reservations', 'Reservations'], ['payments', 'Payment History']].map(([key, label], index) => <button
        key={key} type="button" role="tab" id={`orders-${key}-tab`} aria-controls={`orders-${key}-panel`}
        aria-selected={activeTab === key} tabIndex={activeTab === key ? 0 : -1}
        onClick={() => changeTab(key)}
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 'reservations' : event.key === 'End' ? 'payments' : index === 0 ? 'payments' : 'reservations';
          changeTab(next);
          document.getElementById(`orders-${next}-tab`)?.focus();
        }}
        className={`px-4 py-3.5 text-base sm:text-lg font-bold border-b-2 transition-all ${activeTab === key ? 'border-pink-500 text-pink-600' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
      >{label}</button>)}
    </div>
    <section
      id="orders-reservations-panel"
      role="tabpanel"
      aria-labelledby="orders-reservations-tab"
      hidden={activeTab !== 'reservations'}
      className={activeTab === 'reservations' ? 'flex-1 min-h-[550px] flex flex-col' : 'hidden'}
    >
      {reservationsError && <LoadError message={reservationsError} onRetry={loadReservations} />}
      <div
        hidden={Boolean(reservationsError)}
        className={reservationsError ? 'hidden' : 'flex-1 min-h-[550px] flex flex-col'}
      >
        <BakeryReservations reservations={reservations} loading={reservationsLoading} selected={selected}
          setSelected={(row) => { setSelected(row); setStatusError(''); }} onStatusChange={updateStatus} updatingStatus={updatingStatus} statusError={statusError} onRecordPayment={recordPayment} />
      </div>
    </section>
    <section
      id="orders-payments-panel"
      role="tabpanel"
      aria-labelledby="orders-payments-tab"
      hidden={activeTab !== 'payments'}
      className={activeTab === 'payments' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}
    >
      {!paymentsError && <BakeryPaymentHistory payments={payments} loading={paymentsLoading} onOpenReservation={(payment) => {
        setSelected(reservations.find((row) => row._id === payment._id) || payment);
        setStatusError('');
        changeTab('reservations');
      }} />}
    </section>
    <SidePatternsGalleryModal isOpen={sideGalleryOpen} onClose={() => setSideGalleryOpen(false)} />
  </div>;
}
