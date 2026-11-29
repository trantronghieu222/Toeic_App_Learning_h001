begin;

-- Optional accessibility metadata belongs to the immutable media asset ID.
create table toeic.media_accessibility (
 asset_id uuid primary key references toeic.media_assets(id),
 language text not null check (language in ('en','vi')),
 transcript text check (length(btrim(transcript)) between 1 and 30000),
 captions_vtt text check (length(captions_vtt) <= 250000 and captions_vtt ~ E'^WEBVTT[ \t]*(\r?\n|$)'),
 check (num_nonnulls(transcript,captions_vtt)>0)
);
alter table toeic.media_accessibility enable row level security;
revoke all on toeic.media_accessibility from public,anon,authenticated;

create function public.course_media_captions(target uuid, activity uuid, preview boolean default false)
returns text language sql stable security definer set search_path='' as $$
 select metadata.captions_vtt
 from public.course_media_asset(target,activity,preview) authorized
 join toeic.media_assets a using(bucket,object_key)
 join toeic.media_accessibility metadata on a.id=metadata.asset_id
$$;
revoke all on function public.course_media_captions(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.course_media_captions(uuid,uuid,boolean) to authenticated;

create or replace function public.course_lesson(target uuid, lesson uuid, preview boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',l.id,'title',l.title,'body',l.body,'course',v.title,
    'archived',c.archived_at is not null,'percent',case when not preview then coalesce(lp.progress_percent,0) else 0 end,
    'started',not preview and lp.lesson_id is not null,
    'next',(select nl.id from toeic.lessons nl join toeic.course_modules nm on nm.id=nl.module_id
      join toeic.course_modules cm on cm.id=l.module_id
      where nl.version_id=target and (nm.position,nl.position)>(cm.position,l.position)
      order by nm.position,nl.position limit 1),
    'activities',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'kind',a.activity_kind,'body',a.body,'required',a.required,
      'target',a.target_version_id,'target_kind',ref.kind,
      'title',case when toeic.course_target_available(ref.id) then ref.title end,'mime',media.mime_type,
      'transcript',case when toeic.course_asset_available(a.asset_id) then accessibility.transcript end,
      'captionLanguage',case when accessibility.captions_vtt is not null and toeic.course_asset_available(a.asset_id)
        then accessibility.language end,'transcriptLanguage',accessibility.language,
      'completed',not preview and exists(select from toeic.activity_progress ap where ap.version_id=target and ap.activity_id=a.id and ap.profile_id=auth.uid()),
      'available',case a.activity_kind when 'media' then toeic.course_asset_available(a.asset_id)
        when 'content' then toeic.course_target_available(a.target_version_id) else true end,
      'stem',case when ref.kind='question' and toeic.course_target_available(ref.id) then q.stem end,
      'choices',case when ref.kind='question' and toeic.course_target_available(ref.id) then
        (select jsonb_agg(jsonb_build_object('id',ch.id,'body',ch.body) order by ch.position)
          from toeic.choices ch where ch.version_id=q.version_id) end) order by a.position)
      from toeic.lesson_activities a left join toeic.media_assets media on media.id=a.asset_id
      left join toeic.media_accessibility accessibility on accessibility.asset_id=a.asset_id
      left join toeic.content_versions ref on ref.id=a.target_version_id
      left join toeic.question_versions q on q.version_id=ref.id
      where a.version_id=target and a.lesson_id=l.id),'[]'::jsonb))
  from toeic.lessons l join toeic.content_versions v on v.id=l.version_id
    join toeic.content c on c.id=v.content_id
    left join toeic.lesson_progress lp on lp.profile_id=auth.uid() and lp.version_id=target and lp.lesson_id=l.id
  where l.version_id=target and l.id=lesson and toeic.course_access(target,preview,true)
$$;

