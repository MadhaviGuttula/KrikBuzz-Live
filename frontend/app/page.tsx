'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { matches, MatchSummary } from '@/lib/api';

export default function LandingPage() {
  const [match, setMatch] = useState<MatchSummary | null>(null);

  useEffect(() => {
    matches.list().then(r => {
      const live = r.matches.find(m => m.status === 'live') || r.matches[0];
      if (live) setMatch(live);
    }).catch(() => {});
  }, []);

  return (
    <div className="min-h-[80vh] flex flex-col">
      {/* Hero */}
      <section className="flex-1 flex flex-col items-center justify-center text-center py-16 px-4">
        <div className="mb-6 animate-fade-in">
          <span className="text-7xl sm:text-8xl">🏏</span>
        </div>
        <h1 className="text-4xl sm:text-6xl font-extrabold text-white mb-4 animate-fade-in">
          Krik<span className="text-green-400">Buzz</span> Live
        </h1>
        <p className="text-lg sm:text-xl text-slate-400 max-w-xl mb-3 animate-fade-in">
          Real-time cricket match centre with AI commentary, live predictions, and fan chat.
        </p>
        <div className="flex items-center gap-2 mb-10 animate-fade-in">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-live" />
          <span className="text-green-400 text-sm font-semibold">Demo match running live right now</span>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 animate-fade-in">
          <Link href="/match/demo" className="btn-primary text-base px-8 py-3">
            🎯 Watch Live Match
          </Link>
          <Link href="/register" className="btn-gold text-base px-8 py-3">
            Join KrikBuzz
          </Link>
        </div>
      </section>

      {/* Live match preview card */}
      {match && (
        <section className="max-w-2xl mx-auto w-full mb-12 px-4 animate-slide-top">
          <div className="card p-5 border border-green-800/40">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2 h-2 bg-green-400 rounded-full animate-live" />
              <span className="text-green-400 text-xs font-bold">LIVE NOW</span>
            </div>
            <h3 className="text-white font-bold mb-1">{match.title}</h3>
            <p className="text-slate-400 text-sm mb-4">📍 {match.venue ?? 'KrikBuzz Stadium'}</p>
            <div className="flex gap-3 flex-wrap">
              <Link href={`/match/${match.slug}`} className="btn-primary text-sm py-2 px-5">
                Live Scoreboard →
              </Link>
              <Link href={`/match/${match.slug}/chat`} className="btn-ghost text-sm py-2 px-5">
                💬 Fan Chat
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Feature grid */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-16">
        {[
          { icon: '📊', label: 'Live Scoreboard', desc: 'Ball-by-ball updates' },
          { icon: '🎯', label: 'Predictions', desc: 'Win points every over' },
          { icon: '🏆', label: 'Leaderboard', desc: 'Compete with fans' },
          { icon: '🤖', label: 'AI Commentary', desc: 'Powered by Gemini' },
        ].map(f => (
          <div key={f.label} className="card p-4 text-center hover:border-blue-700/50 transition-colors">
            <div className="text-3xl mb-2">{f.icon}</div>
            <p className="text-white font-semibold text-sm">{f.label}</p>
            <p className="text-slate-500 text-xs mt-1">{f.desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
