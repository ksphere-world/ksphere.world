// frontend/src/components/LogKindnessForm.jsx
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { TODAYS_QUEST, TOPICS, uploadDeedPhoto } from '../constants';

export default function LogKindnessForm({ session, isAuthLoading, onSignIn, onRefreshGraph, onFlyToLink }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState('helped_me');
  const [targetId, setTargetId] = useState('');
  const [isAnonymousTarget, setIsAnonymousTarget] = useState(false);
  const [targetPin, setTargetPin] = useState('');
  const [topic, setTopic] = useState('random-act');
  const [deedComment, setDeedComment] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [completedQuest, setCompletedQuest] = useState(false);

  const [myId, setMyId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [claimModalUrl, setClaimModalUrl] = useState('');
  const [existingTags, setExistingTags] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [copiedClaim, setCopiedClaim] = useState(false);

  useEffect(() => {
    const fetchTags = async () => {
      const { data } = await supabase.from('nodes').select('id, is_claimed');
      if (data) setExistingTags(data);
      if (session?.user?.id) {
        const { data: userNodes } = await supabase
          .from('nodes')
          .select('id')
          .eq('user_id', session.user.id)
          .eq('is_claimed', true)
          .limit(1);
        if (userNodes && userNodes.length > 0) setMyId(userNodes[0].id);
      }
    };
    fetchTags();
  }, [session]);

  if (isAuthLoading) {
    return (
      <div className="bg-white border-4 border-black rounded-3xl p-8 shadow-[8px_8px_0px_#000] text-center font-black uppercase">
        Loading your profile...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="w-full max-w-md mx-auto px-4 mt-8">
        <div className="bg-white border-4 border-black rounded-3xl p-7 shadow-[10px_10px_0px_#000] text-center relative">
          <button
            onClick={() => navigate('/')}
            className="absolute -top-4 -right-4 bg-red-500 text-white border-4 border-black rounded-full w-11 h-11 flex items-center justify-center font-black text-xl shadow-[4px_4px_0px_#000] cursor-pointer"
          >
            ✖
          </button>
          <div className="text-5xl mb-3">🚀</div>
          <h2 className="text-2xl font-black uppercase mb-2">Join the Kindness Chain</h2>
          <p className="text-sm font-bold text-slate-600 mb-6">
            Sign in with Google to get your unique K-Tag, log good deeds onto the live map, and earn Karma Coins!
          </p>
          <button
            onClick={onSignIn}
            className="w-full bg-lime-400 hover:bg-lime-300 text-black text-lg font-black py-3.5 rounded-2xl border-4 border-black shadow-[5px_5px_0px_#000] uppercase tracking-wider cursor-pointer"
          >
            Sign In with Google ⚡
          </button>
        </div>
      </div>
    );
  }

  const isNewTarget =
    isAnonymousTarget ||
    (targetId.trim() !== '' && !existingTags.some((n) => n.id === targetId.trim().toUpperCase()));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!myId) {
      setErrorMsg('Setting up your primary K-Tag... please try again in a second.');
      return;
    }
    if (!isAnonymousTarget && !targetId.trim()) {
      setErrorMsg('Enter their K-Tag or check Anonymous!');
      return;
    }

    const finalMyId = myId.toUpperCase().trim();
    const finalTargetId = isAnonymousTarget
      ? `ANON-${Math.floor(10000 + Math.random() * 90000)}`
      : targetId.toUpperCase().replace(/[^A-Z0-9-]/g, '').trim();

    if (!finalTargetId || finalTargetId === finalMyId) {
      setErrorMsg('Enter a valid K-Tag different from your own.');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');

    const submittingNewTarget =
      isAnonymousTarget || !existingTags.some((n) => n.id === finalTargetId);
    const sourceId = mode === 'helped_me' ? finalTargetId : finalMyId;
    const destinationId = mode === 'helped_me' ? finalMyId : finalTargetId;

    try {
      if (submittingNewTarget) {
        const secretPin = targetPin.trim()
          ? targetPin.toUpperCase().trim()
          : 'PIN-' + Math.floor(100000 + Math.random() * 900000);

        const { error: unclaimedErr } = await supabase.from('nodes').insert({
          id: finalTargetId,
          user_id: session.user.id,
          created_by: session.user.id,
          shape: 'circle',
          type: 'emoji',
          value: isAnonymousTarget ? '🕵️‍♂️' : '🌱',
          is_claimed: false,
          claim_pin: secretPin
        });
        if (unclaimedErr && unclaimedErr.code !== '23505') throw unclaimedErr;

        const { error: rpcErr } = await supabase.rpc('log_kindness_link', {
          p_source: sourceId,
          p_target: destinationId,
          p_color: '#000000',
          p_comment: deedComment.trim(),
          p_is_quest: completedQuest,
          p_topic: completedQuest ? 'daily-quest' : topic,
          p_image_url: imageUrl
        });
        if (rpcErr) throw rpcErr;

        if (onRefreshGraph) await onRefreshGraph();

        if (!isAnonymousTarget) {
          setClaimModalUrl(
            `Tag: ${finalTargetId} | PIN: ${secretPin} | Link: ${window.location.origin}/?claimTag=${finalTargetId}`
          );
          return;
        }
      } else {
        const { error: rpcErr } = await supabase.rpc('log_kindness_link', {
          p_source: sourceId,
          p_target: destinationId,
          p_color: '#000000',
          p_comment: deedComment.trim(),
          p_is_quest: completedQuest,
          p_topic: completedQuest ? 'daily-quest' : topic,
          p_image_url: imageUrl
        });
        if (rpcErr) throw rpcErr;
        if (onRefreshGraph) await onRefreshGraph();
      }

      navigate('/');
      if (onFlyToLink) {
        setTimeout(() => onFlyToLink(sourceId, destinationId), 300);
      }
    } catch (error) {
      setErrorMsg(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 mt-2">
      {claimModalUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-yellow-400 border-4 border-black rounded-3xl p-7 shadow-[12px_12px_0px_#000] text-center max-w-md animate-in zoom-in duration-200">
            <h2 className="text-2xl sm:text-3xl font-black uppercase mb-2">🎉 Loot Dropped!</h2>
            <p className="text-xs sm:text-sm font-bold text-slate-800 mb-4 bg-white border-4 border-black p-4 rounded-xl">
              We created an unclaimed node for <b>{targetId}</b> and linked your chain! Share this invite so they can claim it:
            </p>
            <input
              type="text"
              readOnly
              value={claimModalUrl}
              className="w-full border-4 border-black rounded-xl p-3 font-black text-xs bg-white mb-4 text-center select-all"
            />
            <div className="flex gap-3">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(claimModalUrl);
                  setCopiedClaim(true);
                }}
                className="flex-1 bg-white border-4 border-black rounded-xl py-3 font-black uppercase shadow-[4px_4px_0px_#000] cursor-pointer"
              >
                {copiedClaim ? 'Copied ✅' : 'Copy'}
              </button>
              <button
                onClick={() => {
                  setClaimModalUrl('');
                  navigate('/');
                }}
                className="flex-1 bg-black text-white border-4 border-black rounded-xl py-3 font-black uppercase shadow-[4px_4px_0px_#000] cursor-pointer"
              >
                View Map 🚀
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-2 mb-[-10px] relative z-10 pl-4 justify-center">
        <button
          type="button"
          onClick={() => setMode('helped_me')}
          style={{ transform: 'skewX(-10deg)' }}
          className={`px-5 py-3 border-4 border-black font-black uppercase text-xs sm:text-sm cursor-pointer shadow-[4px_4px_0px_#000] transition-all ${
            mode === 'helped_me' ? 'bg-cyan-400 text-black -translate-y-2' : 'bg-slate-300 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <span style={{ transform: 'skewX(10deg)' }} className="inline-block">🥺 I Was Helped</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('i_helped')}
          style={{ transform: 'skewX(-10deg)' }}
          className={`px-5 py-3 border-4 border-black font-black uppercase text-xs sm:text-sm cursor-pointer shadow-[4px_4px_0px_#000] transition-all ${
            mode === 'i_helped' ? 'bg-pink-400 text-black -translate-y-2' : 'bg-slate-300 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <span style={{ transform: 'skewX(10deg)' }} className="inline-block">🦸‍♂️ I Helped Someone</span>
        </button>
      </div>

      <div className="bg-white border-4 border-black rounded-3xl p-6 sm:p-8 shadow-[12px_12px_0px_#000] relative z-20">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="absolute -top-4 -right-4 bg-red-500 text-white border-4 border-black rounded-full w-11 h-11 flex items-center justify-center font-black text-xl hover:scale-110 shadow-[4px_4px_0px_#000] cursor-pointer"
        >
          ✖
        </button>

        {errorMsg && (
          <div className="mb-4 text-xs sm:text-sm font-black text-white bg-red-500 p-3 border-4 border-black rounded-xl text-center">
            ⚠️ {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className={`border-4 border-black p-4 rounded-2xl shadow-[4px_4px_0px_#000] ${mode === 'helped_me' ? 'bg-cyan-50' : 'bg-pink-50'}`}>
            <label className="block text-sm font-black uppercase mb-2">
              {mode === 'helped_me' ? 'Who Helped You?' : 'Who Did You Help?'}
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search or type their K-Tag (e.g. MAYA-SPARK)..."
                value={isAnonymousTarget ? 'ANONYMOUS 🕵️‍♂️' : targetId}
                onChange={(e) => {
                  setTargetId(e.target.value.toUpperCase());
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 120)}
                disabled={isAnonymousTarget}
                className="w-full border-4 border-black rounded-xl p-3 uppercase font-black bg-white focus:outline-none"
              />

              {showSuggestions && targetId.trim() && !isAnonymousTarget && (
                <div className="absolute top-full left-0 w-full bg-white border-4 border-black rounded-xl mt-1 max-h-48 overflow-y-auto shadow-[4px_4px_0px_#000] z-50">
                  {existingTags
                    .filter((t) => t.id.includes(targetId.trim()) && t.id !== myId)
                    .slice(0, 6)
                    .map((t) => (
                      <div
                        key={t.id}
                        onMouseDown={() => {
                          setTargetId(t.id);
                          setShowSuggestions(false);
                        }}
                        className="p-2.5 border-b-2 border-black last:border-b-0 hover:bg-pink-200 cursor-pointer font-black uppercase text-xs flex justify-between items-center"
                      >
                        <span>{t.id}</span>
                        <span className={`text-[9px] border-2 border-black px-2 py-0.5 rounded-md ${t.is_claimed ? 'bg-lime-300' : 'bg-yellow-300'}`}>
                          {t.is_claimed ? 'CLAIMED' : 'UNCLAIMED'}
                        </span>
                      </div>
                    ))}
                  {existingTags.filter((t) => t.id.includes(targetId.trim()) && t.id !== myId).length === 0 && (
                    <div className="p-2.5 text-xs font-bold text-slate-500 uppercase text-center bg-slate-50">
                      ✨ New K-Tag (Creates an unclaimed invite node)
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center gap-2">
              <input
                type="checkbox"
                id="anon"
                checked={isAnonymousTarget}
                onChange={(e) => {
                  setIsAnonymousTarget(e.target.checked);
                  setTargetId('');
                }}
                className="w-5 h-5 accent-pink-500 cursor-pointer"
              />
              <label htmlFor="anon" className="text-[11px] font-black uppercase cursor-pointer">
                Don&apos;t know their Tag? (Make Anonymous)
              </label>
            </div>

            {isNewTarget && !isAnonymousTarget && targetId && (
              <div className="mt-3 bg-yellow-100 border-2 border-black border-dashed p-3 rounded-xl">
                <label className="text-[10px] font-black uppercase text-slate-800">
                  Secret PIN for them to claim this node later (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1234 or leave blank"
                  value={targetPin}
                  onChange={(e) => setTargetPin(e.target.value)}
                  className="w-full border-2 border-black rounded-lg p-2 mt-1 uppercase font-black text-xs bg-white"
                />
              </div>
            )}
          </div>

          {/* Topic Flair Selector */}
          <div>
            <label className="block text-xs font-black uppercase mb-1.5">Community Flair</label>
            <div className="flex flex-wrap gap-1.5">
              {TOPICS.filter((t) => t.id !== 'all' && t.id !== 'daily-quest').map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setTopic(t.id)}
                  className={`px-3 py-1.5 rounded-full border-2 border-black text-xs font-black uppercase cursor-pointer transition-all ${
                    topic === t.id ? `${t.bg} shadow-[2px_2px_0px_#000] -translate-y-0.5` : 'bg-white text-slate-600'
                  }`}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-gradient-to-r from-yellow-300 to-amber-400 p-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_#000] flex items-center gap-3">
            <input
              type="checkbox"
              checked={completedQuest}
              onChange={(e) => setCompletedQuest(e.target.checked)}
              className="w-7 h-7 accent-black cursor-pointer shrink-0"
            />
            <div>
              <span className="font-black uppercase text-sm sm:text-base block leading-tight text-black">
                ⚔️ Completed Daily Mission? (+50 🪙)
              </span>
              <span className="font-bold text-xs bg-white/70 px-2 py-0.5 rounded border border-black mt-1 inline-block text-slate-900">
                &ldquo;{TODAYS_QUEST}&rdquo;
              </span>
            </div>
          </div>

          <textarea
            placeholder="Share the story for the Kindness Feed... What happened?"
            value={deedComment}
            onChange={(e) => setDeedComment(e.target.value)}
            rows="3"
            className="w-full border-4 border-black rounded-2xl p-3.5 font-bold bg-slate-50 focus:bg-white resize-none outline-none text-sm"
          />

          {/* Photo Attachment */}
          <div className="bg-slate-50 border-3 border-black border-dashed rounded-2xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-black uppercase">📸 Share a Photo (Optional)</span>
              <label className="bg-yellow-300 hover:bg-yellow-200 border-2 border-black rounded-lg px-3 py-1 text-[11px] font-black uppercase cursor-pointer shadow-[2px_2px_0px_#000]">
                {isUploadingPhoto ? 'Uploading...' : imageUrl ? 'Change Photo' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={isUploadingPhoto}
                  onChange={async (ev) => {
                    const file = ev.target.files?.[0];
                    if (!file) return;
                    setIsUploadingPhoto(true);
                    setErrorMsg('');
                    try {
                      const url = await uploadDeedPhoto(supabase, file, session?.user?.id);
                      setImageUrl(url);
                    } catch (err) {
                      setErrorMsg(`⚠️ Photo upload failed: ${err.message}`);
                    } finally {
                      setIsUploadingPhoto(false);
                    }
                  }}
                />
              </label>
            </div>
            {imageUrl && (
              <div className="relative w-full">
                <img
                  src={imageUrl}
                  alt="Deed attachment preview"
                  className="w-full max-h-48 object-cover rounded-xl border-2 border-black"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="absolute top-2 right-2 bg-red-500 text-white border-2 border-black rounded-full w-7 h-7 font-black text-xs cursor-pointer"
                >
                  ✖
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading || isUploadingPhoto}
            className="bg-lime-400 hover:bg-lime-300 text-black text-xl font-black py-3.5 rounded-2xl border-4 border-black shadow-[6px_6px_0px_#000] active:translate-y-1 transition-all uppercase tracking-widest cursor-pointer"
          >
            {isLoading ? 'Linking...' : isUploadingPhoto ? 'Uploading Photo...' : 'Log It to the Map! ⚡'}
          </button>
        </form>
      </div>
    </div>
  );
}
