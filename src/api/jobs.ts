import type { JobStatus } from '@/domain/jobs';
import { supabase } from './supabase';
import { many, one, run } from './call';
import type { Job, JobEvent } from './types';

export type JobInput = Pick<Job, 'customer_name' | 'customer_phone' | 'address' | 'map_url' | 'ac_brand' | 'ac_type' | 'ac_tonnage' | 'job_type' | 'scheduled_at' | 'notes' | 'technician_id' | 'photos_required_reached' | 'photos_required_complete'> & { lead_id?: string | null };

export function listJobs(f: { technicianId?: string; statuses?: JobStatus[]; from?: string; to?: string } = {}) {
  let q = supabase.from('jobs').select('*').is('deleted_at', null).order('scheduled_at', { ascending: true, nullsFirst: false });
  if (f.technicianId) q = q.eq('technician_id', f.technicianId);
  if (f.statuses?.length) q = q.in('status', f.statuses);
  if (f.from) q = q.gte('scheduled_at', f.from);
  if (f.to) q = q.lt('scheduled_at', f.to);
  return many(q.returns<Job[]>());
}
export const getJob = (id: string) => one(supabase.from('jobs').select('*').eq('id', id).single<Job>());

/** Technician's own jobs. Read from tech_jobs, where the customer's phone is blank 24 hours after the job closes. */
export function listMyJobs(f: { statuses?: JobStatus[] } = {}) {
  let q = supabase.from('tech_jobs').select('*').order('scheduled_at', { ascending: true, nullsFirst: false });
  if (f.statuses?.length) q = q.in('status', f.statuses);
  return many(q.returns<Job[]>());
}
export const getMyJob = (id: string) => one(supabase.from('tech_jobs').select('*').eq('id', id).single<Job>());
export const jobsCreatedBetween = (from: string, to: string) => // from/to: ISO times
  many(supabase.from('jobs').select('*').is('deleted_at', null).gte('created_at', from).lt('created_at', to).order('created_at').returns<Job[]>());
export const createJob = (input: JobInput) => one(supabase.from('jobs').insert(input).select('*').single<Job>());
export const updateJob = (id: string, patch: Partial<JobInput>) => one(supabase.from('jobs').update(patch).eq('id', id).select('*').single<Job>());
export const jobEvents = (jobId: string) =>
  many(supabase.from('job_events').select('*').eq('job_id', jobId).order('at').returns<JobEvent[]>());

export function setJobStatus(
  jobId: string,
  to: JobStatus,
  opts: { lat?: number | null; lng?: number | null; note?: string | null; workDone?: string[]; workNotes?: string; parts?: string } = {},
) {
  return one(
    supabase
      .rpc('set_job_status', {
        p_job: jobId, p_to: to, p_lat: opts.lat ?? null, p_lng: opts.lng ?? null, p_note: opts.note ?? null,
        p_work_done: opts.workDone ?? null, p_work_notes: opts.workNotes ?? null, p_parts: opts.parts ?? null,
      })
      .single<Job>(),
  );
}

export type EventWithJob = JobEvent & { jobs: Pick<Job, 'id' | 'job_no' | 'customer_name' | 'address' | 'work_done' | 'job_type'> | null };
/** Every job step a person did in a time window, with the job it belongs to (office view). */
export const eventsByUser = (userId: string, fromIso: string, toIso: string) =>
  many(supabase.from('job_events').select('*, jobs(id, job_no, customer_name, address, work_done, job_type)')
    .eq('by_user', userId).gte('at', fromIso).lt('at', toIso).order('at').returns<EventWithJob[]>());
