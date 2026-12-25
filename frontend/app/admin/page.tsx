'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { admin, AdminStats, User } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PageLoader, Spinner } from '@/components/ui/Spinner';

export default function AdminPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [simStatus, setSimStatus] = useState<'idle' | 'starting' | 'stopping'>('idle');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isLoading) return;
    if (!user || user.role !== 'admin') {
      router.replace('/login');
      return;
    }
    async function load() {
      try {
        const [s, u] = await Promise.all([admin.stats(), admin.users()]);
        setStats(s);
        setUsers(u.users);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user, isLoading, router]);

  async function handleSimulator(action: 'start' | 'stop') {
    setSimStatus(action === 'start' ? 'starting' : 'stopping');
    try {
      const res = await admin.simulator(action);
      setMessage(`Simulator ${res.status}`);
    } catch (e: unknown) {
      setMessage(e instanceof Error ? e.message : 'Error');
    } finally {
      setSimStatus('idle');
    }
  }

  async function handleRoleChange(userId: string, role: string) {
    try {
      const updated = await admin.updateRole(userId, role);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: updated.role } : u));
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Error updating role');
    }
  }

  async function refreshStats() {
    const s = await admin.stats();
    setStats(s);
  }

  if (isLoading || loading) return <PageLoader />;
  if (!user || user.role !== 'admin') return null;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">⚙️ Admin Dashboard</h1>
        <button onClick={refreshStats} className="btn-ghost text-sm">↻ Refresh</button>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Users', value: stats.users, icon: '👥' },
            { label: 'Matches', value: stats.matches, icon: '🏏' },
            { label: 'Deliveries', value: stats.deliveries, icon: '⚾' },
            { label: 'Predictions', value: stats.predictions, icon: '🎯' },
            { label: 'Chat msgs', value: stats.chatMessages, icon: '💬' },
          ].map(s => (
            <div key={s.label} className="card p-4 text-center">
              <div className="text-2xl mb-1">{s.icon}</div>
              <p className="text-2xl font-bold text-white">{s.value.toLocaleString()}</p>
              <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Simulator control */}
      <div className="card p-5">
        <h2 className="text-white font-semibold mb-3">🎮 Simulator Control</h2>
        {message && (
          <p className="text-sm text-green-400 mb-3">{message}</p>
        )}
        <div className="flex gap-3 flex-wrap">
          <button
            onClick={() => handleSimulator('start')}
            disabled={simStatus !== 'idle'}
            className="btn-primary"
          >
            {simStatus === 'starting' ? <Spinner size="sm" /> : '▶'} Start Simulator
          </button>
          <button
            onClick={() => handleSimulator('stop')}
            disabled={simStatus !== 'idle'}
            className="btn-ghost text-red-400 border-red-900"
          >
            {simStatus === 'stopping' ? <Spinner size="sm" /> : '■'} Stop Simulator
          </button>
        </div>
        <p className="text-xs text-slate-500 mt-3">The simulator auto-starts on server boot. Use stop/start to control it manually.</p>
      </div>

      {/* User management */}
      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[#1e2d45]">
          <h2 className="text-white font-semibold">👥 User Management</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1e2d45] bg-[#0d1526]">
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Name</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Email</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Role</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2d45]">
              {users.map(u => (
                <tr key={u.id} className="hover:bg-[#0d1526]/50 transition-colors">
                  <td className="px-4 py-3 text-white">{u.name}</td>
                  <td className="px-4 py-3 text-slate-400">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${
                      u.role === 'admin'
                        ? 'text-yellow-400 border-yellow-800 bg-yellow-900/20'
                        : 'text-green-400 border-green-800 bg-green-900/20'
                    }`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {u.id !== user.id && (
                      <button
                        onClick={() => handleRoleChange(u.id, u.role === 'admin' ? 'fan' : 'admin')}
                        className="text-xs text-blue-400 hover:text-blue-300 underline"
                      >
                        Make {u.role === 'admin' ? 'fan' : 'admin'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
