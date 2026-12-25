'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useState } from 'react';

export default function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  function handleLogout() {
    logout();
    router.push('/');
  }

  const navLinks = [
    { href: '/match/demo', label: '🏏 Live Match' },
    { href: '/match/demo/predictions', label: '🎯 Predict' },
    { href: '/leaderboard', label: '🏆 Leaderboard' },
    { href: '/match/demo/chat', label: '💬 Fan Chat' },
    { href: '/match/demo/ask', label: '🤖 Ask AI' },
    ...(user?.role === 'admin' ? [{ href: '/admin', label: '⚙️ Admin' }] : []),
  ];

  return (
    <nav className="border-b border-[#1e2d45] bg-[#0d1526] sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <span className="text-2xl">🏏</span>
            <span className="font-bold text-xl text-white">
              Krik<span className="text-green-400">Buzz</span>
              <span className="text-xs ml-1 text-green-400 animate-live font-normal">● LIVE</span>
            </span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map(l => (
              <Link
                key={l.href}
                href={l.href}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  pathname === l.href
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-[#111827]'
                }`}
              >
                {l.label}
              </Link>
            ))}
          </div>

          {/* Auth */}
          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                <span className="text-sm text-slate-400">
                  <span className={`inline-block w-2 h-2 rounded-full mr-1 ${user.role === 'admin' ? 'bg-yellow-400' : 'bg-green-400'}`} />
                  {user.name}
                </span>
                <button onClick={handleLogout} className="btn-ghost text-sm py-1.5 px-3">
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="btn-ghost text-sm py-1.5 px-3">Login</Link>
                <Link href="/register" className="btn-primary text-sm py-1.5 px-4">Sign Up</Link>
              </>
            )}
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="md:hidden p-2 rounded-lg text-slate-400 hover:text-white"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {menuOpen
                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              }
            </svg>
          </button>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="md:hidden py-3 border-t border-[#1e2d45] animate-slide-top">
            {navLinks.map(l => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMenuOpen(false)}
                className={`block px-4 py-2.5 text-sm rounded-lg mb-1 ${
                  pathname === l.href ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-[#111827]'
                }`}
              >
                {l.label}
              </Link>
            ))}
            <div className="border-t border-[#1e2d45] pt-3 mt-2 flex gap-2 px-1">
              {user ? (
                <button onClick={handleLogout} className="btn-ghost text-sm flex-1">Logout ({user.name})</button>
              ) : (
                <>
                  <Link href="/login" onClick={() => setMenuOpen(false)} className="btn-ghost text-sm flex-1 text-center">Login</Link>
                  <Link href="/register" onClick={() => setMenuOpen(false)} className="btn-primary text-sm flex-1 text-center">Sign Up</Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
