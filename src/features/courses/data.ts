import 'server-only';
import type { serverClient } from '@/features/auth/server';
import type { Course, Draft, Editorial, Lesson, Outline } from './types';

type Client = Awaited<ReturnType<typeof serverClient>>;

export async function courseCatalog(
  client: Client,
  filters: {
    level_filter?: string;
    goal_filter?: number;
    mine?: boolean;
    page_offset?: number;
  },
) {
  const { data, error } = await client.rpc('course_catalog', filters);
  return { data: (data as Course[] | null) ?? [], error };
}

export async function courseOutline(
  client: Client,
  id: string,
  preview = false,
) {
  const { data, error } = await client.rpc('course_outline', {
    target: id,
    preview,
  });
  return { data: data as Outline | null, error };
}

export async function courseLesson(
  client: Client,
  id: string,
  lesson: string,
  preview = false,
) {
  const { data, error } = await client.rpc('course_lesson', {
    target: id,
    lesson,
    preview,
  });
  return { data: data as Lesson | null, error };
}

export async function courseEditorial(client: Client, id?: string, offset = 0) {
  const { data, error } = await client.rpc('course_editorial', {
    target: id,
    page_offset: offset,
  });
  return { data: data as Editorial | null, error };
}

export async function courseDraft(client: Client, id: string) {
  const { data, error } = await client.rpc('course_draft', { target: id });
  return { data: data as Draft | null, error };
}
