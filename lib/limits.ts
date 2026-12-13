const active = new Set<string>();
const hits = new Map<string, { n: number; expires: number }>();
const windowMs = 15 * 60_000;
const maxRequests = 12;
const maxVisitors = 2048;

// Best effort per warm instance. Does not replace a provider quota or a platform-wide firewall rule.
export function tryLimit(key: string, now = Date.now()) {
  for (const [id, stat] of hits) if (stat.expires <= now) hits.delete(id);
  const stat = hits.get(key);
  if (active.has(key)) return { retryAfter: 3 } as const;
  if (stat && stat.n >= maxRequests) return { retryAfter: Math.ceil((stat.expires - now) / 1000) } as const;
  if (!stat && hits.size >= maxVisitors) return { retryAfter: 60 } as const;
  hits.set(key, { n: (stat?.n ?? 0) + 1, expires: stat?.expires ?? now + windowMs });
  active.add(key);
  return { release: () => { active.delete(key); } } as const;
}
