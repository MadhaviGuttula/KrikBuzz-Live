'use client';
import { Delivery } from '@/lib/api';
import { useEffect, useRef } from 'react';

function ballClass(d: Delivery): string {
  if (d.isWicket)         return 'ball-wicket';
  if (d.runs === 6)       return 'ball-six';
  if (d.runs === 4)       return 'ball-four';
  if (d.extraType)        return 'ball-extra';
  if (d.runs === 0)       return 'ball-dot';
  if (d.runs === 1)       return 'ball-single';
  if (d.runs === 2)       return 'ball-two';
  return 'ball-three';
}

function ballLabel(d: Delivery): string {
  if (d.isWicket)         return 'W';
  if (d.extraType === 'wide') return 'Wd';
  if (d.extraType === 'noball') return 'Nb';
  if (d.runs === 0)       return '•';
  return String(d.totalRuns);
}

function ballDescription(d: Delivery): string {
  const over = `${d.overNumber}.${d.ballNumber}`;
  if (d.isWicket) return `${over} — ⚡ WICKET! ${d.dismissedPlayer} ${d.wicketType}`;
  if (d.extraType === 'wide') return `${over} — Wide (+${d.extras})`;
  if (d.extraType === 'noball') return `${over} — No-ball (+${d.extras})`;
  if (d.runs === 6) return `${over} — 💥 SIX! by ${d.batsmanName}`;
  if (d.runs === 4) return `${over} — 4! by ${d.batsmanName}`;
  if (d.runs === 0) return `${over} — Dot ball`;
  return `${over} — ${d.runs} run${d.runs !== 1 ? 's' : ''} by ${d.batsmanName}`;
}

interface BallFeedProps {
  balls: Delivery[];
  commentaryMap: Record<string, string>;
}

export default function BallFeed({ balls, commentaryMap }: BallFeedProps) {
  const topRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to top when new ball arrives
  useEffect(() => {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [balls.length]);

  if (balls.length === 0) {
    return (
      <div className="card p-6 text-center text-slate-400">
        <div className="text-3xl mb-2">🏏</div>
        <p>Waiting for the first delivery…</p>
      </div>
    );
  }

  // Group by over for display
  const reversed = [...balls].reverse();

  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-3 border-b border-[#1e2d45] flex items-center justify-between">
        <h3 className="font-semibold text-white text-sm">Ball-by-Ball Feed</h3>
        <span className="text-xs text-slate-500">{balls.length} deliveries</span>
      </div>
      <div className="max-h-[480px] overflow-y-auto">
        <div key="top-sentinel" ref={topRef} />
        {reversed.map((ball, idx) => (
          <div
            key={ball.id}
            className={`flex gap-3 px-4 py-3 border-b border-[#1e2d45]/50 hover:bg-[#0d1526]/50 transition-colors ${idx === 0 ? 'animate-ball-pop' : ''}`}
          >
            {/* Ball indicator */}
            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${ballClass(ball)}`}>
              {ballLabel(ball)}
            </div>
            {/* Description */}
            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-200">{ballDescription(ball)}</p>
              {commentaryMap[ball.id] && (
                <p className="text-xs text-slate-400 mt-0.5 italic">&ldquo;{commentaryMap[ball.id]}&rdquo;</p>
              )}
              {ball.commentary && !commentaryMap[ball.id] && (
                <p className="text-xs text-slate-400 mt-0.5 italic">&ldquo;{ball.commentary}&rdquo;</p>
              )}
            </div>
            {/* Seq */}
            <span className="text-xs text-slate-600 flex-shrink-0 self-center">#{ball.seq}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
