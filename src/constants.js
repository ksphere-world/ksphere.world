// frontend/src/constants.js

export const DAILY_QUESTS = [
  "☕ Pay for someone's coffee/food behind you.",
  "✍️ Leave a positive handwritten note somewhere public.",
  "👞 Compliment a stranger's shoes or outfit.",
  "📞 Call or text 3 people just to say you appreciate them.",
  "🗑️ Pick up 3 pieces of trash outside today.",
  "🍪 Share snacks/treats with coworkers or classmates.",
  "🚪 Hold the door and greet 5 people warmly.",
  "💸 Leave an overly generous tip for a worker.",
  "🚙 Let a car safely merge ahead of you with a wave."
];

export const getCurrentQuestIndex = () => Math.floor(Date.now() / 86400000) % DAILY_QUESTS.length;
export const TODAYS_QUEST = DAILY_QUESTS[getCurrentQuestIndex()];

export const TOPICS = [
  { id: 'all', label: 'All', icon: '🌍', bg: 'bg-slate-200' },
  { id: 'coffee', label: 'Coffee & Food', icon: '☕', bg: 'bg-amber-200' },
  { id: 'tech-help', label: 'Tech Help', icon: '💻', bg: 'bg-cyan-200' },
  { id: 'campus', label: 'Campus', icon: '📚', bg: 'bg-lime-200' },
  { id: 'community', label: 'Community', icon: '🌿', bg: 'bg-emerald-200' },
  { id: 'random-act', label: 'Random Act', icon: '⚡', bg: 'bg-pink-200' },
  { id: 'daily-quest', label: 'Quests', icon: '⚔️', bg: 'bg-yellow-300' },
  { id: 'general', label: 'General', icon: '💬', bg: 'bg-purple-200' }
];

export const SHOP_EFFECTS = [
  { id: 'none', label: 'Off', icon: '🛑', price: 0 },
  { id: 'fire', label: 'Hellfire', icon: '🔥', price: 50 },
  { id: 'neon', label: 'CyberGlow', icon: '⚡', price: 50 },
  { id: 'holy', label: 'Divine', icon: '🌟', price: 75 },
  { id: 'orbit', label: 'Orbit', icon: '💫', price: 100 },
  { id: 'cloud', label: 'Cloud', icon: '☁️', price: 100 }
];

export const SHOP_TITLES = [
  { id: null, label: 'No Title', icon: '❌', price: 0 },
  { id: 'The Philanthropist', label: 'Philanthropist', icon: '🎩', price: 150 },
  { id: 'Karma Farmer', label: 'Karma Farmer', icon: '🌾', price: 200 },
  { id: 'Vibe Curator', label: 'Vibe Curator', icon: '✨', price: 250 },
  { id: 'CEO of Kindness', label: 'CEO', icon: '💼', price: 500 }
];

export const SHOP_THEMES = [
  { id: 'classic', label: 'Classic Grid', icon: '📝', price: 0 },
  { id: 'midnight', label: 'Midnight', icon: '🌙', price: 100 },
  { id: 'galaxy', label: 'Deep Space', icon: '🌌', price: 150 },
  { id: 'sakura', label: 'Sakura Pink', icon: '🌸', price: 150 }
];

export const SHOP_FRAMES = [
  { id: 'none', label: 'No Frame', icon: '🛑', price: 0 },
  { id: 'vines', label: 'Nature Vines', icon: '🌿', price: 100 },
  { id: 'cyber', label: 'Cyber Glitch', icon: '🤖', price: 150 },
  { id: 'donut', label: 'The Donut', icon: '🍩', price: 200 },
  { id: 'diamond', label: 'Diamond', icon: '💎', price: 250 }
];

export const SHOP_SHAPES = [
  { id: 'circle', label: 'Circle', icon: '🟡', price: 0 },
  { id: 'square', label: 'Square', icon: '🔲', price: 0 },
  { id: 'hexagon', label: 'Tech Hex', icon: '⬢', price: 50 },
  { id: 'star', label: 'Star', icon: '⭐', price: 100 }
];

export const SHOP_ARROWS = [
  { id: 'classic', label: 'Standard', icon: '➡️', price: 0 },
  { id: 'dashed', label: 'Pixel Dash', icon: '➖', price: 50 },
  { id: 'electric', label: 'Lightning', icon: '🌩️', price: 100 },
  { id: 'rainbow', label: 'Rainbow', icon: '🌈', price: 150 },
  { id: 'dna', label: 'DNA Helix', icon: '🧬', price: 200 },
  { id: 'footprints', label: 'Paws', icon: '🐾', price: 200 }
];

export const COIN_PACKS = [
  { id: 'pack_small', label: 'Handful of Coins', amount: 100, priceStr: 'Free' },
  { id: 'pack_med', label: 'Bag of Coins', amount: 500, priceStr: 'Free' },
  { id: 'pack_large', label: 'Chest of Coins', amount: 1000, priceStr: 'Free' }
];

export function sanitizeSocialUrl(platform, raw) {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  const cleanHandle = val.replace(/^@+/, '');
  if (val.includes('.')) return `https://${val}`;
  switch (platform) {
    case 'instagram': return `https://instagram.com/${cleanHandle}`;
    case 'twitter': return `https://x.com/${cleanHandle}`;
    case 'youtube': return `https://youtube.com/@${cleanHandle}`;
    case 'facebook': return `https://facebook.com/${cleanHandle}`;
    default: return `https://${cleanHandle}`;
  }
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export async function uploadDeedPhoto(supabaseClient, file, userId) {
  if (!file) return '';
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5 MB.');
  }
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const filePath = `${userId || 'anon'}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error: uploadError } = await supabaseClient.storage
    .from('deeds')
    .upload(filePath, file, { upsert: true });
  if (uploadError) throw uploadError;
  const { data } = supabaseClient.storage.from('deeds').getPublicUrl(filePath);
  return data?.publicUrl || '';
}
