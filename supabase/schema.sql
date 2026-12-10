-- SNAP Mock Test database setup
-- Run the complete file in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('General English','Analytical & Logical Reasoning','Quantitative, DI & DS','Ethics, Morality & Values')),
  prompt text not null,
  options jsonb not null check (jsonb_typeof(options)='array' and jsonb_array_length(options)=4),
  correct_option integer not null check (correct_option between 0 and 3),
  difficulty text not null default 'moderate' check (difficulty in ('easy','moderate','hard')),
  explanation text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  student_name text not null,
  student_email text not null,
  question_ids uuid[] not null,
  answers jsonb,
  score numeric(6,2),
  correct_count integer,
  incorrect_count integer,
  unanswered_count integer,
  section_scores jsonb,
  status text not null default 'in_progress' check(status in ('in_progress','submitted')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists attempts_email_idx on public.attempts(lower(student_email));
create index if not exists attempts_created_idx on public.attempts(created_at desc);
alter table public.questions enable row level security;
alter table public.attempts enable row level security;

-- No direct public table access. Students use the two RPC functions only.
revoke all on public.questions from anon, authenticated;
revoke all on public.attempts from anon, authenticated;
grant select, insert, update, delete on public.questions to authenticated;
grant select on public.attempts to authenticated;

-- Admin allowlist. Add your Supabase Auth user UUID after creating your admin login.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;

create or replace function public.is_snap_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.admin_users where user_id=auth.uid()) $$;

drop policy if exists "admin manage questions" on public.questions;
create policy "admin manage questions" on public.questions for all to authenticated
using (public.is_snap_admin()) with check (public.is_snap_admin());
drop policy if exists "admin read attempts" on public.attempts;
create policy "admin read attempts" on public.attempts for select to authenticated
using (public.is_snap_admin());

grant execute on function public.is_snap_admin() to authenticated;

