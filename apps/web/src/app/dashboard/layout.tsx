'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  Calculator,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileCheck2,
  FileText,
  FolderLock,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { ShieldLogo } from '@/components/ui/ShieldLogo';
import { useToast } from '@/components/Providers';
import { apiFetch } from '@/lib/api';

interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: { name: string; description: string };
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Overview',
    icon: LayoutDashboard,
    roles: ['POLICYHOLDER', 'AGENT', 'UNDERWRITER', 'CLAIMS_OFFICER', 'FINANCE_OFFICER', 'ADMIN'],
  },
  {
    href: '/dashboard/policies',
    label: 'Policies',
    icon: Shield,
    roles: ['POLICYHOLDER', 'AGENT', 'UNDERWRITER', 'ADMIN'],
  },
  {
    href: '/dashboard/quotes',
    label: 'Quotes & Underwriting',
    icon: Calculator,
    roles: ['POLICYHOLDER', 'AGENT', 'UNDERWRITER', 'ADMIN'],
  },
  {
    href: '/dashboard/claims',
    label: 'Claims & Appeals',
    icon: FileCheck2,
    roles: ['POLICYHOLDER', 'AGENT', 'CLAIMS_OFFICER', 'ADMIN'],
  },
  {
    href: '/dashboard/settlements',
    label: 'Settlements & Payouts',
    icon: CreditCard,
    roles: ['FINANCE_OFFICER', 'CLAIMS_OFFICER', 'ADMIN'],
  },
  {
    href: '/dashboard/customers',
    label: 'Customers',
    icon: Users,
    roles: ['AGENT', 'UNDERWRITER', 'ADMIN'],
  },
  {
    href: '/dashboard/documents',
    label: 'Secure Documents',
    icon: FolderLock,
    roles: ['POLICYHOLDER', 'AGENT', 'UNDERWRITER', 'CLAIMS_OFFICER', 'FINANCE_OFFICER', 'ADMIN'],
  },
  {
    href: '/dashboard/analytics',
    label: 'Claims Analytics',
    icon: BarChart3,
    roles: ['UNDERWRITER', 'CLAIMS_OFFICER', 'FINANCE_OFFICER', 'ADMIN'],
  },
  {
    href: '/dashboard/admin',
    label: 'Governance & Audit',
    icon: Settings,
    roles: ['ADMIN', 'UNDERWRITER', 'FINANCE_OFFICER'],
  },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { addToast } = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: user, isLoading, isError } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<CurrentUser>('/auth/me'),
    retry: false,
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<Array<{ id: string; title: string; message: string; isRead: boolean }>>('/notifications'),
    enabled: Boolean(user),
  });

  if (!isLoading && (isError || !user)) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-md w-full text-center space-y-4 shadow-sm">
          <ShieldLogo className="w-10 h-10 mx-auto" />
          <h2 className="text-xl font-bold text-[#102A43]">Session Required</h2>
          <p className="text-sm text-slate-600">
            Please sign in with one of the InsureCore role accounts to access this portal.
          </p>
          <Link
            href="/login"
            className="inline-block w-full py-2.5 rounded-lg bg-[#2563EB] text-white font-semibold text-sm"
          >
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  const roleName = user?.role?.name || 'POLICYHOLDER';
  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(roleName));
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  async function handleLogout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    addToast('Signed out', 'info');
    router.push('/login');
  }

  const breadcrumb = pathname
    .split('/')
    .filter(Boolean)
    .map((seg) => seg.charAt(0).toUpperCase() + seg.slice(1))
    .join(' / ');

  return (
    <div className="min-h-screen flex bg-[#F4F7FB]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 lg:static bg-[#102A43] text-white flex flex-col transition-all duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            <ShieldLogo className="w-8 h-8 shrink-0" />
            {!collapsed && <span className="font-bold text-lg tracking-tight">InsureCore</span>}
          </Link>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:inline-flex p-1.5 rounded-lg hover:bg-white/10 text-blue-200"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-blue-200 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="h-16 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100 text-slate-600"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-500 flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-400 hidden sm:inline" />
              <span>{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative">
              <button
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative p-2 rounded-lg hover:bg-slate-100 text-slate-600"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-lg p-3 z-50 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                    Notifications
                  </p>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500 px-1 py-2">No notifications yet.</p>
                  ) : (
                    notifications.slice(0, 5).map((n) => (
                      <div key={n.id} className="p-2 rounded-lg bg-slate-50 text-xs">
                        <p className="font-semibold text-[#102A43]">{n.title}</p>
                        <p className="text-slate-600 mt-0.5">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-[#102A43] text-white flex items-center justify-center text-xs font-bold">
                {user?.firstName?.[0]}
                {user?.lastName?.[0]}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-[#102A43]">
                  {user?.firstName} {user?.lastName}
                </p>
                <p className="text-[11px] font-medium text-[#2563EB]">{roleName.replace(/_/g, ' ')}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
