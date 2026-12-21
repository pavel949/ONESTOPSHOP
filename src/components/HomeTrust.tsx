import { ArrowRight, UsersRound } from 'lucide-react';
import { aboutCopy, aboutHref, aboutLanguage } from '../domain/about';
import type { Locale } from '../locales';

const link = 'inline-flex items-center gap-1 text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-current min-h-11 font-semibold';

export function HomeTrust({ locale }: { locale: Locale }) {
  const contentLanguage = aboutLanguage(locale);
  const { home, links } = aboutCopy[contentLanguage];
  return (
    <section lang={contentLanguage} data-home-trust className="flex items-center flex-wrap gap-4 sm:gap-6 border-y border-line py-6">
      <img src="/myuno.svg" width="52" height="52" alt="" className="hidden sm:block" />
      <div className="flex-1 min-w-[min(100%,18rem)]">
        <h2 className="font-display text-xl font-bold tracking-tight text-ink">{home.heading}</h2>
        <p className="text-sm mt-1 text-body leading-relaxed max-w-[70ch]">{home.text}</p>
      </div>
      <a href={aboutHref('team', locale)} className={link}>
        <UsersRound aria-hidden size={17} />
        {links.team}
        <ArrowRight aria-hidden size={16} />
      </a>
    </section>
  );
}
