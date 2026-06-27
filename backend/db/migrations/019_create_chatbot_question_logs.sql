create table if not exists public.chatbot_question_logs (
    id uuid primary key default gen_random_uuid(),
    session_id text,
    user_role text,
    pathname text,
    page_scope text,
    page_label text,
    question text not null,
    reply text,
    intent text,
    branch text,
    confidence text,
    status text,
    retrieval_count integer not null default 0,
    log_reason text not null default 'unanswered_or_low_confidence',
    sources_json jsonb not null default '[]'::jsonb,
    next_actions_json jsonb not null default '[]'::jsonb,
    page_snapshot_text text,
    retrieval_error text,
    generation_error text,
    metadata_json jsonb not null default '{}'::jsonb,
    reviewed_at timestamptz,
    reviewed_by uuid references public.profiles(id) on delete set null,
    review_status text not null default 'pending',
    review_notes text,
    created_at timestamptz not null default now()
);

create index if not exists chatbot_question_logs_created_at_idx
    on public.chatbot_question_logs (created_at desc);

create index if not exists chatbot_question_logs_review_status_idx
    on public.chatbot_question_logs (review_status, created_at desc);

create index if not exists chatbot_question_logs_page_scope_idx
    on public.chatbot_question_logs (page_scope, created_at desc);

create index if not exists chatbot_question_logs_confidence_idx
    on public.chatbot_question_logs (confidence, status, created_at desc);

alter table public.chatbot_question_logs enable row level security;

drop policy if exists "Operations can read chatbot question logs" on public.chatbot_question_logs;
create policy "Operations can read chatbot question logs"
on public.chatbot_question_logs
for select
to authenticated
using (public.current_user_has_document_review_access());

drop policy if exists "Operations can update chatbot question logs" on public.chatbot_question_logs;
create policy "Operations can update chatbot question logs"
on public.chatbot_question_logs
for update
to authenticated
using (public.current_user_has_document_review_access())
with check (public.current_user_has_document_review_access());
