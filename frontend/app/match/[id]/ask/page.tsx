'use client';
import { use, useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { matches } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface QA { question: string; answer: string; loading?: boolean; error?: boolean }

const SUGGESTIONS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'How many runs were scored in the last over?',
  'Who is bowling currently?',
  'What is the score?',
];

export default function AskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useAuth();
  const [question, setQuestion] = useState('');
  const [conversation, setConversation] = useState<QA[]>([]);
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation.length]);

  async function ask(q: string) {
    if (!q.trim() || loading || !user) return;
    const trimmed = q.trim();
    setQuestion('');
    setLoading(true);

    const placeholder: QA = { question: trimmed, answer: '', loading: true };
    setConversation(prev => [...prev, placeholder]);

    try {
      const res = await matches.ask(id, trimmed);
      setConversation(prev => prev.map((item, i) =>
        i === prev.length - 1 ? { question: trimmed, answer: res.answer } : item
      ));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to get answer';
      setConversation(prev => prev.map((item, i) =>
        i === prev.length - 1 ? { question: trimmed, answer: msg, error: true } : item
      ));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto flex flex-col h-[calc(100vh-10rem)] animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-bold text-white">🤖 Ask the Match</h1>
          <p className="text-xs text-slate-500 mt-0.5">AI answers from live match data only</p>
        </div>
        <Link href={`/match/${id}`} className="btn-ghost text-sm">← Match</Link>
      </div>

      <div className="card flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Welcome */}
          {conversation.length === 0 && (
            <div className="text-center py-8">
              <div className="text-5xl mb-3">🤖</div>
              <h2 className="text-white font-semibold mb-1">Ask me anything about this match</h2>
              <p className="text-slate-500 text-sm mb-6">I only answer from verified live match data</p>

              {!user && (
                <div className="mb-6 p-4 bg-[#0d1526] rounded-xl border border-[#1e2d45]">
                  <p className="text-slate-400 text-sm mb-3">Sign in to ask questions</p>
                  <div className="flex gap-3 justify-center">
                    <Link href="/login" className="btn-primary text-sm py-2 px-4">Sign In</Link>
                    <Link href="/register" className="btn-gold text-sm py-2 px-4">Join</Link>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUGGESTIONS.map(s => (
                  <button
                    key={s}
                    onClick={() => ask(s)}
                    disabled={!user || loading}
                    className="text-left px-3 py-2.5 rounded-lg border border-[#1e2d45] bg-[#0d1526] text-sm text-slate-300 hover:border-blue-700 hover:text-white transition-colors disabled:opacity-40"
                  >
                    💬 {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Conversation */}
          {conversation.map((item, i) => (
            <div key={i} className="space-y-2 animate-fade-in">
              {/* Question */}
              <div className="flex justify-end">
                <div className="bg-blue-600 text-white px-4 py-2.5 rounded-2xl rounded-br-sm text-sm max-w-[85%]">
                  {item.question}
                </div>
              </div>
              {/* Answer */}
              <div className="flex justify-start">
                <div className={`px-4 py-2.5 rounded-2xl rounded-bl-sm text-sm max-w-[85%] ${
                  item.error
                    ? 'bg-red-900/30 border border-red-800/40 text-red-300'
                    : 'bg-[#1e2d45] text-slate-200'
                }`}>
                  {item.loading ? (
                    <span className="flex items-center gap-2">
                      <span className="inline-block w-4 h-4 border-2 border-slate-500 border-t-blue-400 rounded-full animate-spin" />
                      Analysing match data…
                    </span>
                  ) : (
                    item.answer
                  )}
                </div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Suggestions if conversation started */}
        {conversation.length > 0 && (
          <div className="border-t border-[#1e2d45] px-3 pt-2 pb-1 flex gap-2 overflow-x-auto">
            {SUGGESTIONS.slice(0, 3).map(s => (
              <button key={s} onClick={() => ask(s)} disabled={!user || loading}
                className="flex-shrink-0 text-xs text-slate-400 hover:text-white px-2 py-1 rounded-lg border border-[#1e2d45] hover:border-blue-800 transition-colors disabled:opacity-40">
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="border-t border-[#1e2d45] p-3">
          {!user ? (
            <p className="text-center text-slate-500 text-sm py-1">
              <Link href="/login" className="text-blue-400 hover:underline">Sign in</Link> to ask questions
            </p>
          ) : (
            <form onSubmit={e => { e.preventDefault(); ask(question); }} className="flex gap-2">
              <input
                type="text"
                className="input-dark flex-1 py-2.5 text-sm"
                placeholder="Ask about the match…"
                value={question}
                onChange={e => setQuestion(e.target.value)}
                disabled={loading}
                maxLength={500}
              />
              <button
                type="submit"
                disabled={!question.trim() || loading}
                className="btn-primary px-4 py-2.5 text-sm"
              >
                {loading ? '…' : 'Ask'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
