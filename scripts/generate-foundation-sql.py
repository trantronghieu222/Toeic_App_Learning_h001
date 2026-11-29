"""Render the reviewed foundation corpus to a transactional SQL import."""
import argparse
import json
import re
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "content/foundation"
NAMESPACE = uuid.UUID("bc396645-b570-49ea-8427-80cc2852e322")
CMU_REVISION = "74790861f652b15e4ac49015a90074ad62a27690"
POS = {"n": "noun", "v": "verb", "adj": "adjective", "adv": "adverb"}
IPA = dict(part.split(":") for part in (
    "AA:ɑ AE:æ AH:ʌ AO:ɔ AW:aʊ AY:aɪ B:b CH:tʃ D:d DH:ð EH:ɛ ER:ɝ EY:eɪ "
    "F:f G:ɡ HH:h IH:ɪ IY:i JH:dʒ K:k L:l M:m N:n NG:ŋ OW:oʊ OY:ɔɪ "
    "P:p R:ɹ S:s SH:ʃ T:t TH:θ UH:ʊ UW:u V:v W:w Y:j Z:z ZH:ʒ"
).split())


def key(value):
    return str(uuid.uuid5(NAMESPACE, value))


def groups(filename):
    raw = (ROOT / filename).read_text().strip()
    return [group.strip().splitlines() for group in re.split(r"(?m)^@", raw) if group.strip()]


def pronunciation(phones):
    # Broad American IPA approximation. CMUdict provides phones and stress.
    syllable = []
    result = []
    for phone in phones:
        stress = phone[-1] if phone[-1].isdigit() else None
        base = phone[:-1] if stress is not None else phone
        sound = {"AH": "ə", "ER": "ɚ"}.get(base, IPA[base]) if stress == "0" else IPA[base]
        if stress is not None:
            if stress in ("1", "2") and sum(p[-1].isdigit() for p in phones) > 1:
                result.append("ˈ" if stress == "1" else "ˌ")
            result.extend(syllable)
            result.append(sound)
            syllable = []
        else:
            syllable.append(sound)
    return "/" + "".join(result + syllable) + "/"


def vocabulary():
    cmu = json.loads((ROOT / "cmu-pronunciations.json").read_text())
    examples = {}
    for line in (ROOT / "examples.txt").read_text().splitlines():
        lemma, english, vietnamese = line.split("|")
        examples[lemma] = (english, vietnamese)
    words = []
    for header, *lines in groups("vocabulary.txt"):
        topic, level, part = header.split("|")
        for line in lines:
            lemma, pos, meaning = line.split("|")
            words.append(dict(slug=lemma, lemma=lemma, pos=POS[pos], meaning=meaning,
                              ipa=pronunciation(cmu[lemma]), topic=topic, level=level, part=int(part)))
    for word in words:
        if word["lemma"] in examples:
            word["example"] = examples.pop(word["lemma"])
    assert not examples, f"Unknown example terms: {list(examples)}"
    assert len({w["lemma"] for w in words}) == len(words) == 285
    return words


def courses(words):
    by_lemma = {w["lemma"] for w in words}
    result = []
    for header, *lines in groups("courses.txt"):
        slug, title, level, score, topic, summary = header.split("|")
        lessons = []
        for i, line in enumerate(lines, 1):
            name, body, refs = line.split("|")
            terms = refs.split(",")
            assert set(terms) <= by_lemma, (slug, name, terms)
            lessons.append(dict(id=key(f"lesson:{slug}:{i}"), module=(i-1)//4+1,
                                position=(i-1)%4+1, title=name, body=body, terms=terms))
        assert len(lessons) == 8
        result.append(dict(slug=slug, title=title, level=level, score=int(score),
                           topic=topic, summary=summary, lessons=lessons))
    return result


