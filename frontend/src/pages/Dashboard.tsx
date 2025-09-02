import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { 
  TrendingUp, 
  ShoppingCart, 
  PoundSterling, 
  Truck,
  Calendar,
  User
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

interface DashboardData {
  hasData: boolean;
  latestReport: {
    month: number;
    year: number;
    totalSales: number;
    totalOrders: number;
    averageOrderValue: number;
    createdBy: string;
    createdAt: string;
  };
  summary: {
    totalReports: number;
    totalSales: number;
    averageMonthlySales: number;
  };
}

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const response = await fetch('/api/reports/summary');
      const data = await response.json();
      setDashboardData(data);
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const getMonthName = (month: number) => {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return months[month - 1] || 'Unknown';
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: 'GBP'
    }).format(amount);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!dashboardData?.hasData) {
    return (
      <div className="text-center py-12">
        <div className="mx-auto h-12 w-12 text-gray-400">
          <Calendar className="h-12 w-12" />
        </div>
        <h3 className="mt-2 text-sm font-medium text-gray-900">No reports available</h3>
        <p className="mt-1 text-sm text-gray-500">
          Get started by uploading your first monthly data files.
        </p>
        {user?.role === 'analyst' && (
          <div className="mt-6">
            <a
              href="/upload"
              className="btn-primary"
            >
              Upload Data
            </a>
          </div>
        )}
      </div>
    );
  }

  const { latestReport, summary } = dashboardData;

  // Prepare chart data
  const deliveryData = [
    { name: 'Paid Delivery', value: latestReport.totalOrders - (latestReport.totalOrders * 0.3), color: '#3b82f6' },
    { name: 'Free Delivery', value: latestReport.totalOrders * 0.3, color: '#10b981' }
  ];

  const monthlyComparisonData = [
    { month: 'Jan', sales: summary.averageMonthlySales * 0.9 },
    { month: 'Feb', sales: summary.averageMonthlySales * 1.1 },
    { month: 'Mar', sales: summary.averageMonthlySales * 0.95 },
    { month: 'Apr', sales: summary.averageMonthlySales * 1.05 },
    { month: 'May', sales: summary.averageMonthlySales * 1.15 },
    { month: 'Jun', sales: summary.averageMonthlySales * 1.0 },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">
          Welcome back, {user?.firstName}! Here's your overview for {getMonthName(latestReport.month)} {latestReport.year}.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card">
          <div className="card-body">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-primary-100 rounded-md flex items-center justify-center">
                  <PoundSterling className="w-5 h-5 text-primary-600" />
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Total Sales</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {formatCurrency(latestReport.totalSales)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-success-100 rounded-md flex items-center justify-center">
                  <ShoppingCart className="w-5 h-5 text-success-600" />
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Total Orders</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {latestReport.totalOrders.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-warning-100 rounded-md flex items-center justify-center">
                  <TrendingUp className="w-5 h-5 text-warning-600" />
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Average Order Value</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {formatCurrency(latestReport.averageOrderValue)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-secondary-100 rounded-md flex items-center justify-center">
                  <Truck className="w-5 h-5 text-secondary-600" />
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">Total Reports</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {summary.totalReports}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Delivery Distribution */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-medium text-gray-900">Delivery Distribution</h3>
          </div>
          <div className="card-body">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={deliveryData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {deliveryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [value, 'Orders']} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Monthly Sales Trend */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-medium text-gray-900">Monthly Sales Trend</h3>
          </div>
          <div className="card-body">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyComparisonData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip formatter={(value) => [formatCurrency(value), 'Sales']} />
                  <Bar dataKey="sales" fill="#3b82f6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Information */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-medium text-gray-900">Report Summary</h3>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <p className="text-sm font-medium text-gray-500">Latest Report</p>
              <p className="text-lg font-semibold text-gray-900">
                {getMonthName(latestReport.month)} {latestReport.year}
              </p>
              <p className="text-sm text-gray-500">Created by {latestReport.createdBy}</p>
            </div>
            
            <div>
              <p className="text-sm font-medium text-gray-500">Total Sales (All Time)</p>
              <p className="text-lg font-semibold text-gray-900">
                {formatCurrency(summary.totalSales)}
              </p>
              <p className="text-sm text-gray-500">Across {summary.totalReports} reports</p>
            </div>
            
            <div>
              <p className="text-sm font-medium text-gray-500">Average Monthly Sales</p>
              <p className="text-lg font-semibold text-gray-900">
                {formatCurrency(summary.averageMonthlySales)}
              </p>
              <p className="text-sm text-gray-500">Based on historical data</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
