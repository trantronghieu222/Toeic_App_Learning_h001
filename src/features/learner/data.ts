import 'server-only';
import type { Task } from '@/features/study/notifications';
import type { serverClient } from '@/features/auth/server';

type Client = Awaited<ReturnType<typeof serverClient>>;

export async function studyTasks(
  client: Client,
  profileId: string,
  limit: number,
  mode: 'pending' | 'history' = 'pending',
) {
  const plan = await client
    .from('study_plans')
    .select('id')
    .eq('profile_id', profileId)
    .is('archived_at', null)
    .maybeSingle();
  if (plan.error) return { data: null, error: plan.error };
  if (!plan.data) return { data: [], error: null };

  const query = client
    .from('study_tasks')
    .select(
      'id,title,reason,due_on,minutes,status,revision,lane,content_version_id,lesson_id,practice_part,practice_difficulty',
    )
    .eq('plan_id', plan.data.id)
    .eq('lane', 'vocabulary')
    .order('due_on', { ascending: mode === 'pending' })
    .order('id')
    .limit(limit);
  const tasks = await (mode === 'pending'
    ? query.eq('status', 'pending')
    : query.neq('status', 'pending'));
  return { data: tasks.data as Task[] | null, error: tasks.error };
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
