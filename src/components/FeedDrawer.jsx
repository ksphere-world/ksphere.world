// frontend/src/components/FeedDrawer.jsx
import { useState, useMemo, useEffect } from 'react';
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
  onRequireAuth,
  focusedThreadKey = null
}) {
  const [sortBy, setSortBy] = useState('hot');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedKey, setExpandedKey] = useState(null);
  const [draftComment, setDraftComment] = useState('');
  const [submittingKey, setSubmittingKey] = useState(null);
  const [lightboxUrl, setLightboxUrl] = useState('');

  useEffect(() => {
    if (focusedThreadKey) {
      queueMicrotask(() => setExpandedKey(focusedThreadKey));
    }
  }, [focusedThreadKey]);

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
      return reacts + comms * 2 + (l.helpsCount || 1) * 3 + (l.isQuestMode ? 4 : 0) + (l.imageUrl ? 2 : 0);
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
    <>
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl('')}
          className="fixed inset-0 z-[95] bg-black/90 flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={lightboxUrl}
            alt="Full deed photo"
            className="max-w-full max-h-[88vh] rounded-2xl border-4 border-white object-contain"
          />
        </div>
      )}

      <aside className="relative z-20 w-full md:w-[340px] lg:w-[375px] h-full shrink-0 bg-[#fdfbf7] border-r-0 md:border-r-4 border-black flex flex-col pointer-events-auto">
        {/* Header */}
        <div className="px-3 py-2.5 border-b-3 border-black bg-yellow-300 flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2 className="font-black uppercase text-sm sm:text-base tracking-wider text-black leading-none flex items-center gap-1.5">
              📰 Global Threads
              <span className="text-[10px] bg-white border-2 border-black rounded-md px-1.5 py-0.5 shadow-[1px_1px_0px_#000]">
                {sortedLinks.length}
              </span>
            </h2>
            <p className="text-[9px] font-bold uppercase text-slate-800 mt-0.5">
              Live kindness stories, photos &amp; replies
            </p>
          </div>
          <button
            onClick={onClose}
            className="hidden md:flex bg-white hover:bg-red-400 text-black border-2 border-black rounded-lg px-2 py-1 text-[10px] font-black uppercase shadow-[2px_2px_0px_#000] active:scale-95 cursor-pointer"
            title="Collapse threads sidebar"
          >
            Hide ◀
          </button>
        </div>

        {/* Search + Sort Tabs */}
        <div className="p-2.5 border-b-2 border-black bg-white flex flex-col gap-2 shrink-0">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search K-Tags, stories, or replies..."
            className="w-full border-2 border-black rounded-xl px-3 py-1.5 text-xs font-bold bg-slate-50 text-slate-900 focus:bg-cyan-50 outline-none"
          />

          <div className="flex gap-1">
            {[
              { id: 'hot', label: '🔥 Hot' },
              { id: 'new', label: '🆕 New' },
              { id: 'top', label: '🏆 Top' },
              { id: 'quests', label: '⚔️ Quests' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSortBy(tab.id)}
                className={`flex-1 py-1 rounded-lg border-2 border-black font-black text-[10px] uppercase cursor-pointer transition-all ${
                  sortBy === tab.id
                    ? 'bg-pink-400 text-black shadow-[2px_2px_0px_#000]'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Topic Flair Strip */}
          <div className="flex gap-1 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden">
            {TOPICS.map((t) => (
              <button
                key={t.id}
                onClick={() => onSelectTopic(t.id)}
                className={`shrink-0 px-2 py-0.5 rounded-full border-2 border-black text-[9px] font-black uppercase cursor-pointer transition-all flex items-center gap-1 ${
                  activeTopic === t.id
                    ? `${t.bg} text-black shadow-[1px_1px_0px_#000]`
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{t.icon}</span>
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Feed List */}
        <div className="flex-1 overflow-y-auto p-2.5 pb-16 md:pb-4 flex flex-col gap-2.5">
          {sortedLinks.length === 0 ? (
            <div className="bg-white border-4 border-black border-dashed rounded-2xl p-6 text-center mt-4">
              <p className="text-2xl mb-2">🌱</p>
              <p className="font-black uppercase text-xs text-slate-500">
                No stories match this filter yet.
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
                  className={`bg-white border-3 rounded-2xl p-3 shadow-[3px_3px_0px_#000] flex flex-col gap-2 ${
                    isExpanded ? 'border-pink-500 ring-2 ring-pink-300' : 'border-black'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1 flex-wrap min-w-0">
                      <button
                        onClick={() => {
                          onFlyToNode(s);
                          if (sourceNode) onOpenProfile(sourceNode);
                        }}
                        className="inline-flex items-center gap-1 bg-cyan-100 hover:bg-cyan-200 border-2 border-black rounded-lg px-1.5 py-0.5 text-[10px] font-black uppercase text-black cursor-pointer"
                      >
                        <NodeMiniAvatar node={sourceNode} size="w-4 h-4" />
                        <span className="truncate max-w-[85px]">{s}</span>
                      </button>
                      <span className="font-black text-[10px] text-black">➔</span>
                      <button
                        onClick={() => {
                          onFlyToNode(t);
                          if (targetNode) onOpenProfile(targetNode);
                        }}
                        className="inline-flex items-center gap-1 bg-pink-100 hover:bg-pink-200 border-2 border-black rounded-lg px-1.5 py-0.5 text-[10px] font-black uppercase text-black cursor-pointer"
                      >
                        <NodeMiniAvatar node={targetNode} size="w-4 h-4" />
                        <span className="truncate max-w-[85px]">{t}</span>
                      </button>
                    </div>

                    <span className="text-[9px] font-black uppercase text-slate-500">
                      {formatRelativeTime(link.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 flex-wrap">
                    <span className={`${topicMeta.bg} text-black border border-black rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase`}>
                      {topicMeta.icon} {topicMeta.label}
                    </span>
                    {link.isQuestMode && (
                      <span className="bg-yellow-300 text-black border border-black rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase">
                        ⚔️ Quest
                      </span>
                    )}
                    {link.helpsCount > 1 && (
                      <span className="bg-lime-300 text-black border border-black rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase">
                        {link.helpsCount}x
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-bold text-slate-900 leading-snug bg-slate-50 border border-black/15 rounded-xl p-2">
                    {link.comment || 'Passed the kindness chain forward!'}
                  </p>

                  {link.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(link.imageUrl)}
                      className="block w-full overflow-hidden rounded-xl border-2 border-black cursor-zoom-in"
                    >
                      <img
                        src={link.imageUrl}
                        alt={`Kindness from ${s} to ${t}`}
                        className="w-full max-h-44 object-cover hover:scale-[1.02] transition-transform"
                        loading="lazy"
                      />
                    </button>
                  )}

                  <div className="flex items-center justify-between gap-1.5 pt-0.5 flex-wrap">
                    <div className="flex items-center gap-1">
                      {FEED_REACTIONS.map((emoji) => {
                        const count = link.reactions?.[emoji] || 0;
                        return (
                          <button
                            key={emoji}
                            onClick={() => onReactLink(s, t, emoji)}
                            className={`px-1.5 py-0.5 rounded-lg border-2 border-black text-[10px] font-black text-black cursor-pointer flex items-center gap-0.5 ${
                              count > 0 ? 'bg-yellow-100' : 'bg-white hover:bg-slate-100'
                            }`}
                          >
                            <span>{emoji}</span>
                            {count > 0 && <span>{count}</span>}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setExpandedKey(isExpanded ? null : key);
                          setDraftComment('');
                        }}
                        className={`px-2 py-1 rounded-lg border-2 border-black text-[10px] font-black uppercase text-black cursor-pointer shadow-[1px_1px_0px_#000] ${
                          isExpanded ? 'bg-cyan-300' : 'bg-slate-100 hover:bg-cyan-100'
                        }`}
                      >
                        💬 {thread.length}
                      </button>
                      <button
                        onClick={() => onFlyToLink(s, t)}
                        className="px-2 py-1 rounded-lg border-2 border-black bg-lime-300 hover:bg-lime-200 text-[10px] font-black uppercase text-black cursor-pointer shadow-[1px_1px_0px_#000]"
                        title="Show this chain on the graph"
                      >
                        📍 Map
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-1 pt-2 border-t-2 border-dashed border-black flex flex-col gap-1.5">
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
                            <p className="font-bold text-slate-900 text-[11px] leading-snug">{c.body}</p>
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
                          className="flex-1 border-2 border-black rounded-lg px-2.5 py-1 text-xs font-bold bg-white text-slate-900 outline-none"
                        />
                        <button
                          type="submit"
                          disabled={submittingKey === key}
                          className="bg-black text-white px-2.5 py-1 rounded-lg font-black text-[10px] uppercase cursor-pointer disabled:opacity-50"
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
    </>
  );
}
