import { useQuery } from '@tanstack/react-query';
import { listOffers, posterUrls } from '@/api/offers';
import type { Offer } from '@/api/types';

/** Saved offers with links to their posters. */
export function useOffers(enabled = true) {
  const offers = useQuery({ queryKey: ['offers', 'list'], queryFn: listOffers, enabled });
  const paths = (offers.data ?? []).map((o) => o.poster_path).filter((p): p is string => !!p);
  const urls = useQuery({ queryKey: ['offers', 'posters', ...paths], queryFn: () => posterUrls(paths), enabled: enabled && paths.length > 0, staleTime: 30 * 60_000, refetchInterval: 30 * 60_000 });
  const url = (o: Offer | null | undefined) => (o?.poster_path ? urls.data?.[o.poster_path] ?? null : null);
  return { offers, url };
}
