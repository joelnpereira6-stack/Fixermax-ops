import { supabase } from './supabase';
import { run } from './call';
import type { AppVersion } from './types';

export const latestVersion = () =>
  run(supabase.from('app_versions').select('*').order('version_code', { ascending: false }).limit(1).maybeSingle<AppVersion>());
