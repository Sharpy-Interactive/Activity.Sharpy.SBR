import React from 'react';
import type { FrontierTranslate } from './frontier-types.js';

/** Hidden "Frontier" theme card: theme switch only; rendered only after the secret quest. */
export function FrontierThemeCardView({ t, secretUnlocked, frontier, renderSwitch, star, wallpaperCredit }: {
  t: FrontierTranslate;
  secretUnlocked: boolean;
  frontier: boolean;
  renderSwitch: (checked: boolean, label: string) => React.ReactNode;
  star: React.ReactNode;
  wallpaperCredit: string;
}): React.JSX.Element | null {
  if (!secretUnlocked) return null;
  return (
    <section
      data-frontier-setting
      aria-labelledby="frontier-setting-title"
      className="flex flex-col gap-4 rounded-[28px] border border-(--border-color) bg-(--bg-surface-container-low) p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <span aria-hidden="true" className="w-10 h-10 shrink-0 rounded-full inline-flex items-center justify-center bg-(--brand-primary-container) text-(--brand-on-primary-container)">
          {star}
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="frontier-setting-title" className="m-0 text-base font-medium text-(--text-primary,var(--text-primary))">
            {t('secret_quest.theme_title')}
          </h3>
          <p className="m-0 mt-1 text-sm text-(--text-secondary,var(--text-secondary))">{t('secret_quest.theme_desc')}</p>
        </div>
        {renderSwitch(frontier, t('secret_quest.theme_title'))}
      </div>
      <p className="m-0 text-xs text-(--text-secondary)">{t('secret_quest.wallpaper_frontier_fallback')} · {wallpaperCredit}</p>
    </section>
  );
}
