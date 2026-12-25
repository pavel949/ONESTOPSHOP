// Addresses of «Жизнь на острове»: /phuket/life, /phuket/life/{situation}, /phuket/life/plan.
export const planSlug = 'plan';
export function lifePath(path: string): { dest: string; id?: string } | undefined {
  const [, dest, id] = /^\/([a-z_]+)\/life(?:\/([a-z][a-z0-9-]{1,39}))?\/?$/.exec(path) ?? [];
  return dest ? { dest, ...(id ? { id } : {}) } : undefined;
}
export const lifeHref = (dest: string, lang: string, id?: string) => `/${dest}/life${id ? '/' + id : ''}?lang=${lang}`;
export const guideHref = (id: string, lang: string) => `/lifestyle/phuket?lang=${lang}&read=${id}#lifestyle-library`;
