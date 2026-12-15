-- Cofrin: estrutura do banco no Supabase.
-- Cole tudo no SQL Editor do projeto e clique em Run. Pode rodar de novo sem problema.
--
-- Segurança:
--  * RLS ligado nas duas tabelas: cada usuário só lê e grava as próprias linhas (user_id = auth.uid()).
--  * Visitante sem login (anon) não tem acesso nenhum.
--  * Os CHECKs repetem a validação do app (src/lib/model.ts), então nem uma chamada direta à API
--    consegue gravar dado quebrado.
--  * Valores em centavos (bigint): sem erro de arredondamento de float.

create table if not exists public.categories (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id           text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  name         text not null check (char_length(name) between 1 and 40),
  type         text not null check (type in ('d', 'r')),
  color        text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon         text not null check (icon ~ '^[a-z]{1,16}$'),
  budget_cents bigint not null default 0 check (budget_cents between 0 and 100000000000),
  position     int not null default 0,
  updated_at   timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.transactions (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id           text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  description  text not null check (char_length(description) between 1 and 80),
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  type         text not null check (type in ('d', 'r')),
  date         date not null,
  paid         boolean not null default false,
  category_id  text,
  grp          text check (grp ~ '^[A-Za-z0-9_-]{1,64}$'),
  inst_n       int,
  inst_total   int,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, id),
  -- categoria com lançamentos não pode ser excluída (sem categoria = null)
  foreign key (user_id, category_id) references public.categories (user_id, id) on delete restrict,
  check ((inst_n is null and inst_total is null)
      or (grp is not null and inst_total between 2 and 120 and inst_n between 1 and inst_total))
);

create index if not exists transactions_user_date on public.transactions (user_id, date);
create index if not exists transactions_user_category on public.transactions (user_id, category_id);

-- updated_at automático
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists categories_touch on public.categories;
create trigger categories_touch before update on public.categories for each row execute function public.touch_updated_at();
drop trigger if exists transactions_touch on public.transactions;
create trigger transactions_touch before update on public.transactions for each row execute function public.touch_updated_at();

-- RLS
alter table public.categories enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "own categories" on public.categories;
create policy "own categories" on public.categories for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own transactions" on public.transactions;
create policy "own transactions" on public.transactions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Sem login, sem acesso (reforço: as políticas acima já valem só para "authenticated").
revoke all on public.categories from anon;
revoke all on public.transactions from anon;
-- Projetos novos não expõem tabelas à API automaticamente: libera só o necessário.
grant select, insert, update, delete on public.categories, public.transactions to authenticated;
