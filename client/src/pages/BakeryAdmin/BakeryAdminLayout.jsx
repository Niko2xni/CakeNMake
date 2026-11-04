import React from 'react';
import { Outlet } from 'react-router-dom';
import BakeryNavbar from '@/components/bakery/BakeryNavbar';
import BakeryNotifications from '@/components/bakery/BakeryNotifications';
import BakeryControlPanelHeader from '@/components/bakery/BakeryControlPanelHeader';
import { BakeryControlPanelProvider, useBakeryControlPanel } from '@/context/BakeryControlPanelContext';

function BakeryAdminLayoutContent() {
  const { isControlPanelVisible, closeControlPanel } = useBakeryControlPanel();

  return (
    <div className="cn-bakery-shell h-[100dvh] w-full flex bg-white overflow-hidden relative">
      <BakeryNavbar />
      <BakeryNotifications />

      <main className="cn-bakery-content flex-1 min-w-0 h-[100dvh] overflow-y-auto p-6 sm:p-8 flex flex-col gap-6 bg-white pb-36 sm:pb-44">
        {isControlPanelVisible && (
          <div className="cn-bakery-control-panel-wrap w-full mb-4 animate-in fade-in slide-in-from-top-2 duration-200 shrink-0">
            <BakeryControlPanelHeader onMinimize={closeControlPanel} />
          </div>
        )}
        <div className="cn-bakery-outlet-wrap flex-1 min-w-0 min-h-0 flex flex-col">
          <Outlet />
        </div>
        {/* Blank space for mobile view below all pages */}
        <div className="h-28 md:h-32 shrink-0 w-full pointer-events-none" aria-hidden="true" />
      </main>
    </div>
  );
}

export default function BakeryAdminLayout() {
  return (
    <BakeryControlPanelProvider>
      <BakeryAdminLayoutContent />
    </BakeryControlPanelProvider>
  );
}
