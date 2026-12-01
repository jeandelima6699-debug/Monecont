-- Monecont: banco da conta (Supabase).
-- Rodar uma vez no SQL Editor do projeto. Pode rodar de novo sem estragar nada.

-- Os dados financeiros de cada pessoa, inteiros (mesmo conteúdo do backup do app).
create table if not exists public.monecont_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  app_version text,
  updated_at timestamptz not null default now()
);

-- Cada pessoa só enxerga e altera a própria linha. Sem isso a chave pública do app abriria tudo.
alter table public.monecont_data enable row level security;

drop policy if exists "dono le" on public.monecont_data;
create policy "dono le" on public.monecont_data
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "dono cria" on public.monecont_data;
create policy "dono cria" on public.monecont_data
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "dono altera" on public.monecont_data;
create policy "dono altera" on public.monecont_data
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "dono apaga" on public.monecont_data;
create policy "dono apaga" on public.monecont_data
  for delete to authenticated using ((select auth.uid()) = user_id);

-- A hora da última gravação vem do servidor, não do relógio do aparelho.
create or replace function public.monecont_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists monecont_touch on public.monecont_data;
create trigger monecont_touch before insert or update on public.monecont_data
  for each row execute function public.monecont_touch();

-- "Excluir minha conta" (LGPD): apaga o login e, em cascata, os dados.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Convites: quantos amigos criaram a conta com o seu link e confirmaram o e-mail.
-- O código do convite são as 8 primeiras letras do id da conta (sem hífen), guardado em
-- raw_user_meta_data.referred_by ao criar a conta. Só devolve um número, nunca quem são.
create or replace function public.referral_count() returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int
  from auth.users u
  where u.raw_user_meta_data->>'referred_by' = left(replace((select auth.uid())::text, '-', ''), 8)
    and u.email_confirmed_at is not null
    and u.id <> (select auth.uid());
$$;

revoke all on function public.referral_count() from public, anon;
grant execute on function public.referral_count() to authenticated;

-- ---------------------------------------------------------------- Assinaturas do Pro (Mercado Pago)
-- Só o servidor escreve (funções mp-assinar, mp-webhook e mp-cancelar, com a chave de serviço).
-- Cada pessoa só consegue LER a própria linha. Quem é Pro nunca vem de um campo do aparelho.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  mp_preapproval_id text unique,
  plan text not null check (plan in ('mensal', 'anual')),
  founder boolean not null default false,
  founder_since timestamptz,
  amount integer not null,
  status text not null default 'pending' check (status in ('pending', 'authorized', 'paused', 'cancelled')),
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions: ler a propria" on public.subscriptions;
create policy "subscriptions: ler a propria" on public.subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

-- Vagas de fundador já ocupadas (para a tela de Planos mostrar quantas restam).
create or replace function public.founder_spots_taken()
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::int from public.subscriptions where founder_since is not null;
$$;
revoke all on function public.founder_spots_taken() from public;
grant execute on function public.founder_spots_taken() to anon, authenticated;

-- ---------------------------------------------------------------- Endurecimento (01/12/2026)
-- Defesa em camadas: além da RLS, quem não está logado (anon) não tem permissão nenhuma nas
-- tabelas, e ninguém logado escreve em assinaturas (só as funções do servidor, com service_role).
revoke all on table public.monecont_data from anon;
revoke all on table public.subscriptions from anon;
revoke insert, update, delete, truncate, references, trigger on table public.subscriptions from authenticated;

-- Limite de tamanho: os dados de uma pessoa cabem com folga em 5 MB. Impede alguém de usar a
-- própria linha para encher o banco (ataque de custo).
alter table public.monecont_data drop constraint if exists monecont_data_tamanho;
alter table public.monecont_data add constraint monecont_data_tamanho check (pg_column_size(data) <= 5242880);
alter table public.monecont_data drop constraint if exists monecont_data_versao;
alter table public.monecont_data add constraint monecont_data_versao check (app_version is null or length(app_version) <= 20);

-- Quem não está logado também não chama função nenhuma do app, exceto a contagem de vagas
-- de fundador (só devolve um número). As demais já revogam acima; isto vale para as futuras.
alter default privileges in schema public revoke execute on functions from public, anon;
