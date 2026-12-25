'use client';
import { use, useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { matches, ChatMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useMatchSocket } from '@/lib/use-match-socket';

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    matches.chatHistory(id)
      .then(r => setMessages(r.messages))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleChat = useCallback((msg: ChatMessage) => {
    setMessages(prev => {
      if (prev.some(m => m.id === msg.id)) return prev;
      return [...prev, msg];
    });
  }, []);

  useMatchSocket({ matchId: id, onChat: handleChat });

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending || !user) return;
    setSending(true);
    setError('');
    try {
      await matches.chat(id, text.trim());
      setText('');
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      if (e.status === 429) setError('Too many messages — wait a moment.');
      else if (e.status === 422) setError('Message blocked: ' + e.message);
      else setError(e.message || 'Failed to send');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto flex flex-col h-[calc(100vh-10rem)] animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-white">💬 Fan Chat</h1>
        <Link href={`/match/${id}`} className="btn-ghost text-sm">← Match</Link>
      </div>

      <div className="card flex-1 flex flex-col overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading && <p className="text-slate-500 text-sm text-center py-8">Loading messages…</p>}
          {!loading && messages.length === 0 && (
            <div className="text-center py-12 text-slate-500">
              <div className="text-4xl mb-2">💬</div>
              <p>No messages yet. Start the conversation!</p>
            </div>
          )}
          {messages.map((msg, idx) => {
            const isMe = msg.username === user?.name;
            const showName = idx === 0 || messages[idx - 1].username !== msg.username;
            return (
              <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'} animate-fade-in`}>
                <div className={`max-w-[75%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                  {showName && !isMe && (
                    <span className="text-xs text-slate-500 mb-1 px-1">{msg.username}</span>
                  )}
                  <div className={`px-3 py-2 rounded-2xl text-sm ${
                    isMe
                      ? 'bg-blue-600 text-white rounded-br-sm'
                      : 'bg-[#1e2d45] text-slate-200 rounded-bl-sm'
                  }`}>
                    {msg.text}
                  </div>
                  <span className="text-xs text-slate-600 mt-1 px-1">{formatTime(msg.createdAt)}</span>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="border-t border-[#1e2d45] p-3">
          {!user ? (
            <div className="text-center py-2">
              <span className="text-slate-500 text-sm">
                <Link href="/login" className="text-blue-400 hover:underline">Sign in</Link> to chat
              </span>
            </div>
          ) : (
            <>
              {error && (
                <p className="text-red-400 text-xs mb-2 px-1">{error}</p>
              )}
              <form onSubmit={handleSend} className="flex gap-2">
                <input
                  type="text"
                  className="input-dark flex-1 py-2.5 text-sm"
                  placeholder="Say something… (max 500 chars)"
                  value={text}
                  onChange={e => { setText(e.target.value.slice(0, 500)); setError(''); }}
                  maxLength={500}
                  disabled={sending}
                />
                <button
                  type="submit"
                  disabled={!text.trim() || sending}
                  className="btn-primary px-4 py-2.5 text-sm"
                >
                  {sending ? '…' : 'Send'}
                </button>
              </form>
              <p className="text-xs text-slate-600 mt-1 text-right">{text.length}/500 · Max 5 msgs / 10s</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