def exam_items(assets):
    items = []
    counters = {}
    tracks = {}
    def add(part, topic, line, stimulus=None, transcript=None, track=None):
        fields = line.split("|")
        stem, *options, explanation = fields
        assert len(options) == (3 if part == 2 else 4), line
        assert len({value.casefold() for value in options}) == len(options), line
        n = counters[part] = counters.get(part, 0) + 1
        offset = (n + part) % len(options)
        options = options[-offset:] + options[:-offset] if offset else options
        if part == 2:
            transcript = "\n".join([stem, *(f"{letter}. {option}" for letter, option in zip("ABC", options))])
        items.append(dict(slug=f"p{part}-{n:03}", part=part, topic=topic, stem=stem,
                          explanation=explanation, options=options, correct=offset+1,
                          stimulus=stimulus, transcript=transcript, audio=assets.get(track)))
    for line in (ROOT / "part5.txt").read_text().splitlines():
        add(5, "office", line)
    for header, passage, *lines in groups("reading.txt"):
        part, title, topic = header.split("|")
        for line in lines:
            add(int(part), topic, line, title + "\n\n" + passage)
    for header, *lines in groups("listening.txt"):
        part, topic = header.split("|")
        n = int(part)
        if n == 2:
            for line in lines:
                track = f"2-{counters.get(2, 0)+1:02}"
                tracks[track] = True
                add(n, topic, line, track=track)
        else:
            track = f"{part}-{sum(k.startswith(part+'-') for k in tracks)+1:02}"
            tracks[track] = True
            transcript, *questions = lines
            for line in questions:
                add(n, topic, line, transcript=transcript, track=track)
    assert counters == {5:30, 6:16, 7:54, 2:8, 3:6, 4:6}, counters
    if assets:
        assert set(assets) == set(tracks), "Audio manifest must include all tracks"
        assert len(set(assets.values())) == len(assets)
    else:
        items = [item for item in items if item["part"] >= 5]
    return items