-- Start a new test. Questions and options are returned without answer keys.
create or replace function public.start_mock_attempt(p_student_name text, p_student_email text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  v_attempt uuid;
  v_ids uuid[];
  v_questions jsonb;
  v_used uuid[];
begin
  if length(trim(coalesce(p_student_name,''))) < 2 or length(trim(coalesce(p_student_email,''))) < 5 then
    raise exception 'Please provide a valid name and email address';
  end if;

  select coalesce(array_agg(distinct qid), array[]::uuid[]) into v_used
  from public.attempts a, unnest(a.question_ids) qid
  where lower(a.student_email)=lower(trim(p_student_email));

  with quotas(section, qty) as (
    values ('General English',10),('Analytical & Logical Reasoning',20),
           ('Quantitative, DI & DS',20),('Ethics, Morality & Values',10)
  ), chosen as (
    select q.id, q.section, q.prompt, q.options
    from quotas z
    cross join lateral (
      select id, section, prompt, options
      from public.questions
      where is_active and questions.section=z.section and not (id=any(v_used))
      order by random() limit z.qty
    ) q
  )
  select array_agg(id order by random()), jsonb_agg(jsonb_build_object(
    'id',id,'section',section,'prompt',prompt,'options',options
  ) order by random()) into v_ids,v_questions from chosen;

  if coalesce(array_length(v_ids,1),0) <> 60 then
    -- If the student exhausted the unused pool, allow a fresh random set rather than blocking.
    with quotas(section, qty) as (
      values ('General English',10),('Analytical & Logical Reasoning',20),
             ('Quantitative, DI & DS',20),('Ethics, Morality & Values',10)
    ), chosen as (
      select q.id,q.section,q.prompt,q.options
      from quotas z cross join lateral (
        select id,section,prompt,options from public.questions
        where is_active and questions.section=z.section order by random() limit z.qty
      ) q
    )
    select array_agg(id order by random()),jsonb_agg(jsonb_build_object(
      'id',id,'section',section,'prompt',prompt,'options',options
    ) order by random()) into v_ids,v_questions from chosen;
  end if;
  if coalesce(array_length(v_ids,1),0) <> 60 then
    raise exception 'Question bank needs at least 10 English, 20 Reasoning, 20 Quantitative and 10 Ethics questions';
  end if;
  insert into public.attempts(student_name,student_email,question_ids)
  values(trim(p_student_name),lower(trim(p_student_email)),v_ids) returning id into v_attempt;
  return jsonb_build_object('attempt_id',v_attempt,'questions',v_questions);
end;
$$;

-- Submit and score on the server. A submitted attempt cannot be changed.
create or replace function public.submit_mock_attempt(p_attempt_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
  a public.attempts%rowtype;
  v_correct integer:=0; v_incorrect integer:=0; v_unanswered integer:=0;
  v_score numeric(6,2); v_sections jsonb;
begin
  select * into a from public.attempts where id=p_attempt_id for update;
  if not found then raise exception 'Attempt not found'; end if;
  if a.status='submitted' then
    return jsonb_build_object('score',a.score,'correct',a.correct_count,'incorrect',a.incorrect_count,
      'unanswered',a.unanswered_count,'total',60,'percentage',round((a.score/60)*100,2),'section_scores',a.section_scores);
  end if;
  if now() > a.started_at + interval '65 minutes' then
    -- Submission remains allowed; the client normally auto-submits at 60 minutes.
    null;
  end if;
  with submitted as (
    select (x->>'question_id')::uuid as qid,
           case when x->>'selected_option' is null or x->>'selected_option'='null' then null
                else (x->>'selected_option')::integer end as selected
    from jsonb_array_elements(coalesce(p_answers,'[]'::jsonb)) x
  ), scored as (
    select q.id,q.section,q.correct_option,s.selected,
      case when s.selected=q.correct_option then 1
           when s.selected is null then 0 else -0.25 end as points
    from unnest(a.question_ids) qid
    join public.questions q on q.id=qid
    left join submitted s on s.qid=q.id
  )
  select count(*) filter(where selected=correct_option),
         count(*) filter(where selected is not null and selected<>correct_option),
         count(*) filter(where selected is null)
  into v_correct,v_incorrect,v_unanswered from scored;
  if v_correct+v_incorrect+v_unanswered<>60 then raise exception 'Attempt question set is incomplete'; end if;
  with submitted as (
    select (x->>'question_id')::uuid qid,
      case when x->>'selected_option' is null or x->>'selected_option'='null' then null else (x->>'selected_option')::integer end selected
    from jsonb_array_elements(coalesce(p_answers,'[]'::jsonb)) x
  ), scored as (
    select q.section,case when s.selected=q.correct_option then 1 when s.selected is null then 0 else -0.25 end points
    from unnest(a.question_ids) qid join public.questions q on q.id=qid left join submitted s on s.qid=q.id
  )
  select jsonb_object_agg(section,score) into v_sections from (
    select section,round(sum(points),2) score from scored group by section
  ) t;
  v_score=round(v_correct-(v_incorrect*0.25),2);
  update public.attempts set answers=p_answers,score=v_score,correct_count=v_correct,
    incorrect_count=v_incorrect,unanswered_count=v_unanswered,section_scores=v_sections,
    status='submitted',submitted_at=now() where id=p_attempt_id;
  return jsonb_build_object('score',v_score,'correct',v_correct,'incorrect',v_incorrect,
    'unanswered',v_unanswered,'total',60,'percentage',round((v_score/60)*100,2),'section_scores',v_sections);
end;
$$;

revoke all on function public.start_mock_attempt(text,text) from public;
revoke all on function public.submit_mock_attempt(uuid,jsonb) from public;
grant execute on function public.start_mock_attempt(text,text) to anon,authenticated;
grant execute on function public.submit_mock_attempt(uuid,jsonb) to anon,authenticated;

-- IMPORTANT: Create your first admin user in Authentication > Users, then run:
-- insert into public.admin_users(user_id) values ('PASTE_AUTH_USER_UUID_HERE');
