import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Package, Radio, Plus, Edit2, Trash2, Search, Filter, AlertTriangle, CheckCircle, RefreshCw, Loader2, ArrowUpRight, DollarSign, TrendingUp, Users, FileText, Download, Briefcase, Zap } from 'lucide-react';
import { getProducts, updateProduct, deleteProduct } from '../services/productService';
import AddProductModal from '../components/admin/AddProductModal';
import toast from 'react-hot-toast';
import { adminService } from '../services/adminService';
import AdminDashboardPage from './AdminDashboardPage';
import AllOrdersTab from '../components/admin/AllOrdersTab';

/**
 * InventoryPage Component
 * Dedicated workspace for Inventory Managers & Store Staff:
 * 1) Stock levels & Manual RFID Tag pairing scanner
 * 2) Monthly Financial Stats - Sales, Profit, Employee Salaries, and Operational Costs
 */
const InventoryPage = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory', 'financials', 'orders' or 'live'
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Initial Mock Financial Data for Store Inventory Management
  const [employees, setEmployees] = useState([
    { id: 1, name: 'Rahul Sharma', role: 'Inventory Lead Manager', salary: 35000, status: 'Paid', date: '2026-09-01' },
    { id: 2, name: 'Priya Verma', role: 'Supermarket Cashier Supervisor', salary: 28000, status: 'Paid', date: '2026-09-01' },
    { id: 3, name: 'Amit Kumar', role: 'RFID Hardware Maintenance Eng.', salary: 32000, status: 'Paid', date: '2026-09-01' },
    { id: 4, name: 'Suresh Patel', role: 'Stock Replenishment Assistant', salary: 22000, status: 'Pending', date: '2026-09-01' },
  ]);

  const [expenses, setExpenses] = useState([
    { id: 1, category: 'Store Utilities', description: 'Electricity & Cooling Air Conditioning', amount: 14500, date: '2026-09-15' },
    { id: 2, category: 'RFID Tag Purchases', description: 'Batch 500x 13.56 MHz RFID Microchips', amount: 8500, date: '2026-09-10' },
    { id: 3, category: 'Logistics & Transport', description: 'Supermarket Stock Inward Delivery', amount: 6200, date: '2026-09-18' },
  ]);

  const [newEmployeeName, setNewEmployeeName] = useState('');
  const [newEmployeeRole, setNewEmployeeRole] = useState('');
  const [newEmployeeSalary, setNewEmployeeSalary] = useState('');
  const [isPayrollModalOpen, setIsPayrollModalOpen] = useState(false);

  // Fetch products catalog
  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['inventory-products', { search: searchTerm, category: categoryFilter }],
    queryFn: () => getProducts({ search: searchTerm, category: categoryFilter, limit: 200 }),
  });

  const products = data?.products || [];

  // Real sales figures from completed orders (last 30 days)
  const { data: sales } = useQuery({
    queryKey: ['sales-summary'],
    queryFn: () => adminService.getSalesSummary(30),
    refetchInterval: 30000,
  });

  // Stock update mutation
  const stockMutation = useMutation({
    mutationFn: ({ id, newStock }) => updateProduct(id, { stock: newStock }),
    onSuccess: () => {
      queryClient.invalidateQueries(['inventory-products']);
      toast.success('Stock level updated');
    },
    onError: (err) => {
      toast.error(err.message || 'Failed to update stock');
    }
  });

  // Delete product mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => deleteProduct(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['inventory-products']);
      toast.success('Product removed from inventory');
    },
    onError: (err) => {
      toast.error(err.message || 'Failed to delete product');
    }
  });

  const handleStockChange = (product, change) => {
    const updatedStock = Math.max(0, (product.stock || 0) + change);
    stockMutation.mutate({ id: product._id, newStock: updatedStock });
  };

  const handleDelete = (product) => {
    if (window.confirm(`Are you sure you want to delete "${product.name}" from inventory?`)) {
      deleteMutation.mutate(product._id);
    }
  };

  const handleAddEmployee = (e) => {
    e.preventDefault();
    if (!newEmployeeName || !newEmployeeSalary) {
      toast.error('Please enter employee name and salary');
      return;
    }
    const newEmp = {
      id: Date.now(),
      name: newEmployeeName,
      role: newEmployeeRole || 'Store Staff',
      salary: Number(newEmployeeSalary),
      status: 'Paid',
      date: new Date().toISOString().split('T')[0]
    };
    setEmployees([...employees, newEmp]);
    setNewEmployeeName('');
    setNewEmployeeRole('');
    setNewEmployeeSalary('');
    setIsPayrollModalOpen(false);
    toast.success(`Added ${newEmp.name} to monthly payroll!`);
  };

  // Metrics calculations
  const totalStockCount = products.reduce((acc, p) => acc + (p.stock || 0), 0);
  const lowStockCount = products.filter((p) => (p.stock || 0) < 5).length;
  const totalRfidTagsCount = products.reduce((acc, p) => acc + (p.rfidTags?.length || 0), 0);

  // Monthly Financial Stats calculations
  const grossMonthlySales = sales?.revenue || 0;
  const cogs = sales?.cogs || 0;
  const totalSalaries = employees.reduce((acc, e) => acc + e.salary, 0);
  const totalOperational = expenses.reduce((acc, e) => acc + e.amount, 0);
  const totalExpenses = cogs + totalSalaries + totalOperational;
  const netProfit = grossMonthlySales - totalExpenses;
  const profitMargin = grossMonthlySales > 0 ? ((netProfit / grossMonthlySales) * 100).toFixed(1) : '0.0';
  const isLoss = netProfit < 0;

  // CSV Export
  const exportFinancialReport = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Category,Description,Amount (INR)\n";
    csvContent += `Gross Sales Revenue,Total Supermarket Sales,${grossMonthlySales}\n`;
    csvContent += `COGS (Cost of Goods),Inventory Wholesale Purchases,${cogs}\n`;
    csvContent += `Employee Payroll,Total Monthly Salaries,${totalSalaries}\n`;
    csvContent += `Operational Expenses,Utilities & RFID Logistics,${totalOperational}\n`;
    csvContent += `NET MONTHLY PROFIT,Net Margin (${profitMargin}%),${netProfit}\n\n`;

    csvContent += "Employee Name,Role,Salary (INR),Status\n";
    employees.forEach(e => {
      csvContent += `"${e.name}","${e.role}",${e.salary},${e.status}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Monthly_Financial_Report_${new Date().toISOString().slice(0,7)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Monthly Financial Report CSV downloaded!');
  };

  return (
    <div className="mx-auto max-w-7xl space-y-3 sm:space-y-8">
      
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Shop dashboard</h1>
            <span className="hidden sm:flex bg-brand-50 text-brand-700 text-xs font-semibold px-3 py-1 rounded-full uppercase items-center space-x-1 border border-brand-200">
              <Package className="w-3.5 h-3.5" />
              <span>Manager POV</span>
            </span>
          </div>
          <p className="mt-1 hidden text-sm text-slate-500 sm:block">
            <span className="hidden sm:inline">Manage stock levels, physical RFID tag pairing, and track monthly sales, profit & employee salaries</span>
          </p>
        </div>

        <div className={`${activeTab === 'live' || activeTab === 'orders' ? 'hidden ' : ''}flex w-full items-center gap-2 sm:w-auto`}>
          {activeTab === 'live' || activeTab === 'orders' ? null : activeTab === 'inventory' ? (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="btn-primary flex-1 sm:flex-none"
            >
              <Plus className="w-4 h-4" />
              <span>Add product</span>
            </button>
          ) : (
            <button
              onClick={exportFinancialReport}
              className="btn-primary flex-1 sm:flex-none"
            >
              <Download className="w-4 h-4" />
              <span>Export report (CSV)</span>
            </button>
          )}

          <button
            onClick={() => refetch()}
            className="shrink-0 rounded-xl border border-slate-200 bg-white p-3 text-slate-500 transition-colors hover:text-brand-600"
            title="Refresh View"
          >
            <RefreshCw className={`w-5 h-5 ${isRefetching ? 'animate-spin text-brand-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Mode Navigation Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white/70 p-1 sm:flex sm:max-w-2xl">
        <button
          type="button"
          onClick={() => setActiveTab('inventory')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition-colors sm:flex-1 sm:px-4 ${
            activeTab === 'inventory' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Package className="h-4 w-4 shrink-0" />
          <span>Stock & RFID</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('financials')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition-colors sm:flex-1 sm:px-4 ${
            activeTab === 'financials' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <TrendingUp className="h-4 w-4 shrink-0" />
          <span>Sales & profit</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition-colors sm:flex-1 sm:px-4 ${
            activeTab === 'orders' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileText className="h-4 w-4 shrink-0" />
          <span>All orders</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition-colors sm:flex-1 sm:px-4 ${
            activeTab === 'live' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Zap className="h-4 w-4 shrink-0" />
          <span>Live store</span>
        </button>
      </div>

      {activeTab === 'live' ? (
        <AdminDashboardPage embedded />
      ) : activeTab === 'orders' ? (
        <AllOrdersTab />
      ) : activeTab === 'inventory' ? (
        /* TAB 1: STOCK & RFID CATALOG */
        <>
          {/* Metrics Summary Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-6">
            <div className="glass-card p-3 sm:p-6 rounded-2xl flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">Total stock</p>
                <h3 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{totalStockCount}</h3>
                <p className="mt-1 hidden text-xs text-slate-400 sm:block">{products.length} product types</p>
              </div>
              <div className="hidden rounded-2xl bg-brand-50 p-3.5 text-brand-600 sm:block">
                <Package className="w-7 h-7" />
              </div>
            </div>

            <div className="glass-card p-3 sm:p-6 rounded-2xl flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">Low stock</p>
                <h3 className="mt-1 text-2xl font-bold text-amber-600 sm:text-3xl">{lowStockCount}</h3>
                <p className="mt-1 hidden text-xs font-semibold text-amber-600/80 sm:block">Under 5 units left</p>
              </div>
              <div className="hidden rounded-2xl bg-amber-100 p-3.5 text-amber-600 sm:block">
                <AlertTriangle className="w-7 h-7" />
              </div>
            </div>

            <div className="glass-card p-3 sm:p-6 rounded-2xl flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">RFID tags</p>
                <h3 className="mt-1 text-2xl font-bold text-brand-600 sm:text-3xl">{totalRfidTagsCount}</h3>
                <p className="mt-1 hidden text-xs font-semibold text-brand-600/80 sm:block">Paired 13.56 MHz tags</p>
              </div>
              <div className="hidden rounded-2xl bg-brand-50 p-3.5 text-brand-600 sm:block">
                <Radio className="w-7 h-7 animate-pulse" />
              </div>
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="glass-card p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Search inventory by product name, RFID tag, or brand..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none text-sm bg-white"
              />
            </div>

            <div className="flex items-center space-x-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="border border-slate-200 rounded-xl py-2 pl-3 pr-8 focus:ring-2 focus:ring-brand-500 outline-none text-sm bg-white text-slate-700 font-semibold"
              >
                <option value="">All Categories</option>
                <option value="Electronics">Electronics</option>
                <option value="Clothing">Clothing</option>
                <option value="Groceries">Groceries</option>
                <option value="Home & Kitchen">Home & Kitchen</option>
                <option value="Fashion & Accessories">Fashion & Accessories</option>
              </select>
            </div>
          </div>

          {/* Inventory Stock Table */}
          <div className="glass-card rounded-2xl overflow-hidden">
            {isLoading ? (
              <div className="p-16 text-center">
                <Loader2 className="w-10 h-10 text-brand-600 animate-spin mx-auto mb-3" />
                <p className="text-slate-500 font-medium">Loading inventory catalog...</p>
              </div>
            ) : products.length === 0 ? (
              <div className="p-16 text-center text-slate-500">
                <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <p className="text-lg font-bold text-slate-800">No inventory products found</p>
                <p className="text-xs text-slate-400 mt-1">Add items using the Manual RFID Scanner button above.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100/70 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                      <th className="p-4">Product & Info</th>
                      <th className="p-4">Category & Brand</th>
                      <th className="p-4">Price (₹ INR)</th>
                      <th className="p-4">Stock Quantity</th>
                      <th className="p-4">RFID Tag Chips</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {products.map((product) => {
                      const imgUrl = product.images?.[0]?.url;
                      const isLow = (product.stock || 0) < 5;
                      return (
                        <tr key={product._id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-4">
                            <div className="flex items-center space-x-3">
                              <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex-shrink-0 flex items-center justify-center">
                                {imgUrl ? (
                                  <img src={imgUrl} alt={product.name} className="w-full h-full object-cover" />
                                ) : (
                                  <Package className="w-6 h-6 text-slate-400" />
                                )}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900">{product.name}</p>
                                <p className="text-xs text-slate-400 truncate max-w-xs">{product.description || 'No description'}</p>
                              </div>
                            </div>
                          </td>

                          <td className="p-4">
                            <span className="bg-slate-100 text-slate-700 text-xs px-2.5 py-1 rounded-lg font-semibold">
                              {product.category}
                            </span>
                            <p className="text-xs text-slate-400 mt-1">{product.brand || 'Generic'}</p>
                          </td>

                          <td className="p-4 font-bold text-slate-900">
                            ₹{product.price?.toFixed(2) || '0.00'}
                          </td>

                          <td className="p-4">
                            <div className="flex items-center space-x-2">
                              <button
                                type="button"
                                onClick={() => handleStockChange(product, -1)}
                                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors"
                              >
                                -
                              </button>
                              <span className={`font-extrabold text-sm px-2 ${isLow ? 'text-amber-600' : 'text-slate-800'}`}>
                                {product.stock || 0}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleStockChange(product, 1)}
                                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center transition-colors"
                              >
                                +
                              </button>
                            </div>
                            {isLow && (
                              <span className="text-[10px] font-bold text-amber-600 flex items-center space-x-1 mt-1">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Low Stock</span>
                              </span>
                            )}
                          </td>

                          <td className="p-4">
                            {(!product.rfidTags || product.rfidTags.length === 0) ? (
                              <span className="text-xs text-slate-400 italic">No RFID tag paired</span>
                            ) : (
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {product.rfidTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-mono px-2 py-0.5 rounded-md flex items-center space-x-1"
                                  >
                                    <Radio className="w-2.5 h-2.5 text-indigo-500" />
                                    <span>{tag}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="p-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDelete(product)}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                              title="Delete Product"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* TAB 2: MONTHLY PROFITABILITY, SALES & EMPLOYEE SALARIES */
        <div className="space-y-8">
          {/* Executive Financial Summary Grid */}
          <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
            
            <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-l-4 border-emerald-500">
              <p className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Sales Revenue (last 30 days)</p>
              <h3 className="text-lg sm:text-3xl font-bold text-slate-900 mt-2 whitespace-nowrap">₹{grossMonthlySales.toLocaleString('en-IN')}</h3>
              <p className="text-xs text-emerald-600 font-bold mt-1 flex items-center space-x-1">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{sales?.orders || 0} orders &middot; {sales?.itemsSold || 0} items sold</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Cost of goods: ₹{cogs.toLocaleString('en-IN')}{sales?.cogsEstimated ? ' (estimated at 70% where no cost price is set)' : ''}
              </p>
            </div>

            <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-l-4 border-indigo-500">
              <p className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Employee Payroll (Salaries)</p>
              <h3 className="text-lg sm:text-3xl font-bold text-slate-900 mt-2 whitespace-nowrap">₹{totalSalaries.toLocaleString('en-IN')}</h3>
              <p className="text-xs text-indigo-600 font-bold mt-1">{employees.length} Active Staff Members</p>
            </div>

            <div className="glass-card p-4 sm:p-6 rounded-2xl sm:rounded-3xl border-l-4 border-amber-500">
              <p className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">Store Operational Expenses</p>
              <h3 className="text-lg sm:text-3xl font-bold text-slate-900 mt-2 whitespace-nowrap">₹{totalOperational.toLocaleString('en-IN')}</h3>
              <p className="text-xs text-amber-600 font-bold mt-1">Utilities, Transport & RFID Tags</p>
            </div>

            <div className={`glass-card p-6 rounded-3xl text-white border-l-4 bg-gradient-to-br ${isLoss ? 'from-rose-900 to-slate-950 border-rose-400' : 'from-emerald-900 to-slate-950 border-emerald-400'}`}>
              <p className={`text-xs font-extrabold uppercase tracking-wider ${isLoss ? 'text-rose-300' : 'text-emerald-300'}`}>{isLoss ? 'NET MONTHLY LOSS' : 'NET MONTHLY PROFIT'}</p>
              <h3 className="mt-2 whitespace-nowrap text-lg font-bold text-white sm:text-3xl">{isLoss ? '-' : ''}₹{Math.abs(netProfit).toLocaleString('en-IN')}</h3>
              <p className={`text-xs font-black mt-1 ${isLoss ? 'text-rose-300' : 'text-emerald-400'}`}>Margin: {profitMargin}%</p>
            </div>
          </div>

          {/* Best sellers (real orders) */}
          <div className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200">
            <h3 className="text-xl font-extrabold text-slate-900 mb-4">Top Selling Products (last 30 days)</h3>
            {(sales?.topProducts || []).length === 0 ? (
              <p className="text-sm text-slate-500">No completed orders yet. Sales will appear here after customers check out.</p>
            ) : (
              <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase text-slate-500 border-b border-slate-200">
                    <th className="py-2">Product</th><th className="py-2">Units sold</th><th className="py-2">Revenue</th><th className="py-2">Gross profit</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.topProducts.map((p) => (
                    <tr key={p.name} className="border-b border-slate-100">
                      <td className="py-2 font-bold text-slate-800">{p.name}</td>
                      <td className="py-2">{p.qty}</td>
                      <td className="py-2">₹{p.revenue.toLocaleString('en-IN')}</td>
                      <td className={`py-2 font-bold ${p.profit < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>₹{p.profit.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>

          {/* Employee Salary Roster Section */}
          <div className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900 flex items-center space-x-2">
                  <Users className="w-5 h-5 text-indigo-600" />
                  <span>Employee Payroll & Salary Register</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">Manage monthly staff compensation and payment tracking</p>
              </div>

              <button
                type="button"
                onClick={() => setIsPayrollModalOpen(true)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-sm transition-all flex items-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Staff Payroll</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <th className="p-3.5">Employee Name</th>
                    <th className="p-3.5">Role / Designation</th>
                    <th className="p-3.5">Monthly Salary (₹ INR)</th>
                    <th className="p-3.5">Payment Date</th>
                    <th className="p-3.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3.5 font-bold text-slate-900">{emp.name}</td>
                      <td className="p-3.5 text-slate-600 font-medium">{emp.role}</td>
                      <td className="p-3.5 font-black text-slate-900">₹{emp.salary.toLocaleString('en-IN')}</td>
                      <td className="p-3.5 text-xs text-slate-400 font-mono">{emp.date}</td>
                      <td className="p-3.5 text-right">
                        <span className={`text-xs font-extrabold px-3 py-1 rounded-full ${
                          emp.status === 'Paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {emp.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Operational Expenses Breakdown */}
          <div className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200">
            <h3 className="text-xl font-extrabold text-slate-900 flex items-center space-x-2 mb-4">
              <Zap className="w-5 h-5 text-amber-600" />
              <span>Store Operational Expenses Log</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {expenses.map((exp) => (
                <div key={exp.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                  <div className="flex justify-between items-start">
                    <span className="text-[11px] font-extrabold uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md">
                      {exp.category}
                    </span>
                    <span className="font-black text-slate-900 text-sm">₹{exp.amount.toLocaleString('en-IN')}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 mt-2">{exp.description}</p>
                  <p className="text-[10px] text-slate-400 font-mono mt-1">{exp.date}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal for Adding Product */}
      <AddProductModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onProductAdded={() => refetch()}
      />

      {/* Modal for Adding Employee Payroll */}
      {isPayrollModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-xl font-extrabold text-slate-900">Add Staff Member to Monthly Payroll</h3>
            <form onSubmit={handleAddEmployee} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newEmployeeName}
                  onChange={(e) => setNewEmployeeName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-800 outline-none text-sm"
                  placeholder="e.g. Ramesh Chandra"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Role / Designation</label>
                <input
                  type="text"
                  value={newEmployeeRole}
                  onChange={(e) => setNewEmployeeRole(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 font-medium text-slate-800 outline-none text-sm"
                  placeholder="e.g. Inventory Associate"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Monthly Salary (₹ INR)</label>
                <input
                  type="number"
                  required
                  value={newEmployeeSalary}
                  onChange={(e) => setNewEmployeeSalary(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 font-black text-slate-900 outline-none text-sm"
                  placeholder="25000"
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPayrollModalOpen(false)}
                  className="flex-1 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-indigo-600 text-white font-extrabold rounded-xl text-xs shadow-md"
                >
                  Save Payroll Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryPage;

