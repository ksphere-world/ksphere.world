// frontend/src/App.jsx
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import KindnessGraph from './components/KindnessGraph';
import FeedDrawer from './components/FeedDrawer';
import LeaderboardModal from './components/LeaderboardModal';
import LogKindnessForm from './components/LogKindnessForm';
import {
  SettingsModal,
  TutorialModal,
  NodeDetailsModal,
  NodeManagerModal,
  RequestsModal,
  QuickQRModal
} from './components/Modals';
import { supabase } from './supabaseClient';
import {
  TODAYS_QUEST,
  TOPICS,
  SHOP_EFFECTS,
  SHOP_TITLES,
  SHOP_THEMES,
  SHOP_FRAMES,
  SHOP_SHAPES,
  SHOP_ARROWS,
  COIN_PACKS
} from './constants';

function BrawlButton({
  text,
  icon,
  colorScheme,
  onClick,
  className = '',
  isLink = false,
  to,
  hideTextOnMobile = false,
  badge = 0
}) {
  const palettes = {
    yellow: { top: '#FFE866', mid: '#FFCC00', bot: '#D68A00', textStroke: true },
    blue: { top: '#63B8FF', mid: '#2979FF', bot: '#003C8F', textStroke: true },
    pink: { top: '#FFB3D9', mid: '#FF66B2', bot: '#CC0066', textStroke: true },
    purple: { top: '#E6CCFF', mid: '#B266FF', bot: '#7F00FF', textStroke: true },
    green: { top: '#B9F6CA', mid: '#00E676', bot: '#00C853', textStroke: true },
    dark: { top: '#5A627B', mid: '#384055', bot: '#22283A', textStroke: true },
    white: { top: '#ffffff', mid: '#f8fafc', bot: '#94a3b8', textStroke: false }
  };
  const p = palettes[colorScheme] || palettes.blue;

  const baseClasses = `relative inline-flex items-center justify-center rounded-lg border-2 sm:border-[3px] border-black active:scale-95 transition-transform duration-75 shrink-0 whitespace-nowrap cursor-pointer select-none shadow-[-1px_1px_0_#000,-2px_2px_0_#000] sm:shadow-[-1px_1px_0_#000,-2px_2px_0_#000,-3px_3px_0_#000,-4px_4px_0_#000] ${className}`;

  const buttonStyle = {
    transform: 'skewX(-8deg)',
    backgroundColor: p.bot,
    backgroundImage: `linear-gradient(to bottom, ${p.top} 0%, ${p.top} 15%, ${p.mid} 15%, ${p.mid} 82%, ${p.bot} 82%, ${p.bot} 100%)`
  };

  const textStyle = p.textStroke
    ? {
        color: 'white',
        textShadow:
          '-1px -1px 0 #000, 0px -1px 0 #000, 1px -1px 0 #000, -1px 0px 0 #000, 1px 0px 0 #000, -1px 1px 0 #000, 0px 1px 0 #000, 1px 1px 0 #000, 0px 2px 0 #000'
      }
    : { color: 'black' };

  const content = (
    <div
      style={{ transform: 'skewX(8deg)' }}
      className="px-2.5 py-1.5 sm:px-3.5 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-[13px] font-black uppercase tracking-wider"
    >
      {icon && <span className="drop-shadow-md text-sm sm:text-base">{icon}</span>}
      <span style={textStyle} className={hideTextOnMobile ? 'hidden sm:inline-block' : 'inline-block'}>
        {text}
      </span>
    </div>
  );

  const badgeEl =
    badge > 0 ? (
      <span
        style={{ transform: 'skewX(8deg)' }}
        className="absolute -top-2 -right-2 bg-red-500 text-white border-2 border-black rounded-full min-w-[20px] h-5 px-1 text-[10px] font-black flex items-center justify-center shadow-[1px_1px_0_#000] z-10"
      >
        {badge}
      </span>
    ) : null;

  if (isLink) {
    return (
      <Link to={to} className={baseClasses} style={buttonStyle} onClick={onClick}>
        {content}
        {badgeEl}
      </Link>
    );
  }
  return (
    <button onClick={onClick} className={baseClasses} style={buttonStyle}>
      {content}
      {badgeEl}
    </button>
  );
}

const mockFallbackTree = {
  nodes: [{ id: 'SEED-NODE', shape: 'hexagon', type: 'emoji', value: '🌱', is_claimed: false }],
  links: []
};

const SFX = {
  pop: new Audio('https://s3.amazonaws.com/freecodecamp/simonSound1.mp3'),
  buy: new Audio('https://s3.amazonaws.com/freecodecamp/simonSound2.mp3'),
  ding: new Audio('https://s3.amazonaws.com/freecodecamp/simonSound3.mp3')
};

const playSound = (type) => {
  if (SFX[type]) {
    SFX[type].currentTime = 0;
    SFX[type].play().catch(() => {});
  }
};

function mergeReactionCounts(seedReacts, dbCounts) {
  const merged = {};
  if (seedReacts && typeof seedReacts === 'object') {
    Object.entries(seedReacts).forEach(([emoji, cnt]) => {
      merged[emoji] = (merged[emoji] || 0) + Number(cnt || 0);
    });
  }
  if (dbCounts && typeof dbCounts === 'object') {
    Object.entries(dbCounts).forEach(([emoji, cnt]) => {
      merged[emoji] = (merged[emoji] || 0) + Number(cnt || 0);
    });
  }
  return merged;
}

function clampPopupPos(x, y) {
  const padX = 125;
  const padTop = 190;
  const padBottom = 30;
  return {
    x: Math.min(Math.max(x, padX), Math.max(padX, window.innerWidth - padX)),
    y: Math.min(Math.max(y, padTop), Math.max(padTop, window.innerHeight - padBottom))
  };
}

