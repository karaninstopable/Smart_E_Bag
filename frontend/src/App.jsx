import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import LoadingSpinner from './components/common/LoadingSpinner';
import MainLayout from './layouts/MainLayout';
import AuthLayout from './layouts/AuthLayout';
import ProtectedRoute from './components/common/ProtectedRoute';

// Lazy loaded pages (placeholders or to be created)
const HomePage = React.lazy(() => import('./pages/HomePage'));
const ProductsPage = React.lazy(() => import('./pages/ProductsPage'));
const SmartBagPage = React.lazy(() => import('./pages/SmartBagPage'));
const WalletPage = React.lazy(() => import('./pages/WalletPage'));
const OrdersPage = React.lazy(() => import('./pages/OrdersPage'));
const InventoryPage = React.lazy(() => import('./pages/InventoryPage'));
const AdminDashboardPage = React.lazy(() => import('./pages/AdminDashboardPage'));
const LoginPage = React.lazy(() => import('./pages/LoginPage').catch(() => ({ default: () => <div>Login Page Placeholder</div> })));
const ScanBagPage = React.lazy(() => import('./pages/ScanBagPage'));
const PairPage = React.lazy(() => import('./pages/PairPage'));
const DeviceSimulatorPage = React.lazy(() => import('./pages/DeviceSimulatorPage'));
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage').catch(() => ({ default: () => <div>404 Not Found</div> })));

// Create a client for react-query
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

/**
 * Main application component.
 * Sets up routing, providers, and global UI components like Toaster.
 */
function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Toaster position="top-right" />
          <Suspense fallback={<LoadingSpinner text="Loading..." size="lg" />}>
            <Routes>
              {/* Auth routes */}
              <Route element={<AuthLayout />}>
                <Route path="/login" element={<LoginPage />} />
              </Route>

              {/* Bag QR landing (phone) and device screen simulator (no layout) */}
              <Route path="/device-sim" element={<DeviceSimulatorPage />} />

              {/* Main app routes (Protected) */}
              <Route element={<MainLayout />}>
                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <HomePage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/products" element={<ProductsPage />} />
                <Route path="/scan" element={<ProtectedRoute><ScanBagPage /></ProtectedRoute>} />
                <Route path="/pair" element={<ProtectedRoute><PairPage /></ProtectedRoute>} />
                <Route path="/bag" element={<ProtectedRoute><SmartBagPage /></ProtectedRoute>} />
                <Route path="/wallet" element={<ProtectedRoute><WalletPage /></ProtectedRoute>} />
                <Route path="/orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
                <Route path="/inventory" element={<ProtectedRoute allowedRoles={['admin', 'employee']}><InventoryPage /></ProtectedRoute>} />
                <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboardPage /></ProtectedRoute>} />
              </Route>

              {/* Fallback route */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
