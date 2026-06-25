alter table public.chatbot_question_logs
    add column if not exists dedupe_key text,
    add column if not exists occurrence_count integer not null default 1,
    add column if not exists last_seen_at timestamptz not null default now();

update public.chatbot_question_logs
set dedupe_key = md5(
        coalesce(user_role, '') || '|' ||
        coalesce(page_scope, '') || '|' ||
        regexp_replace(lower(trim(question)), '\s+', ' ', 'g')
    ),
    last_seen_at = coalesce(last_seen_at, created_at),
    occurrence_count = greatest(coalesce(occurrence_count, 1), 1)
where dedupe_key is null;

alter table public.chatbot_question_logs
    alter column dedupe_key set not null;

create unique index if not exists chatbot_question_logs_dedupe_key_uidx
    on public.chatbot_question_logs (dedupe_key);

create index if not exists chatbot_question_logs_last_seen_at_idx
    on public.chatbot_question_logs (last_seen_at desc);

create or replace function public.upsert_chatbot_question_log(
    p_session_id text,
    p_user_role text,
    p_pathname text,
    p_page_scope text,
    p_page_label text,
    p_question text,
    p_reply text,
    p_intent text,
    p_branch text,
    p_confidence text,
    p_status text,
    p_retrieval_count integer,
    p_log_reason text,
    p_sources_json jsonb default '[]'::jsonb,
    p_next_actions_json jsonb default '[]'::jsonb,
    p_page_snapshot_text text default null,
    p_retrieval_error text default null,
    p_generation_error text default null,
    p_metadata_json jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    normalized_question text;
    computed_dedupe_key text;
    log_id uuid;
begin
    normalized_question := regexp_replace(lower(trim(coalesce(p_question, ''))), '\s+', ' ', 'g');
    computed_dedupe_key := md5(
        coalesce(p_user_role, '') || '|' ||
        coalesce(p_page_scope, '') || '|' ||
        normalized_question
    );

    insert into public.chatbot_question_logs (
        dedupe_key,
        session_id,
        user_role,
        pathname,
        page_scope,
        page_label,
        question,
        reply,
        intent,
        branch,
        confidence,
        status,
        retrieval_count,
        log_reason,
        sources_json,
        next_actions_json,
        page_snapshot_text,
        retrieval_error,
        generation_error,
        metadata_json,
        occurrence_count,
        last_seen_at
    )
    values (
        computed_dedupe_key,
        p_session_id,
        p_user_role,
        p_pathname,
        p_page_scope,
        p_page_label,
        coalesce(p_question, ''),
        p_reply,
        p_intent,
        p_branch,
        p_confidence,
        p_status,
        coalesce(p_retrieval_count, 0),
        coalesce(p_log_reason, 'unanswered_or_low_confidence'),
        coalesce(p_sources_json, '[]'::jsonb),
        coalesce(p_next_actions_json, '[]'::jsonb),
        p_page_snapshot_text,
        p_retrieval_error,
        p_generation_error,
        coalesce(p_metadata_json, '{}'::jsonb),
        1,
        now()
    )
    on conflict (dedupe_key) do update
        set session_id = excluded.session_id,
            pathname = excluded.pathname,
            page_label = excluded.page_label,
            reply = excluded.reply,
            intent = excluded.intent,
            branch = excluded.branch,
            confidence = excluded.confidence,
            status = excluded.status,
            retrieval_count = excluded.retrieval_count,
            log_reason = excluded.log_reason,
            sources_json = excluded.sources_json,
            next_actions_json = excluded.next_actions_json,
            page_snapshot_text = excluded.page_snapshot_text,
            retrieval_error = excluded.retrieval_error,
            generation_error = excluded.generation_error,
            metadata_json = excluded.metadata_json,
            occurrence_count = public.chatbot_question_logs.occurrence_count + 1,
            last_seen_at = now()
    returning id into log_id;

    return log_id;
end;
$$;

create or replace function public.cleanup_chatbot_question_logs(
    p_retention_days integer default 90
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
    deleted_count integer;
begin
    delete from public.chatbot_question_logs
    where created_at < now() - make_interval(days => greatest(coalesce(p_retention_days, 90), 1))
      and review_status in ('pending', 'ignored');

    get diagnostics deleted_count = row_count;
    return deleted_count;
end;
$$;

revoke all on function public.upsert_chatbot_question_log(
    text, text, text, text, text, text, text, text, text, text, text, integer,
    text, jsonb, jsonb, text, text, text, jsonb
) from public;
revoke all on function public.cleanup_chatbot_question_logs(integer) from public;

grant execute on function public.upsert_chatbot_question_log(
    text, text, text, text, text, text, text, text, text, text, text, integer,
    text, jsonb, jsonb, text, text, text, jsonb
) to service_role;
grant execute on function public.cleanup_chatbot_question_logs(integer) to service_role;
