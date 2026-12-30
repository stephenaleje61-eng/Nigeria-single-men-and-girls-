export const BRAND = {
  name: 'NIGERIA SINGLE GIRLS AND BOYS',
  shortName: 'NSGB',
  tagline: 'Meet. Connect. Chat. Date. Trade. Grow.',
  description: "Nigeria's modern platform for 18+ singles, dating, friendships, marketplace trading, and verified agents.",
  adminEmail: 'biologyboyboy@gmail.com',
  supportEmail: 'support@nigeriasinglegirlsandboys.ng',
  colors: {
    purple: '#581C87',
    deepPurple: '#2E1049',
    gold: '#D4AF37',
    softPink: '#F9A8D4',
    charcoal: '#18181B',
  },
} as const;

export const HERO_IMAGE = '/src/assets/images/hero_ngc_lagos_1798580477060.jpg';
export const COMMUNITY_IMAGES: Record<string, string> = {
  Football: '/src/assets/images/community_football_1798580475090.jpg',
  Technology: '/src/assets/images/community_tech_1798580476043.jpg',
  Music: '/src/assets/images/community_music_1798580477089.jpg',
  'Nigerian lifestyle': '/src/assets/images/community_lifestyle_1798580477517.jpg',
};

export const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe',
  'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos',
  'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto',
  'Taraba', 'Yobe', 'Zamfara', 'Diaspora',
] as const;

export const COMMUNITY_CATEGORIES = [
  'Football',
  'Music',
  'Entertainment',
  'Relationships',
  'Business',
  'Technology',
  'Education',
  'Fitness',
  'Fashion',
  'Gaming',
  'Travel',
  'Nigerian lifestyle',
] as const;

export const MARKET_CATEGORIES = [
  'Clothes and fashion',
  'Shoes and bags',
  'Phones and electronics',
  'Cars',
  'Food',
  'Beauty products',
  'Real estate',
  'Accommodation',
  'Jobs and services',
  'Business opportunities',
] as const;

export const AGENT_CATEGORIES = [
  'Real estate agents',
  'House and apartment agents',
  'Accommodation agents',
  'Job recruitment agents',
  'Travel agents',
  'Car dealers',
  'Business agents',
  'Event planners',
  'Digital marketers',
  'Freelancers',
] as const;

export const RELATIONSHIP_INTENTS = [
  'Serious relationship',
  'Marriage-minded',
  'Dating',
  'Friendship',
] as const;

export const INTEREST_OPTIONS = [
  'Football', 'Afrobeats', 'Tech & Startups', 'Fitness & Gym', 'Fashion', 'Business',
  'Photography', 'Gaming', 'Travel', 'Movies & Cinema', 'Cooking', 'Cars',
  'Investing', 'Books', 'Podcasts', 'Events & Nightlife', 'Mentorship', 'Relationships',
] as const;

export const MEMBERSHIP_PLANS = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For meeting singles & browsing the market',
    priceNgn: 0,
    cadence: 'forever',
    features: [
      'Complete 18+ profile & privacy controls',
      'Discover Singles, social feed & groups',
      'Real-time 1:1 private messaging',
      'Browse & post items in Nigeria Single Market',
      'Connect with verified agents in Agent Space',
    ],
  },
  {
    id: 'premium_monthly',
    name: 'Premium',
    audience: 'For active singles & growing sellers',
    priceNgn: 2000,
    cadence: 'per month',
    features: [
      'Everything in Free',
      'Priority visibility in Discover Singles',
      'Advanced age, city & relationship filters',
      'Featured profile promotion credits',
      'Highlighted marketplace seller badge',
    ],
  },
  {
    id: 'vip_monthly',
    name: 'VIP',
    audience: 'For marriage-minded VIPs, brands & top agents',
    priceNgn: 5000,
    cadence: 'per month',
    features: [
      'Everything in Premium',
      'Official Gold VIP profile badge',
      'Additional featured profile & listing credits',
      'Advanced profile visit analytics',
      'Priority support & verified review queue',
    ],
  },
] as const;

