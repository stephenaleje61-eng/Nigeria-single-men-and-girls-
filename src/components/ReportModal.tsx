import React, { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { formatFriendlySupabaseError, supabase } from '../lib/supabase';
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
      const { error: insertErr } = await supabase.from('reports').insert({
        reporter_id: user.uid,
        target_type: targetType,
        target_id: targetId,
        reason,
        details: details.trim().slice(0, 600),
        status: 'open',
        reviewed_by: '',
      });
      if (insertErr) throw insertErr;
      setDone(true);
      onSubmitted?.();
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#E8DFEE] dark:border-[#32243F] bg-white dark:bg-[#1B1522] p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
            <h3 className="font-display text-lg font-semibold text-[#18181B] dark:text-white">
              Report {targetType}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#52525B] dark:text-[#B8A9C6] hover:text-[#18181B] dark:hover:text-white cursor-pointer"
            aria-label="Close report dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <div className="mt-5">
            <p className="text-sm text-[#18181B] dark:text-[#F4EFF8] leading-relaxed">
              Thank you for keeping NIGERIA SINGLE GIRLS AND BOYS safe. Your report regarding <strong>{targetLabel}</strong> has been queued for our moderation team.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full rounded-lg bg-[#581C87] py-2.5 text-sm font-medium text-white hover:bg-[#4C1D95] transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <p className="text-xs text-[#52525B] dark:text-[#B8A9C6]">
              Reporting: <span className="font-medium text-[#18181B] dark:text-white">{targetLabel}</span>
            </p>

            <div>
              <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1.5">
                Reason
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-3 py-2.5 text-sm text-[#18181B] dark:text-white focus:outline-none focus:border-[#581C87]"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B] dark:text-[#E8DFEE] mb-1.5">
                Additional context (optional)
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share anything that helps moderators review quickly..."
                className="w-full rounded-lg border border-[#DDD0E6] dark:border-[#3E2E4E] bg-white dark:bg-[#110D16] px-3 py-2 text-sm text-[#18181B] dark:text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#581C87]"
              />
            </div>

            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-sm font-medium text-[#52525B] dark:text-[#B8A9C6] hover:bg-[#FAF7FB] dark:hover:bg-[#2A1F36] cursor-pointer"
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
