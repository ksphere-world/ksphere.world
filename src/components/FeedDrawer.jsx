// frontend/src/components/FeedDrawer.jsx
import { useState, useMemo } from 'react';
import { TOPICS, formatRelativeTime } from '../constants';

const FEED_REACTIONS = ['❤️', '👏', '🏆', '🥺'];

function NodeMiniAvatar({ node, size = 'w-6 h-6' }) {
  if (!node) return null;
  if (node.type === 'image' && node.value) {
    return (
      <img
        src={node.value}
        alt={node.id}
        className={`${size} rounded-full border-2 border-black object-cover bg-yellow-200 shrink-0`}
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
    );
  }
  if (node.type === 'emoji') {
    return (
      <span className={`${size} rounded-full border-2 border-black bg-white flex items-center justify-center text-xs shrink-0`}>
        {node.value}
      </span>
    );
  }
  return (
    <span
      className={`${size} rounded-full border-2 border-black shrink-0`}
      style={{ backgroundColor: node.value || '#10b981' }}
    />
  );
}

export default function FeedDrawer({
  isOpen,
  onClose,
  nodes,
  links,
  commentsByLink,
  activeTopic,
  onSelectTopic,
  onFlyToLink,
  onFlyToNode,
  onOpenProfile,
  onReactLink,
  onAddComment,
  session,
  onRequireAuth
}) {
  const [sortBy, setSortBy] = useState('hot');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedKey, setExpandedKey] = useState(null);
  const [draftComment, setDraftComment] = useState('');
  const [submittingKey, setSubmittingKey] = useState(null);

  const nodeMap = useMemo(() => {
    const map = new Map();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  const sortedLinks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const filtered = links.filter((l) => {
      if (activeTopic === 'daily-quest' && !l.isQuestMode) return false;
      else if (activeTopic !== 'all' && activeTopic !== 'daily-quest' && (l.topic || 'general') !== activeTopic) {
        return false;
      }

      if (!q) return true;
      const s = typeof l.source === 'object' ? l.source.id : l.source;
      const t = typeof l.target === 'object' ? l.target.id : l.target;
      const key = `${s}|${t}`;
      const thread = commentsByLink[key] || [];
      return (
        s.toLowerCase().includes(q) ||
        t.toLowerCase().includes(q) ||
        (l.comment || '').toLowerCase().includes(q) ||
        thread.some((c) => c.body.toLowerCase().includes(q))
      );
    });

    const scoreFor = (l) => {
      const s = typeof l.source === 'object' ? l.source.id : l.source;
      const t = typeof l.target === 'object' ? l.target.id : l.target;
      const reacts = l.reactions ? Object.values(l.reactions).reduce((a, b) => a + b, 0) : 0;
      const comms = (commentsByLink[`${s}|${t}`] || []).length;
      return reacts + comms * 2 + (l.helpsCount || 1) * 3 + (l.isQuestMode ? 4 : 0);
    };

    return [...filtered].sort((a, b) => {
      if (sortBy === 'new') {
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      if (sortBy === 'quests') {
        if (a.isQuestMode !== b.isQuestMode) return a.isQuestMode ? -1 : 1;
        return scoreFor(b) - scoreFor(a);
      }
      if (sortBy === 'top') {
        const ra = a.reactions ? Object.values(a.reactions).reduce((x, y) => x + y, 0) : 0;
        const rb = b.reactions ? Object.values(b.reactions).reduce((x, y) => x + y, 0) : 0;
        return rb - ra || scoreFor(b) - scoreFor(a);
      }
      return scoreFor(b) - scoreFor(a);
    });
  }, [links, activeTopic, searchTerm, sortBy, commentsByLink]);

  if (!isOpen) return null;

  const handleSubmitComment = async (e, source, target) => {
    e.preventDefault();
    if (!session) {
      onRequireAuth();
      return;
    }
    const text = draftComment.trim();
    if (!text) return;
    const key = `${source}|${target}`;
    setSubmittingKey(key);
    await onAddComment(source, target, text);
    setDraftComment('');
    setSubmittingKey(null);
  };

  return (
    <aside className="fixed top-[58px] sm:top-[68px] left-0 bottom-0 z-30 w-full sm:w-[420px] bg-[#fdfbf7]/95 backdrop-blur-md border-r-4 border-black shadow-[8px_0px_0px_rgba(0,0,0,1)] flex flex-col pointer-events-auto animate-in slide-in-from-left-4 duration-200">
      {/* Header */}
      <div className="p-3 sm:p-4 border-b-4 border-black bg-yellow-300 flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="font-black uppercase text-base sm:text-lg tracking-wider text-black leading-none flex items-center gap-1.5">
            📰 Kindness Feed
            <span className="text-[10px] bg-white border-2 border-black rounded-md px-1.5 py-0.5 shadow-[1px_1px_0px_#000]">
              {sortedLinks.length}
            </span>
          </h2>
          <p className="text-[10px] font-bold uppercase text-slate-800 mt-1">
            Reddit-style threads mapped live onto the graph
          </p>
        </div>
        <button
          onClick={onClose}
          className="bg-red-500 text-white border-2 border-black rounded-lg w-8 h-8 flex items-center justify-center font-black shadow-[2px_2px_0px_#000] active:scale-95 cursor-pointer"
        >
          ✖
        </button>
      </div>

      {/* Search + Sort Tabs */}
      <div className="p-3 border-b-2 border-black bg-white flex flex-col gap-2.5 shrink-0">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search K-Tags, stories, or replies..."
          className="w-full border-2 border-black rounded-xl px-3 py-2 text-xs font-bold bg-slate-50 focus:bg-cyan-50 outline-none shadow-[inset_2px_2px_0px_rgba(0,0,0,0.06)]"
        />

        <div className="flex gap-1.5">
          {[
            { id: 'hot', label: '🔥 Hot' },
            { id: 'new', label: '🆕 New' },
            { id: 'top', label: '🏆 Top' },
            { id: 'quests', label: '⚔️ Quests' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSortBy(tab.id)}
              className={`flex-1 py-1.5 rounded-lg border-2 border-black font-black text-[11px] uppercase cursor-pointer transition-all ${
                sortBy === tab.id
                  ? 'bg-pink-400 text-black shadow-[2px_2px_0px_#000] -translate-y-0.5'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Topic Flair Strip (also filters Graph highlights!) */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden">
          {TOPICS.map((t) => (
            <button
              key={t.id}
              onClick={() => onSelectTopic(t.id)}
              className={`shrink-0 px-2.5 py-1 rounded-full border-2 border-black text-[10px] font-black uppercase cursor-pointer transition-all flex items-center gap-1 ${
                activeTopic === t.id
                  ? `${t.bg} text-black shadow-[2px_2px_0px_#000]`
                  : 'bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Feed List */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
        {sortedLinks.length === 0 ? (
          <div className="bg-white border-4 border-black border-dashed rounded-2xl p-6 text-center mt-4">
            <p className="text-2xl mb-2">🌱</p>
            <p className="font-black uppercase text-xs text-slate-500">
              No stories match this filter yet. Be the first to log one!
            </p>
          </div>
        ) : (
          sortedLinks.map((link) => {
            const s = typeof link.source === 'object' ? link.source.id : link.source;
            const t = typeof link.target === 'object' ? link.target.id : link.target;
            const key = `${s}|${t}`;
            const sourceNode = nodeMap.get(s);
            const targetNode = nodeMap.get(t);
            const thread = commentsByLink[key] || [];
            const isExpanded = expandedKey === key;
            const topicMeta = TOPICS.find((tp) => tp.id === (link.topic || 'general')) || TOPICS[TOPICS.length - 1];

            return (
              <article
                key={key}
                className="bg-white border-3 border-black rounded-2xl p-3.5 shadow-[4px_4px_0px_rgba(0,0,0,1)] flex flex-col gap-2.5"
              >
                {/* Post Header */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <button
                      onClick={() => {
                        onFlyToNode(s);
                        if (sourceNode) onOpenProfile(sourceNode);
                      }}
                      className="inline-flex items-center gap-1 bg-cyan-100 hover:bg-cyan-200 border-2 border-black rounded-lg px-1.5 py-0.5 text-[10px] font-black uppercase cursor-pointer"
                    >
                      <NodeMiniAvatar node={sourceNode} size="w-4 h-4" />
                      <span className="truncate max-w-[95px]">{s}</span>
                    </button>
                    <span className="font-black text-xs">➔</span>
                    <button
                      onClick={() => {
                        onFlyToNode(t);
                        if (targetNode) onOpenProfile(targetNode);
                      }}
                      className="inline-flex items-center gap-1 bg-pink-100 hover:bg-pink-200 border-2 border-black rounded-lg px-1.5 py-0.5 text-[10px] font-black uppercase cursor-pointer"
                    >
                      <NodeMiniAvatar node={targetNode} size="w-4 h-4" />
                      <span className="truncate max-w-[95px]">{t}</span>
                    </button>
                  </div>

                  <span className="text-[9px] font-black uppercase text-slate-400">
                    {formatRelativeTime(link.createdAt)}
                  </span>
                </div>

                {/* Badges */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`${topicMeta.bg} border border-black rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase`}>
                    {topicMeta.icon} {topicMeta.label}
                  </span>
                  {link.isQuestMode && (
                    <span className="bg-yellow-300 border border-black rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase">
                      ⚔️ Daily Quest
                    </span>
                  )}
                  {link.helpsCount > 1 && (
                    <span className="bg-lime-300 border border-black rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase">
                      {link.helpsCount}x Chain
                    </span>
                  )}
                </div>

                {/* Story Body */}
                <p className="text-xs sm:text-[13px] font-bold text-slate-800 leading-snug bg-slate-50 border-2 border-black/15 rounded-xl p-2.5">
                  {link.comment || 'Passed the kindness chain forward!'}
                </p>

                {/* Reddit-style Action Bar */}
                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <div className="flex items-center gap-1">
                    {FEED_REACTIONS.map((emoji) => {
                      const count = link.reactions?.[emoji] || 0;
                      return (
                        <button
                          key={emoji}
                          onClick={() => onReactLink(s, t, emoji)}
                          className={`px-1.5 py-0.5 rounded-lg border-2 border-black text-[11px] font-black cursor-pointer transition-transform active:scale-95 flex items-center gap-1 ${
                            count > 0 ? 'bg-yellow-100' : 'bg-white hover:bg-slate-100'
                          }`}
                        >
                          <span>{emoji}</span>
                          {count > 0 && <span className="text-[10px]">{count}</span>}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setExpandedKey(isExpanded ? null : key);
                        setDraftComment('');
                      }}
                      className={`px-2 py-1 rounded-lg border-2 border-black text-[10px] font-black uppercase cursor-pointer shadow-[2px_2px_0px_#000] ${
                        isExpanded ? 'bg-cyan-300' : 'bg-slate-100 hover:bg-cyan-100'
                      }`}
                    >
                      💬 {thread.length}
                    </button>
                    <button
                      onClick={() => onFlyToLink(s, t)}
                      className="px-2 py-1 rounded-lg border-2 border-black bg-lime-300 hover:bg-lime-200 text-[10px] font-black uppercase cursor-pointer shadow-[2px_2px_0px_#000]"
                      title="Fly camera to this chain on the graph"
                    >
                      📍 Map
                    </button>
                  </div>
                </div>

                {/* Expandable Reddit-style Thread Comments */}
                {isExpanded && (
                  <div className="mt-1 pt-2.5 border-t-2 border-dashed border-black flex flex-col gap-2">
                    {thread.length === 0 ? (
                      <p className="text-[11px] font-bold text-slate-400 italic">
                        No replies yet — start the thread!
                      </p>
                    ) : (
                      thread.map((c) => (
                        <div
                          key={c.id}
                          className="bg-slate-50 border-2 border-black rounded-xl p-2 text-xs flex flex-col gap-0.5"
                        >
                          <div className="flex items-center justify-between">
                            <button
                              onClick={() => c.authorNodeId && onFlyToNode(c.authorNodeId)}
                              className="font-black text-[10px] uppercase text-pink-600 hover:underline cursor-pointer"
                            >
                              {c.authorNodeId || 'MEMBER'}
                            </button>
                            <span className="text-[9px] font-bold text-slate-400">
                              {formatRelativeTime(c.createdAt)}
                            </span>
                          </div>
                          <p className="font-bold text-slate-800 text-[11px] leading-snug">{c.body}</p>
                        </div>
                      ))
                    )}

                    <form onSubmit={(e) => handleSubmitComment(e, s, t)} className="flex gap-1.5 mt-1">
                      <input
                        type="text"
                        maxLength={500}
                        value={draftComment}
                        onChange={(e) => setDraftComment(e.target.value)}
                        placeholder={session ? 'Write a reply (+2 🪙)...' : 'Sign in to reply...'}
                        className="flex-1 border-2 border-black rounded-lg px-2.5 py-1.5 text-xs font-bold bg-white outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submittingKey === key}
                        className="bg-black text-white px-3 py-1.5 rounded-lg font-black text-[10px] uppercase cursor-pointer disabled:opacity-50"
                      >
                        {submittingKey === key ? '...' : 'Reply'}
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}
