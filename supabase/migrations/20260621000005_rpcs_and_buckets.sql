-- Migration 0005 — RPCs de claim atômico + storage buckets
-- SPEC-000 §6 / ADR-0009 / ADR-0003.
-- As RPCs são SECURITY DEFINER com search_path fixado e EXECUTE revogado de anon/authenticated;
-- claim concorrente usa FOR UPDATE SKIP LOCKED. Nomes de parâmetro = 'worker' para casar com a
-- chamada REST por argumento nomeado (PostgREST).

-- ── claim_agent_job(worker) ──────────────────────────────────────────────────
-- Pega o job 'pending' mais antigo, marca 'claimed' e o retorna (ou NULL se a fila está vazia).
create or replace function public.claim_agent_job(worker text)
returns public.agent_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.agent_jobs;
begin
  select *
    into job
  from public.agent_jobs
  where status = 'pending'
  order by created_at asc
  for update skip locked
  limit 1;

  if not found then
    return null;
  end if;

  update public.agent_jobs
     set status = 'claimed',
         worker = claim_agent_job.worker,
         claimed_at = now()
   where id = job.id
  returning * into job;

  return job;
end;
$$;

-- ── claim_autonomous_watch(worker) ───────────────────────────────────────────
-- Pega 1 watch em fase ativa, o trava (SKIP LOCKED) e o retorna para o tick processar.
-- Watches não têm coluna worker (§6): o "lease" é o lock da linha + polling 1/min + cursores
-- idempotentes (a fase só avança dentro do tick — Onda 9).
create or replace function public.claim_autonomous_watch(worker text)
returns public.autonomous_watches
language plpgsql
security definer
set search_path = ''
as $$
declare
  watch public.autonomous_watches;
begin
  select *
    into watch
  from public.autonomous_watches
  where phase in ('watching', 'reviewing', 'notifying')
  order by last_event_ts asc nulls first, created_at asc
  for update skip locked
  limit 1;

  if not found then
    return null;
  end if;

  return watch;
end;
$$;

-- ── Least privilege: só service_role executa as RPCs de claim ─────────────────
revoke execute on function public.claim_agent_job(text)        from public, anon, authenticated;
revoke execute on function public.claim_autonomous_watch(text) from public, anon, authenticated;
grant  execute on function public.claim_agent_job(text)        to service_role;
grant  execute on function public.claim_autonomous_watch(text) to service_role;

-- ── Storage buckets ──────────────────────────────────────────────────────────
-- creatives/nexus-review privados; landing-assets público (servido ao visitante);
-- ad-ingest público porque a Meta busca a imagem do criativo por URL pública (ADR-0003).
insert into storage.buckets (id, name, public)
values
  ('creatives',      'creatives',      false),
  ('nexus-review',   'nexus-review',   false),
  ('landing-assets', 'landing-assets', true),
  ('ad-ingest',      'ad-ingest',      true)
on conflict (id) do nothing;