create or replace function public.exam_snapshot(target uuid, touch boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare state toeic.attempt_status; instant timestamptz; result jsonb;
begin
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  state:=toeic.finalize_exam(target,false);
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  instant:=clock_timestamp();
  if state='in_progress' and touch then update toeic.exam_runtime set last_seen=instant where attempt_id=target; end if;
  select jsonb_build_object('id',a.id,'title',v.title,'mode',a.mode,'status',state,'started',a.started_at,
    'deadline',a.deadline_at,'managed',exists(select from toeic.exam_runtime where attempt_id=a.id),'serverTime',instant,'resumeGrace',f.resume_grace_seconds,
    'sections',coalesce((select jsonb_agg(jsonb_build_object('name',s.section,'opens',a.started_at+
      make_interval(secs=>case when s.section='reading' then coalesce(l.duration_seconds,0) else 0 end),
      'closes',a.started_at+make_interval(secs=>s.duration_seconds+
        case when s.section='reading' then coalesce(l.duration_seconds,0) else 0 end),
      'active',toeic.exam_section_open(target,s.section,instant)) order by s.section)
      from toeic.test_sections s left join toeic.test_sections l on l.version_id=s.version_id and l.section='listening'
      where s.version_id=f.version_id),'[]'::jsonb),
    'items',coalesce((select jsonb_agg(jsonb_build_object('position',i.position,'section',i.section,'part',q.part,
      'choice',r.choice_id,'revision',coalesce(r.revision,0),
      'stem',case when flags.show_item then q.stem end,
      'stimulus',case when flags.show_item and q.part>=5 then coalesce(q.stimulus,(
        select p.body from toeic.passage_versions p join toeic.content_licenses pl on pl.id=p.license_id
          where p.version_id=q.passage_version_id and pl.usage_mode='full' and toeic.visible_version(p.version_id))) end,
      'options',case when flags.show_item then (select jsonb_agg(jsonb_build_object('id',ch.id,'position',ch.position,
        'body',case when q.part>2 or flags.feedback then ch.body end) order by ch.position)
        from toeic.choices ch where ch.version_id=q.version_id) end,
      'audio',case when media.asset_id is not null then jsonb_build_object('id',media.asset_id,'replay',media.allow_replay,
        'seek',media.allow_seek,'pause',media.allow_pause,'claimed',media.claimed) end,
      'imageAlt',case when flags.show_item and exists(select from toeic.practice_assets(q.version_id,'image')) then q.image_alt end,
      'feedback',case when flags.feedback then jsonb_build_object('explanation',q.explanation,'transcript',q.transcript,
        'correctChoice',(select id from toeic.choices where version_id=q.version_id and is_correct)) end)
      order by i.position)
    from toeic.test_items i join toeic.question_versions q on q.version_id=i.question_version_id
    left join toeic.responses r on r.attempt_id=target and r.position=i.position
    left join lateral public.exam_audio(target,i.position) media on i.section='listening' and state='in_progress'
    cross join lateral(select toeic.available_exam_question(q.version_id) and ((state='in_progress'
        and toeic.exam_section_open(target,i.section,instant)) or (state in ('submitted','timed_out') and f.show_explanations)) show_item,
      state in ('submitted','timed_out') and f.show_explanations and toeic.available_exam_question(q.version_id) feedback) flags
    where i.version_id=a.test_version_id),'[]'::jsonb),
    'result',(select jsonb_build_object('correct',res.correct_count,'incorrect',res.incorrect_count,'omitted',res.omitted_count,
      'listening',res.estimated_listening,'reading',res.estimated_reading,'scale',scale.title,'scaleRevision',scale.revision,
      'breakdown',(select jsonb_agg(to_jsonb(b) order by b.section,b.part) from (
        select i.section,q.part,count(*) filter(where c.is_correct) correct,
          count(*) filter(where r.choice_id is not null and not c.is_correct) incorrect,
          count(*) filter(where r.choice_id is null) omitted from toeic.test_items i
          join toeic.question_versions q on q.version_id=i.question_version_id
          left join toeic.responses r on r.attempt_id=target and r.position=i.position
          left join toeic.choices c on c.id=r.choice_id and c.version_id=i.question_version_id
          where i.version_id=a.test_version_id group by grouping sets((i.section),(i.section,q.part))
      ) b))
      from toeic.attempt_results res left join toeic.content_versions scale on scale.id=res.applied_score_version
      where res.attempt_id=target))
    into result
    from toeic.attempts a join toeic.test_forms f on f.version_id=a.test_version_id
      join toeic.content_versions v on v.id=a.test_version_id where a.id=target;
  return result;
end
$$;

commit;
