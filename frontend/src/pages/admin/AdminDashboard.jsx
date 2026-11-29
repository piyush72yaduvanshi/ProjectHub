/**
 * Admin Dashboard Page
 * Platform overview with key statistics
 */

import React, { useState, useEffect } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import StatCard from '../../components/admin/StatCard';
import { adminDashboardService } from '../../api/adminApi';
import {
  Building2,
  Users,
  FolderKanban,
  CheckCircle2,
  CreditCard,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

export default function AdminDashboard() {
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await adminDashboardService.getSummary();

      if (response.success && response.data.statistics) {
        setStatistics(response.data.statistics);
      } else {
        setError('Failed to load dashboard statistics');
      }
    } catch (err) {
      console.error('Dashboard API error:', err);
      setError(err.message || 'Unable to load dashboard statistics');
    } finally {
      setLoading(false);
    }
  };

  // Fetch dashboard statistics
  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleRetry = () => {
    fetchDashboardData();
  };

  return (
    <AdminLayout>
      <div className="p-6 max-w-7xl mx-auto">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-100 mb-2">
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-400">
            Platform overview and key statistics
          </p>
        </div>

        {/* Error State */}
        {error && (
          <div className="mb-6 bg-rose-500/10 border border-rose-500/20 rounded-xl p-6">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <AlertCircle className="w-6 h-6 text-rose-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-rose-400 mb-2">
                  Unable to load dashboard statistics
                </h3>
                <p className="text-sm text-rose-400/80 mb-4">{error}</p>
                <button
                  onClick={handleRetry}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Total Companies */}
          <StatCard
            title="Total Companies"
            value={loading ? '—' : statistics?.totalCompanies ?? 0}
            icon={Building2}
            loading={loading}
          />

          {/* Active Companies */}
          <StatCard
            title="Active Companies"
            value={loading ? '—' : statistics?.activeCompanies ?? 0}
            icon={CheckCircle2}
            loading={loading}
          />

          {/* Total Users */}
          <StatCard
            title="Total Users"
            value={loading ? '—' : statistics?.totalUsers ?? 0}
            icon={Users}
            loading={loading}
          />

          {/* Total Projects */}
          <StatCard
            title="Total Projects"
            value={loading ? '—' : statistics?.totalProjects ?? 0}
            icon={FolderKanban}
            loading={loading}
          />

          {/* Active Subscriptions */}
          <StatCard
            title="Active Subscriptions"
            value={loading ? '—' : statistics?.activeSubscriptions ?? 0}
            icon={CreditCard}
            loading={loading}
          />
        </div>
      </div>
    </AdminLayout>
  );
}
