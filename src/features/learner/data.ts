import 'server-only';
import type { serverClient } from '@/features/auth/server';

type Client = Awaited<ReturnType<typeof serverClient>>;

export async function studyTasks(
  client: Client,
  profileId: string,
  limit: number,
  from?: string,
) {
  const plan = await client
    .from('study_plans')
    .select('id')
    .eq('profile_id', profileId)
    .is('archived_at', null)
    .maybeSingle();
  if (plan.error) return { data: null, error: plan.error };
  if (!plan.data) return { data: [], error: null };

  const tasks = client
    .from('study_tasks')
    .select('id,title,reason,due_on,minutes,status')
    .eq('plan_id', plan.data.id)
    .order('due_on')
    .order('id')
    .limit(limit);
  return from ? tasks.gte('due_on', from).eq('status', 'pending') : tasks;
}

export function published(client: Client, kind: 'course' | 'story' | 'news') {
  return client
    .from('content_catalog')
    .select('id,title')
    .eq('kind', kind)
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .order('id');
}

export const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
