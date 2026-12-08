// frontend/src/components/LeaderboardModal.jsx
import { useMemo } from 'react';

export default function LeaderboardModal({ nodes, links, onClose, onFlyToNode, onOpenProfile }) {
  const ranked = useMemo(() => {
    const helpsGiven = {};
    const helpedBy = {};

    links.forEach((l) => {
      const s = typeof l.source === 'object' ? l.source.id : l.source;
      const t = typeof l.target === 'object' ? l.target.id : l.target;
      const w = l.helpsCount || 1;
      helpsGiven[s] = (helpsGiven[s] || 0) + w;
      helpedBy[t] = (helpedBy[t] || 0) + w;
    });

    return nodes
      .filter((n) => !n.ghost && n.is_claimed)
      .map((n) => {
        const given = helpsGiven[n.id] || 0;
        const received = helpedBy[n.id] || 0;
        const quests = n.questsCompleted || 0;
        const fans = n.followersCount || 0;
        const impactScore = given * 10 + quests * 5 + fans * 2;
        return { ...n, given, received, impactScore };
      })
      .sort((a, b) => b.impactScore - a.impactScore || b.given - a.given);
  }, [nodes, links]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 pointer-events-auto">
      <div className="bg-white border-4 border-black rounded-3xl p-5 sm:p-6 shadow-[12px_12px_0px_rgba(0,0,0,1)] w-full max-w-xl relative max-h-[85vh] flex flex-col animate-in zoom-in duration-200">
        <button
          onClick={onClose}
          className="absolute -top-4 -right-4 bg-red-500 text-white border-4 border-black rounded-full w-11 h-11 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_#000] cursor-pointer z-10"
        >
          ✖
        </button>

        <div className="flex items-center justify-between mb-4 shrink-0">
          <div className="bg-yellow-300 border-4 border-black px-4 py-1.5 rounded-xl font-black text-lg sm:text-xl uppercase tracking-wider shadow-[4px_4px_0px_#000] -rotate-1">
            🏆 Global Leaderboard
          </div>
          <span className="text-[10px] font-black uppercase text-slate-500">
            {ranked.length} Active Helpers
          </span>
        </div>

        <div className="overflow-y-auto flex-1 flex flex-col gap-2.5 pr-1">
          {ranked.map((user, idx) => {
            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
            return (
              <div
                key={user.id}
                className={`border-3 border-black rounded-2xl p-3 flex items-center justify-between gap-2 shadow-[3px_3px_0px_#000] ${
                  idx === 0
                    ? 'bg-yellow-100'
                    : idx === 1
                    ? 'bg-slate-100'
                    : idx === 2
                    ? 'bg-amber-50'
                    : 'bg-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-black text-base w-8 text-center shrink-0">{medal}</span>
                  {user.type === 'image' && user.value ? (
                    <img
                      src={user.value}
                      alt={user.id}
                      className="w-10 h-10 rounded-full border-2 border-black object-cover bg-yellow-200 shrink-0"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-full border-2 border-black bg-white flex items-center justify-center text-lg shrink-0">
                      {user.type === 'emoji' ? user.value : '🌱'}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="font-black text-xs sm:text-sm uppercase truncate">{user.id}</span>
                      {user.verified && <span title="Verified">💎</span>}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-slate-600 flex-wrap">
                      <span>🤝 {user.given} helped</span>
                      <span>⚔️ {user.questsCompleted || 0}</span>
                      {user.questStreak > 0 && <span>🔥 {user.questStreak}d</span>}
                      <span>👥 {user.followersCount || 0}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => {
                      onFlyToNode(user.id);
                      onClose();
                    }}
                    className="bg-lime-300 hover:bg-lime-200 border-2 border-black rounded-lg px-2 py-1.5 text-[10px] font-black uppercase cursor-pointer shadow-[2px_2px_0px_#000]"
                  >
                    📍 Map
                  </button>
                  <button
                    onClick={() => {
                      onOpenProfile(user);
                      onClose();
                    }}
                    className="bg-cyan-300 hover:bg-cyan-200 border-2 border-black rounded-lg px-2 py-1.5 text-[10px] font-black uppercase cursor-pointer shadow-[2px_2px_0px_#000]"
                  >
                    Profile
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
