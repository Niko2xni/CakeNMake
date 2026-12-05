import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import DesignerWorkSpace from '@/pages/DesignerWorkSpace';

export default function Designer() {
  const { account, isAuthenticated, isLoadingAuth } = useAuth();
  const location = useLocation();

  // Logged in customer accounts are redirected to their personal designer workspace;
  // bakery staff and admins can preview the guest designer without being redirected away.
  if (!isLoadingAuth && isAuthenticated && account?.role === 'customer') {
    return <Navigate to={`/designer${location.search || ''}`} replace />;
  }

  return <DesignerWorkSpace isGuestPage={true} />;
}
