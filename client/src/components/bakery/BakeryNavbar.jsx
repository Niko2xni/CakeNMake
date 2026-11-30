import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useLogout from '@/hooks/useLogout';
import LogoutConfirmation from '@/components/shared/LogoutConfirmation';
import {
  Cake,
  ClipboardList,
  Tag,
  MessageCircle,
  FileText,
  LayoutTemplate,
  Store,
  LogOut,
  CreditCard,
  Menu,
  X,
  Radio,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useBakeryControlPanel } from '@/context/BakeryControlPanelContext';
import { formatBadgeCount } from '@/lib/badgeUtils';

const ROUTE_BADGE_MAP = {
  '/bakery/orders': 'orders',
  '/bakery/pricing': 'pricing',
  '/bakery/templates': 'templates',
  '/bakery/billing': 'billing',
  '/bakery/chats': 'chats',
};

export default function BakeryNavbar() {
  const { account, user } = useAuth();
  const isAdmin = account?.role === 'bakery_admin' || account?.role === 'platform_admin';
  const { handleLogout, requestLogout, isLoggingOut, logoutConfirmationOpen, changeLogoutConfirmation } = useLogout();
  const {
    isControlPanelVisible,
    toggleControlPanel,
    systemStatus,
    totalDrafts,
    notificationBadges,
    markOrdersSeen,
  } = useBakeryControlPanel();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef(null);

  const displayName = account?.displayName || user?.displayName || user?.email?.split('@')[0]?.replace(/[._-]/g, ' ') || 'Bakery Admin';
  const userEmail = account?.email || user?.email || 'admin@cakenmake.com';

  useEffect(() => {
    if (location.pathname === '/bakery/orders') {
      markOrdersSeen?.();
    }
  }, [location.pathname, markOrdersSeen]);

  const navItems = [
    { to: '/bakery/orders', icon: ClipboardList, label: 'Orders' },
    { to: '/bakery/pricing', icon: Tag, label: 'Pricing' },
    { to: '/bakery/templates', icon: LayoutTemplate, label: 'Templates' },
    ...(isAdmin ? [{ to: '/bakery/billing', icon: CreditCard, label: 'Billing' }] : []),
    { to: '/bakery/chats', icon: MessageCircle, label: 'Chats' },
    { to: '/bakery/blueprints', icon: FileText, label: 'Blueprints' },
    { to: '/bakery/profile', icon: Store, label: 'Profile' },
    ...(isAdmin ? [{ to: '/bakery/employees', icon: Users, label: 'Employees' }] : []),
  ];

  const mobilePrimaryItems = navItems.slice(0, 4);
  const mobileMoreItems = navItems.slice(4);

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [moreOpen]);

  function isActive(to) {
    return location.pathname.startsWith(to);
  }

  return (
    <>
    <nav
      className={`cn-bakery-nav ${logoutConfirmationOpen ? '!z-30 pointer-events-none' : ''}`}
      style={logoutConfirmationOpen ? { zIndex: 30 } : undefined}
      aria-label="Bakery navigation"
    >
      {/* Brand & User Info */}
      <div className="w-full flex items-center gap-3 px-2 mb-3 flex-shrink-0" title={`${displayName} (${userEmail})`}>
        <div className="relative flex-shrink-0">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-500 via-rose-500 to-amber-400 flex items-center justify-center shadow-xs ring-2 ring-pink-100">
            <Cake className="w-5 h-5 text-white" />
          </div>
          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
        </div>
        <div className="flex flex-col min-w-0 flex-1">
          <span className="text-sm font-bold text-gray-900 truncate leading-snug" title={displayName}>
            {displayName}
          </span>
          <span className="text-xs text-gray-500 truncate leading-tight mt-0.5" title={userEmail}>
            {userEmail}
          </span>
        </div>
      </div>

      {/* Control Panel Summon Button */}
      <button
        type="button"
        onClick={toggleControlPanel}
        title={isControlPanelVisible ? 'Control Panel (Active) - Click to minimize' : 'Summon Control Panel to Top'}
        aria-label="Control Panel"
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative mb-1.5 text-left ${
          isControlPanelVisible
            ? 'bg-pink-100 text-pink-700 shadow-xs font-bold border border-pink-300 ring-2 ring-pink-400/20'
            : 'text-gray-600 hover:bg-pink-50 hover:text-pink-600 border border-transparent'
        }`}
      >
        <div className="relative flex items-center justify-center flex-shrink-0">
          <Radio className={`w-5 h-5 ${isControlPanelVisible ? 'text-pink-600 animate-pulse' : 'text-gray-400'}`} />
          {systemStatus?.isWebsiteOff ? (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 border border-white animate-ping" />
          ) : totalDrafts > 0 ? (
            <span className="absolute -top-1.5 -right-2 px-1 min-w-[15px] h-3.5 rounded-full bg-amber-400 text-gray-900 text-[8px] font-bold flex items-center justify-center border border-white shadow-2xs">
              {totalDrafts}
            </span>
          ) : (
            <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 border border-white" />
          )}
        </div>
        <span className="text-sm font-semibold leading-none flex-1 truncate">Control</span>
        {isControlPanelVisible && (
          <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-md bg-pink-600 text-white">
            Active
          </span>
        )}
      </button>

      <div className="w-full h-px bg-gray-100 my-2 flex-shrink-0" />

      {/* Nav items */}
      <div className="flex-1 flex flex-col gap-1 w-full overflow-y-auto pr-0.5">
        {navItems.map(({ to, icon: Icon, label }) => {
          const active = isActive(to);
          const badgeKey = ROUTE_BADGE_MAP[to];
          const badgeCount = badgeKey ? notificationBadges?.[badgeKey] : 0;
          const badgeText = formatBadgeCount(badgeCount);

          return (
            <Link
              key={to}
              to={to}
              title={label}
              aria-label={badgeText ? `${label} (${badgeText} updates)` : label}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative font-medium text-sm ${
                active
                  ? 'bg-pink-50 text-pink-700 font-bold shadow-xs'
                  : 'text-gray-600 hover:bg-pink-50/60 hover:text-pink-600'
              }`}
            >
              <div className="relative flex items-center justify-center flex-shrink-0">
                <Icon className={`w-5 h-5 ${active ? 'text-pink-600' : 'text-gray-400'}`} />
                {badgeText && (
                  <span
                    aria-label={`${badgeText} updates`}
                    className="absolute -top-1.5 -right-2.5 px-1 min-w-[15px] h-3.5 rounded-full bg-rose-500 text-white text-[8px] font-bold flex items-center justify-center border-2 border-white shadow-xs leading-none pointer-events-none animate-in zoom-in-75 duration-150"
                  >
                    {badgeText}
                  </span>
                )}
              </div>
              <span className="flex-1 truncate">{label}</span>
            </Link>
          );
        })}
      </div>

      {/* Logout */}
      <div className="w-full pt-2 border-t border-gray-100 flex-shrink-0 mt-2">
        <button
          type="button"
          title="Log out"
          aria-label="Log out"
          onClick={requestLogout}
          disabled={isLoggingOut}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
        >
          <LogOut className="w-5 h-5 flex-shrink-0 text-gray-400" />
          <span className="text-sm font-medium leading-none flex-1 text-left">Log out</span>
        </button>
      </div>
    </nav>

    <nav
      className={`cn-bakery-mobile-nav ${logoutConfirmationOpen ? '!z-30 pointer-events-none' : ''}`}
      style={logoutConfirmationOpen ? { zIndex: 30 } : undefined}
      aria-label="Bakery mobile navigation"
    >
      {mobilePrimaryItems.map(({ to, icon: Icon, label }) => {
        const active = isActive(to);
        const badgeKey = ROUTE_BADGE_MAP[to];
        const badgeCount = badgeKey ? notificationBadges?.[badgeKey] : 0;
        const badgeText = formatBadgeCount(badgeCount);

        return (
          <Link
            key={to}
            to={to}
            className={active ? 'is-active' : ''}
            aria-current={active ? 'page' : undefined}
            aria-label={badgeText ? `${label} (${badgeText} updates)` : label}
          >
            <div className="relative inline-flex items-center justify-center">
              <Icon aria-hidden="true" />
              {badgeText && (
                <span
                  aria-label={`${badgeText} updates`}
                  className="absolute -top-1.5 -right-2.5 px-1 min-w-[14px] h-3.5 rounded-full bg-rose-500 text-white text-[8px] font-bold flex items-center justify-center border border-white leading-none pointer-events-none"
                >
                  {badgeText}
                </span>
              )}
            </div>
            <span>{label}</span>
          </Link>
        );
      })}
      {(() => {
        const moreBadgeTotal = mobileMoreItems.reduce((acc, item) => {
          const key = ROUTE_BADGE_MAP[item.to];
          return acc + (key ? Number(notificationBadges?.[key]) || 0 : 0);
        }, 0);
        const moreBadgeText = formatBadgeCount(moreBadgeTotal);

        return (
          <button
            ref={moreButtonRef}
            type="button"
            className={mobileMoreItems.some(({ to }) => isActive(to)) ? 'is-active' : ''}
            aria-expanded={moreOpen}
            aria-controls="bakery-more-menu"
            onClick={() => setMoreOpen((open) => !open)}
          >
            <div className="relative inline-flex items-center justify-center">
              <Menu aria-hidden="true" />
              {moreBadgeText && (
                <span
                  aria-label={`${moreBadgeText} updates`}
                  className="absolute -top-1.5 -right-2.5 px-1 min-w-[14px] h-3.5 rounded-full bg-rose-500 text-white text-[8px] font-bold flex items-center justify-center border border-white leading-none pointer-events-none"
                >
                  {moreBadgeText}
                </span>
              )}
            </div>
            <span>More</span>
          </button>
        );
      })()}
    </nav>

    {moreOpen && (
      <div className="cn-bakery-more-backdrop" role="presentation" onMouseDown={() => setMoreOpen(false)}>
        <section
          id="bakery-more-menu"
          className="cn-bakery-more-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="More bakery navigation"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <header>
            <div>
              <strong>Mamshie Bakery</strong>
              <span>More tools</span>
            </div>
            <button type="button" aria-label="Close menu" onClick={() => setMoreOpen(false)}><X /></button>
          </header>
          <div className="p-2 border-b border-white/10 mb-3">
            <button
              type="button"
              onClick={() => {
                toggleControlPanel();
                setMoreOpen(false);
              }}
              className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold transition-colors ${
                isControlPanelVisible
                  ? 'bg-white/20 text-white border border-white/30'
                  : 'bg-white/10 text-white/90 hover:bg-white/15 border border-white/10'
              }`}
            >
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-pink-200" />
                <span>Control Panel & Monitoring</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 font-bold border border-white/20 text-white">
                {isControlPanelVisible ? 'Active' : 'Summon'}
              </span>
            </button>
          </div>
          <div className="cn-bakery-more-grid">
            {mobileMoreItems.map(({ to, icon: Icon, label }) => {
              const active = isActive(to);
              const badgeKey = ROUTE_BADGE_MAP[to];
              const badgeCount = badgeKey ? notificationBadges?.[badgeKey] : 0;
              const badgeText = formatBadgeCount(badgeCount);

              return (
                <Link
                  key={to}
                  to={to}
                  className={active ? 'is-active' : ''}
                  aria-current={active ? 'page' : undefined}
                  aria-label={badgeText ? `${label} (${badgeText} updates)` : label}
                >
                  <div className="relative inline-flex items-center justify-center">
                    <Icon aria-hidden="true" />
                    {badgeText && (
                      <span
                        aria-label={`${badgeText} updates`}
                        className="absolute -top-1.5 -right-2.5 px-1 min-w-[14px] h-3.5 rounded-full bg-rose-500 text-white text-[8px] font-bold flex items-center justify-center border border-white leading-none pointer-events-none"
                      >
                        {badgeText}
                      </span>
                    )}
                  </div>
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
          <button type="button" className="cn-bakery-mobile-logout" onClick={() => { setMoreOpen(false); requestLogout(); }} disabled={isLoggingOut}><LogOut /> Log out</button>
        </section>
      </div>
    )}
    <LogoutConfirmation open={logoutConfirmationOpen} onOpenChange={changeLogoutConfirmation} onConfirm={handleLogout} pending={isLoggingOut} />
    </>
  );
}
