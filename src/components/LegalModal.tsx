import React from 'react';
import { X } from 'lucide-react';
import { BRAND } from '../lib/constants';

export type LegalDocType = 'privacy' | 'terms' | 'guidelines' | 'help';

interface LegalModalProps {
  docType: LegalDocType;
  onClose: () => void;
}

const CONTENT: Record<LegalDocType, { title: string; sections: Array<{ heading: string; body: string }> }> = {
  privacy: {
    title: 'Privacy Policy & Nigeria Data Protection Act 2023 Notice',
    sections: [
      {
        heading: '1. Data Minimisation & Purpose',
        body: 'NIGERIA SINGLE GIRLS AND BOYS collects only the information needed to operate your account and social features: display name, unique username, date of birth (for 18+ age verification), state/city, interests, and optional profile media. Email addresses and dates of birth are isolated in a private database record and never shown publicly.',
      },
      {
        heading: '2. Lawful Basis & Consent (NDPA 2023)',
        body: 'You explicitly consent to profile processing upon registration and may opt in or out of Dating & Matching visibility at any time. Precise GPS coordinates and home addresses are never collected or displayed.',
      },
      {
        heading: '3. Security & Payment Safety',
        body: 'Passwords are handled exclusively by Supabase Auth and never stored in public database tables. Card details are never handled or stored by NIGERIA SINGLE GIRLS AND BOYS — subscriptions verify server-side through Paystack or Flutterwave signed webhooks.',
      },
      {
        heading: '4. Your Rights',
        body: 'You can update your profile, switch your account to private, download a JSON export of your account data, or permanently delete your account from Settings at any time.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    sections: [
      {
        heading: '1. Adults Only (18+)',
        body: 'Registration and use of NIGERIA SINGLE GIRLS AND BOYS—including all messaging, community, and optional dating features—are strictly restricted to adults aged 18 and above.',
      },
      {
        heading: '2. Subscriptions, Boosts & Virtual Gifts',
        body: 'Premium (₦2,000/month) and VIP (₦5,000/month) memberships are granted only after verified server-side payment confirmation. Virtual gifts are non-cash expressions of appreciation and cannot be withdrawn or exchanged for currency.',
      },
      {
        heading: '3. Account Enforcement',
        body: 'Accounts violating safety rules may be suspended or banned with documented reasons. Suspended members may submit an appeal via Settings or by contacting support.',
      },
      {
        heading: '4. Pre-Launch Legal Review',
        body: 'These terms provide a structured operational baseline and should undergo review by qualified Nigerian legal counsel prior to broad commercial launch.',
      },
    ],
  },
  guidelines: {
    title: 'Community Guidelines & Zero-Tolerance Safety Rules',
    sections: [
      {
        heading: 'Strictly Prohibited',
        body: 'Fraud, impersonation, romance scams, phishing links, harassment, threats, non-consensual intimate content, child exploitation, hate speech, and targeted abuse are strictly prohibited and result in immediate moderation review and permanent removal.',
      },
      {
        heading: 'Respectful Connections',
        body: 'Respect message requests, blocking boundaries, and community rules. Do not repeatedly send unwanted friend requests or unsolicited explicit content.',
      },
      {
        heading: 'Escalation & Reporting',
        body: 'Use the Report button on any profile, post, message, or community. Reports go directly into the administrator moderation queue for review and action.',
      },
    ],
  },
  help: {
    title: 'Help & Contact',
    sections: [
      {
        heading: 'Support Desk',
        body: `For account recovery, billing verification, or safety escalation, email ${BRAND.supportEmail}.`,
      },
      {
        heading: 'Password Reset',
        body: 'Use the "Forgot password?" option on the Sign In modal to receive a secure Supabase Auth password reset email.',
      },
      {
        heading: 'Installing as a Mobile App',
        body: 'On Android/Chrome/Edge tap "Install NGC App" in Settings or the banner. On iPhone/iPad open in Safari, tap Share, then select "Add to Home Screen".',
      },
    ],
  },
};

export const LegalModal: React.FC<LegalModalProps> = ({ docType, onClose }) => {
  const doc = CONTENT[docType];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-display text-xl font-semibold text-[#18181B] dark:text-white leading-snug">
            {doc.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#52525B] dark:text-[#B8A9C6] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-6 space-y-5">
          {doc.sections.map((s) => (
            <section key={s.heading}>
              <h4 className="font-display text-sm font-semibold text-[#581C87] dark:text-[#D4AF37]">
                {s.heading}
              </h4>
              <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#C8B9D6] leading-relaxed">
                {s.body}
              </p>
            </section>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-7 w-full rounded-lg bg-[#2E1049] dark:bg-[#581C87] py-2.5 text-sm font-medium text-white hover:opacity-95 transition-opacity cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};
