'use client';
import { InningsSummary } from '@/lib/api';

interface ScoreboardProps {
  innings: InningsSummary[];
  currentInnings: number;
  homeTeam: { name: string; shortName: string };
  awayTeam: { name: string; shortName: string };
  status: string;
}

function oversDisplay(overs: number, balls: number) {
  return `${overs}.${balls}`;
}

export default function Scoreboard({ innings, currentInnings, homeTeam, awayTeam, status }: ScoreboardProps) {
  const current = innings.find(i => i.inningsNumber === currentInnings);
  const previous = innings.find(i => i.inningsNumber < currentInnings);

  return (
    <div className="card p-4 sm:p-6 animate-fade-in">
      {/* Match header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          {status === 'live' && (
            <span className="flex items-center gap-1 text-xs font-bold text-green-400 bg-green-400/10 border border-green-400/30 px-2 py-1 rounded-full">
              <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-live inline-block" />
              LIVE
            </span>
          )}
          {status === 'completed' && (
            <span className="text-xs font-bold text-slate-400 bg-slate-700 px-2 py-1 rounded-full">COMPLETED</span>
          )}
        </div>
        <span className="text-xs text-slate-500">T20</span>
      </div>

      {/* Teams + score */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        {[homeTeam, awayTeam].map((team) => {
          const inn = innings.find(i => i.battingTeam.shortName === team.shortName);
          const isBatting = current?.battingTeam.shortName === team.shortName;
          return (
            <div key={team.shortName} className={`rounded-xl p-3 sm:p-4 transition-all ${isBatting ? 'bg-blue-900/30 border border-blue-700/50' : 'bg-[#0d1526] border border-[#1e2d45]'}`}>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-blue-900 flex items-center justify-center text-xs font-bold text-white">
                  {team.shortName}
                </div>
                <div>
                  <p className="font-semibold text-sm text-white leading-none">{team.shortName}</p>
                  <p className="text-xs text-slate-400">{team.name}</p>
                </div>
                {isBatting && <span className="ml-auto text-xs text-blue-400 font-medium">Batting</span>}
              </div>
              {inn ? (
                <div>
                  <p className="text-2xl sm:text-3xl font-bold text-white">
                    {inn.runs}<span className="text-slate-400">/{inn.wickets}</span>
                  </p>
                  <p className="text-sm text-slate-400">{oversDisplay(inn.overs, inn.balls)} ov · RR {inn.runRate}</p>
                  {inn.targetRuns && (
                    <p className="text-xs text-yellow-400 mt-1">Target: {inn.targetRuns}</p>
                  )}
                </div>
              ) : (
                <p className="text-slate-500 text-sm">Yet to bat</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Current players */}
      {current && current.status === 'active' && (
        <div className="border-t border-[#1e2d45] pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <PlayerBadge label="🏏 Striker" name={current.strikerName} highlight />
          <PlayerBadge label="🏃 Non-striker" name={current.nonStrikerName} />
          <PlayerBadge label="⚾ Bowler" name={current.bowlerName} />
        </div>
      )}
    </div>
  );
}

function PlayerBadge({ label, name, highlight }: { label: string; name: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 ${highlight ? 'bg-green-900/20 border border-green-800/40' : 'bg-[#0d1526] border border-[#1e2d45]'}`}>
      <p className="text-xs text-slate-500 mb-0.5">{label}</p>
      <p className="font-semibold text-white text-sm truncate">{name || '—'}</p>
    </div>
  );
}
