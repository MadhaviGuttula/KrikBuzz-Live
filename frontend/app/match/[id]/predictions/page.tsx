'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { matches, Prediction, MatchDetail } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PageLoader } from '@/components/ui/Spinner';

const BUCKETS = ['0-5', '6-10', '11+'] as const;
type Bucket = typeof BUCKETS[number];

const BUCKET_LABELS: Record<Bucket, string> = {
  '0-5':  '😴 0–5 Runs',
  '6-10': '👍 6–10 Runs',
  '11+':  '🔥 11+ Runs',
};
const BUCKET_DESC: Record<Bucket, string> = {
  '0-5':  'Tight over — good bowling',
  '6-10': 'Steady batting',
  '11+':  'Big hitting!',
};

function statusBadge(status: string) {
  if (status === 'correct') return <span className="text-xs bg-green-900/40 text-green-400 border border-green-800 px-2 py-0.5 rounded-full">✓ Correct (+10)</span>;
  if (status === 'adjacent') return <span className="text-xs bg-yellow-900/40 text-yellow-400 border border-yellow-800 px-2 py-0.5 rounded-full">~ Adjacent (+3)</span>;
  if (status === 'wrong') return <span className="text-xs bg-red-900/40 text-red-400 border border-red-800 px-2 py-0.5 rounded-full">✗ Wrong (+0)</span>;
  return <span className="text-xs bg-blue-900/40 text-blue-400 border border-blue-800 px-2 py-0.5 rounded-full">⏳ Pending</span>;
}

export default function PredictionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useAuth();

  const [matchData, setMatchData] = useState<MatchDetail | null>(null);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [selected, setSelected] = useState<Bucket | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const detail = await matches.get(id);
        setMatchData(detail);
        if (user) {
          const pRes = await matches.predictions(id);
          setPredictions(pRes.predictions);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, user]);

  const currentOver = matchData?.innings.find(i => i.inningsNumber === matchData.currentInnings)?.overs ?? 0;
  const currentInn  = matchData?.currentInnings ?? 1;
  const nextOver    = currentOver; // predict the over that's about to start

  const alreadyPredicted = predictions.some(
    p => p.inningsNumber === currentInn && p.overNumber === nextOver
  );

  async function handleSubmit() {
    if (!selected || !user || alreadyPredicted) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const pred = await matches.predict(id, {
        innings: currentInn,
        over: nextOver,
        bucket: selected,
      });
      setPredictions(prev => [...prev, pred]);
      setMessage({ type: 'success', text: `Prediction locked in: ${selected} runs in over ${nextOver + 1}!` });
      setSelected(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit prediction';
      setMessage({ type: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoader />;

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-white">🎯 Predictions</h1>
        <Link href={`/match/${id}`} className="btn-ghost text-sm">← Back</Link>
      </div>

      {!user && (
        <div className="card p-6 text-center">
          <p className="text-slate-400 mb-4">Sign in to make predictions and earn points</p>
          <div className="flex gap-3 justify-center">
            <Link href="/login" className="btn-primary">Sign In</Link>
            <Link href="/register" className="btn-gold">Join Now</Link>
          </div>
        </div>
      )}

      {user && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-white font-semibold">Over {nextOver + 1} Prediction</h2>
              <p className="text-slate-500 text-sm mt-0.5">How many runs will be scored?</p>
            </div>
            <span className="text-xs text-slate-500 bg-[#0d1526] px-2 py-1 rounded border border-[#1e2d45]">
              Inn {currentInn} · Ov {nextOver + 1}
            </span>
          </div>

          {alreadyPredicted ? (
            <div className="bg-green-900/20 border border-green-800/40 rounded-xl p-4 text-center">
              <p className="text-green-400 font-semibold">✓ Prediction locked for over {nextOver + 1}</p>
              <p className="text-slate-400 text-sm mt-1">
                You predicted: <strong className="text-white">
                  {predictions.find(p => p.inningsNumber === currentInn && p.overNumber === nextOver)?.bucket}
                </strong>
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 mb-4">
                {BUCKETS.map(b => (
                  <button
                    key={b}
                    onClick={() => setSelected(b)}
                    className={`rounded-xl p-4 text-center border transition-all ${
                      selected === b
                        ? 'border-blue-500 bg-blue-900/30 text-white'
                        : 'border-[#1e2d45] bg-[#0d1526] text-slate-300 hover:border-blue-800 hover:bg-[#111827]'
                    }`}
                  >
                    <p className="font-bold text-lg">{b}</p>
                    <p className="text-xs mt-1 text-slate-400">{BUCKET_LABELS[b].split(' ').slice(1).join(' ')}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{BUCKET_DESC[b]}</p>
                  </button>
                ))}
              </div>

              {message && (
                <div className={`rounded-lg px-4 py-3 text-sm mb-3 ${
                  message.type === 'success'
                    ? 'bg-green-900/30 border border-green-700/50 text-green-300'
                    : 'bg-red-900/30 border border-red-700/50 text-red-300'
                }`}>
                  {message.text}
                </div>
              )}

              <button
                onClick={handleSubmit}
                disabled={!selected || submitting}
                className="btn-primary w-full justify-center py-3"
              >
                {submitting ? 'Locking in…' : selected ? `Lock: ${selected} runs` : 'Select a bucket'}
              </button>
            </>
          )}

          {/* Points guide */}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs text-slate-500">
            <div className="bg-[#0d1526] rounded-lg p-2 border border-[#1e2d45]">
              <p className="text-green-400 font-bold text-base">+10</p>
              <p>Exact</p>
            </div>
            <div className="bg-[#0d1526] rounded-lg p-2 border border-[#1e2d45]">
              <p className="text-yellow-400 font-bold text-base">+3</p>
              <p>Adjacent</p>
            </div>
            <div className="bg-[#0d1526] rounded-lg p-2 border border-[#1e2d45]">
              <p className="text-slate-400 font-bold text-base">+0</p>
              <p>Wrong</p>
            </div>
          </div>
        </div>
      )}

      {/* Prediction history */}
      {predictions.length > 0 && (
        <div className="card overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1e2d45]">
            <h3 className="font-semibold text-white text-sm">Your Prediction History</h3>
          </div>
          <div className="divide-y divide-[#1e2d45]">
            {[...predictions].reverse().map(p => (
              <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-sm text-white">
                    Inn {p.inningsNumber} · Over {p.overNumber + 1}
                    <span className="ml-2 text-slate-400">→ {p.bucket}</span>
                  </p>
                  {p.actualRuns !== null && (
                    <p className="text-xs text-slate-500 mt-0.5">Actual: {p.actualRuns} runs ({p.actualBucket})</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {statusBadge(p.status)}
                  {p.points > 0 && (
                    <span className="text-sm font-bold text-yellow-400">+{p.points}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
