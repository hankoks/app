'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import {
  LayoutDashboard,
  BookOpen,
  Columns3,
  User,
  BarChart3,
} from 'lucide-react';

const adminLinks = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/series', label: 'Series', icon: BookOpen },
  { href: '/kanban', label: 'Board', icon: Columns3 },
  { href: '/analytics', label: 'Stats', icon: BarChart3 },
  { href: '/profile', label: 'Profile', icon: User },
];

const memberLinks = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/kanban', label: 'Board', icon: Columns3 },
  { href: '/profile', label: 'Profile', icon: User },
];

export function MobileNav() {
  const pathname = usePathname();
  const { isAdmin } = useAuth();
  const links = isAdmin ? adminLinks : memberLinks;

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-background/90 backdrop-blur-xl safe-area-bottom">
      <div className="flex items-center justify-around h-16 px-2">
        {links.map((link) => {
          const isActive = pathname === link.href || pathname.startsWith(link.href + '/');
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                'flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-colors min-w-[56px]',
                isActive ? 'text-accent' : 'text-muted-foreground'
              )}
            >
              <link.icon className="h-5 w-5" />
              <span className="text-[10px] font-medium">{link.label}</span>
              {isActive && (
                <div className="h-0.5 w-4 rounded-full gradient-primary mt-0.5" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
