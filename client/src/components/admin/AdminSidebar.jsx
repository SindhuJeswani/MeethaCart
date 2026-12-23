import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  UserCheck,
  FolderTree,
  Users,
  Cake,
  ArrowLeft,
  ShoppingBag,
  ShieldAlert,
  Settings
} from 'lucide-react';
import Logo from '../common/Logo';
import { slideInLeft, buttonTap } from '../../animations/motion';

const AdminSidebar = ({ pendingCount = 0 }) => {
  const navItems = [
    {
      to: '/admin/dashboard',
      label: 'Overview',
      icon: LayoutDashboard
    },
    {
      to: '/admin/sellers',
      label: 'Sellers',
      icon: UserCheck,
      badge: pendingCount > 0 ? pendingCount : null
    },
    {
      to: '/admin/categories',
      label: 'Categories',
      icon: FolderTree
    },
    {
      to: '/admin/item-reviews',
      label: 'Item Reviews',
      icon: Cake
    },
    {
      to: '/admin/users',
      label: 'Users',
      icon: Users
    },
    {
      to: '/admin/orders',
      label: 'Orders',
      icon: ShoppingBag
    },
    {
      to: '/admin/moderation',
      label: 'Moderation',
      icon: ShieldAlert
    },
    {
      to: '/admin/settings',
      label: 'Settings',
      icon: Settings
    }
  ];

  return (
    <motion.aside
      variants={slideInLeft}
      initial="hidden"
      animate="visible"
      className="w-full md:w-60 border-b md:border-b-0 md:border-r border-bakery-200 bg-white p-4 flex flex-col justify-between shrink-0"
    >
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="px-2 pt-2">
            <Logo variant="dark" size={32} wordmarkText="Admin" to="/admin/dashboard" />
        </div>

        {/* Navigation List */}
        <nav className="grid grid-cols-2 md:grid-cols-1 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center justify-between h-9 px-2 rounded-lg text-sm transition-colors duration-150 ${
                    isActive
                      ? 'bg-chocolate text-white font-semibold'
                      : 'text-chocolate font-medium hover:bg-bakery-100'
                  }`
                }
              >
                <>
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </div>

                    {item.badge && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 flex items-center justify-center">
                        {item.badge}
                      </span>
                    )}
                  </>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Return to Marketplace Footer */}
      <div className="hidden md:block pt-4 px-2 border-t border-bakery-200 mt-6">
        <motion.div whileTap={buttonTap}>
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-medium text-chocolate hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Site</span>
          </Link>
        </motion.div>
      </div>
    </motion.aside>
  );
};

export default AdminSidebar;
