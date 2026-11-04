import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { systemApi, bakeryApi, billingApi } from '@/services/api';
import { chatApi, teamChatApi } from '@/services/chat-api';
import { getChatSocket } from '@/lib/chat-socket';

const BakeryControlPanelContext = createContext(null);

export function BakeryControlPanelProvider({ children }) {
  const existing = useContext(BakeryControlPanelContext);
  if (existing) {
    return <>{children}</>;
  }

  const [isControlPanelVisible, setIsControlPanelVisible] = useState(() => {
    try {
      const saved = localStorage.getItem('cakenmake_control_panel_visible');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [systemStatus, setSystemStatus] = useState(null);
  const [totalDrafts, setTotalDrafts] = useState(0);
  const [notificationBadges, setNotificationBadges] = useState({
    orders: 0,
    pricing: 0,
    templates: 0,
    billing: 0,
    chats: 0,
  });

  const setVisible = (val) => {
    setIsControlPanelVisible(val);
    try {
      localStorage.setItem('cakenmake_control_panel_visible', String(val));
      window.dispatchEvent(
        new CustomEvent('cakenmake-control-panel-visibility', { detail: { visible: val } })
      );
    } catch {
      // quiet fallback
    }
  };

  const openControlPanel = () => {
    setVisible(true);
    // Smoothly scroll to top of bakery main container if possible
    try {
      const main = document.querySelector('.cn-bakery-content');
      if (main) main.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const closeControlPanel = () => setVisible(false);
  const toggleControlPanel = () => {
    if (!isControlPanelVisible) {
      openControlPanel();
    } else {
      closeControlPanel();
    }
  };

  // Sync visibility with custom events and storage changes across components/tabs
  useEffect(() => {
    const handleVisibilityEvent = (e) => {
      const nextVal = e.detail?.visible;
      if (typeof nextVal === 'boolean') {
        setIsControlPanelVisible(nextVal);
      }
    };
    const handleStorageEvent = (e) => {
      if (e.key === 'cakenmake_control_panel_visible' && e.newValue !== null) {
        setIsControlPanelVisible(e.newValue === 'true');
      }
    };
    window.addEventListener('cakenmake-control-panel-visibility', handleVisibilityEvent);
    window.addEventListener('storage', handleStorageEvent);
    return () => {
      window.removeEventListener('cakenmake-control-panel-visibility', handleVisibilityEvent);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  const refreshBadges = useCallback(async () => {
    try {
      const [draftsRes, convsRes, channelsRes, usageRes, invoicesRes, ordersRes] = await Promise.all([
        systemApi.getUnifiedDrafts().catch(() => null),
        chatApi.listConversations().catch(() => null),
        teamChatApi.getChannels().catch(() => null),
        billingApi.getAIUsageSummary().catch(() => null),
        billingApi.getInvoiceHistory().catch(() => null),
        bakeryApi.getReservations('all').catch(() => null),
      ]);

      // 1. Templates & Pricing Drafts
      const templatesCount = draftsRes?.templatesCount ?? (draftsRes?.templateDrafts?.length || 0);
      const pricingCount = draftsRes?.pricingCount ?? (draftsRes?.pricingDrafts?.length || 0);

      // 2. Chats (customer unread + team unread)
      const customerUnread = Array.isArray(convsRes?.conversations)
        ? convsRes.conversations.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0)
        : 0;
      const teamUnread = Array.isArray(channelsRes?.channels)
        ? channelsRes.channels.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0)
        : (Number(channelsRes?.unreadCount) || 0);
      const chatsCount = customerUnread + teamUnread;

      // 3. Billing Problems (unpaid/failed invoices, exhausted credits, payment issues)
      let billingProblems = 0;
      if (Array.isArray(invoicesRes)) {
        const problemInvoices = invoicesRes.filter(
          (inv) => inv?.status === 'past_due' || inv?.status === 'unpaid' || inv?.status === 'failed'
        );
        billingProblems += problemInvoices.length;
      }
      if (usageRes?.creditsTotal && usageRes?.creditsUsed >= usageRes?.creditsTotal) {
        billingProblems += 1;
      }
      if (usageRes?.hasPaymentIssue || usageRes?.paymentFailed || usageRes?.cardExpired) {
        billingProblems += 1;
      }

      // 4. New Orders from customer (confirmed / pending_payment or recent unseen)
      let ordersCount = 0;
      if (Array.isArray(ordersRes)) {
        let seenIds = new Set();
        try {
          const rawSeen = localStorage.getItem('cakenmake_seen_orders');
          if (rawSeen) seenIds = new Set(JSON.parse(rawSeen));
        } catch {}
        const lastVisited = Number(localStorage.getItem('cakenmake_orders_last_visited') || 0);

        const newOrders = ordersRes.filter((order) => {
          if (!order?._id) return false;
          if (seenIds.has(order._id)) return false;
          const isActionable = order.status === 'confirmed' || order.status === 'pending_payment';
          const isRecent = order.createdAt ? new Date(order.createdAt).getTime() > lastVisited : false;
          return isActionable || isRecent;
        });
        ordersCount = newOrders.length;
      }

      setNotificationBadges({
        templates: templatesCount,
        pricing: pricingCount,
        chats: chatsCount,
        billing: billingProblems,
        orders: ordersCount,
      });

      if (draftsRes) {
        setTotalDrafts(draftsRes.totalCount || draftsRes.drafts?.length || 0);
      }
    } catch {
      // quiet fallback
    }
  }, []);

  const markOrdersSeen = useCallback(async () => {
    try {
      const ordersRes = await bakeryApi.getReservations('all').catch(() => null);
      if (Array.isArray(ordersRes)) {
        const ids = ordersRes.map((o) => o._id).filter(Boolean);
        localStorage.setItem('cakenmake_seen_orders', JSON.stringify(ids));
      }
      localStorage.setItem('cakenmake_orders_last_visited', String(Date.now()));
      setNotificationBadges((prev) => ({ ...prev, orders: 0 }));
    } catch {}
  }, []);

  // Poll lightweight status and draft counts for navbar badge
  useEffect(() => {
    let mounted = true;
    const fetchSummary = async () => {
      try {
        const statusRes = await systemApi.getStatus().catch(() => null);
        if (!mounted) return;
        if (statusRes) setSystemStatus(statusRes);
        await refreshBadges();
      } catch {
        // quiet fallback
      }
    };

    void fetchSummary();
    const timer = setInterval(fetchSummary, 15000);

    const handleDraftsChanged = () => { if (mounted) void refreshBadges(); };
    const handleChatsChanged = () => { if (mounted) void refreshBadges(); };
    const handleOrdersChanged = () => { if (mounted) void refreshBadges(); };
    const handleBillingChanged = () => { if (mounted) void refreshBadges(); };

    window.addEventListener('bakery-drafts-changed', handleDraftsChanged);
    window.addEventListener('bakery-chats-changed', handleChatsChanged);
    window.addEventListener('bakery-orders-changed', handleOrdersChanged);
    window.addEventListener('bakery-billing-changed', handleBillingChanged);

    let socket;
    Promise.resolve()
      .then(() => getChatSocket?.())
      .then((s) => {
        if (!mounted || !s) return;
        socket = s;
        socket.on('reservation:created', () => {
          if (!mounted) return;
          setNotificationBadges((prev) => ({ ...prev, orders: (prev.orders || 0) + 1 }));
          void refreshBadges();
        });
        socket.on('reservation:updated', () => {
          if (!mounted) return;
          void refreshBadges();
        });
        socket.on('message:created', () => {
          if (!mounted) return;
          setNotificationBadges((prev) => ({ ...prev, chats: (prev.chats || 0) + 1 }));
          void refreshBadges();
        });
        socket.on('conversation:updated', () => {
          if (!mounted) return;
          void refreshBadges();
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
      clearInterval(timer);
      window.removeEventListener('bakery-drafts-changed', handleDraftsChanged);
      window.removeEventListener('bakery-chats-changed', handleChatsChanged);
      window.removeEventListener('bakery-orders-changed', handleOrdersChanged);
      window.removeEventListener('bakery-billing-changed', handleBillingChanged);
      socket?.off('reservation:created');
      socket?.off('reservation:updated');
      socket?.off('message:created');
      socket?.off('conversation:updated');
    };
  }, [refreshBadges]);

  return (
    <BakeryControlPanelContext.Provider
      value={{
        isControlPanelVisible,
        setIsControlPanelVisible: setVisible,
        openControlPanel,
        closeControlPanel,
        toggleControlPanel,
        systemStatus,
        totalDrafts,
        notificationBadges,
        refreshBadges,
        markOrdersSeen,
      }}
    >
      {children}
    </BakeryControlPanelContext.Provider>
  );
}

export function useBakeryControlPanel() {
  const context = useContext(BakeryControlPanelContext);
  if (!context) {
    const isVisibleFallback = (() => {
      try {
        const s = localStorage.getItem('cakenmake_control_panel_visible');
        return s !== null ? s === 'true' : true;
      } catch {
        return true;
      }
    })();

    const updateVisibilityFallback = (val) => {
      try {
        localStorage.setItem('cakenmake_control_panel_visible', String(val));
      } catch {}
    };

    return {
      isControlPanelVisible: isVisibleFallback,
      setIsControlPanelVisible: updateVisibilityFallback,
      openControlPanel: () => updateVisibilityFallback(true),
      closeControlPanel: () => updateVisibilityFallback(false),
      toggleControlPanel: () => updateVisibilityFallback(!isVisibleFallback),
      systemStatus: null,
      totalDrafts: 0,
      notificationBadges: {
        orders: 0,
        pricing: 0,
        templates: 0,
        billing: 0,
        chats: 0,
      },
      refreshBadges: async () => {},
      markOrdersSeen: async () => {},
    };
  }
  return context;
}
