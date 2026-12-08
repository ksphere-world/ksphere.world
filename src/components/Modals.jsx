// frontend/src/components/Modals.jsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Scanner } from '@yudiel/react-qr-scanner';
import { supabase } from '../supabaseClient';
import { TOPICS, sanitizeSocialUrl, formatRelativeTime, uploadDeedPhoto } from '../constants';

const SOCIAL_FIELDS = [
  { key: 'instagram', label: 'Instagram', icon: '📸', bg: 'bg-pink-50' },
  { key: 'twitter', label: 'Twitter / X', icon: '🐦', bg: 'bg-cyan-50' },
  { key: 'youtube', label: 'YouTube', icon: '🔴', bg: 'bg-red-50' },
  { key: 'facebook', label: 'Facebook', icon: '📘', bg: 'bg-blue-50' }
];

// --- SETTINGS MODAL ---
export function SettingsModal({ session, myPrimaryNode, onClose, onRefreshGraph }) {
  const [activeTab, setActiveTab] = useState('profile');
  const [name, setName] = useState(session?.user?.user_metadata?.full_name || '');
  const [avatarUrl, setAvatarUrl] = useState(
    myPrimaryNode?.value || session?.user?.user_metadata?.avatar_url || ''
  );
  const [bio, setBio] = useState(myPrimaryNode?.bio || '');

  const [kTag, setKTag] = useState(myPrimaryNode?.id || '');
  const [oldKTag, setOldKTag] = useState(myPrimaryNode?.id || '');
  const [isKtagLocked, setIsKtagLocked] = useState(false);
  const [lockDaysLeft, setLockDaysLeft] = useState(0);

  const initialSocials = useMemo(() => {
    const nodeSoc = myPrimaryNode?.socials;
    if (nodeSoc && typeof nodeSoc === 'object' && Object.keys(nodeSoc).length > 0) return nodeSoc;
    return session?.user?.user_metadata?.socials || {};
  }, [myPrimaryNode, session]);

  const [instagram, setInstagram] = useState(initialSocials.instagram || '');
  const [twitter, setTwitter] = useState(initialSocials.twitter || '');
  const [youtube, setYoutube] = useState(initialSocials.youtube || '');
  const [facebook, setFacebook] = useState(initialSocials.facebook || '');
  const [website, setWebsite] = useState(initialSocials.website || '');

  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const fetchNode = async () => {
      if (!session?.user?.id) return;
      const { data } = await supabase
        .from('nodes')
        .select('id, last_ktag_change, bio, value')
        .eq('user_id', session.user.id)
        .eq('is_claimed', true)
        .limit(1);
      if (data && data.length > 0) {
        setKTag(data[0].id);
        setOldKTag(data[0].id);
        if (data[0].bio) setBio(data[0].bio);
        if (data[0].value) setAvatarUrl(data[0].value);
        const lastChange = data[0].last_ktag_change;
        if (lastChange) {
          const daysSince = (Date.now() - new Date(lastChange).getTime()) / (1000 * 60 * 60 * 24);
          if (daysSince < 7) {
            setIsKtagLocked(true);
            setLockDaysLeft(Math.ceil(7 - daysSince));
          }
        }
      }
    };
    fetchNode();
  }, [session]);

  const handleAvatarUpload = async (event) => {
    try {
      const file = event.target.files?.[0];
      if (!file) return;
      setIsUploading(true);
      setMsg('');
      const ext = file.name.split('.').pop() || 'png';
      const fileName = `${session?.user?.id || 'user'}-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
      if (data?.publicUrl) {
        setAvatarUrl(data.publicUrl);
        setMsg('✅ Image uploaded! Click Confirm Update to save.');
      }
    } catch (error) {
      setMsg(`⚠️ Upload failed: ${error.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setMsg('');
    try {
      const socials = { instagram, twitter, youtube, facebook, website };
      const newMetadata = { full_name: name, avatar_url: avatarUrl, socials };
      const cleanNewTag = kTag.toUpperCase().replace(/[^A-Z0-9-]/g, '').trim();

      if (!cleanNewTag) throw new Error('K-Tag cannot be empty.');

      const nodePatch = {
        socials,
        bio: bio.trim(),
        ...(avatarUrl.trim() ? { type: 'image', value: avatarUrl.trim() } : {})
      };

      if (cleanNewTag !== oldKTag) {
        if (isKtagLocked) throw new Error(`K-Tag locked for ${lockDaysLeft} days.`);
        if (cleanNewTag.length < 3) throw new Error('K-Tag must be 3+ chars.');
        const { data: existing } = await supabase.from('nodes').select('id').eq('id', cleanNewTag).limit(1);
        if (existing && existing.length > 0) throw new Error(`"${cleanNewTag}" is already taken!`);

        if (oldKTag) {
          const { error: updateErr } = await supabase
            .from('nodes')
            .update({ id: cleanNewTag, ...nodePatch })
            .eq('id', oldKTag);
          if (updateErr) throw new Error(updateErr.message || 'Failed to update K-Tag.');
        } else {
          const { error: insertErr } = await supabase.from('nodes').insert({
            id: cleanNewTag,
            user_id: session.user.id,
            created_by: session.user.id,
            shape: 'circle',
            type: 'image',
            value: avatarUrl || `https://api.dicebear.com/9.x/adventurer/svg?seed=${session.user.id}`,
            is_claimed: true,
            ...nodePatch
          });
          if (insertErr) throw insertErr;
        }
        setOldKTag(cleanNewTag);
        setIsKtagLocked(true);
        setLockDaysLeft(7);
      } else if (oldKTag) {
        const { error: updateErr } = await supabase.from('nodes').update(nodePatch).eq('id', oldKTag);
        if (updateErr) throw updateErr;
      }

      await supabase.auth.updateUser({ data: newMetadata });
      if (onRefreshGraph) onRefreshGraph();
      onClose();
    } catch (error) {
      setMsg(`⚠️ ${error.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const socialValues = { instagram, twitter, youtube, facebook };
  const socialSetters = { instagram: setInstagram, twitter: setTwitter, youtube: setYoutube, facebook: setFacebook };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 pointer-events-auto">
      <div className="w-full max-w-lg relative animate-in zoom-in duration-200">
        <div className="flex gap-2 mb-[-10px] relative z-10 pl-4">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            style={{ transform: 'skewX(-10deg)' }}
            className={`px-6 py-3 border-4 border-black font-black uppercase text-sm cursor-pointer shadow-[4px_4px_0px_rgba(0,0,0,1)] transition-all ${
              activeTab === 'profile' ? 'bg-cyan-400 text-black -translate-y-2' : 'bg-slate-300 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span style={{ transform: 'skewX(10deg)' }} className="inline-block">Identity</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('socials')}
            style={{ transform: 'skewX(-10deg)' }}
            className={`px-6 py-3 border-4 border-black font-black uppercase text-sm cursor-pointer shadow-[4px_4px_0px_rgba(0,0,0,1)] transition-all ${
              activeTab === 'socials' ? 'bg-pink-400 text-black -translate-y-2' : 'bg-slate-300 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span style={{ transform: 'skewX(10deg)' }} className="inline-block">Social Links</span>
          </button>
        </div>

        <div className="bg-white border-4 border-black rounded-3xl p-6 shadow-[12px_12px_0px_rgba(0,0,0,1)] relative z-20 max-h-[80vh] overflow-y-auto">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 bg-red-500 text-white border-4 border-black rounded-full w-10 h-10 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_rgba(0,0,0,1)] transition-transform cursor-pointer"
          >
            ✖
          </button>

          {msg && (
            <div className="mb-4 mr-10 text-xs font-black bg-yellow-300 p-3 border-4 border-black rounded-xl shadow-[4px_4px_0px_rgba(0,0,0,1)]">
              {msg}
            </div>
          )}

          <form onSubmit={handleSave} className="flex flex-col gap-4 mt-2">
            {activeTab === 'profile' && (
              <div className="flex flex-col gap-3.5">
                <div className="bg-cyan-50 border-4 border-black p-3.5 rounded-2xl shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                  <label className="text-xs font-black uppercase flex justify-between">
                    Your K-Tag
                    {isKtagLocked && <span className="text-red-500">🔒 Locked ({lockDaysLeft}d)</span>}
                  </label>
                  <input
                    type="text"
                    value={kTag}
                    onChange={(e) => setKTag(e.target.value)}
                    disabled={isKtagLocked}
                    className={`w-full border-4 border-black rounded-xl p-2.5 mt-1.5 font-black uppercase shadow-[inset_2px_2px_0px_rgba(0,0,0,0.1)] ${
                      isKtagLocked ? 'bg-slate-200 text-slate-500' : 'bg-white'
                    }`}
                  />
                </div>

                <div>
                  <label className="text-xs font-black uppercase">Display Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full border-4 border-black rounded-xl p-2.5 font-bold bg-white shadow-[4px_4px_0px_rgba(0,0,0,1)] focus:bg-cyan-50 mt-1"
                  />
                </div>

                <div>
                  <label className="text-xs font-black uppercase">Short Bio (shown on your profile)</label>
                  <textarea
                    rows="2"
                    maxLength={160}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="What kind of kindness do you love spreading?"
                    className="w-full border-4 border-black rounded-xl p-2.5 font-bold text-xs bg-white shadow-[4px_4px_0px_rgba(0,0,0,1)] focus:bg-cyan-50 mt-1 resize-none"
                  />
                </div>

                <div className="flex gap-4 items-center">
                  <img
                    src={avatarUrl || 'https://api.dicebear.com/9.x/adventurer/svg?seed=Kindness'}
                    alt="Avatar preview"
                    className="w-16 h-16 rounded-2xl border-4 border-black object-cover shadow-[4px_4px_0px_rgba(0,0,0,1)] bg-yellow-300 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <label className="text-[10px] font-black uppercase">Avatar URL or Upload</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="w-full text-[10px] mt-1 file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-2 file:border-black file:bg-yellow-300 file:font-black cursor-pointer"
                    />
                    <input
                      type="url"
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full border-2 border-black rounded-lg p-2 font-bold text-xs mt-1"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'socials' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {SOCIAL_FIELDS.map((s) => (
                  <div key={s.key} className={`${s.bg} border-4 border-black rounded-xl p-3 shadow-[4px_4px_0px_rgba(0,0,0,1)]`}>
                    <label className="text-[10px] font-black uppercase flex items-center gap-1">
                      {s.icon} {s.label}
                    </label>
                    <input
                      type="text"
                      placeholder="@handle or URL"
                      value={socialValues[s.key]}
                      onChange={(e) => socialSetters[s.key](e.target.value)}
                      className="w-full bg-white border-2 border-black rounded-lg p-2 mt-1 font-bold text-xs"
                    />
                  </div>
                ))}
                <div className="sm:col-span-2 bg-lime-50 border-4 border-black rounded-xl p-3 shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                  <label className="text-[10px] font-black uppercase">🌐 Website</label>
                  <input
                    type="text"
                    placeholder="https://yoursite.com"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    className="w-full bg-white border-2 border-black rounded-lg p-2 mt-1 font-bold text-xs"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || isUploading}
              className="mt-2 bg-lime-400 hover:bg-lime-300 disabled:opacity-50 text-black text-lg font-black py-3.5 rounded-xl border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] active:translate-y-1 transition-all uppercase tracking-widest cursor-pointer"
            >
              {isLoading ? 'Saving...' : 'Confirm Update ⚡'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// --- TUTORIAL MODAL ---
export function TutorialModal({ onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 pointer-events-auto">
      <div className="bg-white border-4 border-black rounded-3xl p-5 sm:p-8 shadow-[8px_8px_0px_rgba(0,0,0,1)] w-full max-w-2xl relative max-h-[88vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 bg-red-400 text-black border-4 border-black rounded-full w-10 h-10 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_rgba(0,0,0,1)] transition-transform z-10 cursor-pointer"
        >
          ✖
        </button>
        <h2 className="text-2xl sm:text-3xl font-black mb-5 uppercase tracking-tight w-max bg-yellow-300 px-4 py-2 border-2 border-black rounded-xl shadow-[4px_4px_0px_rgba(0,0,0,1)]">
          📖 How Kindness Sphere Works
        </h2>

        <div className="flex flex-col gap-4">
          <div className="bg-lime-100 p-4 border-4 border-black rounded-2xl shadow-[4px_4px_0px_rgba(0,0,0,1)]">
            <h3 className="text-lg font-black mb-1 uppercase">1️⃣ Do a Good Deed & Share Your K-Tag</h3>
            <p className="font-bold text-sm text-slate-700">
              Sign in to get your permanent K-Tag, or scan someone&apos;s QR with <b>Quick Connect ⚡</b>. Every link draws a real arrow between you on the global graph.
            </p>
          </div>

          <div className="bg-cyan-100 p-4 border-4 border-black rounded-2xl shadow-[4px_4px_0px_rgba(0,0,0,1)]">
            <h3 className="text-lg font-black mb-1 uppercase">2️⃣ Explore the Reddit-Style Kindness Feed</h3>
            <p className="font-bold text-sm text-slate-700">
              Open <b>📰 Feed</b> to browse Hot, New, or Quest stories by topic, upvote with reactions, reply in threads, and fly the map camera straight to any chain.
            </p>
          </div>

          <div className="bg-pink-100 p-4 border-4 border-black rounded-2xl shadow-[4px_4px_0px_rgba(0,0,0,1)]">
            <h3 className="text-lg font-black mb-1 uppercase">3️⃣ Earn Karma Coins & Customize</h3>
            <p className="font-bold text-sm text-slate-700">
              Complete daily quests, log deeds, and reply to threads to earn <b>🪙 Karma Coins</b> and unlock auras, frames, titles, custom beams, and map themes in <b>K-Shop</b>!
            </p>
          </div>

          <button
            onClick={onClose}
            className="mt-2 bg-black text-white text-lg font-black py-3.5 rounded-xl border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:-translate-y-0.5 transition-all uppercase tracking-widest cursor-pointer"
          >
            Got it, let&apos;s go! 🚀
          </button>
        </div>
      </div>
    </div>
  );
}

// --- NODE DETAILS & CHAIN STORIES MODAL ---
export function NodeDetailsModal({ node, links = [], onClose, onFlyToLink }) {
  const [tab, setTab] = useState('about');
  if (!node || node.ghost) return null;

  let socials;
  try {
    socials = typeof node.socials === 'string' ? JSON.parse(node.socials) : node.socials || {};
  } catch {
    socials = {};
  }

  const cleanLinks = [
    { key: 'instagram', label: '📸 Instagram', url: sanitizeSocialUrl('instagram', socials.instagram), bg: 'bg-pink-400 hover:bg-pink-300' },
    { key: 'twitter', label: '🐦 Twitter / X', url: sanitizeSocialUrl('twitter', socials.twitter), bg: 'bg-cyan-300 hover:bg-cyan-200' },
    { key: 'youtube', label: '🔴 YouTube', url: sanitizeSocialUrl('youtube', socials.youtube), bg: 'bg-red-400 hover:bg-red-300' },
    { key: 'facebook', label: '📘 Facebook', url: sanitizeSocialUrl('facebook', socials.facebook), bg: 'bg-blue-400 hover:bg-blue-300' },
    { key: 'website', label: '🌐 Website', url: sanitizeSocialUrl('website', socials.website), bg: 'bg-yellow-300 hover:bg-yellow-200' }
  ].filter((item) => Boolean(item.url));

  const relatedLinks = links.filter((l) => {
    const s = typeof l.source === 'object' ? l.source.id : l.source;
    const t = typeof l.target === 'object' ? l.target.id : l.target;
    return s === node.id || t === node.id;
  });

  const shareUrl = `${window.location.origin}/?node=${encodeURIComponent(node.id)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 pointer-events-auto">
      <div className="bg-white border-4 border-black rounded-3xl p-5 sm:p-6 shadow-[10px_10px_0px_rgba(0,0,0,1)] w-full max-w-md relative max-h-[88vh] flex flex-col animate-in zoom-in duration-200">
        <button
          onClick={onClose}
          className="absolute -top-3 -right-3 bg-red-400 text-black border-4 border-black rounded-full w-10 h-10 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_rgba(0,0,0,1)] transition-transform z-10 cursor-pointer"
        >
          ✖
        </button>

        <div className="flex flex-col items-center text-center shrink-0">
          <div className="w-20 h-20 rounded-full border-4 border-black bg-yellow-300 shadow-[4px_4px_0px_rgba(0,0,0,1)] flex items-center justify-center overflow-hidden mb-2.5">
            {node.type === 'emoji' ? (
              <span className="text-4xl">{node.value}</span>
            ) : node.type === 'image' ? (
              <img src={node.value} alt={node.id} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full" style={{ backgroundColor: node.value }} />
            )}
          </div>

          <div className="flex items-center gap-1.5 justify-center">
            <span className="bg-lime-300 border-2 border-black rounded-lg px-3 py-1 font-black text-base uppercase shadow-[2px_2px_0px_rgba(0,0,0,1)]">
              {node.id}
            </span>
            {node.verified && <span title="Verified Member">💎</span>}
          </div>

          {node.title && (
            <span className="mt-1.5 bg-yellow-200 border-2 border-black rounded-md px-2 py-0.5 text-[10px] font-black uppercase">
              👑 {node.title}
            </span>
          )}

          {node.bio && (
            <p className="mt-2.5 text-xs font-bold text-slate-700 bg-slate-50 border-2 border-black/15 rounded-xl px-3 py-2 w-full">
              {node.bio}
            </p>
          )}

          <div className="grid grid-cols-4 gap-1.5 w-full mt-3">
            <div className="bg-yellow-100 border-2 border-black rounded-xl p-1.5">
              <div className="font-black text-sm">#{node.rank || '-'}</div>
              <div className="text-[9px] font-black uppercase text-slate-600">Rank</div>
            </div>
            <div className="bg-lime-100 border-2 border-black rounded-xl p-1.5">
              <div className="font-black text-sm">{node.impactCount || 0}</div>
              <div className="text-[9px] font-black uppercase text-slate-600">Helped</div>
            </div>
            <div className="bg-purple-100 border-2 border-black rounded-xl p-1.5">
              <div className="font-black text-sm">{node.followersCount || 0}</div>
              <div className="text-[9px] font-black uppercase text-slate-600">Fans</div>
            </div>
            <div className="bg-orange-100 border-2 border-black rounded-xl p-1.5">
              <div className="font-black text-sm">{node.questStreak || 0}d</div>
              <div className="text-[9px] font-black uppercase text-slate-600">Streak</div>
            </div>
          </div>

          <div className="flex gap-2 w-full mt-3">
            <button
              onClick={() => setTab('about')}
              className={`flex-1 py-1.5 rounded-xl border-2 border-black font-black text-xs uppercase cursor-pointer ${
                tab === 'about' ? 'bg-cyan-300 shadow-[2px_2px_0px_#000]' : 'bg-slate-100'
              }`}
            >
              🌐 Links
            </button>
            <button
              onClick={() => setTab('stories')}
              className={`flex-1 py-1.5 rounded-xl border-2 border-black font-black text-xs uppercase cursor-pointer ${
                tab === 'stories' ? 'bg-pink-300 shadow-[2px_2px_0px_#000]' : 'bg-slate-100'
              }`}
            >
              🔗 Chains ({relatedLinks.length})
            </button>
          </div>
        </div>

        <div className="mt-3 overflow-y-auto flex-1 pr-1">
          {tab === 'about' ? (
            <div className="flex flex-col gap-3 items-center">
              <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                {cleanLinks.map((item) => (
                  <a
                    key={item.key}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${item.bg} text-black border-2 border-black rounded-xl px-3 py-2 font-black text-xs shadow-[2px_2px_0px_rgba(0,0,0,1)] hover:-translate-y-0.5 transition-all`}
                  >
                    {item.label}
                  </a>
                ))}
                {cleanLinks.length === 0 && (
                  <p className="text-xs font-bold text-slate-500 italic bg-slate-100 p-3 rounded-xl border-2 border-black border-dashed w-full text-center">
                    No social links added yet.
                  </p>
                )}
              </div>

              <button
                onClick={() => {
                  navigator.clipboard.writeText(shareUrl);
                }}
                className="w-full bg-slate-900 text-white border-2 border-black rounded-xl py-2 font-black text-xs uppercase cursor-pointer hover:bg-slate-800"
              >
                📋 Copy Direct Profile Link
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {relatedLinks.length === 0 ? (
                <p className="text-xs font-bold text-slate-400 text-center py-4 uppercase">
                  No chains recorded yet.
                </p>
              ) : (
                relatedLinks.map((l) => {
                  const s = typeof l.source === 'object' ? l.source.id : l.source;
                  const t = typeof l.target === 'object' ? l.target.id : l.target;
                  const isOut = s === node.id;
                  return (
                    <div
                      key={`${s}|${t}`}
                      className={`border-2 border-black rounded-xl p-2.5 text-left ${
                        isOut ? 'bg-lime-50' : 'bg-cyan-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-black text-[10px] uppercase">
                          {isOut ? `🤝 Helped ${t}` : `💖 Helped by ${s}`}
                        </span>
                        <span className="text-[9px] font-bold text-slate-500">
                          {formatRelativeTime(l.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-700 leading-snug">
                        {l.comment || 'Passed kindness forward.'}
                      </p>
                      {l.imageUrl && (
                        <img
                          src={l.imageUrl}
                          alt="Kindness deed"
                          className="mt-2 w-full max-h-40 object-cover rounded-xl border-2 border-black"
                        />
                      )}
                      {onFlyToLink && (
                        <button
                          onClick={() => {
                            onFlyToLink(s, t);
                            onClose();
                          }}
                          className="mt-1.5 text-[10px] font-black uppercase bg-white border border-black rounded px-2 py-0.5 cursor-pointer hover:bg-yellow-200"
                        >
                          📍 Show on Map
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- NODE MANAGER MODAL ---
export function NodeManagerModal({ session, initialClaimTag = '', onClose, onRefreshGraph }) {
  const [activeTab, setActiveTab] = useState(initialClaimTag ? 'merge' : 'owned');
  const [myNodes, setMyNodes] = useState([]);
  const [myLinks, setMyLinks] = useState([]);
  const [claimTag, setClaimTag] = useState(initialClaimTag);
  const [claimPin, setClaimPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirmBreak, setConfirmBreak] = useState(null);

  const fetchMyNodes = useCallback(async () => {
    if (!session?.user?.id) return;
    const { data } = await supabase
      .from('nodes')
      .select('*')
      .or(`user_id.eq.${session.user.id},created_by.eq.${session.user.id}`)
      .order('is_claimed', { ascending: false });
    if (data) {
      setMyNodes(data);
      const nodeIds = data.map((n) => n.id);
      if (nodeIds.length > 0) {
        const { data: linksSource } = await supabase.from('links').select('*').in('source', nodeIds);
        const { data: linksTarget } = await supabase.from('links').select('*').in('target', nodeIds);
        const allLinks = [...(linksSource || []), ...(linksTarget || [])].filter(
          (v, i, a) => a.findIndex((v2) => v2.source === v.source && v2.target === v.target) === i
        );
        setMyLinks(allLinks);
      }
    }
  }, [session]);

  useEffect(() => {
    let isMounted = true;
    queueMicrotask(() => {
      if (isMounted) fetchMyNodes();
    });
    return () => {
      isMounted = false;
    };
  }, [fetchMyNodes]);

  const executeBreakChain = async () => {
    if (!confirmBreak) return;
    setIsLoading(true);
    setMsg('');
    try {
      const { error } = await supabase
        .from('links')
        .delete()
        .match({ source: confirmBreak.source, target: confirmBreak.target });
      if (error) throw error;
      setMsg('💔 Chain successfully broken.');
      fetchMyNodes();
      if (onRefreshGraph) onRefreshGraph();
    } catch (err) {
      setMsg(`⚠️ ${err.message}`);
    } finally {
      setIsLoading(false);
      setConfirmBreak(null);
    }
  };

  const handleMerge = async (e) => {
    e.preventDefault();
    if (!claimTag.trim()) return;
    setIsLoading(true);
    setMsg('');
    const primaryNode = myNodes.find((n) => n.is_claimed && n.user_id === session?.user?.id) || myNodes[0];
    const targetTag = primaryNode?.id;
    if (!targetTag) {
      setMsg('⚠️ Missing primary node.');
      setIsLoading(false);
      return;
    }
    try {
      const sourceTag = claimTag.toUpperCase().trim();
      const { error } = await supabase.rpc('claim_unclaimed_node', {
        p_tag: sourceTag,
        p_pin: claimPin.toUpperCase().trim(),
        p_target_node: targetTag
      });
      if (error) throw error;

      setMsg(`🎉 ${sourceTag} merged into ${targetTag} (+25 🪙)!`);
      setClaimTag('');
      setClaimPin('');
      fetchMyNodes();
      if (onRefreshGraph) onRefreshGraph();
    } catch (err) {
      setMsg(`⚠️ ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 pointer-events-auto">
      {confirmBreak && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 pointer-events-auto">
          <div className="bg-white border-4 border-black p-6 rounded-3xl shadow-[12px_12px_0px_rgba(0,0,0,1)] w-full max-w-sm text-center relative">
            <button
              onClick={() => setConfirmBreak(null)}
              disabled={isLoading}
              className="absolute -top-4 -right-4 bg-red-500 text-white border-4 border-black rounded-full w-12 h-12 flex items-center justify-center font-black text-2xl hover:scale-110 shadow-[4px_4px_0px_rgba(0,0,0,1)] cursor-pointer z-10"
            >
              ✖
            </button>

            <h3 className="text-2xl font-black uppercase mb-4 tracking-widest text-black">Break Chain?</h3>
            <div className="bg-red-50 border-4 border-black rounded-2xl p-6 mb-6 flex flex-col items-center">
              <div className="text-5xl mb-3">💔</div>
              <div className="font-black uppercase text-base text-black text-center leading-tight">
                Sever this connection?
              </div>
              <div className="mt-4 flex items-center gap-2 bg-white border-2 border-black rounded-lg px-3 py-1 font-black text-xs uppercase">
                <span className="text-cyan-600">{confirmBreak.source}</span>
                <span>➔</span>
                <span className="text-pink-600">{confirmBreak.target}</span>
              </div>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => setConfirmBreak(null)}
                disabled={isLoading}
                className="flex-1 py-3 font-black uppercase text-base rounded-xl border-4 border-black bg-slate-200 text-slate-700 hover:bg-slate-300 shadow-[4px_4px_0px_#000] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={executeBreakChain}
                disabled={isLoading}
                className="flex-1 py-3 font-black uppercase text-base rounded-xl border-4 border-black bg-red-500 text-white hover:bg-red-400 shadow-[4px_4px_0px_#000] cursor-pointer"
              >
                {isLoading ? 'Wait...' : 'Break It 💥'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="w-full max-w-lg relative animate-in zoom-in duration-200">
        <div className="flex gap-1.5 sm:gap-2 mb-[-10px] relative z-10 pl-2 sm:pl-4 overflow-x-auto pb-4 [&::-webkit-scrollbar]:hidden">
          <button
            onClick={() => setActiveTab('owned')}
            style={{ transform: 'skewX(-10deg)' }}
            className={`px-3 sm:px-6 py-2.5 sm:py-3 border-4 border-black font-black uppercase text-[10px] sm:text-sm cursor-pointer shadow-[4px_4px_0px_#000] transition-all shrink-0 ${
              activeTab === 'owned' ? 'bg-purple-400 text-black -translate-y-2' : 'bg-slate-300 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span style={{ transform: 'skewX(10deg)' }} className="inline-block">My Nodes</span>
          </button>
          <button
            onClick={() => setActiveTab('chains')}
            style={{ transform: 'skewX(-10deg)' }}
            className={`px-3 sm:px-6 py-2.5 sm:py-3 border-4 border-black font-black uppercase text-[10px] sm:text-sm cursor-pointer shadow-[4px_4px_0px_#000] transition-all shrink-0 ${
              activeTab === 'chains' ? 'bg-pink-400 text-black -translate-y-2' : 'bg-slate-300 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span style={{ transform: 'skewX(10deg)' }} className="inline-block">Active Chains</span>
          </button>
          <button
            onClick={() => setActiveTab('merge')}
            style={{ transform: 'skewX(-10deg)' }}
            className={`px-3 sm:px-6 py-2.5 sm:py-3 border-4 border-black font-black uppercase text-[10px] sm:text-sm cursor-pointer shadow-[4px_4px_0px_#000] transition-all shrink-0 ${
              activeTab === 'merge' ? 'bg-yellow-400 text-black -translate-y-2' : 'bg-slate-300 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span style={{ transform: 'skewX(10deg)' }} className="inline-block">Merge Loot</span>
          </button>
        </div>

        <div className="bg-white border-4 border-black rounded-3xl p-4 sm:p-6 shadow-[12px_12px_0px_rgba(0,0,0,1)] relative z-20 max-h-[75vh] overflow-y-auto">
          <button
            onClick={onClose}
            className="absolute top-3 right-3 bg-red-500 text-white border-4 border-black rounded-full w-10 h-10 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_#000] cursor-pointer"
          >
            ✖
          </button>
          {msg && (
            <div className="mb-4 mr-10 text-xs font-black bg-yellow-300 p-3 border-4 border-black rounded-xl shadow-[4px_4px_0px_#000]">
              {msg}
            </div>
          )}

          {activeTab === 'chains' ? (
            <div className="flex flex-col gap-3 max-h-[50vh] overflow-y-auto pr-1 mt-2">
              <h3 className="font-black text-xs uppercase text-slate-500">Manage Your Connections</h3>
              {myLinks.length > 0 ? (
                myLinks.map((link, idx) => {
                  const isHelper = myNodes.some((n) => n.id === link.source);
                  return (
                    <div
                      key={`${link.source}-${link.target}-${idx}`}
                      className="border-4 border-black rounded-2xl p-3.5 shadow-[4px_4px_0px_#000] bg-pink-50 flex flex-col gap-2"
                    >
                      <div className="flex justify-between items-center bg-white border-2 border-black rounded-xl p-2 font-black text-xs uppercase">
                        <span className="text-cyan-600 truncate max-w-[40%]">{link.source}</span>
                        <span>➔</span>
                        <span className="text-pink-600 truncate max-w-[40%]">{link.target}</span>
                      </div>
                      {link.comment && (
                        <p className="text-xs font-bold text-slate-700 px-1">&ldquo;{link.comment}&rdquo;</p>
                      )}
                      <div className="flex justify-between items-center mt-1">
                        <span className="text-[10px] font-black uppercase bg-slate-200 text-slate-800 px-2 py-1 rounded-lg border-2 border-black">
                          {isHelper ? 'You Helped' : 'Helped You'}
                        </span>
                        <button
                          onClick={() => setConfirmBreak({ source: link.source, target: link.target })}
                          disabled={isLoading}
                          className="bg-red-500 hover:bg-red-400 text-white px-3 py-1 rounded-lg border-2 border-black font-black text-xs shadow-[2px_2px_0px_#000] cursor-pointer"
                        >
                          Break Chain 💔
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-center font-black text-slate-400 py-4 uppercase text-sm">No active chains found.</p>
              )}
            </div>
          ) : activeTab === 'owned' ? (
            <div className="flex flex-col gap-3 max-h-[50vh] overflow-y-auto pr-1 mt-2">
              {myNodes.length > 0 ? (
                myNodes.map((n) => {
                  const isUnclaimed = !n.is_claimed || !!n.claim_pin;
                  const isPrimary = !isUnclaimed && n.user_id === session?.user?.id;
                  return (
                    <div
                      key={n.id}
                      className={`border-4 border-black rounded-2xl p-4 shadow-[4px_4px_0px_#000] ${
                        isPrimary ? 'bg-lime-100' : 'bg-slate-50'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-2 pr-8">
                        <span className="font-black text-base uppercase tracking-widest">{n.id}</span>
                        {isPrimary && (
                          <span className="text-[10px] bg-lime-400 border-2 border-black px-2 py-0.5 rounded-lg font-black">
                            PRIMARY
                          </span>
                        )}
                        {isUnclaimed && (
                          <span className="text-[10px] bg-yellow-400 border-2 border-black px-2 py-0.5 rounded-lg font-black">
                            UNCLAIMED
                          </span>
                        )}
                      </div>
                      {isUnclaimed && (
                        <div className="bg-white border-2 border-black border-dashed rounded-lg p-2 flex justify-between items-center text-xs font-black">
                          <span>
                            PIN: <span className="text-pink-500">{n.claim_pin}</span>
                          </span>
                          <button
                            onClick={() =>
                              navigator.clipboard.writeText(
                                `Tag: ${n.id} | PIN: ${n.claim_pin} | ${window.location.origin}/?claimTag=${n.id}`
                              )
                            }
                            className="bg-black text-white px-3 py-1 rounded cursor-pointer active:scale-95"
                          >
                            Copy Invite
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="text-center font-black text-slate-400 py-4">No nodes found.</p>
              )}
            </div>
          ) : (
            <form onSubmit={handleMerge} className="flex flex-col gap-4 mt-2">
              <div className="bg-yellow-50 border-4 border-black border-dashed p-4 rounded-2xl">
                <p className="text-xs font-black uppercase text-slate-700 mb-3 text-center">
                  Claim &amp; merge an unclaimed node into your profile (+25 🪙)!
                </p>
                <input
                  type="text"
                  placeholder="K-Tag (e.g. SARAH-9921)"
                  value={claimTag}
                  onChange={(e) => setClaimTag(e.target.value)}
                  required
                  className="w-full border-4 border-black rounded-xl p-3 uppercase font-black bg-white shadow-[4px_4px_0px_#000] mb-3"
                />
                <input
                  type="text"
                  placeholder="Secret PIN"
                  value={claimPin}
                  onChange={(e) => setClaimPin(e.target.value)}
                  required
                  className="w-full border-4 border-black rounded-xl p-3 uppercase font-black bg-white shadow-[4px_4px_0px_#000]"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="bg-yellow-400 hover:bg-yellow-300 text-black text-xl font-black py-3.5 rounded-xl border-4 border-black shadow-[6px_6px_0px_#000] active:translate-y-1 transition-all uppercase tracking-widest cursor-pointer"
              >
                {isLoading ? 'Verifying...' : 'Merge Loot 💰'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// --- REQUESTS MODAL ---
export function RequestsModal({ session, onClose, onRefreshGraph }) {
  const [pendingRequests, setPendingRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchRequests = useCallback(async () => {
    if (!session?.user?.id) return;
    const { data: myNodes } = await supabase
      .from('nodes')
      .select('id')
      .or(`user_id.eq.${session.user.id},created_by.eq.${session.user.id}`);
    if (!myNodes || myNodes.length === 0) return;
    const { data: pendingLinks } = await supabase
      .from('links')
      .select('*')
      .in(
        'source',
        myNodes.map((n) => n.id)
      )
      .eq('status', 'pending');
    if (pendingLinks) setPendingRequests(pendingLinks);
  }, [session]);

  useEffect(() => {
    let isMounted = true;
    queueMicrotask(() => {
      if (isMounted) fetchRequests();
    });
    return () => {
      isMounted = false;
    };
  }, [fetchRequests]);

  const handleAction = async (req, isApprove) => {
    setIsLoading(true);
    await supabase.rpc(isApprove ? 'approve_link_request' : 'decline_link_request', {
      link_source: req.source,
      link_target: req.target
    });
    fetchRequests();
    if (onRefreshGraph) onRefreshGraph();
    setIsLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 pointer-events-auto">
      <div className="bg-white border-4 border-black rounded-3xl p-6 shadow-[12px_12px_0px_rgba(0,0,0,1)] w-full max-w-2xl relative">
        <button
          onClick={onClose}
          className="absolute -top-4 -right-4 bg-red-500 text-white border-4 border-black rounded-full w-11 h-11 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_#000] cursor-pointer z-10"
        >
          ✖
        </button>

        <div className="bg-blue-400 text-white border-4 border-black inline-block px-5 py-2 rounded-xl font-black text-lg uppercase tracking-widest shadow-[4px_4px_0px_#000] mb-5">
          🔔 Bounty Board
        </div>

        {pendingRequests.length > 0 ? (
          <div className="flex overflow-x-auto snap-x gap-4 pb-4 px-1">
            {pendingRequests.map((req) => (
              <div
                key={`${req.source}-${req.target}`}
                className="snap-center shrink-0 w-64 bg-yellow-50 border-4 border-black rounded-2xl p-4 shadow-[6px_6px_0px_#000] flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-center font-black text-2xl mb-1.5">🎯</div>
                  <p className="text-[11px] font-black uppercase text-slate-800 text-center leading-tight">
                    <span className="text-pink-600 text-sm block">{req.target}</span>
                    claims you helped them!
                  </p>
                  {req.comment && (
                    <p className="mt-2.5 text-xs font-bold text-slate-700 bg-white border-2 border-black rounded-xl p-2 text-center">
                      &ldquo;{req.comment}&rdquo;
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAction(req, true)}
                    disabled={isLoading}
                    className="flex-1 bg-lime-400 border-2 border-black rounded-xl py-2.5 font-black text-lg shadow-[2px_2px_0px_#000] active:scale-95 cursor-pointer"
                  >
                    ✅
                  </button>
                  <button
                    onClick={() => handleAction(req, false)}
                    disabled={isLoading}
                    className="flex-1 bg-red-400 border-2 border-black rounded-xl py-2.5 font-black text-lg shadow-[2px_2px_0px_#000] active:scale-95 cursor-pointer"
                  >
                    ❌
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-slate-100 border-4 border-black border-dashed rounded-2xl p-8 text-center">
            <span className="text-4xl block mb-2">🏜️</span>
            <p className="font-black text-slate-400 uppercase tracking-widest text-sm">No pending bounties.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// --- QUICK QR CONNECT MODAL ---
export function QuickQRModal({ myPrimaryNode, onClose, onRefreshGraph }) {
  const [mode, setMode] = useState('select');
  const [scannedTag, setScannedTag] = useState('');
  const [relation, setRelation] = useState('they_helped_me');
  const [topic, setTopic] = useState('random-act');
  const [comment, setComment] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [msg, setMsg] = useState('');

  const handleScan = (detectedCodes) => {
    if (detectedCodes && detectedCodes.length > 0) {
      const raw = (detectedCodes[0].rawValue || '').trim();
      if (!raw) return;
      let cleanTag = raw;
      try {
        if (raw.startsWith('http')) {
          const u = new URL(raw);
          cleanTag = u.searchParams.get('node') || u.searchParams.get('claimTag') || raw;
        }
      } catch {
        cleanTag = raw;
      }
      setScannedTag(cleanTag.toUpperCase().trim());
      setMode('form');
    }
  };

  const handleSubmit = async () => {
    if (!scannedTag) return;
    setIsLoading(true);
    setMsg('');
    try {
      const source = relation === 'they_helped_me' ? scannedTag : myPrimaryNode.id;
      const target = relation === 'they_helped_me' ? myPrimaryNode.id : scannedTag;

      const { data: linkStatus, error } = await supabase.rpc('log_kindness_link', {
        p_source: source,
        p_target: target,
        p_color: '#000000',
        p_comment: comment,
        p_is_quest: false,
        p_topic: topic,
        p_image_url: imageUrl
      });
      if (error) throw error;

      setMsg(
        linkStatus === 'pending'
          ? '📨 Sent to their Bounty Board for approval!'
          : '🎉 Chain linked (+15 🪙)!'
      );
      setTimeout(() => {
        if (onRefreshGraph) onRefreshGraph();
        onClose();
      }, 1300);
    } catch (err) {
      setMsg(`⚠️ ${err.message}`);
      setIsLoading(false);
    }
  };

  const qrPayload = `${window.location.origin}/?node=${encodeURIComponent(myPrimaryNode?.id || '')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 pointer-events-auto">
      <div className="bg-white border-4 border-black rounded-3xl p-6 shadow-[8px_8px_0px_rgba(0,0,0,1)] w-full max-w-sm relative flex flex-col items-center">
        <button
          onClick={onClose}
          className="absolute -top-3 -right-3 bg-red-400 text-black border-4 border-black rounded-full w-10 h-10 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_#000] transition-transform z-10 cursor-pointer"
        >
          ✖
        </button>

        <h2 className="text-2xl font-black mb-4 uppercase tracking-tight bg-yellow-300 px-4 py-1 border-2 border-black rounded-xl shadow-[2px_2px_0px_#000]">
          ⚡ Quick Connect
        </h2>

        {mode === 'select' && (
          <div className="flex flex-col gap-4 w-full mt-2">
            <button
              onClick={() => setMode('show')}
              className="w-full bg-cyan-300 hover:bg-cyan-200 border-4 border-black rounded-2xl p-5 shadow-[4px_4px_0px_#000] hover:-translate-y-1 transition-all cursor-pointer flex flex-col items-center text-center"
            >
              <span className="text-5xl mb-2">📱</span>
              <span className="font-black uppercase text-xl text-black">Show My QR</span>
              <span className="text-xs font-bold text-slate-700 mt-1">Let someone scan your K-Tag</span>
            </button>

            <button
              onClick={() => setMode('scan')}
              className="w-full bg-pink-300 hover:bg-pink-200 border-4 border-black rounded-2xl p-5 shadow-[4px_4px_0px_#000] hover:-translate-y-1 transition-all cursor-pointer flex flex-col items-center text-center"
            >
              <span className="text-5xl mb-2">📷</span>
              <span className="font-black uppercase text-xl text-black">Scan a QR</span>
              <span className="text-xs font-bold text-slate-700 mt-1">Link to someone you helped</span>
            </button>
          </div>
        )}

        {mode === 'show' && (
          <div className="flex flex-col items-center w-full">
            <p className="text-xs font-black uppercase text-slate-600 mb-3 text-center">
              Have them scan this to link with you!
            </p>
            <div className="bg-white p-3 border-4 border-black rounded-3xl shadow-[4px_4px_0px_#000]">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(qrPayload)}`}
                alt="My QR Code"
                className="w-48 h-48 object-contain rounded-xl"
              />
            </div>
            <button
              onClick={() => navigator.clipboard.writeText(myPrimaryNode?.id || '')}
              className="mt-4 text-xl font-black uppercase tracking-widest bg-slate-100 hover:bg-yellow-200 border-2 border-black px-4 py-2 rounded-xl shadow-[2px_2px_0px_#000] cursor-pointer"
              title="Click to copy K-Tag"
            >
              {myPrimaryNode?.id} 📋
            </button>
            <button onClick={() => setMode('select')} className="mt-4 text-xs font-black uppercase underline cursor-pointer">
              Back
            </button>
          </div>
        )}

        {mode === 'scan' && (
          <div className="w-full flex flex-col items-center">
            <div className="w-full h-64 border-4 border-black rounded-2xl overflow-hidden shadow-[4px_4px_0px_#000] relative bg-black">
              <Scanner onScan={handleScan} />
              <div className="absolute inset-0 pointer-events-none border-[36px] border-black/40" />
            </div>
            <p className="text-xs font-black uppercase text-slate-600 mt-3">Point at someone&apos;s K-Tag QR Code</p>
            <button onClick={() => setMode('select')} className="mt-3 text-xs font-black uppercase underline cursor-pointer">
              Cancel
            </button>
          </div>
        )}

        {mode === 'form' && (
          <div className="w-full flex flex-col gap-3">
            <div className="bg-slate-100 border-2 border-black rounded-xl p-2.5 text-center">
              <span className="text-[10px] font-black uppercase text-slate-500 block">Scanned User</span>
              <span className="text-lg font-black uppercase tracking-widest text-black">{scannedTag}</span>
            </div>

            {msg && <p className="text-xs font-bold text-center bg-yellow-200 p-2 border-2 border-black rounded-lg">{msg}</p>}

            <div className="flex bg-slate-200 rounded-xl p-1 border-2 border-black relative">
              <button
                onClick={() => setRelation('they_helped_me')}
                className={`flex-1 py-2 text-[11px] font-black uppercase rounded-lg cursor-pointer ${
                  relation === 'they_helped_me' ? 'bg-white border-2 border-black text-black' : 'text-slate-600'
                }`}
              >
                They Helped Me
              </button>
              <button
                onClick={() => setRelation('i_helped_them')}
                className={`flex-1 py-2 text-[11px] font-black uppercase rounded-lg cursor-pointer ${
                  relation === 'i_helped_them' ? 'bg-white border-2 border-black text-black' : 'text-slate-600'
                }`}
              >
                I Helped Them
              </button>
            </div>

            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full border-2 border-black rounded-xl p-2 text-xs font-black uppercase bg-white"
            >
              {TOPICS.filter((t) => t.id !== 'all' && t.id !== 'daily-quest').map((t) => (
                <option key={t.id} value={t.id}>
                  {t.icon} {t.label}
                </option>
              ))}
            </select>

            <textarea
              placeholder="Tell the story (Optional)"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows="3"
              className="w-full bg-white border-2 border-black rounded-xl p-3 font-bold text-xs focus:outline-none focus:bg-pink-50 resize-none"
            />

            <div className="flex items-center justify-between gap-2 bg-slate-50 border-2 border-dashed border-black rounded-xl p-2">
              <span className="text-[10px] font-black uppercase">📸 Photo (Optional)</span>
              <label className="bg-yellow-300 border-2 border-black rounded-lg px-2.5 py-1 text-[10px] font-black uppercase cursor-pointer">
                {isUploadingPhoto ? 'Uploading...' : imageUrl ? 'Change' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={isUploadingPhoto}
                  onChange={async (ev) => {
                    const file = ev.target.files?.[0];
                    if (!file) return;
                    setIsUploadingPhoto(true);
                    setMsg('');
                    try {
                      const url = await uploadDeedPhoto(supabase, file, myPrimaryNode?.user_id || myPrimaryNode?.id);
                      setImageUrl(url);
                    } catch (err) {
                      setMsg(`⚠️ Photo upload failed: ${err.message}`);
                    } finally {
                      setIsUploadingPhoto(false);
                    }
                  }}
                />
              </label>
            </div>
            {imageUrl && (
              <img src={imageUrl} alt="Preview" className="w-full max-h-32 object-cover rounded-xl border-2 border-black" />
            )}

            <button
              onClick={handleSubmit}
              disabled={isLoading || isUploadingPhoto}
              className="w-full bg-lime-400 hover:bg-lime-300 text-black text-lg font-black py-3 rounded-xl border-4 border-black shadow-[4px_4px_0px_#000] uppercase tracking-widest cursor-pointer"
            >
              {isLoading ? 'Linking...' : isUploadingPhoto ? 'Uploading...' : 'Log It 🚀'}
            </button>
            <button onClick={() => setMode('select')} className="text-[10px] font-black uppercase underline text-center cursor-pointer">
              Reset / Go Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
