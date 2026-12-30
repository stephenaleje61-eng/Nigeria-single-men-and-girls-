import React, { useRef, useState } from 'react';
import { Check, Copy, Database, ExternalLink } from 'lucide-react';
import schemaSql from '../../supabase/schema.sql?raw';

const SUPABASE_SQL_EDITOR_URL =
  'https://supabase.com/dashboard/project/sdvgwwstkvhokvbxkknr/sql/new';

export const DatabaseSetupBox: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null);

  const handleCopySql = async () => {
    setCopyFailed(false);

    // Try modern Clipboard API first
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(schemaSql);
        setCopied(true);
        return;
      } catch {
        // Fall through to execCommand fallback (common inside mobile iframes)
      }
    }

    // Legacy fallback using a temporary textarea
    try {
      const ta = document.createElement('textarea');
      ta.value = schemaSql;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, schemaSql.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) {
        setCopied(true);
        return;
      }
    } catch {
      // Fall through to visible manual-select box
    }

    setCopyFailed(true);
    setTimeout(() => {
      if (fallbackRef.current) {
        fallbackRef.current.focus();
        fallbackRef.current.select();
        fallbackRef.current.setSelectionRange(0, schemaSql.length);
      }
    }, 50);
  };

  return (
    <section
      aria-label="Database Setup"
      className="w-full bg-[#2E1049] text-white border-b-2 border-[#D4AF37] px-4 py-4 sm:py-5"
    >
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37] text-[#18181B]">
            <Database className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold leading-tight text-white">
              Quick Database Setup
            </h2>
            <p className="text-xs text-[#E8DFEE]">
              One-time setup to activate profiles, chat, market &amp; storage.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void handleCopySql()}
            className={`w-full min-h-[56px] rounded-xl px-4 py-3.5 text-base font-bold flex items-center justify-center gap-2.5 shadow-md active:scale-[0.99] transition-colors cursor-pointer ${
              copied
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-white hover:bg-[#F3ECF8] text-[#2E1049]'
            }`}
          >
            {copied ? (
              <Check className="h-5 w-5 shrink-0" />
            ) : (
              <Copy className="h-5 w-5 shrink-0" />
            )}
            <span>1. Copy Database SQL</span>
          </button>

          <a
            href={SUPABASE_SQL_EDITOR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[56px] rounded-xl px-4 py-3.5 text-base font-bold flex items-center justify-center gap-2.5 shadow-md bg-[#D4AF37] hover:bg-[#e0be4e] text-[#18181B] active:scale-[0.99] transition-colors"
          >
            <ExternalLink className="h-5 w-5 shrink-0" />
            <span>2. Open Supabase SQL Editor</span>
          </a>
        </div>

        {copied && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-emerald-500/20 border border-emerald-400/60 px-3.5 py-2 text-center text-sm font-semibold text-emerald-100"
          >
            SQL copied. Now tap button 2.
          </div>
        )}

        <p className="text-center text-sm font-medium text-[#F4EFF8]">
          After Supabase opens, long-press, tap Paste, then tap Run.
        </p>

        {copyFailed && (
          <div className="space-y-1.5 rounded-xl bg-black/30 border border-white/20 p-3">
            <p className="text-xs text-amber-200">
              Auto-copy was blocked by your browser. Long-press inside the box below, tap Select All, then Copy:
            </p>
            <textarea
              ref={fallbackRef}
              readOnly
              value={schemaSql}
              rows={4}
              aria-label="Complete database SQL script"
              className="w-full rounded-lg bg-[#181220] text-[#F4EFF8] font-mono text-[11px] p-2 border border-white/20"
            />
          </div>
        )}
      </div>
    </section>
  );
};
