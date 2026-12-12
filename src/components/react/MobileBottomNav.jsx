import React, { useEffect, useState } from 'react';
import { useStore } from '@nanostores/react';
import { Home, LayoutGrid, Package, User } from 'lucide-react';
import { userStore } from '../../store/authStore.js';

/**
 * App-style bottom tab bar for phones (hidden from lg up). Used on the storefront and the customer
 * dashboard. Signed-out visitors' Orders/Account tabs go to the login page.
 */
export default function MobileBottomNav({ currentPath = '/' }) {
  const user = useStore(userStore);
  // The session lives in localStorage (unknown to the server): apply it after hydration
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const isCustomer = hydrated && user?.isLoggedIn && user?.role !== 'Admin';
  const loginTo = (path) => `/login?redirect=${encodeURIComponent(path)}`;
  const path = currentPath.replace(/\/+$/, '') || '/';

  // Checkout stays focused and has its own sticky pay bar at the bottom of the screen
  if (path.startsWith('/checkout')) return null;

  const tabs = [
    { key: 'home', label: 'Home', href: '/', icon: Home, active: path === '/' },
    { key: 'shop', label: 'Shop', href: '/shop', icon: LayoutGrid, active: path.startsWith('/shop') },
    {
      key: 'orders',
      label: 'Orders',
      href: isCustomer ? '/dashboard/orders' : loginTo('/dashboard/orders'),
      icon: Package,
      active: path.startsWith('/dashboard/orders') || path.startsWith('/orders'),
    },
    {
      key: 'account',
      label: 'Account',
      href: isCustomer ? '/dashboard' : loginTo('/dashboard'),
      icon: User,
      active: path === '/dashboard' || (path.startsWith('/dashboard/') && !path.startsWith('/dashboard/orders')) || path.startsWith('/login'),
    },
  ];

  return (
    <>
      {/* Spacer so page content and the footer aren't hidden behind the fixed bar */}
      <div className="h-16 lg:hidden" aria-hidden="true" />
      <nav
        aria-label="Primary"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_-8px_rgba(15,23,42,0.15)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="grid grid-cols-4 h-16">
          {tabs.map(({ key, label, href, icon: Icon, active }) => (
            <li key={key}>
              <a
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative h-full flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
                  active ? 'text-brand-600' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {active && <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full bg-brand-600" />}
                <span className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} />
                </span>
                <span>{label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
