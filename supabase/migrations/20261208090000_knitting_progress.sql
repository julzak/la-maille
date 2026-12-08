-- Progression KnitMode rattachée au compte (rétention, 2026-12-08).
-- Avant : progression uniquement dans le localStorage du navigateur (une seule
-- clé, un seul patron), perdue au changement d'appareil et invisible côté données.
-- Une ligne par (user, patron) ; le client écrit via RLS avec la clé anon.

create table if not exists public.knitting_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  pattern_id text not null,
  progress jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, pattern_id)
);

alter table public.knitting_progress enable row level security;

create policy "Users can view own knitting progress" on public.knitting_progress
  for select using (auth.uid() = user_id);
create policy "Users can insert own knitting progress" on public.knitting_progress
  for insert with check (auth.uid() = user_id);
create policy "Users can update own knitting progress" on public.knitting_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete own knitting progress" on public.knitting_progress
  for delete using (auth.uid() = user_id);

create index if not exists knitting_progress_updated_at_idx
  on public.knitting_progress (updated_at desc);

-- updated_at maintenu par le trigger existant du projet
drop trigger if exists on_knitting_progress_updated on public.knitting_progress;
create trigger on_knitting_progress_updated
  before update on public.knitting_progress
  for each row execute function public.handle_updated_at();

-- Rollback :
-- drop table if exists public.knitting_progress;
