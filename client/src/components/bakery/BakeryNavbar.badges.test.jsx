import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BakeryNavbar from './BakeryNavbar';

const mockControlPanel = {
  isControlPanelVisible: false,
  toggleControlPanel: vi.fn(),
  systemStatus: null,
  totalDrafts: 0,
  notificationBadges: {
    orders: 0,
    pricing: 0,
    templates: 0,
    billing: 0,
    chats: 0,
  },
  markOrdersSeen: vi.fn(),
};

let mockAuth = {
  account: { role: 'bakery_admin', displayName: 'Maria Santos', email: 'maria@tinaps.com' },
  user: { email: 'maria@tinaps.com' },
};

vi.mock('@/context/BakeryControlPanelContext', () => ({
  useBakeryControlPanel: () => mockControlPanel,
}));

vi.mock('@/lib/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

vi.mock('@/hooks/useLogout', () => ({
  default: () => ({
    handleLogout: vi.fn(),
    requestLogout: vi.fn(),
    isLoggingOut: false,
    logoutConfirmationOpen: false,
    changeLogoutConfirmation: vi.fn(),
  }),
}));

describe('BakeryNavbar Notification Badges and Aesthetics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockControlPanel.notificationBadges = {
      orders: 0,
      pricing: 0,
      templates: 0,
      billing: 0,
      chats: 0,
    };
    mockAuth = {
      account: { role: 'bakery_admin', displayName: 'Maria Santos', email: 'maria@tinaps.com' },
      user: { email: 'maria@tinaps.com' },
    };
  });

  it('renders no badges when notification counts are 0', () => {
    render(
      <MemoryRouter initialEntries={['/bakery/templates']}>
        <BakeryNavbar />
      </MemoryRouter>
    );

    expect(screen.queryByLabelText(/updates/i)).not.toBeInTheDocument();
  });

  it('displays accurate update badges on Orders, Pricing, Templates, Billing, and Chats', () => {
    mockControlPanel.notificationBadges = {
      orders: 3,
      pricing: 12,
      templates: 1,
      billing: 2,
      chats: 7,
    };

    render(
      <MemoryRouter initialEntries={['/bakery/templates']}>
        <BakeryNavbar />
      </MemoryRouter>
    );

    // Badges visible on desktop and mobile links
    expect(screen.getAllByRole('link', { name: /Orders \(3 updates\)/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Pricing \(12 updates\)/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Templates \(1 updates\)/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Billing \(2 updates\)/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Chats \(7 updates\)/i })[0]).toBeInTheDocument();

    // Check rendered badge text
    expect(screen.getAllByText('3')[0]).toBeInTheDocument();
    expect(screen.getAllByText('12')[0]).toBeInTheDocument();
    expect(screen.getAllByText('1')[0]).toBeInTheDocument();
    expect(screen.getAllByText('2')[0]).toBeInTheDocument();
    expect(screen.getAllByText('7')[0]).toBeInTheDocument();
  });

  it('caps counts at "99+" when updates exceed 99', () => {
    mockControlPanel.notificationBadges = {
      orders: 145,
      pricing: 0,
      templates: 99,
      billing: 0,
      chats: 250,
    };

    render(
      <MemoryRouter initialEntries={['/bakery/templates']}>
        <BakeryNavbar />
      </MemoryRouter>
    );

    expect(screen.getAllByRole('link', { name: /Orders \(99\+ updates\)/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Templates \(99 updates\)/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Chats \(99\+ updates\)/i })[0]).toBeInTheDocument();

    const ninetyNinePlusBadges = screen.getAllByText('99+');
    expect(ninetyNinePlusBadges.length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('99')[0]).toBeInTheDocument();
  });

  it('calls markOrdersSeen when on the /bakery/orders page', () => {
    mockControlPanel.notificationBadges = {
      orders: 5,
      pricing: 0,
      templates: 0,
      billing: 0,
      chats: 0,
    };

    render(
      <MemoryRouter initialEntries={['/bakery/orders']}>
        <BakeryNavbar />
      </MemoryRouter>
    );

    expect(mockControlPanel.markOrdersSeen).toHaveBeenCalled();
  });

  it('displays user name and email beside the cake icon in the desktop sidebar', () => {
    render(
      <MemoryRouter initialEntries={['/bakery/orders']}>
        <BakeryNavbar />
      </MemoryRouter>
    );

    expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    expect(screen.getByText('maria@tinaps.com')).toBeInTheDocument();
  });
});
