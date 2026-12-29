import React, { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, formatFriendlyFirebaseError } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { REPORT_REASONS } from '../lib/constants';

interface ReportModalProps {
  targetType: 'user' | 'post' | 'message' | 'group';
  targetId: string;
  targetLabel: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  targetType,
  targetId,
  targetLabel,
  onClose,
  onSubmitted,
}) => {
  const { user } = useAuth();
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Please sign in to submit a safety report.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await addDoc(collection(db, 'reports'), {
        reporterId: user.uid,
        targetType,
        targetId,
        reason,
        details: details.trim().slice(0, 600),
        status: 'open',
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setDone(true);
      onSubmitted?.();
    } catch (err) {
      setError(formatFriendlyFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#D8E2DC] dark:border-[#1D3C32] bg-white dark:bg-[#0D231C] p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
            <h3 className="font-display text-lg font-semibold text-[#172B24] dark:text-white">
              Report {targetType}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#4A6158] dark:text-[#A3BEB3] hover:text-[#172B24] dark:hover:text-white cursor-pointer"
            aria-label="Close report dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <div className="mt-5">
            <p className="text-sm text-[#172B24] dark:text-[#EDF4F0] leading-relaxed">
              Thank you for keeping NAIJA GUYS CONNECT safe. Your report regarding <strong>{targetLabel}</strong> has been queued for our moderation team.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full rounded-lg bg-[#087443] py-2.5 text-sm font-medium text-white hover:bg-[#065C35] transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <p className="text-xs text-[#4A6158] dark:text-[#A3BEB3]">
              Reporting: <span className="font-medium text-[#172B24] dark:text-white">{targetLabel}</span>
            </p>

            <div>
              <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1.5">
                Reason
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2.5 text-sm text-[#172B24] dark:text-white focus:outline-none focus:border-[#087443]"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172B24] dark:text-[#DCE9E2] mb-1.5">
                Additional context (optional)
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share anything that helps moderators review quickly..."
                className="w-full rounded-lg border border-[#CEDAD3] dark:border-[#244A3D] bg-white dark:bg-[#092B23] px-3 py-2 text-sm text-[#172B24] dark:text-white placeholder:text-[#7A9188] focus:outline-none focus:border-[#087443]"
              />
            </div>

            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-sm font-medium text-[#4A6158] dark:text-[#A3BEB3] hover:bg-[#F4F7F5] dark:hover:bg-[#143329] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Submitting…' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
