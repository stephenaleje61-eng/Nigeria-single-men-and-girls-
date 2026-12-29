export const BRAND = {
  name: 'NAIJA GUYS CONNECT',
  shortName: 'NGC',
  tagline: 'Connect. Chat. Make Friends. Build Relationships.',
  description: "Nigeria's modern social networking and community platform for adults 18+.",
  adminEmail: 'biologyboyboy@gmail.com',
  supportEmail: 'support@naijaguysconnect.ng',
  colors: {
    emerald: '#087443',
    darkGreen: '#092B23',
    gold: '#D4AF37',
    lightGrey: '#F4F7F5',
    text: '#172B24',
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

export const INTEREST_OPTIONS = [
  'Football', 'Afrobeats', 'Tech & Startups', 'Fitness & Gym', 'Fashion', 'Business',
  'Photography', 'Gaming', 'Travel', 'Movies & Cinema', 'Cooking', 'Cars',
  'Investing', 'Books', 'Podcasts', 'Events & Nightlife', 'Mentorship', 'Relationships',
] as const;

export const MEMBERSHIP_PLANS = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For getting started across Nigeria',
    priceNgn: 0,
    cadence: 'forever',
    features: [
      'Complete personal profile & privacy controls',
      'Social news feed, likes, comments & saves',
      'Real-time 1:1 private messaging',
      'Join and create public & private communities',
      'People & community discovery',
    ],
  },
  {
    id: 'premium_monthly',
    name: 'Premium',
    audience: 'For active networkers & creators',
    priceNgn: 2000,
    cadence: 'per month',
    features: [
      'Everything in Free',
      'Priority visibility in discovery & suggestions',
      'Profile accent customization',
      'Advanced state, age & interest filters',
      '2 monthly profile boost credits',
    ],
  },
  {
    id: 'vip_monthly',
    name: 'VIP',
    audience: 'For founders, hosts & top connectors',
    priceNgn: 5000,
    cadence: 'per month',
    features: [
      'Everything in Premium',
      'Official VIP profile badge',
      '5 monthly profile boost credits',
      'Advanced profile visit analytics',
      'Priority support & early feature access',
    ],
  },
] as const;

export const BOOST_PACKAGES = [
  { id: 'boost_24h', label: '24-Hour Boost', hours: 24, priceNgn: 500, detail: 'Priority spot in Discover for 1 day.' },
  { id: 'boost_72h', label: '72-Hour Boost', hours: 72, priceNgn: 1200, detail: 'Priority spot in Discover for 3 days.' },
  { id: 'boost_7d', label: '7-Day Boost', hours: 168, priceNgn: 2500, detail: 'Featured rotation in Discover for 1 week.' },
] as const;

export const VIRTUAL_GIFTS = [
  { id: 'gift_coffee', label: 'Virtual Coffee', priceNgn: 300, description: 'Appreciation gift shown on their profile & notifications.' },
  { id: 'gift_crown', label: 'Gold Crown', priceNgn: 1000, description: 'Premium non-cash recognition token for standout members.' },
  { id: 'gift_trophy', label: 'Champion Trophy', priceNgn: 2500, description: 'Top celebration gift for community leaders & friends.' },
] as const;

export const AD_PACKAGES = [
  { id: 'ad_basic_7d', label: '7-Day Campaign', days: 7, priceNgn: 15000 },
  { id: 'ad_standard_14d', label: '14-Day Campaign', days: 14, priceNgn: 25000 },
  { id: 'ad_featured_30d', label: '30-Day Featured', days: 30, priceNgn: 50000 },
] as const;

export const REPORT_REASONS = [
  'Fraud or impersonation',
  'Romance scam attempt',
  'Harassment or threats',
  'Spam or phishing link',
  'Hate speech or targeted abuse',
  'Non-consensual or explicit content',
  'Underage account concern (under 18)',
  'Other safety concern',
] as const;

export function formatNgn(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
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
    return { valid: false, age, message: 'Only adults aged 18 and above may register on NAIJA GUYS CONNECT.' };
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

// Validate & compress image client-side so uploads stay fast, safe, and under Firestore limits if Storage isn't enabled yet.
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
