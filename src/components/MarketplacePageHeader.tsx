import React from 'react';
import { Heart, MapPin } from 'lucide-react';
import { useLanguage } from '../i18n';
import { AskPhuketTeam } from './AskPhuketTeam';
import './marketplace/shell.css';

/**
 * One header anatomy for every public marketplace page.
 *
 * Storefront layout (pass `place`): H1 · destination on one line, Saved and
 * "Ask our Phuket team" on the right. The destination label is informational
 * while there is a single destination.
 *
 * Legacy layout (no `place`): eyebrow → H1 → one-line promise → actions, kept
 * for workspace pages that are not storefronts.
 */
export default function MarketplacePageHeader({
  eyebrow,
  title,
  description,
  actions,
  place,
  saved,
  ask,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Destination shown next to the title, e.g. "Phuket". Enables the storefront layout. */
  place?: string;
  /** Saved offers for this marketplace; works for guests (stored on the device). */
  saved?: { count: number; onOpen: () => void };
  /** Subject line passed to the team so they know where the guest started. */
  ask?: string | false;
}) {
  const { t } = useLanguage();
  if (place !== undefined) {
    return (
      <header className="mk-head" data-marketplace-head>
        <div className="mk-title">
          <h1>{title}</h1>
          {place && <span className="mk-place"><MapPin aria-hidden size={17} />{place}</span>}
        </div>
        <div className="mk-actions">
          {actions}
          {saved && (
            <button type="button" className="mk-saved" onClick={saved.onOpen}>
              <Heart aria-hidden size={18} />
              {t('Избранное', 'Saved')}{saved.count > 0 && ` (${saved.count})`}
            </button>
          )}
          {ask !== false && <AskPhuketTeam subject={ask || String(title)} place={place} />}
        </div>
        {description && <p className="sr-only">{description}</p>}
      </header>
    );
  }
  return (
    <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-line pb-4">
      <div className="space-y-2 max-w-3xl">
        {eyebrow && <p className="text-sm font-semibold text-teal-900">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="text-sm text-muted leading-relaxed max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </header>
  );
}
