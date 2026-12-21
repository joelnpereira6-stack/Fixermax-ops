import { useQuery } from '@tanstack/react-query';
import { getJob, getMyJob, jobEvents } from '@/api/jobs';
import { listPhotos, photoUrls } from '@/api/photos';

/** mine: technician view (reads tech_jobs, where the contact is hidden 24 hours after the job closes). */
export function useJob(id: string, opts: { mine?: boolean } = {}) {
  const job = useQuery({ queryKey: ['job', id], queryFn: () => (opts.mine ? getMyJob(id) : getJob(id)) });
  const events = useQuery({ queryKey: ['job', id, 'events'], queryFn: () => jobEvents(id) });
  const photos = useQuery({
    queryKey: ['job', id, 'photos'],
    queryFn: async () => {
      const list = await listPhotos('jobs', id);
      const urls = await photoUrls(list.map((p) => p.path));
      return list.map((p) => ({ ...p, url: urls[p.path] }));
    },
  });
  return { job, events, photos };
}
