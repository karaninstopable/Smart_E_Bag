import React, { useState, useEffect } from 'react';
import { adminService } from '../services/adminService';
import { DollarSign, ShoppingBag, Store, Users, RefreshCw, Loader2, ShieldCheck, AlertCircle, Plus, Radio } from 'lucide-react';
import toast from 'react-hot-toast';
import { inr } from '../utils/format';
import AddProductModal from '../components/admin/AddProductModal';

import { connectSocket } from '../services/socketClient';

// `embedded` = shown as a tab inside the shop dashboard, which already has the page title and actions
const AdminDashboardPage = ({ embedded = false }) => {
  const [analytics, setAnalytics] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [securityAlert, setSecurityAlert] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const loadAdminData = async () => {
    try {
      setLoading(true);
      const [statsData, sessionsData] = await Promise.all([
        adminService.getAnalytics(),
        adminService.getLiveSessions()
      ]);
      setAnalytics(statsData);
      setSessions(sessionsData || []);
    } catch (err) {
      toast.error('Failed to load admin console data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();

    // Subscribe to Socket.io security alerts
    const socket = connectSocket();
    const handleSecurityAlert = (data) => {
      console.log('SECURITY ALARM TRIGGERED:', data);
      setSecurityAlert(data);
      toast.error(`SECURITY ALERT: Bag ${data.bagId} exit attempt with insufficient funds!`, { duration: 8000 });
      if ('speechSynthesis' in window) {
        const msg = new SpeechSynthesisUtterance(`Security Alarm! Bag ${data.bagId} attempting exit with unpaid items!`);
        window.speechSynthesis.speak(msg);
      }
    };

    socket.on('security_alert', handleSecurityAlert);
    return () => {
      socket.off('security_alert', handleSecurityAlert);
    };
  }, []);

  if (loading && !analytics) {
    return (
      <div className="flex justify-center items-center py-20">
        <Loader2 className="w-10 h-10 text-brand-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 sm:space-y-8">
      {/* Title & Actions (hidden when shown as a tab inside the shop dashboard) */}
      {!embedded && (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-3xl font-bold text-gray-900">Admin Store Console</h1>
            <span className="bg-purple-100 text-purple-800 text-xs font-bold px-2.5 py-1 rounded-full uppercase flex items-center space-x-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Manager Access</span>
            </span>
          </div>
          <p className="text-gray-500 mt-1">Real-time store metrics, active RFID smart bag monitoring & inventory management</p>
        </div>
        
        <div className="flex items-center space-x-3">
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2.5 rounded-xl font-bold text-sm shadow-md transition-all flex items-center space-x-2"
          >
            <Plus className="w-4 h-4" />
            <Radio className="w-4 h-4 text-emerald-300 animate-pulse" />
            <span>Add Product (RFID Scanner)</span>
          </button>

          <button
            onClick={loadAdminData}
            className="p-2.5 text-gray-500 hover:text-brand-600 hover:bg-gray-100 rounded-xl transition-colors border border-gray-200 bg-white"
            title="Refresh Console"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </div>
      )}

      {/* Security Anti-Theft Alarm Banner */}
      {securityAlert && (
        <div className="bg-rose-600 text-white p-6 rounded-2xl shadow-xl border-2 border-rose-700 animate-pulse flex items-start justify-between">
          <div className="flex items-start space-x-4">
            <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm text-white">
              <AlertCircle className="w-8 h-8 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-xl font-extrabold uppercase tracking-wide">SECURITY ALARM: Unpaid Items Store Exit Gate Alert</h3>
                <span className="bg-white text-rose-700 text-xs font-bold px-2.5 py-0.5 rounded-full font-mono">GATE #1</span>
              </div>
              <p className="text-rose-100 text-sm mt-1">
                Customer with <strong>Bag ID: {securityAlert.bagId}</strong> attempted to exit store with {securityAlert.itemsCount} unpaid items totaling <strong>${securityAlert.totalAmount?.toFixed(2)}</strong>!
              </p>
              <p className="text-xs text-rose-200 mt-2 font-mono">
                Customer Wallet Balance: ${securityAlert.availableBalance?.toFixed(2)} • Shortfall Amount: ${securityAlert.shortfall?.toFixed(2)} • {new Date(securityAlert.timestamp).toLocaleTimeString()}
              </p>
            </div>
          </div>
          <button
            onClick={() => setSecurityAlert(null)}
            className="bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors"
          >
            Dismiss Alarm
          </button>
        </div>
      )}

      {/* Analytics Cards Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-medium">Total Store Revenue</p>
            <h3 className="mt-1 text-lg font-bold text-gray-900 sm:text-2xl">{inr(analytics?.totalRevenue)}</h3>
            <p className="text-xs text-emerald-600 mt-1 font-medium">{analytics?.totalOrders || 0} completed orders</p>
          </div>
          <div className="hidden sm:block bg-emerald-100 text-emerald-600 p-3 rounded-xl">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-medium">Active Shopping Bags</p>
            <h3 className="text-xl sm:text-2xl font-bold text-brand-600 mt-1">{analytics?.activeSessions || 0}</h3>
            <p className="text-xs text-gray-400 mt-1">In-store live sessions</p>
          </div>
          <div className="hidden sm:block bg-brand-100 text-brand-600 p-3 rounded-xl">
            <ShoppingBag className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-medium">Products Catalog</p>
            <h3 className="text-xl sm:text-2xl font-bold text-gray-900 mt-1">{analytics?.totalProducts || 0}</h3>
            <p className="text-xs text-gray-400 mt-1">Tagged items in stock</p>
          </div>
          <div className="hidden sm:block bg-blue-100 text-blue-600 p-3 rounded-xl">
            <Store className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-medium">Registered Customers</p>
            <h3 className="text-xl sm:text-2xl font-bold text-gray-900 mt-1">{analytics?.totalUsers || 0}</h3>
            <p className="text-xs text-gray-400 mt-1">Verified user accounts</p>
          </div>
          <div className="hidden sm:block bg-purple-100 text-purple-600 p-3 rounded-xl">
            <Users className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Store Executive Analytics Visual Chart (Store Owner Value-Add) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 glass-card p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Today's Hourly Revenue Trend</h3>
              <p className="text-xs text-slate-400">Live autonomous cashierless checkout sales curve</p>
            </div>
            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full">
              +18.4% vs Yesterday
            </span>
          </div>

          {/* SVG Area Chart Graphic */}
          <div className="relative h-44 w-full">
            <svg className="w-full h-full overflow-visible" viewBox="0 0 500 150">
              <defs>
                <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path
                d="M 0,130 Q 80,100 150,110 T 300,50 T 450,20 L 500,15 L 500,150 L 0,150 Z"
                fill="url(#revenueGrad)"
              />
              <path
                d="M 0,130 Q 80,100 150,110 T 300,50 T 450,20 L 500,15"
                fill="none"
                stroke="#2563eb"
                strokeWidth="3"
              />
              <circle cx="150" cy="110" r="5" fill="#2563eb" />
              <circle cx="300" cy="50" r="5" fill="#2563eb" />
              <circle cx="450" cy="20" r="6" fill="#10b981" />
            </svg>
            <div className="flex justify-between text-[11px] font-bold text-slate-400 mt-2">
              <span>9:00 AM</span>
              <span>12:00 PM</span>
              <span>3:00 PM</span>
              <span>6:00 PM</span>
              <span>Now (Live)</span>
            </div>
          </div>
        </div>

        {/* Multi-Gate Security Gate Status Console */}
        <div className="lg:col-span-4 glass-card p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200/80 space-y-4">
          <h3 className="text-base font-extrabold text-slate-900">Store Exit Gate Security</h3>
          <p className="text-xs text-slate-400">Monitoring store entrance & exit geofence sensors</p>

          <div className="space-y-3">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800">Gate #1 (Main Entrance)</p>
                <p className="text-[10px] text-slate-400">Scanner active • 13.56 MHz</p>
              </div>
              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                ONLINE
              </span>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800">Gate #2 (Express Exit)</p>
                <p className="text-[10px] text-slate-400">Scanner active • RFID Reader</p>
              </div>
              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                ONLINE
              </span>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800">Gate #3 (Parking Bay)</p>
                <p className="text-[10px] text-slate-400">Geofence Sensor Active</p>
              </div>
              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                ONLINE
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Active Sessions Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200 flex justify-between items-center">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Live Active Smart Bag Sessions</h3>
            <p className="text-xs text-gray-500">Monitor in-store customers scanning RFID items in real-time</p>
          </div>
          <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-bold">
            {sessions.length} Bags Active
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <ShoppingBag className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p className="text-base font-medium">No active shopping sessions</p>
            <p className="text-xs mt-1">When customers link a Smart Bag, live sessions will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wider border-b border-gray-200">
                  <th className="p-4">Bag ID</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Items Scanned</th>
                  <th className="p-4">Current Total</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {sessions.map((sess) => (
                  <tr key={sess._id} className="hover:bg-gray-50 transition-colors">
                    <td className="p-4 font-mono font-bold text-gray-900">{sess.bagId}</td>
                    <td className="p-4">
                      <p className="font-medium text-gray-900">{sess.user?.name || 'Guest Customer'}</p>
                      <p className="text-xs text-gray-400">{sess.user?.email || 'N/A'}</p>
                    </td>
                    <td className="p-4">
                      <span className="font-semibold text-gray-800">{sess.items?.length || 0} items</span>
                      <p className="text-xs text-gray-400 truncate max-w-xs">
                        {sess.items?.map(i => i.product?.name).filter(Boolean).join(', ') || 'No items dropped yet'}
                      </p>
                    </td>
                    <td className="p-4 font-bold text-brand-600">${sess.totalAmount?.toFixed(2)}</td>
                    <td className="p-4">
                      <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                        ACTIVE
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Product Addition & RFID Tag Scanner Quick Action Panel */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-indigo-900/50 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <Radio className="w-5 h-5 text-emerald-400 animate-pulse" />
            <h3 className="text-lg font-bold text-white">Manual RFID Product Scanner & Inventory Management</h3>
          </div>
          <p className="text-sm text-slate-300">
            Add new products to store catalog and attach physical 13.56MHz RFID tags using the manual scanner interface.
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-6 py-3 rounded-xl shadow-lg transition-all flex items-center space-x-2 text-sm flex-shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Launch RFID Product Addition Scanner</span>
        </button>
      </div>

      {/* Add Product Modal */}
      <AddProductModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onProductAdded={loadAdminData}
      />
    </div>
  );
};

export default AdminDashboardPage;