SQL = """
do $foundation$
declare
  payload jsonb := __PAYLOAD__::jsonb;
  actor uuid := __ACTOR__::uuid;
  contributor uuid := 'bc396645-b570-49ea-8427-80cc2852e322';
  original_source uuid := __ORIGINAL_SOURCE__;
  original_license uuid := __ORIGINAL_LICENSE__;
  word_source uuid := __WORD_SOURCE__;
  word_license uuid := __WORD_LICENSE__;
  item jsonb; lesson jsonb; term text; option text;
  root_id uuid; version uuid; lesson_id uuid; module_id uuid; word_id uuid;
  test_id uuid; part_no integer; answer_index integer; ix integer;
  reading_seconds integer; listening_seconds integer; selected_slug text;
  selections text[];
  prefix constant text := 'foundation-01-';
begin
  if not exists (select from toeic.role_assignments r join toeic.profiles p on p.id=r.profile_id
    where r.profile_id=actor and r.role='admin' and p.suspended_at is null)
    or actor=contributor then raise exception 'Import needs an active admin reviewer'; end if;
  perform pg_advisory_xact_lock(hashtextextended('toeic-foundation-01', 0));
  if exists(select from toeic.content where slug=prefix||'reading-complete' and kind='test') then
    raise exception 'Foundation 01 is already installed; published snapshots must be revised, not overwritten';
  end if;
  insert into auth.users(id,raw_user_meta_data)
    values(contributor,jsonb_build_object('display_name','TOEIC Flow · Kho học liệu')) on conflict (id) do nothing;
  insert into toeic.content_sources(id,publisher,author,source_label,original_url)
    values(original_source,'TOEIC Flow','TOEIC Flow','Học liệu tự biên soạn',null),
      (word_source,'CMU Pronouncing Dictionary / TOEIC Flow','Carnegie Mellon University',
       'CMUdict · bản __CMU_REVISION__','https://github.com/cmusphinx/cmudict');
  insert into toeic.content_licenses(id,source_id,rights_code,attribution,usage_mode)
    values(original_license,original_source,'TOEIC Flow original practice','TOEIC Flow · nội dung tự biên soạn, không phải đề ETS','full'),
      (word_license,word_source,'CMUdict BSD-style / TOEIC Flow original',
       'Pronunciation data: Carnegie Mellon University and CMUdict contributors. Broad IPA adaptation and Vietnamese meanings: TOEIC Flow. Copyright notice: https://github.com/cmusphinx/cmudict/blob/__CMU_REVISION__/LICENSE','full');

  for item in select value from jsonb_array_elements(payload->'words') loop
    insert into toeic.content(kind,slug) values('word',prefix||(item->>'slug')) returning id into root_id;
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
      values(root_id,'word',1,item->>'lemma',contributor) returning id into version;
    insert into toeic.vocabulary_entries(version_id,lemma,meaning_vi,part_of_speech,ipa,topic,level,toeic_part,license_id)
      values(version,item->>'lemma',item->>'meaning',item->>'pos',item->>'ipa',item->>'topic',
        item->>'level',(item->>'part')::integer,word_license);
    if item ? 'example' then
      insert into toeic.vocabulary_examples(version_id,position,sentence_en,translation_vi)
        values(version,1,item->'example'->>0,item->'example'->>1);
    end if;
  end loop;
  update toeic.content_versions v set status='in_review' from toeic.content c
    where v.content_id=c.id and c.kind='word' and c.slug like prefix||'%' and v.author_id=contributor;
  update toeic.content_versions v set status='published',reviewer_id=actor,published_at=now()
    from toeic.content c where v.content_id=c.id and c.kind='word' and c.slug like prefix||'%' and v.author_id=contributor;

  for item in select value from jsonb_array_elements(payload->'courses') loop
    insert into toeic.content(kind,slug) values('course',prefix||(item->>'slug')) returning id into root_id;
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
      values(root_id,'course',1,item->>'title',contributor) returning id into version;
    insert into toeic.course_versions(version_id,summary,level,goal_score,duration_minutes)
      values(version,item->>'summary',item->>'level',(item->>'score')::integer,64);
    for ix in 1..2 loop
      insert into toeic.course_modules(version_id,position,title)
        values(version,ix,case ix when 1 then 'Từ khóa và tình huống' else 'Luyện áp dụng' end)
        returning id into module_id;
      for lesson in select value from jsonb_array_elements(item->'lessons')
        where (value->>'module')::integer=ix loop
        lesson_id := (lesson->>'id')::uuid;
        insert into toeic.lessons(id,version_id,module_id,position,title,body)
          values(lesson_id,version,module_id,(lesson->>'position')::integer,lesson->>'title',lesson->>'body');
        insert into toeic.lesson_activities(version_id,lesson_id,position,activity_kind,body,required)
          values(version,lesson_id,1,'text',lesson->>'body',true);
        answer_index := 1;
        for term in select value from jsonb_array_elements_text(lesson->'terms') loop
          select v.id into strict word_id from toeic.content_versions v join toeic.content c on c.id=v.content_id
            where c.kind='word' and c.slug=prefix||term;
          insert into toeic.lesson_words values(version,lesson_id,word_id);
          answer_index := answer_index+1;
          insert into toeic.lesson_activities(version_id,lesson_id,position,activity_kind,target_version_id,required)
            values(version,lesson_id,answer_index,'content',word_id,false);
        end loop;
      end loop;
    end loop;
    update toeic.content_versions set status='in_review' where id=version;
    update toeic.content_versions set status='published',reviewer_id=actor,published_at=now() where id=version;
  end loop;

  for item in select value from jsonb_array_elements(payload->'items') loop
    part_no := (item->>'part')::integer;
    insert into toeic.content(kind,slug) values('question',prefix||(item->>'slug')) returning id into root_id;
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
      values(root_id,'question',1,'Luyện Part '||part_no||' · '||(item->>'slug'),contributor) returning id into version;
    insert into toeic.question_versions(version_id,part,difficulty,topic,stem,explanation,license_id,
      skill,question_type,stimulus,transcript)
      values(version,part_no,case when part_no in (2,5) then 2 else 3 end,item->>'topic',
        case when part_no=2 then 'Listen and choose the best response.' else item->>'stem' end,
        item->>'explanation',original_license,case when part_no<=4 then 'Listening' else 'Reading' end,
        (array['Part 1','Hỏi đáp','Hội thoại','Bài nói','Hoàn thành câu','Hoàn thành đoạn','Đọc hiểu'])[part_no],
        item->>'stimulus',item->>'transcript');
    answer_index := 0;
    for option in select value from jsonb_array_elements_text(item->'options') loop
      answer_index := answer_index+1;
      insert into toeic.choices(version_id,position,body,is_correct)
        values(version,answer_index,option,answer_index=(item->>'correct')::integer);
    end loop;
    if item->>'audio' is not null then
      insert into toeic.version_media(version_id,asset_id,usage)
        values(version,(item->>'audio')::uuid,'audio');
    end if;
    if cardinality(toeic.practice_issues(version))<>0 then
      raise exception 'Question % failed: %', item->>'slug', toeic.practice_issues(version);
    end if;
    update toeic.content_versions set status='in_review' where id=version;
    update toeic.content_versions set status='published',reviewer_id=actor,published_at=now() where id=version;
  end loop;

  for item in select value from jsonb_array_elements(payload->'tests') loop
    reading_seconds := (item->>'readingSeconds')::integer;
    listening_seconds := (item->>'listeningSeconds')::integer;
    selections := array(select jsonb_array_elements_text(item->'items'));
    insert into toeic.content(kind,slug) values('test',prefix||(item->>'slug')) returning id into root_id;
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
      values(root_id,'test',1,item->>'title',contributor) returning id into test_id;
    insert into toeic.test_forms(version_id,mode,duration_seconds,show_explanations)
      values(test_id,'mini',reading_seconds+listening_seconds,true);
    if listening_seconds>0 then
      insert into toeic.test_sections(version_id,section,duration_seconds,allow_replay,allow_pause,allow_seek)
        values(test_id,'listening',listening_seconds,true,true,true);
    end if;
    if reading_seconds>0 then
      insert into toeic.test_sections(version_id,section,duration_seconds)
        values(test_id,'reading',reading_seconds);
    end if;
    ix:=0;
    foreach selected_slug in array selections loop
      ix:=ix+1;
      select v.id,q.part into strict version,part_no from toeic.content_versions v
        join toeic.content c on c.id=v.content_id join toeic.question_versions q on q.version_id=v.id
        where c.kind='question' and c.slug=prefix||selected_slug and toeic.practice_available(v.id);
      insert into toeic.test_items(version_id,position,section,question_version_id)
        values(test_id,ix,case when part_no<=4 then 'listening' else 'reading' end,version);
    end loop;
    update toeic.content_versions set status='in_review' where id=test_id;
    update toeic.content_versions set status='published',reviewer_id=actor,published_at=now() where id=test_id;
  end loop;

  insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes)
    values(actor,'content.import','content',test_id,jsonb_build_object('release','foundation-01',
      'words',jsonb_array_length(payload->'words'),'courses',jsonb_array_length(payload->'courses'),
      'questions',jsonb_array_length(payload->'items'),'tests',jsonb_array_length(payload->'tests')));
end
$foundation$;
"""