function App() {
  const [session, setSession] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [showSplash, setShowSplash] = useState(true);
  const [isFadingSplash, setIsFadingSplash] = useState(false);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState('threads'); // 'threads' | 'graph' on small screens
  const [desktopShowThreads, setDesktopShowThreads] = useState(true); // Default open on Windows/desktop!
  const [focusedThreadKey, setFocusedThreadKey] = useState(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showNodeManager, setShowNodeManager] = useState(false);
  const [initialClaimTag, setInitialClaimTag] = useState('');
  const [showRequests, setShowRequests] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);
  const [nodeMenu, setNodeMenu] = useState(null);
  const [linkPopup, setLinkPopup] = useState(null);
  const [showQRModal, setShowQRModal] = useState(false);
  const [showQuestModal, setShowQuestModal] = useState(false);
  const [showShopModal, setShowShopModal] = useState(false);
  const [shopTab, setShopTab] = useState('themes');
  const [confirmPurchase, setConfirmPurchase] = useState(null);
  const [shopMsg, setShopMsg] = useState('');
  const [isRedirecting, setIsRedirecting] = useState(false);

  const [globalGraph, setGlobalGraph] = useState({ nodes: [], links: [] });
  const [commentsByLink, setCommentsByLink] = useState({});
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [activeTopic, setActiveTopic] = useState('all');
  const [focusTarget, setFocusTarget] = useState(null);
  const [quickSearch, setQuickSearch] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const ensuringUsersRef = useRef(new Set());
  const interactTimeout = useRef(null);
  const handledUrlParamsRef = useRef(false);
  const lastFetchRef = useRef(0);

  const showToast = useCallback((text) => {
    setToastMsg(text);
    setTimeout(() => setToastMsg((curr) => (curr === text ? '' : curr)), 4000);
  }, []);

  // Fast splash screen
  useEffect(() => {
    const t1 = setTimeout(() => setIsFadingSplash(true), 400);
    const t2 = setTimeout(() => setShowSplash(false), 700);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // Global click SFX
  useEffect(() => {
    const handleGlobalClick = (e) => {
      if (e.target.closest('button, a, [role="button"], .cursor-pointer, input[type="checkbox"]')) {
        playSound('pop');
      }
    };
    document.addEventListener('click', handleGlobalClick, { capture: true });
    return () => document.removeEventListener('click', handleGlobalClick, { capture: true });
  }, []);

  // Surface any OAuth redirect error cleanly
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const errDesc =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    if (errDesc) {
      queueMicrotask(() => showToast(`⚠️ Sign-in issue: ${errDesc}`));
    }
  }, [showToast]);

  const handleMapInteractionStart = () => {
    if (window.innerWidth >= 768) return;
    if (interactTimeout.current) clearTimeout(interactTimeout.current);
    interactTimeout.current = setTimeout(() => {
      const topUI = document.getElementById('ui-top');
      const botUI = document.getElementById('ui-bottom');
      if (topUI) {
        topUI.style.transform = 'translateY(-5rem)';
        topUI.style.opacity = '0';
      }
      if (botUI) {
        botUI.style.transform = 'translateY(10rem)';
        botUI.style.opacity = '0';
        botUI.style.pointerEvents = 'none';
      }
    }, 150);
  };

  const handleMapInteractionEnd = () => {
    if (window.innerWidth >= 768) return;
    if (interactTimeout.current) clearTimeout(interactTimeout.current);
    interactTimeout.current = setTimeout(() => {
      const topUI = document.getElementById('ui-top');
      const botUI = document.getElementById('ui-bottom');
      if (topUI) {
        topUI.style.transform = 'translateY(0)';
        topUI.style.opacity = '1';
      }
      if (botUI) {
        botUI.style.transform = 'translateY(0)';
        botUI.style.opacity = '1';
        botUI.style.pointerEvents = 'auto';
      }
    }, 650);
  };

  const getTapPos = (e) => {
    if (e && typeof e.clientX === 'number') return clampPopupPos(e.clientX, e.clientY);
    if (e && e.touches && e.touches.length > 0) return clampPopupPos(e.touches[0].clientX, e.touches[0].clientY);
    if (e && e.changedTouches && e.changedTouches.length > 0) {
      return clampPopupPos(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    }
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  };

  // Pure REST fetch (ZERO Supabase Realtime WebSockets used — free-tier safe!)
  const fetchGlobalGraph = useCallback(async () => {
    lastFetchRef.current = Date.now();
    const [
      { data: dbNodes, error: nodesError },
      { data: dbLinks, error: linksError },
      { data: dbNodeReacts },
      { data: dbLinkReacts },
      { data: dbFollows },
      { data: dbComments }
    ] = await Promise.all([
      supabase.from('nodes').select('*'),
      supabase.from('links').select('*'),
      supabase.from('node_reactions').select('*'),
      supabase.from('link_reactions').select('*'),
      supabase.from('node_follows').select('*'),
      supabase.from('link_comments').select('*').order('created_at', { ascending: true })
    ]);

    if (!nodesError && !linksError && dbNodes && dbNodes.length > 0) {
      const aggregatedNodeReacts = {};
      if (dbNodeReacts) {
        dbNodeReacts.forEach((r) => {
          const nId = r.node_id || r.node || r.id;
          if (!nId) return;
          if (!aggregatedNodeReacts[nId]) aggregatedNodeReacts[nId] = {};
          aggregatedNodeReacts[nId][r.emoji] = (aggregatedNodeReacts[nId][r.emoji] || 0) + 1;
        });
      }

      const aggregatedLinkReacts = {};
      if (dbLinkReacts) {
        dbLinkReacts.forEach((r) => {
          const sId = r.source_id || r.source;
          const tId = r.target_id || r.target;
          if (!sId || !tId) return;
          const key = `${sId}|${tId}`;
          if (!aggregatedLinkReacts[key]) aggregatedLinkReacts[key] = {};
          aggregatedLinkReacts[key][r.emoji] = (aggregatedLinkReacts[key][r.emoji] || 0) + 1;
        });
      }

      const groupedComments = {};
      if (dbComments) {
        dbComments.forEach((c) => {
          const key = `${c.source_id}|${c.target_id}`;
          if (!groupedComments[key]) groupedComments[key] = [];
          groupedComments[key].push({
            id: c.id,
            authorNodeId: c.author_node_id,
            body: c.body,
            createdAt: c.created_at
          });
        });
      }
      setCommentsByLink(groupedComments);

      const followMap = {};
      if (dbFollows) {
        dbFollows.forEach((f) => {
          const followingId = f.following_node_id || f.following_id || f.target_id;
          const followerId = f.follower_id || f.user_id;
          if (!followingId) return;
          if (!followMap[followingId]) followMap[followingId] = [];
          followMap[followingId].push(followerId);
        });
      }

      const {
        data: { session: authSession }
      } = await supabase.auth.getSession();
      const activeUserId = authSession?.user?.id;

      const helpCounts = {};
      const approvedLinks = (dbLinks || []).filter((l) => l.status === 'approved' || !l.status);
      approvedLinks.forEach((l) => {
        helpCounts[l.source] = (helpCounts[l.source] || 0) + (l.helps_count || 1);
      });

      if (activeUserId) {
        const myOwnedIds = new Set(
          dbNodes
            .filter((n) => n.user_id === activeUserId || n.created_by === activeUserId)
            .map((n) => n.id)
        );
        const pendingCount = (dbLinks || []).filter(
          (l) => l.status === 'pending' && myOwnedIds.has(l.source)
        ).length;
        setPendingRequestsCount(pendingCount);
      } else {
        setPendingRequestsCount(0);
      }

      const claimedNodes = dbNodes.filter((n) => n.is_claimed);
      claimedNodes.sort((a, b) => (helpCounts[b.id] || 0) - (helpCounts[a.id] || 0));
      const ranks = {};
      claimedNodes.forEach((n, idx) => {
        ranks[n.id] = idx + 1;
      });

      const todayStr = new Date().toISOString().split('T')[0];

      setGlobalGraph({
        nodes: dbNodes.map((n) => {
          const nodeFollowers = followMap[n.id] || [];
          const didQuestToday = n.last_quest_date === todayStr;

          let cosmeticsPayload = {};
          if (typeof n.cosmetics === 'object' && n.cosmetics) {
            cosmeticsPayload = n.cosmetics;
          } else if (typeof n.cosmetics === 'string') {
            try {
              cosmeticsPayload = JSON.parse(n.cosmetics);
            } catch {
              cosmeticsPayload = {};
            }
          }

          return {
            id: n.id,
            shape: n.shape,
            type: n.type,
            value: n.value,
            bio: n.bio || '',
            socials: n.socials,
            is_claimed: n.is_claimed,
            user_id: n.user_id,
            rank: ranks[n.id] || '-',
            reactions: mergeReactionCounts(n.seed_reactions, aggregatedNodeReacts[n.id]),
            followersCount: nodeFollowers.length,
            isFollowedByMe: activeUserId ? nodeFollowers.includes(activeUserId) : false,
            questsCompleted: n.quests_completed || 0,
            questStreak: n.quest_streak || 0,
            glowingQuestHalo: didQuestToday,
            title: cosmeticsPayload.title || null,
            mapTheme: cosmeticsPayload.mapTheme || 'classic',
            frame: cosmeticsPayload.frame || 'none',
            verified: cosmeticsPayload.verified || false,
            coins: n.karma_coins ?? 100,
            unlockedCosmetics: n.unlocked_cosmetics || [],
            cosmetics: cosmeticsPayload
          };
        }),
        links: approvedLinks.map((l) => {
          const creator = dbNodes.find((nd) => nd.id === l.source);
          let linkCosmetic = 'classic';
          if (creator) {
            let srcCosm = {};
            if (typeof creator.cosmetics === 'object' && creator.cosmetics) srcCosm = creator.cosmetics;
            else if (typeof creator.cosmetics === 'string') {
              try {
                srcCosm = JSON.parse(creator.cosmetics || '{}');
              } catch {
                srcCosm = {};
              }
            }
            if (srcCosm?.arrow) linkCosmetic = srcCosm.arrow;
          }

          const key = `${l.source}|${l.target}`;
          return {
            source: l.source,
            target: l.target,
            customColor: l.custom_color,
            helpsCount: l.helps_count || 1,
            comment: l.comment || '',
            imageUrl: l.image_url || '',
            topic: l.topic || 'general',
            createdAt: l.created_at,
            commentCount: (groupedComments[key] || []).length,
            reactions: mergeReactionCounts(l.seed_reactions, aggregatedLinkReacts[key]),
            isQuestMode: l.is_quest,
            arrowStyle: linkCosmetic
          };
        })
      });
    } else {
      setGlobalGraph(mockFallbackTree);
    }
  }, []);

  // Single-flight primary node creation with collision retry
  const ensurePrimaryNode = useCallback(
    async (userSession) => {
      const userId = userSession?.user?.id;
      if (!userId || ensuringUsersRef.current.has(userId)) return;
      ensuringUsersRef.current.add(userId);

      try {
        const { data: existingNodes } = await supabase
          .from('nodes')
          .select('id')
          .eq('user_id', userId)
          .eq('is_claimed', true)
          .limit(1);

        if (!existingNodes || existingNodes.length === 0) {
          const rawName =
            userSession.user.user_metadata?.full_name ||
            userSession.user.email?.split('@')[0] ||
            'KIND';
          const cleanName = rawName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().substring(0, 10) || 'MEMBER';

          for (let attempt = 0; attempt < 3; attempt++) {
            const suffix = Math.floor(1000 + Math.random() * 9000);
            const primaryTag = `${cleanName}-${suffix}`;
            const { error: insErr } = await supabase.from('nodes').insert({
              id: primaryTag,
              user_id: userId,
              created_by: userId,
              shape: 'circle',
              type: 'image',
              value:
                userSession.user.user_metadata?.avatar_url ||
                `https://api.dicebear.com/9.x/adventurer/svg?seed=${userId}`,
              socials: userSession.user.user_metadata?.socials || {},
              is_claimed: true
            });

            if (!insErr) {
              fetchGlobalGraph();
              break;
            }
            if (insErr.code !== '23505') break;
          }
        }
      } finally {
        ensuringUsersRef.current.delete(userId);
      }
    },
    [fetchGlobalGraph]
  );

  useEffect(() => {
    let isMounted = true;

    supabase.auth.getSession().then(({ data: { session: initSession } }) => {
      if (!isMounted) return;
      setSession(initSession);
      setIsAuthLoading(false);
      if (initSession) ensurePrimaryNode(initSession);
    });

    const {
      data: { subscription: authSub }
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setIsAuthLoading(false);
      if (nextSession) ensurePrimaryNode(nextSession);
    });

    queueMicrotask(() => {
      if (isMounted) fetchGlobalGraph();
    });

    // Refresh lightly when user returns to browser tab after > 30s (no WebSockets!)
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchRef.current > 30000) {
        fetchGlobalGraph();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      isMounted = false;
      authSub.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [ensurePrimaryNode, fetchGlobalGraph]);

  // Handle ?claimTag=XYZ and ?node=XYZ deep links
  useEffect(() => {
    if (handledUrlParamsRef.current || globalGraph.nodes.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const claimParam = params.get('claimTag');
    const nodeParam = params.get('node');

    if (claimParam) {
      handledUrlParamsRef.current = true;
      const cleanClaim = claimParam.toUpperCase().trim();
      queueMicrotask(() => {
        if (session) {
          setInitialClaimTag(cleanClaim);
          setShowNodeManager(true);
        } else {
          showToast(`🔒 Sign in to claim node ${cleanClaim}!`);
        }
      });
    } else if (nodeParam) {
      handledUrlParamsRef.current = true;
      const cleanNode = nodeParam.toUpperCase().trim();
      const found = globalGraph.nodes.find((n) => n.id === cleanNode);
      if (found) {
        queueMicrotask(() => {
          setMobilePane('graph');
          setFocusTarget({ type: 'node', id: cleanNode, ts: Date.now() });
          setSelectedNode(found);
        });
      }
    }
  }, [globalGraph.nodes, session, showToast]);

  const handleGoogleLogin = async () => {
    setMobileMenuOpen(false);
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
  };

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await supabase.auth.signOut();
    showToast('👋 Signed out cleanly');
  };

  const totalNodes = globalGraph.nodes.filter((n) => !n.ghost).length;
  const totalConnections = globalGraph.links.length;
  const targetsSet = new Set(
    globalGraph.links.map((l) => (typeof l.target === 'object' ? l.target.id : l.target))
  );
  const activeChainsCount = globalGraph.nodes.filter((n) => !n.ghost && !targetsSet.has(n.id)).length;

  let myPrimaryNode = null;
  let myHelpedCount = 0;
  let myHelpedByCount = 0;
  let myRank = 'Starter Seed 🌰';
  let myRankNumber = '-';

  if (session && globalGraph.nodes.length > 0) {
    myPrimaryNode = globalGraph.nodes.find((n) => n.user_id === session.user.id && n.is_claimed);
    if (myPrimaryNode) {
      myRankNumber = myPrimaryNode.rank || '-';
      myHelpedCount = globalGraph.links
        .filter((l) => (typeof l.source === 'object' ? l.source.id : l.source) === myPrimaryNode.id)
        .reduce((sum, l) => sum + (l.helpsCount || 1), 0);

      myHelpedByCount = globalGraph.links
        .filter((l) => (typeof l.target === 'object' ? l.target.id : l.target) === myPrimaryNode.id)
        .reduce((sum, l) => sum + (l.helpsCount || 1), 0);

      if (myHelpedCount >= 25) myRank = 'Global Legend 👑';
      else if (myHelpedCount >= 10) myRank = 'Kindness Catalyst ⚡';
      else if (myHelpedCount >= 3) myRank = 'Rising Star ⭐';
      else if (myHelpedCount >= 1) myRank = 'Sprout 🌱';
    }
  }

  const handleManualRefresh = () => {
    fetchGlobalGraph();
    setFocusTarget(null);
    window.dispatchEvent(new CustomEvent('recenter-graph'));
  };

  const handleFlyToNode = useCallback((nodeId) => {
    setMobilePane('graph');
    setFocusTarget({ type: 'node', id: nodeId, ts: Date.now() });
    setNodeMenu(null);
    setLinkPopup(null);
  }, []);

  const handleFlyToLink = useCallback((source, target) => {
    setMobilePane('graph');
    setFocusTarget({ type: 'link', source, target, ts: Date.now() });
    setNodeMenu(null);
    setLinkPopup(null);
  }, []);

  const handleReactLink = useCallback(
    async (source, target, emoji) => {
      if (!session) {
        showToast('🔒 Sign in to upvote or react!');
        return;
      }
      setGlobalGraph((prev) => ({
        nodes: prev.nodes,
        links: prev.links.map((l) => {
          const s = typeof l.source === 'object' ? l.source.id : l.source;
          const t = typeof l.target === 'object' ? l.target.id : l.target;
          if (s === source && t === target) {
            return { ...l, reactions: { ...(l.reactions || {}), [emoji]: (l.reactions?.[emoji] || 0) + 1 } };
          }
          return l;
        })
      }));
      await supabase.rpc('toggle_link_reaction', {
        p_source: source,
        p_target: target,
        p_emoji: emoji
      });
      fetchGlobalGraph();
    },
    [session, fetchGlobalGraph, showToast]
  );

  const handleAddComment = useCallback(
    async (source, target, body) => {
      if (!session) {
        showToast('🔒 Sign in to post a reply!');
        return;
      }
      const { error } = await supabase.rpc('add_link_comment', {
        p_source: source,
        p_target: target,
        p_body: body
      });
      if (error) {
        showToast(`⚠️ ${error.message}`);
        return;
      }
      playSound('ding');
      showToast('💬 Reply posted (+2 🪙)!');
      fetchGlobalGraph();
    },
    [session, fetchGlobalGraph, showToast]
  );

  const handleShopItemClick = async (item, categoryStr, currentEquipped) => {
    const isOwned =
      !item.price || item.price === 0 || (myPrimaryNode?.unlockedCosmetics || []).includes(item.id);

    if (isOwned) {
      if (currentEquipped === item.id) return;
      setGlobalGraph((prev) => ({
        nodes: prev.nodes.map((n) =>
          n.id === myPrimaryNode.id
            ? {
                ...n,
                shape: categoryStr === 'shape' ? item.id : n.shape,
                title: categoryStr === 'title' ? item.id : n.title,
                mapTheme: categoryStr === 'mapTheme' ? item.id : n.mapTheme,
                frame: categoryStr === 'frame' ? item.id : n.frame,
                cosmetics: { ...(n.cosmetics || {}), [categoryStr]: item.id }
              }
            : n
        ),
        links:
          categoryStr === 'arrow'
            ? prev.links.map((l) =>
                (typeof l.source === 'object' ? l.source.id : l.source) === myPrimaryNode.id
                  ? { ...l, arrowStyle: item.id }
                  : l
              )
            : prev.links
      }));

      const freshCosm = myPrimaryNode.cosmetics || {};
      await supabase.rpc('equip_cosmetics', {
        p_node: myPrimaryNode.id,
        p_shape: categoryStr === 'shape' ? item.id : myPrimaryNode.shape,
        p_effect: categoryStr === 'effect' ? item.id : freshCosm.effect,
        p_arrow: categoryStr === 'arrow' ? item.id : freshCosm.arrow,
        p_title: categoryStr === 'title' ? item.id : freshCosm.title,
        p_map_theme: categoryStr === 'mapTheme' ? item.id : freshCosm.mapTheme,
        p_frame: categoryStr === 'frame' ? item.id : freshCosm.frame,
        p_verified: freshCosm.verified
      });
      fetchGlobalGraph();
    } else {
      setConfirmPurchase({ item, categoryStr });
    }
  };

  const executePurchase = async () => {
    if (!confirmPurchase) return;
    const { item, categoryStr } = confirmPurchase;
    setConfirmPurchase(null);

    setGlobalGraph((prev) => ({
      nodes: prev.nodes.map((n) =>
        n.id === myPrimaryNode.id
          ? {
              ...n,
              coins: Math.max(0, n.coins - item.price),
              unlockedCosmetics: [...(n.unlockedCosmetics || []), item.id],
              shape: categoryStr === 'shape' ? item.id : n.shape,
              title: categoryStr === 'title' ? item.id : n.title,
              mapTheme: categoryStr === 'mapTheme' ? item.id : n.mapTheme,
              frame: categoryStr === 'frame' ? item.id : n.frame,
              cosmetics: { ...(n.cosmetics || {}), [categoryStr]: item.id }
            }
          : n
      ),
      links:
        categoryStr === 'arrow'
          ? prev.links.map((l) =>
              (typeof l.source === 'object' ? l.source.id : l.source) === myPrimaryNode.id
                ? { ...l, arrowStyle: item.id }
                : l
            )
          : prev.links
    }));

    const { data: success } = await supabase.rpc('buy_cosmetic', {
      p_node: myPrimaryNode.id,
      p_item_id: item.id,
      p_price: item.price
    });
    if (success) {
      playSound('buy');
      const freshCosm = myPrimaryNode.cosmetics || {};
      await supabase.rpc('equip_cosmetics', {
        p_node: myPrimaryNode.id,
        p_shape: categoryStr === 'shape' ? item.id : myPrimaryNode.shape,
        p_effect: categoryStr === 'effect' ? item.id : freshCosm.effect,
        p_arrow: categoryStr === 'arrow' ? item.id : freshCosm.arrow,
        p_title: categoryStr === 'title' ? item.id : freshCosm.title,
        p_map_theme: categoryStr === 'mapTheme' ? item.id : freshCosm.mapTheme,
        p_frame: categoryStr === 'frame' ? item.id : freshCosm.frame,
        p_verified: freshCosm.verified
      });
      fetchGlobalGraph();
    }
  };

  const handleBuyCoins = async (pack) => {
    playSound('buy');
    setIsRedirecting(true);
    setShopMsg('');
    try {
      const newBalance = (myPrimaryNode?.coins || 0) + pack.amount;
      setGlobalGraph((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === myPrimaryNode.id ? { ...n, coins: newBalance } : n))
      }));
      const { error } = await supabase
        .from('nodes')
        .update({ karma_coins: newBalance })
        .eq('id', myPrimaryNode.id);
      if (error) throw error;
      setShopMsg(`🎉 Claimed ${pack.amount} Free Coins!`);
      fetchGlobalGraph();
    } catch (err) {
      setShopMsg(`⚠️ Error: ${err.message}`);
    } finally {
      setIsRedirecting(false);
    }
  };

  const renderShopButton = (item, categoryStr, currentEquippedId) => {
    const isOwned =
      !item.price || item.price === 0 || (myPrimaryNode?.unlockedCosmetics || []).includes(item.id);
    const isEquipped = currentEquippedId === item.id || (!currentEquippedId && !item.id);

    return (
      <button
        key={item.id || item.label}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          handleShopItemClick(item, categoryStr, currentEquippedId);
        }}
        className={`flex flex-col items-center p-3 rounded-2xl border-4 shadow-[4px_4px_0px_#000] active:scale-95 transition-all cursor-pointer select-none ${
          isEquipped ? 'border-blue-500 bg-blue-100 ring-2 ring-blue-500 -translate-y-1' : 'border-black bg-white hover:bg-slate-100'
        }`}
      >
        <span className="text-3xl mb-1">{item.icon}</span>
        <span className="text-[9px] uppercase font-black mb-2 text-center leading-tight h-6 flex items-center text-black">
          {item.label}
        </span>

        {!isOwned ? (
          <span className="bg-yellow-300 border-2 border-black rounded-lg px-2 py-0.5 text-[10px] font-black text-black">
            🪙 {item.price}
          </span>
        ) : isEquipped ? (
          <span className="bg-lime-400 border-2 border-black rounded-lg px-2 py-0.5 text-[9px] font-black uppercase text-black">
            Equipped
          </span>
        ) : (
          <span className="bg-slate-200 border-2 border-black rounded-lg px-2 py-0.5 text-[9px] font-black uppercase text-slate-700">
            Equip
          </span>
        )}
      </button>
    );
  };

  const handleNodeClick = useCallback((node, event) => {
    playSound('pop');
    const p = getTapPos(event);
    setNodeMenu({ node, x: p.x, y: p.y });
    setLinkPopup(null);
  }, []);

  const handleLinkClick = useCallback((link, event) => {
    playSound('pop');
    const p = getTapPos(event);
    setLinkPopup({ link, x: p.x, y: p.y });
    setNodeMenu(null);
  }, []);

  const handleBackgroundClick = useCallback(() => {
    setNodeMenu(null);
    setLinkPopup(null);
  }, []);

  const searchMatches = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return [];
    return globalGraph.nodes
      .filter(
        (n) =>
          !n.ghost &&
          (n.id.toLowerCase().includes(q) || (n.title || '').toLowerCase().includes(q) || (n.bio || '').toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [quickSearch, globalGraph.nodes]);

  const activeLinkSource = linkPopup
    ? typeof linkPopup.link.source === 'object'
      ? linkPopup.link.source.id
      : linkPopup.link.source
    : '';
  const activeLinkTarget = linkPopup
    ? typeof linkPopup.link.target === 'object'
      ? linkPopup.link.target.id
      : linkPopup.link.target
    : '';

  return (
    <Router>
      <div className="min-h-screen h-screen overflow-hidden font-sans text-slate-900 bg-[#fdfbf7] flex flex-col selection:bg-pink-400 selection:text-white">
        {/* TOAST */}
        {toastMsg && (
          <div className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-[90] bg-black text-white border-4 border-yellow-400 px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider shadow-[6px_6px_0px_rgba(0,0,0,0.4)] pointer-events-none max-w-[92vw] text-center">
            {toastMsg}
          </div>
        )}

        {/* SPLASH SCREEN */}
        {showSplash && (
          <div
            className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#09090b] transition-all duration-300 ease-in-out ${
              isFadingSplash ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100 pointer-events-auto'
            }`}
          >
            <img src="/logo.png" alt="KSPHERE WORLD" className="h-16 md:h-20 w-auto object-contain animate-pulse" />
          </div>
        )}

        {/* K-SHOP CHECKOUT MODAL */}
        {confirmPurchase && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 pointer-events-auto">
            <div className="bg-white border-4 border-black p-6 rounded-3xl shadow-[12px_12px_0px_#000] w-full max-w-sm text-center relative">
              <button
                onClick={() => setConfirmPurchase(null)}
                className="absolute -top-4 -right-4 bg-red-500 text-white border-4 border-black rounded-full w-11 h-11 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_#000] cursor-pointer"
              >
                ✖
              </button>
              <h3 className="text-2xl font-black uppercase mb-4 text-black">Unlock Item?</h3>
              <div className="bg-cyan-50 border-4 border-black rounded-2xl p-5 mb-5 flex flex-col items-center">
                <div className="text-5xl mb-2">{confirmPurchase.item.icon}</div>
                <div className="font-black uppercase text-lg text-black">{confirmPurchase.item.label}</div>
                <div className="mt-3 inline-flex items-center gap-1.5 bg-yellow-300 px-4 py-1.5 border-3 border-black rounded-xl font-black text-lg text-black">
                  🪙 {confirmPurchase.item.price}
                </div>
              </div>
              {(myPrimaryNode?.coins || 0) >= confirmPurchase.item.price ? (
                <div className="flex gap-3">
                  <button
                    onClick={() => setConfirmPurchase(null)}
                    className="flex-1 py-3 font-black uppercase rounded-xl border-4 border-black bg-slate-200 text-black cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={executePurchase}
                    className="flex-1 py-3 font-black uppercase rounded-xl border-4 border-black bg-lime-400 hover:bg-lime-300 text-black cursor-pointer"
                  >
                    Unlock 🚀
                  </button>
                </div>
              ) : (
                <div className="bg-red-50 border-4 border-red-500 rounded-2xl p-3 text-red-700 text-xs font-bold">
                  Need {confirmPurchase.item.price - (myPrimaryNode?.coins || 0)} more 🪙! Log deeds or claim free coins in the Coins tab.
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODALS */}
        {showSettings && (
          <SettingsModal
            session={session}
            myPrimaryNode={myPrimaryNode}
            onClose={() => setShowSettings(false)}
            onRefreshGraph={fetchGlobalGraph}
          />
        )}
        {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} />}
        {showRequests && (
          <RequestsModal
            session={session}
            onClose={() => setShowRequests(false)}
            onRefreshGraph={fetchGlobalGraph}
          />
        )}
        {showNodeManager && (
          <NodeManagerModal
            session={session}
            initialClaimTag={initialClaimTag}
            onClose={() => {
              setShowNodeManager(false);
              setInitialClaimTag('');
            }}
            onRefreshGraph={fetchGlobalGraph}
          />
        )}
        {selectedNode && (
          <NodeDetailsModal
            node={selectedNode}
            links={globalGraph.links}
            onClose={() => setSelectedNode(null)}
            onFlyToLink={handleFlyToLink}
          />
        )}
        {showLeaderboard && (
          <LeaderboardModal
            nodes={globalGraph.nodes}
            links={globalGraph.links}
            onClose={() => setShowLeaderboard(false)}
            onFlyToNode={handleFlyToNode}
            onOpenProfile={(n) => setSelectedNode(n)}
          />
        )}
        {showQRModal && myPrimaryNode && (
          <QuickQRModal
            myPrimaryNode={myPrimaryNode}
            onClose={() => setShowQRModal(false)}
            onRefreshGraph={fetchGlobalGraph}
          />
        )}

        {/* NODE POPUP */}
        {nodeMenu && (
          <div
            style={{ top: nodeMenu.y, left: nodeMenu.x }}
            className="fixed z-50 transform -translate-x-1/2 -translate-y-[108%] pointer-events-auto animate-in fade-in zoom-in duration-150"
          >
            <div className="bg-white border-4 border-black rounded-2xl p-3 shadow-[6px_6px_0px_#000] flex flex-col gap-2 min-w-[185px] relative text-black">
              <button
                onClick={() => setNodeMenu(null)}
                className="absolute -top-3 -right-3 bg-red-400 text-black border-2 border-black rounded-full w-7 h-7 flex items-center justify-center font-black text-xs shadow-[2px_2px_0px_#000] z-10 cursor-pointer"
              >
                ✖
              </button>

              <div className="text-center font-black uppercase text-sm border-b-2 border-black pb-1 flex items-center justify-center gap-1 pr-3">
                {nodeMenu.node.id}
                {nodeMenu.node.verified && <span title="Verified">💎</span>}
              </div>

              <div className="flex gap-2 w-full">
                <div className="bg-yellow-300 flex-1 border-2 border-black rounded-lg px-1.5 py-1 text-[10px] font-black uppercase text-center">
                  <span>🏆 Rank</span>
                  <span className="block text-sm">#{nodeMenu.node.rank}</span>
                </div>
                <div className="bg-purple-300 flex-1 border-2 border-black rounded-lg px-1.5 py-1 text-[10px] font-black uppercase text-center">
                  <span>👥 Fans</span>
                  <span className="block text-sm">{nodeMenu.node.followersCount || 0}</span>
                </div>
              </div>

              <div className="flex justify-between items-center bg-slate-100 border-2 border-black rounded-lg p-1.5">
                {['🔥', '💖', '🙌', '👀'].map((emoji) => (
                  <button
                    key={emoji}
                    title={`React with ${emoji}`}
                    onClick={async () => {
                      if (!session) {
                        showToast('🔒 Sign in to react!');
                        return;
                      }
                      const targetId = nodeMenu.node.id;
                      setGlobalGraph((prev) => ({
                        nodes: prev.nodes.map((n) =>
                          n.id === targetId
                            ? { ...n, reactions: { ...(n.reactions || {}), [emoji]: (n.reactions?.[emoji] || 0) + 1 } }
                            : n
                        ),
                        links: prev.links
                      }));
                      setNodeMenu(null);
                      await supabase.rpc('toggle_node_reaction', { p_node: targetId, p_emoji: emoji });
                      fetchGlobalGraph();
                    }}
                    className="hover:scale-125 active:scale-95 transition-transform cursor-pointer text-base bg-white rounded-md border border-black px-1"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-1.5">
                {session && nodeMenu.node.user_id !== session.user.id && (
                  <button
                    onClick={async () => {
                      const targetId = nodeMenu.node.id;
                      const isFollowing = nodeMenu.node.isFollowedByMe;
                      const newFollowCount = isFollowing
                        ? Math.max(0, (nodeMenu.node.followersCount || 0) - 1)
                        : (nodeMenu.node.followersCount || 0) + 1;

                      setNodeMenu((prev) =>
                        prev
                          ? { ...prev, node: { ...prev.node, isFollowedByMe: !isFollowing, followersCount: newFollowCount } }
                          : null
                      );
                      setGlobalGraph((prev) => ({
                        nodes: prev.nodes.map((n) =>
                          n.id === targetId ? { ...n, isFollowedByMe: !isFollowing, followersCount: newFollowCount } : n
                        ),
                        links: prev.links
                      }));
                      await supabase.rpc('toggle_follow_node', { p_target_node: targetId });
                      fetchGlobalGraph();
                    }}
                    className={`w-full border-2 border-black rounded-lg px-2 py-1.5 text-[10px] font-black uppercase shadow-[2px_2px_0px_#000] cursor-pointer ${
                      nodeMenu.node.isFollowedByMe ? 'bg-slate-200 text-slate-700' : 'bg-lime-400 hover:bg-lime-300 text-black'
                    }`}
                  >
                    {nodeMenu.node.isFollowedByMe ? 'Following ✅' : 'Follow ➕'}
                  </button>
                )}

                <button
                  onClick={() => {
                    setSelectedNode(nodeMenu.node);
                    setNodeMenu(null);
                  }}
                  className="w-full bg-cyan-300 hover:bg-cyan-200 border-2 border-black rounded-lg px-2 py-1.5 text-[10px] font-black uppercase shadow-[2px_2px_0px_#000] cursor-pointer"
                >
                  Profile &amp; Chains 🔎
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LINK / STORY POPUP */}
        {linkPopup && (
          <div
            style={{ top: linkPopup.y, left: linkPopup.x }}
            className="fixed z-50 transform -translate-x-1/2 -translate-y-[108%] pointer-events-auto animate-in fade-in zoom-in duration-150"
          >
            <div className="bg-white border-4 border-black rounded-2xl p-3 shadow-[6px_6px_0px_#000] flex flex-col gap-2 min-w-[220px] max-w-[270px] relative text-black">
              <button
                onClick={() => setLinkPopup(null)}
                className="absolute -top-3 -right-3 bg-red-400 text-black border-2 border-black rounded-full w-7 h-7 flex items-center justify-center font-black text-xs shadow-[2px_2px_0px_#000] z-10 cursor-pointer"
              >
                ✖
              </button>

              {linkPopup.link.isQuestMode && (
                <div className="bg-yellow-400 text-black border-2 border-black p-1 text-[9px] font-black uppercase tracking-widest text-center rounded">
                  ⚔️ Daily Quest Verified
                </div>
              )}

              <div className="text-[10px] font-black uppercase text-center bg-lime-300 rounded-md border-2 border-black p-1.5">
                {activeLinkSource} ➔ {activeLinkTarget}
              </div>

              <div className="text-xs font-bold text-slate-800 bg-slate-50 p-2 rounded-lg border-2 border-black/20">
                {linkPopup.link.comment ? `"${linkPopup.link.comment}"` : 'Passed kindness forward!'}
              </div>

              {linkPopup.link.imageUrl && (
                <img
                  src={linkPopup.link.imageUrl}
                  alt="Deed attachment"
                  className="w-full max-h-32 object-cover rounded-lg border-2 border-black"
                />
              )}

              <div className="flex justify-center gap-2 items-center border-t-2 border-black border-dashed pt-2">
                {['🥺', '❤️', '👏', '🏆'].map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => {
                      handleReactLink(activeLinkSource, activeLinkTarget, emoji);
                      setLinkPopup(null);
                    }}
                    className="hover:scale-125 active:scale-95 transition-transform cursor-pointer text-base bg-pink-50 rounded-md border-2 border-black px-1.5"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  const key = `${activeLinkSource}|${activeLinkTarget}`;
                  setFocusedThreadKey(key);
                  setLinkPopup(null);
                  setDesktopShowThreads(true);
                  setMobilePane('threads');
                }}
                className="w-full bg-cyan-300 hover:bg-cyan-200 border-2 border-black rounded-lg py-1.5 text-[10px] font-black uppercase cursor-pointer shadow-[2px_2px_0px_#000]"
              >
                💬 Open Thread ({(commentsByLink[`${activeLinkSource}|${activeLinkTarget}`] || []).length})
              </button>
            </div>
          </div>
        )}

        {/* DAILY QUEST MODAL */}
        {showQuestModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 pointer-events-auto">
            <div className="bg-yellow-400 border-4 border-black p-6 sm:p-8 rounded-3xl shadow-[10px_10px_0px_#000] w-full max-w-sm text-center relative text-black">
              <button
                onClick={() => setShowQuestModal(false)}
                className="absolute -top-3 -right-3 bg-red-400 text-black border-4 border-black rounded-full w-10 h-10 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_#000] cursor-pointer"
              >
                ✖
              </button>
              <div className="text-5xl mb-2">📜</div>
              <h2 className="text-black font-black uppercase text-xl tracking-widest leading-tight">
                Today&apos;s <span className="text-pink-600 bg-white border-2 border-black px-2 py-0.5 rounded-lg inline-block">Active Mission</span>
              </h2>
              <div className="bg-white border-4 border-black border-dashed mt-5 rounded-2xl p-5 font-black text-sm text-slate-800">
                {TODAYS_QUEST}
              </div>
              <p className="mt-4 text-xs font-black uppercase text-slate-800">
                Tick &ldquo;Completed Daily Mission&rdquo; when logging a deed to earn +50 🪙 &amp; a golden crown 👑!
              </p>
            </div>
          </div>
        )}

        {/* K-SHOP MODAL */}
        {showShopModal && session && myPrimaryNode && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-2 sm:p-4 pointer-events-auto">
            <div className="w-full max-w-3xl relative max-h-[95vh] flex flex-col">
              <div className="flex justify-between items-end mb-4 relative z-10 px-2 shrink-0">
                <div className="bg-yellow-400 border-4 border-black rounded-2xl px-5 py-2 shadow-[6px_6px_0px_#000] -rotate-2">
                  <h2 className="text-black font-black uppercase text-xl sm:text-2xl tracking-widest">🛒 K-Shop</h2>
                </div>
                <div className="bg-white border-4 border-black rounded-2xl px-5 py-2 shadow-[6px_6px_0px_#000] rotate-2 flex items-center gap-1.5 text-black">
                  🪙 <span className="text-lime-600 font-black text-xl">{myPrimaryNode?.coins || 0}</span>
                </div>
              </div>

              <div className="flex overflow-x-auto snap-x gap-2 mb-[-15px] relative z-20 px-3 pb-4 [&::-webkit-scrollbar]:hidden shrink-0">
                {[
                  { id: 'themes', icon: '🗺️', label: 'Map' },
                  { id: 'titles', icon: '🏷️', label: 'Titles' },
                  { id: 'frames', icon: '🖼️', label: 'Frames' },
                  { id: 'auras', icon: '✨', label: 'Auras' },
                  { id: 'shapes', icon: '🟢', label: 'Shapes' },
                  { id: 'beams', icon: '🚀', label: 'Beams' },
                  { id: 'verified', icon: '💎', label: 'Verify' },
                  { id: 'coins', icon: '💰', label: 'Coins' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setShopTab(tab.id)}
                    style={{ transform: 'skewX(-5deg)' }}
                    className={`w-16 sm:w-20 shrink-0 flex flex-col items-center justify-center py-2 border-4 border-black shadow-[4px_4px_0px_#000] transition-transform snap-start cursor-pointer text-black ${
                      shopTab === tab.id ? 'bg-cyan-400 -translate-y-2' : 'bg-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span style={{ transform: 'skewX(5deg)' }} className="text-xl sm:text-2xl mb-0.5">{tab.icon}</span>
                    <span style={{ transform: 'skewX(5deg)' }} className="text-[9px] font-black uppercase">{tab.label}</span>
                  </button>
                ))}
              </div>

              <div className="bg-white border-4 border-black rounded-3xl shadow-[12px_12px_0px_#000] relative z-10 flex-1 flex flex-col min-h-[50vh] max-h-[60vh]">
                <button
                  onClick={() => setShowShopModal(false)}
                  className="absolute top-2 right-2 sm:-top-4 sm:-right-4 bg-red-500 text-white border-4 border-black rounded-full w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_#000] cursor-pointer z-50"
                >
                  ✖
                </button>

                <div className="p-4 sm:p-6 pt-12 sm:pt-10 overflow-y-auto flex-1 rounded-3xl">
                  {shopTab === 'themes' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {SHOP_THEMES.map((item) =>
                        renderShopButton(item, 'mapTheme', myPrimaryNode?.cosmetics?.mapTheme || 'classic')
                      )}
                    </div>
                  )}
                  {shopTab === 'titles' && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      {SHOP_TITLES.map((item) => renderShopButton(item, 'title', myPrimaryNode?.cosmetics?.title))}
                    </div>
                  )}
                  {shopTab === 'frames' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {SHOP_FRAMES.map((item) =>
                        renderShopButton(item, 'frame', myPrimaryNode?.cosmetics?.frame || 'none')
                      )}
                    </div>
                  )}
                  {shopTab === 'auras' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {SHOP_EFFECTS.map((item) =>
                        renderShopButton(item, 'effect', myPrimaryNode?.cosmetics?.effect || 'none')
                      )}
                    </div>
                  )}
                  {shopTab === 'shapes' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {SHOP_SHAPES.map((item) => renderShopButton(item, 'shape', myPrimaryNode?.shape || 'circle'))}
                    </div>
                  )}
                  {shopTab === 'beams' && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      {SHOP_ARROWS.map((item) =>
                        renderShopButton(item, 'arrow', myPrimaryNode?.cosmetics?.arrow || 'classic')
                      )}
                    </div>
                  )}

                  {shopTab === 'verified' && (
                    <div className="flex items-center justify-center h-full pt-4">
                      <div className="bg-blue-50 border-4 border-black rounded-2xl p-6 shadow-[6px_6px_0px_#000] w-full max-w-md text-center text-black">
                        <div className="text-5xl mb-3">💎</div>
                        <h3 className="font-black text-2xl uppercase mb-2">Verified Badge</h3>
                        <p className="text-xs font-bold text-slate-600 uppercase mb-5">
                          Equip this badge to stand out on the map!
                        </p>
                        <button
                          onClick={async () => {
                            const isVerif = !myPrimaryNode?.cosmetics?.verified;
                            setGlobalGraph((prev) => ({
                              ...prev,
                              nodes: prev.nodes.map((n) =>
                                n.id === myPrimaryNode.id
                                  ? { ...n, verified: isVerif, cosmetics: { ...(n.cosmetics || {}), verified: isVerif } }
                                  : n
                              )
                            }));
                            const freshCosm = myPrimaryNode.cosmetics || {};
                            await supabase.rpc('equip_cosmetics', {
                              p_node: myPrimaryNode.id,
                              p_shape: myPrimaryNode.shape,
                              p_effect: freshCosm.effect,
                              p_arrow: freshCosm.arrow,
                              p_title: freshCosm.title,
                              p_map_theme: freshCosm.mapTheme,
                              p_frame: freshCosm.frame,
                              p_verified: isVerif
                            });
                          }}
                          className={`w-full py-3.5 font-black uppercase text-lg rounded-xl border-4 border-black shadow-[4px_4px_0px_#000] cursor-pointer ${
                            myPrimaryNode?.cosmetics?.verified ? 'bg-red-400 text-white' : 'bg-lime-400 text-black'
                          }`}
                        >
                          {myPrimaryNode?.cosmetics?.verified ? 'Remove Badge ❌' : 'Equip Badge ✅'}
                        </button>
                      </div>
                    </div>
                  )}

                  {shopTab === 'coins' && (
                    <div className="flex flex-col h-full pt-2">
                      {shopMsg && (
                        <div className="mb-4 text-xs font-black bg-lime-100 text-slate-900 p-3 border-4 border-black rounded-2xl text-center">
                          {shopMsg}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        {COIN_PACKS.map((pack) => (
                          <div
                            key={pack.id}
                            className="bg-gradient-to-b from-yellow-50 to-yellow-200 border-4 border-black rounded-2xl p-5 shadow-[6px_6px_0px_#000] text-center flex flex-col items-center justify-between text-black"
                          >
                            <span className="text-4xl mb-2">💰</span>
                            <h3 className="font-black uppercase text-sm mb-1">{pack.label}</h3>
                            <p className="text-2xl font-black text-lime-600 mb-4 bg-white px-3 py-1 border-2 border-black rounded-lg">
                              +{pack.amount}
                            </p>
                            <button
                              onClick={() => handleBuyCoins(pack)}
                              disabled={isRedirecting}
                              className="w-full bg-lime-400 hover:bg-lime-300 text-black border-2 border-black rounded-xl py-2 font-black uppercase text-xs shadow-[2px_2px_0px_#000] cursor-pointer"
                            >
                              Claim Free 🎁
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* NAVBAR */}
        <header className="sticky top-0 z-40 w-full shrink-0 bg-[#fdfbf7] border-b-2 sm:border-b-4 border-black pointer-events-auto">
          <div className="flex items-center justify-between py-2 px-3 sm:py-2.5 sm:px-5 gap-2">
            {/* LEFT: LOGO + DESKTOP THREADS/RANKS */}
            <div className="flex items-center gap-2 sm:gap-3">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="hover:scale-105 transition-transform shrink-0 flex items-center"
              >
                <img
                  src="/logo.png"
                  alt="KSPHERE WORLD"
                  className="h-9 sm:h-11 md:h-12 w-auto object-contain drop-shadow-[2px_2px_0px_#000]"
                />
              </Link>

              <div className="hidden md:flex items-center gap-2">
                <BrawlButton
                  icon="📰"
                  text={desktopShowThreads ? `Threads (${totalConnections})` : `Show Threads (${totalConnections})`}
                  colorScheme="yellow"
                  onClick={() => setDesktopShowThreads((v) => !v)}
                />
                <BrawlButton
                  icon="🏆"
                  text="Ranks"
                  colorScheme="purple"
                  onClick={() => setShowLeaderboard(true)}
                />
              </div>
            </div>

            {/* DESKTOP RIGHT BUTTONS (Unchanged clean Brawl layout) */}
            <div className="hidden md:flex flex-wrap items-center justify-end gap-2 ml-auto">
              {isAuthLoading ? (
                <div className="w-5 h-5 border-[3px] border-black border-t-transparent rounded-full animate-spin" />
              ) : session ? (
                <>
                  <BrawlButton icon="⚙️" text="Settings" colorScheme="blue" onClick={() => setShowSettings(true)} />
                  <BrawlButton
                    icon="🔔"
                    text="Requests"
                    colorScheme="pink"
                    onClick={() => setShowRequests(true)}
                    badge={pendingRequestsCount}
                  />
                  <BrawlButton icon="🛒" text="K-Shop" colorScheme="yellow" onClick={() => setShowShopModal(true)} />
                  <BrawlButton icon="🧩" text="Nodes" colorScheme="purple" onClick={() => setShowNodeManager(true)} />
                  <BrawlButton icon="🚪" text="Logout" colorScheme="dark" onClick={handleLogout} />
                </>
              ) : (
                <BrawlButton text="Sign In" colorScheme="white" onClick={handleGoogleLogin} />
              )}

              <div className="hidden xl:block">
                <BrawlButton icon="📖" text="How it works" colorScheme="white" onClick={() => setShowTutorial(true)} />
              </div>

              <BrawlButton icon="🚀" text="Join Chain" colorScheme="green" isLink={true} to="/join" />
            </div>

            {/* MOBILE RIGHT: ONLY PRIMARY CTA + COLLAPSIBLE MENU TOGGLE */}
            <div className="flex md:hidden items-center gap-2 ml-auto">
              {isAuthLoading ? (
                <div className="w-5 h-5 border-[3px] border-black border-t-transparent rounded-full animate-spin" />
              ) : !session ? (
                <BrawlButton text="Sign In" colorScheme="white" onClick={handleGoogleLogin} />
              ) : null}

              <BrawlButton
                icon="🚀"
                text="Join"
                colorScheme="green"
                isLink={true}
                to="/join"
                onClick={() => setMobileMenuOpen(false)}
              />

              <BrawlButton
                icon={mobileMenuOpen ? '✖' : '☰'}
                text={mobileMenuOpen ? 'Close' : 'Menu'}
                colorScheme="dark"
                onClick={() => setMobileMenuOpen((v) => !v)}
                badge={pendingRequestsCount}
              />
            </div>
          </div>

          {/* MOBILE COLLAPSIBLE ACTION BAR (Expands cleanly below header) */}
          {mobileMenuOpen && (
            <div className="md:hidden border-t-2 border-black bg-[#fdfbf7] px-3 py-3 grid grid-cols-2 gap-2 shadow-[0_6px_0_rgba(0,0,0,0.2)] animate-in slide-in-from-top-2 duration-150">
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowLeaderboard(true);
                }}
                className="flex items-center justify-center gap-1.5 bg-purple-300 border-2 border-black rounded-xl py-2 font-black text-xs uppercase text-black shadow-[2px_2px_0px_#000] cursor-pointer"
              >
                🏆 Leaderboard
              </button>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowTutorial(true);
                }}
                className="flex items-center justify-center gap-1.5 bg-white border-2 border-black rounded-xl py-2 font-black text-xs uppercase text-black shadow-[2px_2px_0px_#000] cursor-pointer"
              >
                📖 How It Works
              </button>

              {session && (
                <>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowSettings(true);
                    }}
                    className="flex items-center justify-center gap-1.5 bg-cyan-300 border-2 border-black rounded-xl py-2 font-black text-xs uppercase text-black shadow-[2px_2px_0px_#000] cursor-pointer"
                  >
                    ⚙️ Settings
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowRequests(true);
                    }}
                    className="relative flex items-center justify-center gap-1.5 bg-pink-300 border-2 border-black rounded-xl py-2 font-black text-xs uppercase text-black shadow-[2px_2px_0px_#000] cursor-pointer"
                  >
                    🔔 Requests
                    {pendingRequestsCount > 0 && (
                      <span className="bg-red-500 text-white border border-black rounded-full px-1.5 text-[10px]">
                        {pendingRequestsCount}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowShopModal(true);
                    }}
                    className="flex items-center justify-center gap-1.5 bg-yellow-300 border-2 border-black rounded-xl py-2 font-black text-xs uppercase text-black shadow-[2px_2px_0px_#000] cursor-pointer"
                  >
                    🛒 K-Shop
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowNodeManager(true);
                    }}
                    className="flex items-center justify-center gap-1.5 bg-lime-300 border-2 border-black rounded-xl py-2 font-black text-xs uppercase text-black shadow-[2px_2px_0px_#000] cursor-pointer"
                  >
                    🧩 My Nodes
                  </button>
                  <button
                    onClick={handleLogout}
                    className="col-span-2 flex items-center justify-center gap-1.5 bg-slate-800 text-white border-2 border-black rounded-xl py-2 font-black text-xs uppercase shadow-[2px_2px_0px_#000] cursor-pointer"
                  >
                    🚪 Logout
                  </button>
                </>
              )}
            </div>
          )}
        </header>

        {/* MAIN SPLIT WORKSPACE: SIDE-BY-SIDE ON DESKTOP, ONE-TAP SWITCHER ON MOBILE */}
        <main className="flex-grow relative w-full overflow-hidden flex flex-col md:flex-row">
          {/* MOBILE TOP VIEW SWITCHER BAR (Easy thumb switch between Global Threads & Live Graph) */}
          <div className="md:hidden shrink-0 bg-white border-b-2 border-black px-3 py-1.5 flex items-center gap-2 z-30">
            <button
              onClick={() => setMobilePane('threads')}
              className={`flex-1 py-1.5 rounded-xl border-2 border-black font-black text-xs uppercase cursor-pointer transition-all ${
                mobilePane === 'threads'
                  ? 'bg-yellow-300 text-black shadow-[2px_2px_0px_#000]'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              📰 Global Threads ({totalConnections})
            </button>
            <button
              onClick={() => setMobilePane('graph')}
              className={`flex-1 py-1.5 rounded-xl border-2 border-black font-black text-xs uppercase cursor-pointer transition-all ${
                mobilePane === 'graph'
                  ? 'bg-cyan-300 text-black shadow-[2px_2px_0px_#000]'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              🗺️ Live Graph ({totalNodes})
            </button>
          </div>

          {/* LEFT PANE: GLOBAL THREADS (Open by default on desktop, full pane on mobile when selected) */}
          <div
            className={`${
              mobilePane === 'threads' ? 'flex flex-1 min-h-0' : 'hidden'
            } ${desktopShowThreads ? 'md:flex md:flex-none md:h-full' : 'md:hidden'}`}
          >
            <FeedDrawer
              isOpen={true}
              onClose={() => setDesktopShowThreads(false)}
              nodes={globalGraph.nodes}
              links={globalGraph.links}
              commentsByLink={commentsByLink}
              activeTopic={activeTopic}
              onSelectTopic={setActiveTopic}
              onFlyToLink={handleFlyToLink}
              onFlyToNode={handleFlyToNode}
              onOpenProfile={(n) => setSelectedNode(n)}
              onReactLink={handleReactLink}
              onAddComment={handleAddComment}
              session={session}
              onRequireAuth={handleGoogleLogin}
              focusedThreadKey={focusedThreadKey}
            />
          </div>

          {/* RIGHT PANE: LIVE INTERACTIVE GRAPH */}
          <section
            className={`${
              mobilePane === 'graph' ? 'flex flex-1 min-h-0' : 'hidden'
            } md:flex md:flex-1 relative overflow-hidden flex-col transition-colors duration-500 ${
              myPrimaryNode?.mapTheme === 'midnight'
                ? 'bg-[#0f172a]'
                : myPrimaryNode?.mapTheme === 'galaxy'
                ? 'bg-[#09090b]'
                : myPrimaryNode?.mapTheme === 'sakura'
                ? 'bg-[#fdf2f8]'
                : 'bg-[#fdfbf7]'
            }`}
          >
            {myPrimaryNode?.mapTheme === 'midnight' && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(#22c55e30 2px, transparent 2px), linear-gradient(90deg, #22c55e30 2px, transparent 2px)',
                  backgroundSize: '40px 40px',
                  opacity: 0.8
                }}
              />
            )}
            {myPrimaryNode?.mapTheme === 'galaxy' && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div className="absolute w-2 h-2 bg-white rounded-full top-[10%] left-[20%] animate-ping opacity-70" />
                <div className="absolute w-1.5 h-1.5 bg-purple-400 rounded-full top-[40%] left-[70%] animate-pulse" />
                <div className="absolute w-3 h-3 bg-pink-400 rounded-full top-[80%] left-[30%] animate-pulse" />
                <div className="absolute w-1.5 h-1.5 bg-blue-300 rounded-full top-[25%] left-[85%] animate-ping opacity-50" />
              </div>
            )}
            {myPrimaryNode?.mapTheme === 'sakura' && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(#f9a8d4 3px, transparent 0)',
                  backgroundSize: '40px 40px',
                  opacity: 0.5
                }}
              />
            )}
            {(!myPrimaryNode?.mapTheme || myPrimaryNode?.mapTheme === 'classic') && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(#cbd5e1 2px, transparent 0)',
                  backgroundSize: '30px 30px'
                }}
              />
            )}

            <div
              className="absolute inset-0 z-0"
              style={{ touchAction: 'none' }}
              onPointerDownCapture={handleMapInteractionStart}
              onPointerUpCapture={handleMapInteractionEnd}
              onPointerCancelCapture={handleMapInteractionEnd}
            >
              <KindnessGraph
                data={globalGraph}
                onNodeClick={handleNodeClick}
                onLinkClick={handleLinkClick}
                onBackgroundClick={handleBackgroundClick}
                focusTarget={focusTarget}
                activeTopic={activeTopic}
                highlightedNodeId={nodeMenu?.node?.id || selectedNode?.id || null}
              />
            </div>

            <Routes>
              <Route
                path="/"
                element={
                  <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 pb-4 sm:p-5 overflow-hidden">
                    {/* TOP HUD */}
                    <div
                      id="ui-top"
                      className="flex flex-wrap items-start justify-between gap-2 pointer-events-none select-none transition-all duration-300"
                    >
                      <div className="flex flex-col items-start gap-2">
                        <div className="bg-white border-2 sm:border-3 border-black px-2.5 py-1 rounded-xl shadow-[3px_3px_0px_#000] font-black text-[9px] sm:text-xs flex items-center gap-1.5 w-max text-black">
                          <span className="relative flex h-2 w-2 sm:h-2.5 sm:w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-full w-full bg-green-500" />
                          </span>
                          GLOBAL NETWORK LIVE
                        </div>

                        <div className="flex items-center gap-2 pointer-events-auto">
                          <button
                            onClick={handleManualRefresh}
                            className="bg-blue-500 hover:bg-blue-400 text-white border-2 sm:border-3 border-black rounded-xl w-9 h-9 flex items-center justify-center shadow-[3px_3px_0px_#000] cursor-pointer active:scale-95"
                            title="Refresh & Recenter Map"
                          >
                            🔄
                          </button>
                          <button
                            onClick={() => setShowQuestModal(true)}
                            className="bg-yellow-400 hover:bg-yellow-300 border-2 sm:border-3 border-black rounded-xl w-9 h-9 flex items-center justify-center shadow-[3px_3px_0px_#000] cursor-pointer active:scale-95 relative text-black"
                            title="Today's Daily Quest"
                          >
                            <span>📜</span>
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border border-black" />
                          </button>
                          {!desktopShowThreads && (
                            <button
                              onClick={() => setDesktopShowThreads(true)}
                              className="hidden md:flex bg-yellow-300 hover:bg-yellow-200 text-black border-2 sm:border-3 border-black rounded-xl px-2.5 h-9 items-center gap-1 font-black text-xs uppercase shadow-[3px_3px_0px_#000] cursor-pointer"
                            >
                              📰 Show Threads
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-2 pointer-events-auto max-w-[195px] sm:max-w-xs w-full">
                        <div className="relative w-full">
                          <input
                            type="text"
                            value={quickSearch}
                            onChange={(e) => {
                              setQuickSearch(e.target.value);
                              setShowSearchDropdown(true);
                            }}
                            onFocus={() => setShowSearchDropdown(true)}
                            onBlur={() => setTimeout(() => setShowSearchDropdown(false), 140)}
                            placeholder="🔍 Jump to K-Tag..."
                            className="w-full bg-white/95 text-slate-900 border-2 sm:border-3 border-black rounded-xl px-3 py-1.5 text-xs font-black uppercase shadow-[3px_3px_0px_#000] outline-none focus:bg-cyan-50"
                          />
                          {showSearchDropdown && searchMatches.length > 0 && (
                            <div className="absolute right-0 top-full mt-1 w-full bg-white text-black border-3 border-black rounded-xl shadow-[4px_4px_0px_#000] overflow-hidden z-50">
                              {searchMatches.map((m) => (
                                <button
                                  key={m.id}
                                  onMouseDown={() => {
                                    handleFlyToNode(m.id);
                                    setQuickSearch('');
                                    setShowSearchDropdown(false);
                                  }}
                                  className="w-full text-left px-3 py-2 text-xs font-black uppercase border-b border-black/15 last:border-b-0 hover:bg-yellow-200 flex items-center justify-between cursor-pointer"
                                >
                                  <span className="truncate">{m.id}</span>
                                  <span className="text-[10px] text-slate-500">#{m.rank}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {activeTopic !== 'all' && (
                          <button
                            onClick={() => setActiveTopic('all')}
                            className="bg-yellow-300 text-black border-2 border-black rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase shadow-[2px_2px_0px_#000] cursor-pointer"
                          >
                            Filter: {TOPICS.find((t) => t.id === activeTopic)?.label} ✖
                          </button>
                        )}
                      </div>
                    </div>

                    {/* BOTTOM HUD */}
                    <div
                      id="ui-bottom"
                      className="flex flex-row justify-between items-end gap-2 sm:gap-4 pointer-events-none w-full transition-all duration-300"
                    >
                      <div className="flex flex-col items-start gap-1.5 w-auto pointer-events-none select-none">
                        {session && myPrimaryNode ? (
                          <>
                            <button
                              onClick={() => setShowLeaderboard(true)}
                              className="pointer-events-auto bg-yellow-300 hover:bg-yellow-200 border-2 sm:border-3 border-black rounded-full px-2.5 py-0.5 sm:px-3 sm:py-1 w-max shadow-[3px_3px_0px_#000] cursor-pointer"
                            >
                              <span className="font-black text-black text-[10px] sm:text-xs uppercase tracking-wider">
                                🏆 #{myRankNumber} • {myRank}
                              </span>
                            </button>
                            <div className="flex flex-wrap gap-1.5 w-max">
                              <div className="bg-lime-300 border-2 sm:border-3 border-black rounded-xl px-2 py-1 shadow-[3px_3px_0px_#000]">
                                <span className="font-black text-black text-[10px] sm:text-xs uppercase flex items-center gap-1">
                                  🤝 <span className="bg-white border border-black rounded px-1.5">{myHelpedCount}</span>
                                </span>
                              </div>
                              <div className="bg-cyan-300 border-2 sm:border-3 border-black rounded-xl px-2 py-1 shadow-[3px_3px_0px_#000]">
                                <span className="font-black text-black text-[10px] sm:text-xs uppercase flex items-center gap-1">
                                  💖 <span className="bg-white border border-black rounded px-1.5">{myHelpedByCount}</span>
                                </span>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="bg-white/95 backdrop-blur-md border-2 sm:border-3 border-black rounded-2xl p-2.5 sm:p-3.5 shadow-[5px_5px_0px_#000] max-w-[210px] sm:max-w-xs text-black">
                            <h1 className="text-sm sm:text-lg font-black leading-tight">
                              The Kindness <span className="text-pink-600">Chain Graph.</span>
                            </h1>
                            <p className="text-slate-700 text-[10px] sm:text-xs font-bold mt-1">
                              Tap any node or arrow to read stories &amp; photos, or reply in Global Threads!
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-2 w-auto pointer-events-none select-none z-10">
                        {session && myPrimaryNode && (
                          <div
                            onClick={() => setShowQRModal(true)}
                            className="pointer-events-auto bg-yellow-400 hover:bg-yellow-300 border-2 sm:border-3 border-black rounded-2xl p-1.5 sm:p-2 shadow-[4px_4px_0px_#000] inline-flex items-center gap-2 cursor-pointer text-black"
                          >
                            <div className="bg-black text-white p-1.5 rounded-xl flex items-center justify-center">
                              <span className="text-base sm:text-xl">⚡</span>
                            </div>
                            <div className="flex flex-col text-left pr-1">
                              <span className="font-black uppercase text-[11px] sm:text-sm leading-none">
                                Quick Connect
                              </span>
                              <span className="text-[8px] sm:text-[10px] font-black text-slate-800 uppercase mt-0.5 bg-white/80 px-1.5 py-0.5 rounded border border-black w-max">
                                QR 📷
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="bg-white/95 border-2 sm:border-3 border-black rounded-xl p-1 sm:p-1.5 shadow-[4px_4px_0px_#000] flex gap-1.5 w-max text-black">
                          <div className="bg-slate-100 border border-black rounded-lg px-2 py-1 text-center min-w-[40px]">
                            <p className="text-xs sm:text-sm font-black leading-none">{totalNodes}</p>
                            <p className="text-[8px] font-black uppercase text-slate-600 mt-0.5">Nodes</p>
                          </div>
                          <div className="bg-slate-100 border border-black rounded-lg px-2 py-1 text-center min-w-[40px]">
                            <p className="text-xs sm:text-sm font-black leading-none">{totalConnections}</p>
                            <p className="text-[8px] font-black uppercase text-slate-600 mt-0.5">Stories</p>
                          </div>
                          <div className="bg-slate-100 border border-black rounded-lg px-2 py-1 text-center min-w-[40px]">
                            <p className="text-xs sm:text-sm font-black leading-none">{activeChainsCount}</p>
                            <p className="text-[8px] font-black uppercase text-slate-600 mt-0.5">Origins</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                }
              />
            </Routes>
          </section>

          {/* FULL-SCREEN /join OVERLAY ROUTE (renders cleanly above split view!) */}
          <Routes>
            <Route
              path="/join"
              element={
                <div className="fixed inset-0 top-[56px] sm:top-[68px] z-30 w-full overflow-y-auto pointer-events-auto flex items-start justify-center pt-6 pb-20 bg-white/85 backdrop-blur-md">
                  <LogKindnessForm
                    session={session}
                    isAuthLoading={isAuthLoading}
                    onSignIn={handleGoogleLogin}
                    onRefreshGraph={fetchGlobalGraph}
                    onFlyToLink={handleFlyToLink}
                  />
                </div>
              }
            />
            <Route path="*" element={null} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
