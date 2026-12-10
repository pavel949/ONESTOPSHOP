import React from 'react';

/**
 * One header anatomy for every marketplace page:
 * eyebrow (destination · vertical) → H1 → one-line promise → actions on the right.
 * Page-level sub-navigation goes directly below, never above the title.
 */
export default function MarketplacePageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-[#14171A]/[0.08] pb-6">
      <div className="space-y-2 max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A57A22]">{eyebrow}</p>
        <h1 className="text-page text-[#14171A]">{title}</h1>
        {description && <p className="text-sm text-[#5E666E] leading-relaxed max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </header>
  );
}