export const BOOST_PACKAGES = [
  { id: 'profile_featured_7d', label: 'Featured Singles Profile (7 Days)', hours: 168, priceNgn: 1500, detail: 'Pin your profile at the top of Discover Singles.' },
  { id: 'market_featured_7d', label: 'Featured Product Listing (7 Days)', hours: 168, priceNgn: 2500, detail: 'Highlight your product in Nigeria Single Market.' },
  { id: 'market_featured_30d', label: 'Featured Product Listing (30 Days)', hours: 720, priceNgn: 7500, detail: '30-day sponsored placement across the market.' },
  { id: 'agent_premium_monthly', label: 'Premium Agent Subscription', hours: 720, priceNgn: 5000, detail: 'Priority placement & enquiry tools in Agent Space.' },
  { id: 'agent_featured_14d', label: 'Featured Agent Ad (14 Days)', hours: 336, priceNgn: 10000, detail: 'Promoted banner card in Nigeria Agent Space.' },
] as const;

export const VIRTUAL_GIFTS = [
  { id: 'gift_coffee', label: 'Virtual Coffee', priceNgn: 300, description: 'Appreciation gift shown on their profile & notifications.' },
  { id: 'gift_crown', label: 'Gold Crown', priceNgn: 1000, description: 'Premium non-cash recognition token for standout members.' },
  { id: 'gift_trophy', label: 'Champion Trophy', priceNgn: 2500, description: 'Top celebration gift for community leaders & matches.' },
] as const;

export const AD_PACKAGES = [
  { id: 'ad_basic_7d', label: '7-Day Campaign', days: 7, priceNgn: 15000 },
  { id: 'ad_standard_14d', label: '14-Day Campaign', days: 14, priceNgn: 25000 },
  { id: 'ad_featured_30d', label: '30-Day Featured', days: 30, priceNgn: 50000 },
] as const;

export const REPORT_REASONS = [
  'Fraud or impersonation',
  'Romance scam attempt',
  'Fake product or payment scam',
  'Harassment or threats',
  'Spam or phishing link',
  'Hate speech or targeted abuse',
  'Non-consensual or explicit content',
  'Underage account concern (under 18)',
  'Other safety concern',
] as const;

export function formatNgn(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString('en-NG')}`;
}

export function safeWhatsAppUrl(phone?: string | null, prefill?: string): string | undefined {
  if (!phone) return undefined;
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = '234' + digits.slice(1);
  }
  if (digits.length < 10 || digits.length > 15) return undefined;
  const text = prefill ? `?text=${encodeURIComponent(prefill.slice(0, 200))}` : '';
  return `https://wa.me/${digits}${text}`;
}

export function isValidAdultDob(dobStr: string): { valid: boolean; age: number; message?: string } {
  if (!dobStr) return { valid: false, age: 0, message: 'Please enter your date of birth.' };
  const dob = new Date(dobStr + 'T00:00:00');
  if (Number.isNaN(dob.getTime())) return { valid: false, age: 0, message: 'Please enter a valid date.' };
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  if (age < 18) {
    return { valid: false, age, message: 'Only adults aged 18 and above may register on NIGERIA SINGLE GIRLS AND BOYS.' };
  }
  if (age > 110) {
    return { valid: false, age, message: 'Please verify your date of birth.' };
  }
  return { valid: true, age };
}

export function calculateAge(dobStr?: string): number | null {
  if (!dobStr) return null;
  const res = isValidAdultDob(dobStr);
  return res.valid ? res.age : null;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
}

export function safeUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,') ||
    trimmed.startsWith('data:audio/webm;base64,') ||
    trimmed.startsWith('data:audio/mp4;base64,')
  ) {
    return trimmed;
  }
  return undefined;
}

export function pairId(a: string, b: string): string {
  return [a, b].sort().join('__');
}

export function formatRelativeTime(ts: unknown): string {
  if (!ts) return 'Just now';
  let date: Date;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'number' || typeof ts === 'string') {
    date = new Date(ts);
  } else {
    return 'Just now';
  }
  if (Number.isNaN(date.getTime())) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' });
}

export async function processImageFile(
  file: File,
  maxWidth = 900,
  quality = 0.78
): Promise<{ dataUrl: string; blob: Blob; contentType: string }> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only JPEG, PNG, and WebP images are allowed.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas processing unavailable.'));
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Failed to encode compressed image.'));
            resolve({ dataUrl, blob, contentType: 'image/jpeg' });
          },
          'image/jpeg',
          quality
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
