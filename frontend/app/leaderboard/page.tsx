'use client';
import { useEffect, useState, useCallback } from 'react';
import { matches, LeaderboardEntry } from '@/lib/api';
import { useMatchSocket } from '@/lib/use-match-socket';
import { useAuth } from '@/lib/auth-context';
import { PageLoader } from '@/components/ui/Spinner';

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <span className="text-2xl">🥇</span>;
  if (rank === 2) return <span className="text-2xl">🥈</span>;
  if (rank === 3) return <span className="text-2xl">🥉</span>;
  return <span className="text-slate-500 font-mono text-sm w-8 text-center">{rank}</span>;
}

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    matches.leaderboard('demo')
      .then(r => setEntries(r.leaderboard))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleLeaderboard = useCallback((data: LeaderboardEntry[]) => {
    setEntries(data);
  }, []);

  useMatchSocket({ matchId: 'demo', onLeaderboard: handleLeaderboard });

  if (loading) return <PageLoader />;

  return (
    <div className="max-w-2xl mx-auto space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-white">🏆 Leaderboard</h1>
        <p className="text-slate-500 text-sm mt-1">Points from prediction accuracy — updates after each over</p>
      </div>

      {entries.length === 0 ? (
        <div className="card p-10 text-center">
          <div className="text-5xl mb-3">🎯</div>
          <h2 className="text-white font-semibold mb-2">No predictions yet</h2>
          <p className="text-slate-400 text-sm">Be the first to predict and claim the #1 spot!</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1e2d45] flex items-center justify-between">
            <span className="text-sm font-semibold text-white">{entries.length} player{entries.length !== 1 ? 's' : ''}</span>
            <span className="text-xs text-slate-500">Live · updates every over</span>
          </div>
          <div className="divide-y divide-[#1e2d45]">
            {entries.map(entry => {
              const isMe = entry.username === user?.name;
              return (
                <div
                  key={entry.userId}
                  className={`flex items-center gap-4 px-5 py-4 transition-colors ${
                    isMe ? 'bg-blue-900/20 border-l-2 border-blue-500' : 'hover:bg-[#0d1526]/50'
                  } ${entry.rank <= 3 ? 'bg-yellow-900/5' : ''}`}
                >
                  <div className="w-8 flex justify-center flex-shrink-0">
                    <RankBadge rank={entry.rank} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={`font-semibold truncate ${isMe ? 'text-blue-300' : 'text-white'}`}>
                        {entry.username}
                      </p>
                      {isMe && <span className="text-xs text-blue-400 bg-blue-900/40 px-1.5 py-0.5 rounded">You</span>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {entry.correctPredictions}/{entry.totalPredictions} correct
                    </p>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <p className="text-xl font-bold text-yellow-400">{entry.totalPoints}</p>
                    <p className="text-xs text-slate-500">points</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Scoring guide */}
      <div className="card p-5">
        <h3 className="text-white font-semibold mb-3 text-sm">How points are scored</h3>
        <div className="grid grid-cols-3 gap-3 text-center text-sm">
          <div className="bg-[#0d1526] rounded-xl p-3 border border-[#1e2d45]">
            <p className="text-green-400 font-bold text-xl">+10</p>
            <p className="text-slate-400 text-xs mt-1">Exact bucket</p>
          </div>
          <div className="bg-[#0d1526] rounded-xl p-3 border border-[#1e2d45]">
            <p className="text-yellow-400 font-bold text-xl">+3</p>
            <p className="text-slate-400 text-xs mt-1">Adjacent bucket</p>
          </div>
          <div className="bg-[#0d1526] rounded-xl p-3 border border-[#1e2d45]">
            <p className="text-slate-400 font-bold text-xl">+0</p>
            <p className="text-slate-400 text-xs mt-1">Wrong bucket</p>
          </div>
        </div>
      </div>
    </div>
  );
}
