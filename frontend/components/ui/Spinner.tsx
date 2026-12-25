export function Spinner({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-10 h-10' : 'w-6 h-6';
  return (
    <div className={`${s} ${className} animate-spin rounded-full border-2 border-slate-600 border-t-blue-400`} />
  );
}

export function PageLoader() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[40vh] gap-4">
      <div className="text-4xl animate-bounce">🏏</div>
      <Spinner size="lg" />
      <p className="text-slate-400 text-sm">Loading match data…</p>
    </div>
  );
}