def tests(items):
    def slugs(part):
        return [q["slug"] for q in items if q["part"] == part]

    def test(slug, title, selection, reading=0, listening=0):
        assert selection and len(set(selection)) == len(selection)
        return dict(slug=slug, title=title, items=selection, readingSeconds=reading,
                    listeningSeconds=listening)

    result = [
        test("reading-complete", "TOEIC Reading 01 · 100 câu · Tự biên soạn",
             slugs(5) + slugs(6) + slugs(7), reading=4500),
        test("reading-part5", "Mini test Part 5 · Câu chưa hoàn chỉnh", slugs(5)[:15], reading=720),
        test("reading-part6", "Mini test Part 6 · Hoàn thành đoạn", slugs(6)[:8], reading=600),
        test("reading-part7", "Mini test Part 7 · Đọc hiểu công sở", slugs(7)[:12], reading=900),
    ]
    if slugs(2):
        result += [
            test("listening-p234", "Mini Listening · Parts 2–4 · Giọng tổng hợp",
                 slugs(2) + slugs(3) + slugs(4), listening=900),
            test("mixed", "Mini Listening & Reading · 32 câu",
                 slugs(2)[:5]+slugs(3)[:3]+slugs(4)[:3]+slugs(5)[15:24]+slugs(6)[8:12]+slugs(7)[24:32],
                 reading=1200, listening=540),
        ]
    return result


def literal(value):
    return "'" + value.replace("'", "''") + "'"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reviewer", required=True, type=uuid.UUID)
    parser.add_argument("--audio-manifest", type=Path)
    args = parser.parse_args()
    assets = json.loads(args.audio_manifest.read_text()) if args.audio_manifest else {}
    for value in assets.values():
        uuid.UUID(value)
    words = vocabulary()
    items = exam_items(assets)
    replacements = {
        "__PAYLOAD__": literal(json.dumps(dict(words=words, courses=courses(words), items=items,
                                                 tests=tests(items)), ensure_ascii=False, separators=(",", ":"))),
        "__ACTOR__": literal(str(args.reviewer)),
        "__CMU_REVISION__": CMU_REVISION,
        "__ORIGINAL_SOURCE__": literal(key("original-source")),
        "__ORIGINAL_LICENSE__": literal(key("original-license")),
        "__WORD_SOURCE__": literal(key("word-source")),
        "__WORD_LICENSE__": literal(key("word-license")),
    }
    pattern = re.compile("|".join(map(re.escape, replacements)))
    print(pattern.sub(lambda match: replacements[match.group()], SQL))


if __name__ == "__main__":
    main()
