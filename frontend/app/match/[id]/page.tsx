'use client';
import { useEffect, useState, useCallback, use } from 'react';
import Link from 'next/link';
import { matches, MatchDetail, Delivery, InningsSummary } from '@/lib/api';
import { useMatchSocket, LiveScore } from '@/lib/use-match-socket';
import Scoreboard from '@/components/match/Scoreboard';
import BallFeed from '@/components/match/BallFeed';
import ConnectionStatus from '@/components/match/ConnectionStatus';
import { PageLoader } from '@/components/ui/Spinner';
import { OfflineBanner } from '@/components/ui/OfflineBanner';

export default function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [matchData, setMatchData]       = useState<MatchDetail | null>(null);
  const [balls, setBalls]               = useState<Delivery[]>([]);
  const [innings, setInnings]           = useState<InningsSummary[]>([]);
  const [currentInnings, setCurrentInnings] = useState(1);
  const [commentaryMap, setCommentaryMap] = useState<Record<string, string>>({});
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState('');

  // Load initial match state
  useEffect(() => {
    async function load() {
      try {
        const [detail, ballRes] = await Promise.all([
          matches.get(id),
          matches.balls(id, 0),
        ]);
        setMatchData(detail);
        setInnings(detail.innings);
        setCurrentInnings(detail.currentInnings);
        setBalls(ballRes.balls);

        // Pre-populate commentary map from initial balls
        const cm: Record<string, string> = {};
        for (const b of ballRes.balls) {
          if (b.commentary) cm[b.id] = b.commentary;
        }
        setCommentaryMap(cm);
      } catch {
        setError('Failed to load match. Make sure the backend is running.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  const handleBall = useCallback((ball: Delivery & { score?: LiveScore }) => {
    setBalls(prev => {
      if (prev.some(b => b.seq === ball.seq)) return prev;
      return [...prev, ball];
    });
    if (ball.commentary) {
      setCommentaryMap(prev => ({ ...prev, [ball.id]: ball.commentary! }));
    }
  }, []);

  const handleScore = useCallback((score: LiveScore) => {
    setInnings(prev => prev.map(inn => {
      if (inn.inningsNumber !== currentInnings) return inn;
      return {
        ...inn,
        runs: score.runs,
        wickets: score.wickets,
        overs: score.overs,
        balls: score.balls,
        strikerName: score.striker,
        nonStrikerName: score.nonStriker,
        bowlerName: score.bowler,
        runRate: score.overs > 0 || score.balls > 0
          ? Math.round((score.runs / (score.overs + score.balls / 6)) * 100) / 100
          : 0,
      };
    }));
  }, [currentInnings]);

  const handleCommentary = useCallback(({ deliveryId, commentary }: { deliveryId: string; commentary: string }) => {
    setCommentaryMap(prev => ({ ...prev, [deliveryId]: commentary }));
  }, []);

  const { connected, reconnecting } = useMatchSocket({
    matchId: id,
    initialBalls: balls,
    onBall: handleBall,
    onScore: handleScore,
    onCommentary: handleCommentary,
  });

  if (loading) return <PageLoader />;
  if (error) return (
    <div className="card p-8 text-center">
      <p className="text-red-400 text-lg mb-2">⚠️ {error}</p>
      <p className="text-slate-500 text-sm">Check the backend server at http://localhost:4000</p>
    </div>
  );
  if (!matchData) return null;

  return (
    <div className="space-y-5 animate-fade-in">
      <OfflineBanner />

      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{matchData.title}</h1>
          <p className="text-sm text-slate-500 mt-0.5">📍 {matchData.venue}</p>
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <ConnectionStatus connected={connected} reconnecting={reconnecting} />
          <Link href={`/match/${id}/predictions`} className="btn-gold text-sm py-2 px-4">
            🎯 Predict
          </Link>
        </div>
      </div>

      {/* Scoreboard */}
      <Scoreboard
        innings={innings}
        currentInnings={currentInnings}
        homeTeam={matchData.homeTeam}
        awayTeam={matchData.awayTeam}
        status={matchData.status}
      />

      {/* Quick nav */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { href: `/match/${id}/predictions`, icon: '🎯', label: 'Predictions' },
          { href: `/match/${id}/chat`,        icon: '💬', label: 'Fan Chat' },
          { href: `/match/${id}/ask`,         icon: '🤖', label: 'Ask AI' },
        ].map(item => (
          <Link key={item.href} href={item.href}
            className="card p-3 text-center hover:border-blue-700/50 transition-colors">
            <div className="text-2xl">{item.icon}</div>
            <p className="text-xs text-slate-400 mt-1">{item.label}</p>
          </Link>
        ))}
      </div>

      {/* Ball-by-ball feed */}
      <BallFeed balls={balls} commentaryMap={commentaryMap} />
    </div>
  );
}
