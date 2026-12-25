'use client';

interface Props {
  connected: boolean;
  reconnecting: boolean;
}

export default function ConnectionStatus({ connected, reconnecting }: Props) {
  if (connected) return (
    <span className="inline-flex items-center gap-1.5 text-xs text-green-400">
      <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-live" />
      Live
    </span>
  );
  if (reconnecting) return (
    <span className="inline-flex items-center gap-1.5 text-xs text-yellow-400">
      <span className="w-1.5 h-1.5 bg-yellow-400 rounded-full animate-bounce" />
      Reconnecting…
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-red-400">
      <span className="w-1.5 h-1.5 bg-red-400 rounded-full" />
      Disconnected
    </span>
  );
}
