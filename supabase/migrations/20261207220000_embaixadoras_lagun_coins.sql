-- Clube de Embaixadoras v2: Lagun Coins (2026-12-07).
-- Especificação do Bruno (Lagun), "App Lagun - Especificacao para o Guilherme.pdf", dezembro de 2026.
-- Substitui pontos com lote e validade (20261124210000) por uma moeda só, a Lagun Coin:
--   1 coin = R$ 0,10 em prêmio. Saldo = soma do extrato (amb_coins_mov). Não vence.
--   Nível = coins ganhos nos últimos 12 meses (gastar não derruba): Bronze, Prata, Ouro, Safira,
--   Esmeralda, Rubi, Pink. Cada nível soma um bônus % em tudo que ela ganha.
--   Teto mensal (8.000, configurável): passou, continua contando para o nível, mas não entra no saldo.
-- Tarefas fixas por evento (o evento é Nacional ou Regional): reels, 4 stories, comentar e
-- compartilhar até 3 posts da casa, check-in, chegar cedo e amigos com ingresso do link.
-- Post: fica "em análise" até a Lagun aprovar no painel. Check-in e amigo: registrados pela portaria.
-- Bônus: boas-vindas, desafio da semana, indique uma amiga, 4 check-ins no mês, evento completo,
-- relâmpago (criado no painel), ranking do mês (só o pódio no app).
-- Loja sem trava por nível; resgate gera código. "Usar coins" vira crédito de consumo (OnTicket,
-- integração pendente). Troca por dinheiro desligada até o contador validar.
-- Tudo aditivo: não apaga tabela nem cadastro. As tabelas antigas (lotes, atividades, feed) ficam,
-- sem uso no app novo. Os jobs antigos (vencer lotes, subir níveis) são desligados.
-- Conta de revisão da Apple: mesmo isolamento por "mundo" da 20261125120000.

-- ── Configuração (o painel edita; o app lê) ────────────────────────────────
create table if not exists public.amb_config (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
insert into public.amb_config (chave, valor) values
  ('coin_reais', '0.10'),
  ('teto_mensal', '8000'),
  ('orcamento_mensal_reais', '15000'),
  ('tarefas', '{
    "reels":          {"nacional": 600, "regional": 900, "titulo": "Conteúdo orgânico (reels)"},
    "story_video":    {"nacional": 200, "regional": 300, "titulo": "Story com vídeo do evento"},
    "story_flyer":    {"nacional": 120, "regional": 180, "titulo": "Story do flyer"},
    "story_link":     {"nacional": 120, "regional": 180, "titulo": "Story com link de venda"},
    "story_moldura":  {"nacional": 100, "regional": 150, "titulo": "Story com moldura"},
    "completo":       {"nacional": 50,  "regional": 75,  "titulo": "Bônus evento completo"},
    "comentar":       {"nacional": 15,  "regional": 20,  "titulo": "Comentar post da Lagun"},
    "compartilhar":   {"nacional": 15,  "regional": 20,  "titulo": "Compartilhar post da Lagun"},
    "checkin":        {"nacional": 100, "regional": 150, "titulo": "Check-in na festa"},
    "cedo":           {"nacional": 50,  "regional": 50,  "titulo": "Chegou até 0h30"},
    "amigo":          {"nacional": 20,  "regional": 20,  "titulo": "Amigo com ingresso do seu link"}
  }'),
  ('limites', '{"posts_por_evento": 3, "amigos_por_evento": 5, "reels_intervalo_dias": 60, "cedo_ate": "00:30"}'),
  ('bonus', '{"boas_vindas": 300, "desafio_meta": 3, "desafio_premio": 150, "indicacao": 300, "checkins_mes_min": 4, "checkins_mes_premio": 200}'),
  ('niveis', '[
    {"id": "bronze",    "nome": "Bronze",    "min": 0,     "bonus": 0,  "cor": "#A9713F", "tom": null,                   "vantagens": "Sem vantagem"},
    {"id": "prata",     "nome": "Prata",     "min": 2500,  "bonus": 5,  "cor": "#C4C8CF", "tom": "rgba(28,30,34,.72)",   "vantagens": "Fast pass"},
    {"id": "ouro",      "nome": "Ouro",      "min": 5000,  "bonus": 10, "cor": "#D4AF37", "tom": "rgba(40,26,8,.45)",    "vantagens": "Welcome drink"},
    {"id": "safira",    "nome": "Safira",    "min": 15000, "bonus": 15, "cor": "#4C8BF5", "tom": "rgba(6,16,40,.80)",    "vantagens": "Ingresso dela vale com 1 convidado"},
    {"id": "esmeralda", "nome": "Esmeralda", "min": 25000, "bonus": 20, "cor": "#2FBF85", "tom": "rgba(4,26,20,.80)",    "vantagens": "Ingresso com 1 convidado + fast pass"},
    {"id": "rubi",      "nome": "Rubi",      "min": 35000, "bonus": 25, "cor": "#E0344F", "tom": "rgba(36,4,10,.80)",    "vantagens": "Ingresso com acompanhante + fast pass + welcome drink pras duas"},
    {"id": "pink",      "nome": "Pink",      "min": 40000, "bonus": 30, "cor": "#FF5FA2", "tom": "rgba(58,10,32,.72)",   "vantagens": "Ingresso com 2 acompanhantes com fast pass; no check-in, 1 garrafa de vinho ou espumante; no aniversário, lounge na Lagun em evento regional com R$ 1.500 de consumação pra 10 convidados"}
  ]'),
  ('saque', '{"ligado": false, "coin_reais": 0.05, "minimo": 4000, "nivel_min": "safira", "por_mes": 1}'),
  ('contato', '{"whatsapp": null}')
on conflict (chave) do nothing;

alter table public.amb_config enable row level security;
drop policy if exists "Embaixadora e operador leem a configuração" on public.amb_config;
create policy "Embaixadora e operador leem a configuração" on public.amb_config for select to authenticated
  using (public.amb_e_embaixadora() or public.is_amb_operator());
drop policy if exists "Operador edita a configuração" on public.amb_config;
create policy "Operador edita a configuração" on public.amb_config for all to authenticated
  using (public.is_amb_operator() and not public.amb_sou_revisao()) with check (public.is_amb_operator() and not public.amb_sou_revisao());

create or replace function public.amb_cfg(_chave text)
returns jsonb language sql stable security definer set search_path = public as $$
  select valor from public.amb_config where chave = _chave
$$;
revoke all on function public.amb_cfg(text) from public, anon;
grant execute on function public.amb_cfg(text) to authenticated;

-- ── Níveis: 7, pelos coins ganhos em 12 meses ──────────────────────────────
alter table public.ambassadors drop constraint if exists ambassadors_level_check;
update public.ambassadors set level = 'bronze' where level not in ('bronze', 'prata', 'ouro', 'safira', 'esmeralda', 'rubi', 'pink');
alter table public.ambassadors alter column level set default 'bronze';
alter table public.ambassadors add constraint ambassadors_level_check
  check (level in ('bronze', 'prata', 'ouro', 'safira', 'esmeralda', 'rubi', 'pink'));
alter table public.ambassadors add column if not exists foto_url text;
alter table public.ambassadors add column if not exists link_venda text;    -- link próprio de venda (amigos)

-- Loja: sem trava por nível (a coluna min_level fica, sem uso; volta para 'prata' se vier o valor antigo).
alter table public.amb_store_items drop constraint if exists amb_store_items_min_level_check;
alter table public.amb_store_items drop constraint if exists amb_store_items_category_check;
alter table public.amb_store_items add column if not exists marca text;
alter table public.amb_store_items add column if not exists logo_url text;
alter table public.amb_store_items add column if not exists valor_reais numeric(10,2);
alter table public.amb_store_items add column if not exists categoria text
  check (categoria is null or categoria in ('roupa', 'academia', 'restaurante', 'lagun', 'ingressos', 'beleza'));
alter table public.amb_store_items add column if not exists vira_consumo boolean not null default false; -- consumo na boate: crédito no cartão

-- Preço em coins = valor em R$ × 10 (pelo valor do coin da configuração).
create or replace function public.amb_item_preco() returns trigger language plpgsql set search_path = public as $$
begin
  if new.valor_reais is not null then
    new.cost := greatest(1, round(new.valor_reais / coalesce((public.amb_cfg('coin_reais'))::numeric, 0.10))::int);
  end if;
  return new;
end $$;
drop trigger if exists amb_item_preco on public.amb_store_items;
create trigger amb_item_preco before insert or update of valor_reais on public.amb_store_items
  for each row execute function public.amb_item_preco();

alter table public.amb_redemptions add column if not exists codigo text unique;
alter table public.amb_redemptions add column if not exists entregue_por uuid;

-- ── Eventos com tarefas ────────────────────────────────────────────────────
alter table public.lagun_events add column if not exists amb_tipo text check (amb_tipo is null or amb_tipo in ('nacional', 'regional'));
alter table public.lagun_events add column if not exists amb_arte_url text;     -- arte/flyer pra baixar
alter table public.lagun_events add column if not exists amb_moldura_url text;  -- moldura pra baixar
alter table public.lagun_events add column if not exists amb_video_url text;    -- vídeo do evento pra baixar

create table if not exists public.amb_evento_posts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.lagun_events(id) on delete cascade,
  url text not null,
  titulo text,
  ordem smallint not null default 1 check (ordem between 1 and 3),
  criado_em timestamptz not null default now(),
  revisao boolean not null default public.amb_sou_revisao(),
  unique (event_id, ordem, revisao)
);

-- ── Envios de tarefa (prints e vídeos) ─────────────────────────────────────
create table if not exists public.amb_envios (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(user_id) on delete cascade,
  event_id uuid not null references public.lagun_events(id) on delete cascade,
  tarefa text not null check (tarefa in ('reels', 'story_video', 'story_flyer', 'story_link', 'story_moldura', 'comentar', 'compartilhar')),
  post_id uuid references public.amb_evento_posts(id) on delete set null,
  provas text[] not null default '{}',        -- caminhos no bucket amb-comprovacoes (<uid>/...)
  link text,                                  -- link do reels (depois de aprovado)
  nota text,
  status text not null default 'analise' check (status in ('analise', 'aprovado', 'recusado')),
  motivo text,
  coins integer,                              -- quanto caiu na aprovação (com bônus de nível e teto)
  revisado_por uuid,
  revisado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists amb_envios_pessoa_idx on public.amb_envios (ambassador_id, event_id, tarefa);
create index if not exists amb_envios_fila_idx on public.amb_envios (status, criado_em);
-- Uma vez por evento (por post, no comentar e compartilhar). Recusado pode mandar de novo.
create unique index if not exists amb_envios_unico_idx on public.amb_envios
  (ambassador_id, event_id, tarefa, coalesce(post_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status <> 'recusado';

-- ── Extrato de coins (a única fonte do saldo) ──────────────────────────────
create table if not exists public.amb_coins_mov (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(user_id) on delete cascade,
  criado_em timestamptz not null default now(),
  tipo text not null check (tipo in ('tarefa', 'presenca', 'bonus', 'relampago', 'resgate', 'consumo', 'saque', 'ajuste', 'estorno')),
  descricao text not null,
  event_id uuid references public.lagun_events(id) on delete set null,
  envio_id uuid references public.amb_envios(id) on delete set null,
  relampago_id uuid,
  coins integer not null,                     -- o que entra (+) ou sai (−) do saldo
  coins_nivel integer not null default 0,     -- o que conta para o nível (ganho antes do teto)
  chave text,                                 -- trava de repetição (ex.: checkin:<evento>)
  detalhe jsonb
);
create index if not exists amb_coins_mov_pessoa_idx on public.amb_coins_mov (ambassador_id, criado_em desc);
create unique index if not exists amb_coins_mov_chave_idx on public.amb_coins_mov (ambassador_id, chave) where chave is not null;

-- ── Amigos com ingresso do link (registrados pela portaria ou pela integração) ──
create table if not exists public.amb_amigos (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(user_id) on delete cascade,
  event_id uuid not null references public.lagun_events(id) on delete cascade,
  ingresso_ref text not null,
  validado_em timestamptz not null default now(),
  unique (event_id, ingresso_ref)
);

-- ── Bônus relâmpago (criado no painel) ─────────────────────────────────────
create table if not exists public.amb_relampagos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  event_id uuid references public.lagun_events(id) on delete cascade,   -- null = qualquer evento
  tarefa text not null check (tarefa in ('reels', 'story_video', 'story_flyer', 'story_link', 'story_moldura', 'comentar', 'compartilhar', 'checkin', 'cedo', 'amigo')),
  tipo text not null check (tipo in ('multiplicador', 'fixo')),
  valor numeric(8,2) not null check (valor > 0),   -- 2 = 2x; ou coins a mais
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  nivel_min text not null default 'bronze' check (nivel_min in ('bronze', 'prata', 'ouro', 'safira', 'esmeralda', 'rubi', 'pink')),
  limite_meninas integer check (limite_meninas is null or limite_meninas > 0),
  limite_coins integer check (limite_coins is null or limite_coins > 0),
  arte_url text,
  notif_texto text,
  notif_em timestamptz,
  lembrete_1h boolean not null default true,
  ativo boolean not null default true,
  criado_por uuid,
  criado_em timestamptz not null default now(),
  revisao boolean not null default public.amb_sou_revisao()
);
create index if not exists amb_relampagos_vigente_idx on public.amb_relampagos (ativo, inicio, fim);

-- ── Ranking: premiação do mês ──────────────────────────────────────────────
create table if not exists public.amb_premiacoes (
  mes date not null check (extract(day from mes) = 1),
  posicao smallint not null check (posicao between 1 and 3),
  titulo text not null,
  descricao text,
  entregue_em timestamptz,
  revisao boolean not null default public.amb_sou_revisao(),
  primary key (mes, posicao, revisao)
);

-- ── Crédito de consumo (Usar coins → cashless OnTicket) e troca por dinheiro ──
create table if not exists public.amb_consumo_creditos (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(user_id) on delete cascade,
  coins integer not null check (coins > 0),
  reais numeric(10,2) not null,
  status text not null default 'pendente' check (status in ('pendente', 'creditado', 'cancelado')),
  onticket_ref text,
  criado_em timestamptz not null default now(),
  creditado_em timestamptz
);
create table if not exists public.amb_saques (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(user_id) on delete cascade,
  coins integer not null check (coins > 0),
  reais numeric(10,2) not null,
  pix_key text,
  status text not null default 'pedido' check (status in ('pedido', 'pago', 'recusado')),
  motivo text,
  criado_em timestamptz not null default now(),
  decidido_em timestamptz,
  decidido_por uuid
);

-- ── RLS ────────────────────────────────────────────────────────────────────
alter table public.amb_evento_posts enable row level security;
alter table public.amb_envios enable row level security;
alter table public.amb_coins_mov enable row level security;
alter table public.amb_amigos enable row level security;
alter table public.amb_relampagos enable row level security;
alter table public.amb_premiacoes enable row level security;
alter table public.amb_consumo_creditos enable row level security;
alter table public.amb_saques enable row level security;

-- Embaixadora: o que é dela (só leitura; tudo que grava passa pelas funções abaixo).
do $$
declare t text;
begin
  foreach t in array array['amb_envios', 'amb_coins_mov', 'amb_amigos', 'amb_consumo_creditos', 'amb_saques'] loop
    execute format('drop policy if exists "Embaixadora lê o que é dela em %s" on public.%I', t, t);
    execute format('create policy "Embaixadora lê o que é dela em %s" on public.%I for select to authenticated using (ambassador_id = auth.uid())', t, t);
    execute format('drop policy if exists "Operador do programa gerencia %s" on public.%I', t, t);
    execute format('create policy "Operador do programa gerencia %s" on public.%I for all to authenticated using (public.is_amb_operator() and exists (select 1 from public.ambassadors a where a.user_id = ambassador_id and a.revisao = public.amb_sou_revisao())) with check (public.is_amb_operator() and exists (select 1 from public.ambassadors a where a.user_id = ambassador_id and a.revisao = public.amb_sou_revisao()))', t, t);
  end loop;
  foreach t in array array['amb_evento_posts', 'amb_relampagos', 'amb_premiacoes'] loop
    execute format('drop policy if exists "Embaixadora lê %s" on public.%I', t, t);
    execute format('create policy "Embaixadora lê %s" on public.%I for select to authenticated using (public.amb_e_embaixadora() and revisao = public.amb_sou_revisao())', t, t);
    execute format('drop policy if exists "Operador do programa gerencia %s" on public.%I', t, t);
    execute format('create policy "Operador do programa gerencia %s" on public.%I for all to authenticated using (public.is_amb_operator() and revisao = public.amb_sou_revisao()) with check (public.is_amb_operator() and revisao = public.amb_sou_revisao())', t, t);
  end loop;
end $$;

-- ── Funções de apoio ───────────────────────────────────────────────────────
create or replace function public.amb_nivel_por_coins(_coins integer)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select n->>'id' from jsonb_array_elements(public.amb_cfg('niveis')) n
                    where (n->>'min')::int <= coalesce(_coins, 0) order by (n->>'min')::int desc limit 1), 'bronze')
$$;
grant execute on function public.amb_nivel_por_coins(integer) to authenticated;

create or replace function public.amb_ordem_nivel(_nivel text)
returns integer language sql immutable as $$
  select array_position(array['bronze', 'prata', 'ouro', 'safira', 'esmeralda', 'rubi', 'pink'], _nivel)
$$;

create or replace function public.amb_ganhos_12m(_user_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(coins_nivel), 0)::int from public.amb_coins_mov
   where ambassador_id = _user_id and criado_em > now() - interval '12 months'
$$;
revoke all on function public.amb_ganhos_12m(uuid) from public, anon;

-- Ganhos do mês (o que entrou no saldo por tarefa, presença e bônus), no horário de Brasília.
-- Ajuste manual (inclusive o saldo migrado do programa anterior) não conta para o ranking nem para o teto.
create or replace function public.amb_ganhos_mes(_user_id uuid, _mes date default null)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(coins), 0)::int from public.amb_coins_mov
   where ambassador_id = _user_id and coins > 0 and tipo in ('tarefa', 'presenca', 'bonus', 'relampago')
     and date_trunc('month', criado_em at time zone 'America/Sao_Paulo')::date
         = coalesce(_mes, date_trunc('month', now() at time zone 'America/Sao_Paulo')::date)
$$;
revoke all on function public.amb_ganhos_mes(uuid, date) from public, anon;

-- Recalcula o nível pelos 12 meses (sobe e desce com a janela).
create or replace function public.amb_atualizar_nivel(_user_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v text := public.amb_nivel_por_coins(public.amb_ganhos_12m(_user_id));
begin
  update public.ambassadors set level = v, updated_at = now() where user_id = _user_id and level is distinct from v;
  return v;
end $$;
revoke all on function public.amb_atualizar_nivel(uuid) from public, anon;

/**
 * Crédito central: aplica o bônus do nível e o teto mensal e grava no extrato.
 * _base = valor da tabela (já com o regional). Devolve o que entrou no saldo.
 * A _chave evita pagar duas vezes a mesma coisa (devolve 0 se já existe).
 */
create or replace function public.amb_creditar(
  _user_id uuid, _tipo text, _descricao text, _base integer,
  _event_id uuid default null, _envio_id uuid default null, _chave text default null,
  _detalhe jsonb default null, _relampago_id uuid default null, _sem_bonus_nivel boolean default false
) returns integer language plpgsql security definer set search_path = public as $$
declare
  v_nivel text; v_bonus numeric := 0; v_total integer; v_teto integer; v_mes integer; v_credito integer;
begin
  if coalesce(_base, 0) <= 0 then return 0; end if;
  if _chave is not null and exists (select 1 from public.amb_coins_mov where ambassador_id = _user_id and chave = _chave) then return 0; end if;
  select level into v_nivel from public.ambassadors where user_id = _user_id;
  if not _sem_bonus_nivel then
    select coalesce((n->>'bonus')::numeric, 0) into v_bonus from jsonb_array_elements(public.amb_cfg('niveis')) n where n->>'id' = v_nivel;
  end if;
  v_total := round(_base * (1 + coalesce(v_bonus, 0) / 100.0))::int;
  v_teto := coalesce((public.amb_cfg('teto_mensal'))::int, 8000);
  v_mes := public.amb_ganhos_mes(_user_id);
  v_credito := greatest(0, least(v_total, v_teto - v_mes));
  insert into public.amb_coins_mov (ambassador_id, tipo, descricao, event_id, envio_id, relampago_id, coins, coins_nivel, chave, detalhe)
  values (_user_id, _tipo, _descricao, _event_id, _envio_id, _relampago_id, v_credito, v_total, _chave,
          coalesce(_detalhe, '{}'::jsonb) || jsonb_build_object('base', _base, 'bonus_nivel_pct', v_bonus, 'teto_cortou', v_total - v_credito));
  perform public.amb_atualizar_nivel(_user_id);
  return v_credito;
end $$;
revoke all on function public.amb_creditar(uuid, text, text, integer, uuid, uuid, text, jsonb, uuid, boolean) from public, anon, authenticated;

-- Valor da tabela para a tarefa no tipo do evento.
create or replace function public.amb_valor_tarefa(_tarefa text, _event_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce((public.amb_cfg('tarefas') -> _tarefa ->> coalesce((select amb_tipo from public.lagun_events where id = _event_id), 'nacional'))::int, 0)
$$;
grant execute on function public.amb_valor_tarefa(text, uuid) to authenticated;

-- Bônus relâmpago que vale para esta tarefa, neste evento, neste horário, para esta menina.
create or replace function public.amb_relampago_extra(_user_id uuid, _event_id uuid, _tarefa text, _quando timestamptz, _base integer)
returns table (relampago_id uuid, extra integer, nome text) language plpgsql stable security definer set search_path = public as $$
declare r public.amb_relampagos; v_nivel text; v_rev boolean; v_extra integer; v_meninas integer; v_gasto integer;
begin
  select level, revisao into v_nivel, v_rev from public.ambassadors where user_id = _user_id;
  for r in select * from public.amb_relampagos x
            where x.ativo and x.tarefa = _tarefa and (x.event_id is null or x.event_id = _event_id)
              and _quando between x.inicio and x.fim and x.revisao = v_rev
              and public.amb_ordem_nivel(v_nivel) >= public.amb_ordem_nivel(x.nivel_min)
            order by x.criado_em desc loop
    v_extra := case when r.tipo = 'multiplicador' then round(_base * (r.valor - 1))::int else r.valor::int end;
    if v_extra <= 0 then continue; end if;
    if r.limite_meninas is not null then
      select count(distinct m.ambassador_id) into v_meninas from public.amb_coins_mov m where m.relampago_id = r.id and m.ambassador_id <> _user_id;
      if v_meninas >= r.limite_meninas then continue; end if;
    end if;
    if r.limite_coins is not null then
      select coalesce(sum(m.coins), 0) into v_gasto from public.amb_coins_mov m where m.relampago_id = r.id;
      if v_gasto >= r.limite_coins then continue; end if;
      v_extra := least(v_extra, r.limite_coins - v_gasto);
    end if;
    relampago_id := r.id; extra := v_extra; nome := r.nome;
    return next; return;
  end loop;
end $$;
revoke all on function public.amb_relampago_extra(uuid, uuid, text, timestamptz, integer) from public, anon, authenticated;

-- Semana de segunda a domingo (Brasília), como texto 2026-W50.
create or replace function public.amb_semana(_t timestamptz)
returns text language sql immutable as $$
  select to_char(_t at time zone 'America/Sao_Paulo', 'IYYY-"W"IW')
$$;

-- ── Embaixadora: enviar tarefa ─────────────────────────────────────────────
create or replace function public.amb_enviar_tarefa(_event_id uuid, _tarefa text, _provas text[], _post_id uuid default null, _link text default null, _nota text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_ev record; v_id uuid; v_lim jsonb := public.amb_cfg('limites'); v_ult timestamptz; p text;
begin
  if not public.amb_e_embaixadora(v_uid) then raise exception 'Seu acesso ao clube não está ativo.'; end if;
  if _tarefa not in ('reels', 'story_video', 'story_flyer', 'story_link', 'story_moldura', 'comentar', 'compartilhar') then raise exception 'Tarefa inválida.'; end if;
  select id, amb_tipo, data into v_ev from public.lagun_events where id = _event_id;
  if v_ev.id is null or v_ev.amb_tipo is null then raise exception 'Esse evento não tem tarefas.'; end if;
  if coalesce(array_length(_provas, 1), 0) = 0 then raise exception 'Mande o print (ou o vídeo) da tarefa.'; end if;
  if array_length(_provas, 1) > 4 then raise exception 'No máximo 4 arquivos.'; end if;
  foreach p in array _provas loop
    if split_part(p, '/', 1) <> v_uid::text then raise exception 'Arquivo inválido.'; end if;
  end loop;
  if _tarefa in ('comentar', 'compartilhar') then
    if _post_id is null or not exists (select 1 from public.amb_evento_posts where id = _post_id and event_id = _event_id) then
      raise exception 'Escolha qual post da Lagun.';
    end if;
  else
    _post_id := null;
  end if;
  if _tarefa = 'reels' then
    select max(criado_em) into v_ult from public.amb_envios
     where ambassador_id = v_uid and tarefa = 'reels' and status <> 'recusado';
    if v_ult is not null and v_ult > now() - make_interval(days => coalesce((v_lim->>'reels_intervalo_dias')::int, 60)) then
      raise exception 'Próximo reels liberado em % dias.', ceil(extract(epoch from (v_ult + make_interval(days => coalesce((v_lim->>'reels_intervalo_dias')::int, 60)) - now())) / 86400)::int;
    end if;
  end if;
  begin
    insert into public.amb_envios (ambassador_id, event_id, tarefa, post_id, provas, link, nota)
    values (v_uid, _event_id, _tarefa, _post_id, _provas, nullif(trim(_link), ''), nullif(trim(_nota), ''))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'Você já mandou essa tarefa nesse evento.';
  end;
  return v_id;
end $$;
grant execute on function public.amb_enviar_tarefa(uuid, text, text[], uuid, text, text) to authenticated;

-- Reels aprovado: depois de postar, ela manda o link.
create or replace function public.amb_reels_link(_envio_id uuid, _link text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(_link), '') !~* '^https?://(www\.)?instagram\.com/' then raise exception 'Cole o link do reels no Instagram.'; end if;
  update public.amb_envios set link = trim(_link)
   where id = _envio_id and ambassador_id = auth.uid() and tarefa = 'reels' and status = 'aprovado';
  if not found then raise exception 'Reels aprovado não encontrado.'; end if;
end $$;
grant execute on function public.amb_reels_link(uuid, text) to authenticated;

-- ── Operador: aprovar, recusar, desfazer ───────────────────────────────────
create or replace function public.amb_aprovar_envio(_envio_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  e public.amb_envios; v_base integer; v_credito integer; v_rel record; v_extra integer := 0;
  v_titulo text; v_ev record; v_stories integer; v_meta integer; v_bonus jsonb := public.amb_cfg('bonus'); v_desafio integer := 0; v_completo integer := 0;
begin
  if not public.is_amb_operator() then raise exception 'Só a Lagun aprova tarefas.'; end if;
  select * into e from public.amb_envios where id = _envio_id for update;
  if e.id is null then raise exception 'Envio não encontrado.'; end if;
  if e.status <> 'analise' then raise exception 'Esse envio já foi decidido.'; end if;
  if not exists (select 1 from public.ambassadors where user_id = e.ambassador_id and revisao = public.amb_sou_revisao()) then raise exception 'Envio não encontrado.'; end if;
  select id, nome, amb_tipo into v_ev from public.lagun_events where id = e.event_id;
  v_base := public.amb_valor_tarefa(e.tarefa, e.event_id);
  v_titulo := coalesce(public.amb_cfg('tarefas') -> e.tarefa ->> 'titulo', e.tarefa);
  v_credito := public.amb_creditar(e.ambassador_id, 'tarefa', v_titulo, v_base, e.event_id, e.id, 'envio:' || e.id,
                                   jsonb_build_object('tarefa', e.tarefa, 'evento', v_ev.nome));
  -- Relâmpago: vale o horário em que ela mandou (o print tem que mostrar; a Lagun confere).
  select * into v_rel from public.amb_relampago_extra(e.ambassador_id, e.event_id, e.tarefa, e.criado_em, v_base);
  if v_rel.relampago_id is not null then
    v_extra := public.amb_creditar(e.ambassador_id, 'relampago', 'Bônus relâmpago: ' || v_rel.nome, v_rel.extra, e.event_id, e.id,
                                   'relampago:' || v_rel.relampago_id || ':' || e.id, null, v_rel.relampago_id);
  end if;
  update public.amb_envios set status = 'aprovado', coins = v_credito + v_extra, revisado_por = auth.uid(), revisado_em = now(), motivo = null where id = e.id;
  -- Evento completo: os 4 stories aprovados.
  if e.tarefa like 'story_%' and (select count(distinct tarefa) from public.amb_envios
       where ambassador_id = e.ambassador_id and event_id = e.event_id and tarefa like 'story_%' and status = 'aprovado') = 4 then
    v_completo := public.amb_creditar(e.ambassador_id, 'bonus', 'Bônus evento completo', public.amb_valor_tarefa('completo', e.event_id),
                                      e.event_id, null, 'completo:' || e.event_id);
  end if;
  -- Desafio da semana: N stories quaisquer na semana em que foram mandados.
  if e.tarefa like 'story_%' then
    v_meta := coalesce((v_bonus->>'desafio_meta')::int, 3);
    select count(*) into v_stories from public.amb_envios
     where ambassador_id = e.ambassador_id and tarefa like 'story_%' and status = 'aprovado' and public.amb_semana(criado_em) = public.amb_semana(e.criado_em);
    if v_stories >= v_meta then
      v_desafio := public.amb_creditar(e.ambassador_id, 'bonus', 'Desafio da semana', coalesce((v_bonus->>'desafio_premio')::int, 150),
                                       null, null, 'desafio:' || public.amb_semana(e.criado_em));
    end if;
  end if;
  return json_build_object('coins', v_credito, 'relampago', v_extra, 'completo', v_completo, 'desafio', v_desafio);
end $$;
grant execute on function public.amb_aprovar_envio(uuid) to authenticated;

create or replace function public.amb_recusar_envio(_envio_id uuid, _motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_amb_operator() then raise exception 'Só a Lagun recusa tarefas.'; end if;
  if coalesce(trim(_motivo), '') = '' then raise exception 'Escreva o motivo (ela vê no app).'; end if;
  update public.amb_envios e set status = 'recusado', motivo = trim(_motivo), revisado_por = auth.uid(), revisado_em = now()
   where e.id = _envio_id and e.status = 'analise'
     and exists (select 1 from public.ambassadors a where a.user_id = e.ambassador_id and a.revisao = public.amb_sou_revisao());
  if not found then raise exception 'Envio não encontrado ou já decidido.'; end if;
end $$;
grant execute on function public.amb_recusar_envio(uuid, text) to authenticated;

-- Desfaz uma aprovação: estorna o que caiu (tarefa e relâmpago) e volta para análise.
create or replace function public.amb_desfazer_envio(_envio_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare e public.amb_envios; v_total integer;
begin
  if not public.is_amb_operator() then raise exception 'Só a Lagun desfaz.'; end if;
  select * into e from public.amb_envios where id = _envio_id for update;
  if e.id is null or e.status = 'analise' then raise exception 'Nada para desfazer.'; end if;
  if not exists (select 1 from public.ambassadors where user_id = e.ambassador_id and revisao = public.amb_sou_revisao()) then raise exception 'Envio não encontrado.'; end if;
  select coalesce(sum(coins), 0) into v_total from public.amb_coins_mov where envio_id = e.id and tipo in ('tarefa', 'relampago');
  if v_total > 0 then
    insert into public.amb_coins_mov (ambassador_id, tipo, descricao, event_id, envio_id, coins, coins_nivel, detalhe)
    values (e.ambassador_id, 'estorno', 'Aprovação desfeita', e.event_id, e.id, -v_total,
            -(select coalesce(sum(coins_nivel), 0) from public.amb_coins_mov where envio_id = e.id and tipo in ('tarefa', 'relampago'))::int,
            jsonb_build_object('por', auth.uid()));
  end if;
  -- Libera a chave para poder aprovar de novo.
  update public.amb_coins_mov set chave = null where envio_id = e.id and chave is not null;
  update public.amb_envios set status = 'analise', coins = null, motivo = null, revisado_por = null, revisado_em = null where id = e.id;
  perform public.amb_atualizar_nivel(e.ambassador_id);
end $$;
grant execute on function public.amb_desfazer_envio(uuid) to authenticated;

-- ── Portaria: check-in (QR do ingresso) e amigo validado ───────────────────
-- Paga o check-in, o "chegou cedo" (até 0h30 da noite do evento), e a indicação da amiga no 1º check-in.
create or replace function public.amb_registrar_checkin(_ambassador_id uuid, _event_id uuid, _em timestamptz default now(), _via text default 'qr')
returns json language plpgsql security definer set search_path = public as $$
declare
  v_ev record; v_check uuid; v_c integer := 0; v_cedo integer := 0; v_ind integer := 0; v_ref uuid; v_limite timestamptz;
  v_ate text := coalesce(public.amb_cfg('limites')->>'cedo_ate', '00:30'); v_rel record; v_base integer; v_primeiro boolean;
begin
  if not public.is_amb_operator() then raise exception 'Só a portaria registra check-in.'; end if;
  if not public.amb_e_embaixadora(_ambassador_id) then raise exception 'Embaixadora não está ativa.'; end if;
  select id, nome, data into v_ev from public.lagun_events where id = _event_id;
  if v_ev.id is null then raise exception 'Evento não encontrado.'; end if;
  v_primeiro := not exists (select 1 from public.amb_checkins where ambassador_id = _ambassador_id);
  insert into public.amb_checkins (ambassador_id, event_id, at, via) values (_ambassador_id, _event_id, coalesce(_em, now()), coalesce(_via, 'qr'))
  on conflict (ambassador_id, event_id) do nothing returning id into v_check;
  if v_check is null then return json_build_object('ja_tinha', true); end if;
  v_base := public.amb_valor_tarefa('checkin', _event_id);
  v_c := public.amb_creditar(_ambassador_id, 'presenca', 'Check-in na festa', v_base, _event_id, null, 'checkin:' || _event_id,
                             jsonb_build_object('evento', v_ev.nome, 'hora', to_char(coalesce(_em, now()) at time zone 'America/Sao_Paulo', 'HH24:MI')));
  select * into v_rel from public.amb_relampago_extra(_ambassador_id, _event_id, 'checkin', coalesce(_em, now()), v_base);
  if v_rel.relampago_id is not null then
    perform public.amb_creditar(_ambassador_id, 'relampago', 'Bônus relâmpago: ' || v_rel.nome, v_rel.extra, _event_id, null,
                                'relampago:' || v_rel.relampago_id || ':checkin:' || _event_id, null, v_rel.relampago_id);
  end if;
  -- Chegou cedo: até 0h30 do dia seguinte ao dia do evento (horário de Brasília).
  if v_ev.data is not null then
    v_limite := ((v_ev.data + 1)::text || ' ' || v_ate)::timestamp at time zone 'America/Sao_Paulo';
    if coalesce(_em, now()) <= v_limite then
      v_base := public.amb_valor_tarefa('cedo', _event_id);
      v_cedo := public.amb_creditar(_ambassador_id, 'presenca', 'Chegou até ' || replace(v_ate, ':', 'h'), v_base, _event_id, null, 'cedo:' || _event_id);
      select * into v_rel from public.amb_relampago_extra(_ambassador_id, _event_id, 'cedo', coalesce(_em, now()), v_base);
      if v_rel.relampago_id is not null then
        perform public.amb_creditar(_ambassador_id, 'relampago', 'Bônus relâmpago: ' || v_rel.nome, v_rel.extra, _event_id, null,
                                    'relampago:' || v_rel.relampago_id || ':cedo:' || _event_id, null, v_rel.relampago_id);
      end if;
    end if;
  end if;
  -- Indique uma amiga: paga quem indicou, no 1º check-in da amiga.
  if v_primeiro then
    select referred_by into v_ref from public.ambassadors where user_id = _ambassador_id;
    if v_ref is not null and public.amb_e_embaixadora(v_ref) then
      v_ind := public.amb_creditar(v_ref, 'bonus', 'Indique uma amiga', coalesce((public.amb_cfg('bonus')->>'indicacao')::int, 300),
                                   null, null, 'indicacao:' || _ambassador_id);
    end if;
  end if;
  return json_build_object('checkin', v_c, 'cedo', v_cedo, 'indicacao', v_ind);
end $$;
grant execute on function public.amb_registrar_checkin(uuid, uuid, timestamptz, text) to authenticated;

-- O check-in antigo (fast-pass) passa a usar a regra nova.
create or replace function public.amb_checkin(_ambassador_id uuid, _event_id uuid, _via text default 'fastpass')
returns uuid language plpgsql security definer set search_path = public as $$
declare r json;
begin
  r := public.amb_registrar_checkin(_ambassador_id, _event_id, now(), coalesce(_via, 'fastpass'));
  if (r->>'ja_tinha')::boolean then return null; end if;
  return (select id from public.amb_checkins where ambassador_id = _ambassador_id and event_id = _event_id);
end $$;
grant execute on function public.amb_checkin(uuid, uuid, text) to authenticated;

create or replace function public.amb_registrar_amigo(_ambassador_id uuid, _event_id uuid, _ingresso_ref text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer; v_id uuid; v_max integer := coalesce((public.amb_cfg('limites')->>'amigos_por_evento')::int, 5); v_base integer; v_rel record; v_c integer;
begin
  if not public.is_amb_operator() then raise exception 'Só a portaria valida amigos.'; end if;
  if coalesce(trim(_ingresso_ref), '') = '' then raise exception 'Informe o ingresso do amigo.'; end if;
  insert into public.amb_amigos (ambassador_id, event_id, ingresso_ref) values (_ambassador_id, _event_id, trim(_ingresso_ref))
  on conflict (event_id, ingresso_ref) do nothing returning id into v_id;
  if v_id is null then return 0; end if;
  select count(*) into v_n from public.amb_amigos where ambassador_id = _ambassador_id and event_id = _event_id;
  if v_n > v_max then return 0; end if;
  v_base := public.amb_valor_tarefa('amigo', _event_id);
  v_c := public.amb_creditar(_ambassador_id, 'presenca', 'Amigo com ingresso do seu link', v_base, _event_id, null, 'amigo:' || v_id);
  select * into v_rel from public.amb_relampago_extra(_ambassador_id, _event_id, 'amigo', now(), v_base);
  if v_rel.relampago_id is not null then
    v_c := v_c + public.amb_creditar(_ambassador_id, 'relampago', 'Bônus relâmpago: ' || v_rel.nome, v_rel.extra, _event_id, null,
                                     'relampago:' || v_rel.relampago_id || ':amigo:' || v_id, null, v_rel.relampago_id);
  end if;
  return v_c;
end $$;
grant execute on function public.amb_registrar_amigo(uuid, uuid, text) to authenticated;

-- Ajuste manual (operador): crédito ou débito com motivo.
create or replace function public.amb_ajustar_coins(_ambassador_id uuid, _coins integer, _motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_amb_operator() then raise exception 'Só a Lagun ajusta coins.'; end if;
  if coalesce(_coins, 0) = 0 or coalesce(trim(_motivo), '') = '' then raise exception 'Informe os coins e o motivo.'; end if;
  if not exists (select 1 from public.ambassadors where user_id = _ambassador_id and revisao = public.amb_sou_revisao()) then raise exception 'Embaixadora não encontrada.'; end if;
  insert into public.amb_coins_mov (ambassador_id, tipo, descricao, coins, coins_nivel, detalhe)
  values (_ambassador_id, 'ajuste', trim(_motivo), _coins, greatest(_coins, 0), jsonb_build_object('por', auth.uid()));
  perform public.amb_atualizar_nivel(_ambassador_id);
end $$;
grant execute on function public.amb_ajustar_coins(uuid, integer, text) to authenticated;

-- ── Saldo e resumo para o app ──────────────────────────────────────────────
create or replace function public.amb_saldo(_user_id uuid default auth.uid())
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(coins), 0)::int from public.amb_coins_mov
   where ambassador_id = _user_id and (_user_id = auth.uid() or public.is_amb_operator())
$$;
grant execute on function public.amb_saldo(uuid) to authenticated;

-- Tudo que a Início precisa numa ida só.
create or replace function public.amb_meu_resumo()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); a public.ambassadors; v_12m integer; v_semana text := public.amb_semana(now());
  v_meta integer := coalesce((public.amb_cfg('bonus')->>'desafio_meta')::int, 3); v_reels timestamptz;
begin
  select * into a from public.ambassadors where user_id = v_uid;
  if a.user_id is null then raise exception 'Cadastro de embaixadora não encontrado.'; end if;
  v_12m := public.amb_ganhos_12m(v_uid);
  select max(criado_em) into v_reels from public.amb_envios where ambassador_id = v_uid and tarefa = 'reels' and status <> 'recusado';
  return json_build_object(
    'nome', a.nome, 'instagram', a.instagram, 'foto_url', a.foto_url, 'nivel', public.amb_nivel_por_coins(v_12m),
    'card_code', a.card_code, 'joined_at', a.joined_at, 'link_venda', a.link_venda,
    'saldo', public.amb_saldo(v_uid), 'ganhos_12m', v_12m, 'ganhos_mes', public.amb_ganhos_mes(v_uid),
    'ganhos_total', (select coalesce(sum(coins), 0) from public.amb_coins_mov where ambassador_id = v_uid and coins > 0 and tipo <> 'estorno'),
    'resgatados_total', (select coalesce(-sum(coins), 0) from public.amb_coins_mov where ambassador_id = v_uid and tipo in ('resgate', 'consumo', 'saque')),
    'desafio', json_build_object(
      'meta', v_meta, 'premio', coalesce((public.amb_cfg('bonus')->>'desafio_premio')::int, 150),
      'feitos', (select count(*) from public.amb_envios where ambassador_id = v_uid and tarefa like 'story_%' and status <> 'recusado' and public.amb_semana(criado_em) = v_semana),
      'pago', exists (select 1 from public.amb_coins_mov where ambassador_id = v_uid and chave = 'desafio:' || v_semana),
      'termina_em', (date_trunc('week', now() at time zone 'America/Sao_Paulo') + interval '7 days') at time zone 'America/Sao_Paulo'),
    'reels_liberado_em', case when v_reels is null then null else v_reels + make_interval(days => coalesce((public.amb_cfg('limites')->>'reels_intervalo_dias')::int, 60)) end,
    'checkins_mes', (select count(*) from public.amb_checkins where ambassador_id = v_uid
                      and date_trunc('month', at at time zone 'America/Sao_Paulo') = date_trunc('month', now() at time zone 'America/Sao_Paulo'))
  );
end $$;
grant execute on function public.amb_meu_resumo() to authenticated;

-- Ranking do mês: só o pódio + quanto falta para passar a 3ª. Nome curto (primeiro nome).
create or replace function public.amb_ranking(_mes date default null)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_mes date := coalesce(_mes, date_trunc('month', now() at time zone 'America/Sao_Paulo')::date);
  v_rev boolean := public.amb_sou_revisao(); v_top json; v_eu integer; v_terceira integer; v_pos integer;
begin
  if not (public.amb_e_embaixadora() or public.is_amb_operator()) then raise exception 'Só para o clube.'; end if;
  with g as (
    select a.user_id, split_part(trim(a.nome), ' ', 1) as nome, a.foto_url, public.amb_ganhos_mes(a.user_id, v_mes) as coins
      from public.ambassadors a where a.status = 'active' and a.revisao = v_rev
  ), r as (select *, row_number() over (order by coins desc, nome) as pos from g where coins > 0)
  select json_agg(json_build_object('posicao', pos, 'nome', nome, 'foto_url', foto_url, 'coins', coins, 'sou_eu', user_id = auth.uid()) order by pos)
    into v_top from r where pos <= 3;
  v_eu := public.amb_ganhos_mes(auth.uid(), v_mes);
  select coins into v_terceira from (
    select public.amb_ganhos_mes(a.user_id, v_mes) as coins from public.ambassadors a
     where a.status = 'active' and a.revisao = v_rev and a.user_id <> auth.uid() order by 1 desc offset 2 limit 1) x;
  select count(*) + 1 into v_pos from public.ambassadors a
   where a.status = 'active' and a.revisao = v_rev and public.amb_ganhos_mes(a.user_id, v_mes) > v_eu;
  return json_build_object(
    'mes', v_mes,
    'fecha_em', ((v_mes + interval '1 month') - interval '1 minute')::timestamp at time zone 'America/Sao_Paulo',
    'top', coalesce(v_top, '[]'::json),
    'eu', json_build_object('coins', v_eu, 'posicao', v_pos, 'no_podio', v_pos <= 3,
                            'faltam_terceira', case when v_pos <= 3 then 0 else greatest(1, coalesce(v_terceira, 0) - v_eu + 1) end),
    'premios', coalesce((select json_agg(json_build_object('posicao', posicao, 'titulo', titulo, 'descricao', descricao) order by posicao)
                           from public.amb_premiacoes where mes = v_mes and revisao = v_rev), '[]'::json)
  );
end $$;
grant execute on function public.amb_ranking(date) to authenticated;

-- ── Loja: resgatar (sem trava de nível), usar coins no consumo, saque ──────
create or replace function public.amb_resgatar(_item_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); i public.amb_store_items; v_saldo integer; v_id uuid; v_cod text;
begin
  if not public.amb_e_embaixadora(v_uid) then raise exception 'Seu acesso ao clube não está ativo.'; end if;
  perform pg_advisory_xact_lock(hashtext('amb-saldo:' || v_uid));
  select * into i from public.amb_store_items where id = _item_id and active for update;
  if i.id is null or i.revisao is distinct from public.amb_sou_revisao() then raise exception 'Prêmio não encontrado.'; end if;
  if i.stock is not null and i.stock <= 0 then raise exception 'Esse prêmio acabou.'; end if;
  v_saldo := public.amb_saldo(v_uid);
  if v_saldo < i.cost then raise exception 'Faltam % coins.', i.cost - v_saldo; end if;
  v_cod := 'LGN-' || upper(substr(md5(gen_random_uuid()::text), 1, 4)) || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));
  insert into public.amb_redemptions (ambassador_id, item_id, cost, status, codigo) values (v_uid, i.id, i.cost, 'reserved', v_cod) returning id into v_id;
  insert into public.amb_coins_mov (ambassador_id, tipo, descricao, coins, detalhe)
  values (v_uid, 'resgate', i.title || ' resgatado', -i.cost, jsonb_build_object('item', i.id, 'resgate', v_id, 'codigo', v_cod));
  if i.stock is not null then update public.amb_store_items set stock = stock - 1 where id = i.id; end if;
  return v_id;
end $$;
grant execute on function public.amb_resgatar(uuid) to authenticated;

create or replace function public.amb_entregar_resgate(_redemption_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_amb_operator() then raise exception 'Só a Lagun marca entregue.'; end if;
  update public.amb_redemptions r set status = 'used', used_at = now(), entregue_por = auth.uid()
   where r.id = _redemption_id and r.status = 'reserved'
     and exists (select 1 from public.ambassadors a where a.user_id = r.ambassador_id and a.revisao = public.amb_sou_revisao());
  if not found then raise exception 'Resgate não encontrado ou já entregue.'; end if;
end $$;
grant execute on function public.amb_entregar_resgate(uuid) to authenticated;

-- Cancelar resgate devolve os coins.
create or replace function public.amb_cancelar_resgate(_redemption_id uuid, _motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r public.amb_redemptions;
begin
  if not public.is_amb_operator() then raise exception 'Só a Lagun cancela resgates.'; end if;
  select * into r from public.amb_redemptions where id = _redemption_id and status = 'reserved' for update;
  if r.id is null or not exists (select 1 from public.ambassadors a where a.user_id = r.ambassador_id and a.revisao = public.amb_sou_revisao()) then
    raise exception 'Resgate não encontrado ou já entregue.';
  end if;
  update public.amb_redemptions set status = 'cancelled' where id = r.id;
  insert into public.amb_coins_mov (ambassador_id, tipo, descricao, coins, detalhe)
  values (r.ambassador_id, 'estorno', 'Resgate cancelado' || coalesce(': ' || nullif(trim(_motivo), ''), ''), r.cost, jsonb_build_object('resgate', r.id));
  update public.amb_store_items set stock = stock + 1 where id = r.item_id and stock is not null;
end $$;
grant execute on function public.amb_cancelar_resgate(uuid, text) to authenticated;

create or replace function public.amb_usar_coins_consumo(_coins integer)
returns json language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_saldo integer; v_reais numeric; v_id uuid;
begin
  if not public.amb_e_embaixadora(v_uid) then raise exception 'Seu acesso ao clube não está ativo.'; end if;
  if coalesce(_coins, 0) < 10 then raise exception 'Use pelo menos 10 coins.'; end if;
  perform pg_advisory_xact_lock(hashtext('amb-saldo:' || v_uid));
  v_saldo := public.amb_saldo(v_uid);
  if v_saldo < _coins then raise exception 'Faltam % coins.', _coins - v_saldo; end if;
  v_reais := round(_coins * coalesce((public.amb_cfg('coin_reais'))::numeric, 0.10), 2);
  insert into public.amb_consumo_creditos (ambassador_id, coins, reais) values (v_uid, _coins, v_reais) returning id into v_id;
  insert into public.amb_coins_mov (ambassador_id, tipo, descricao, coins, detalhe)
  values (v_uid, 'consumo', 'Crédito no cartão de consumo', -_coins, jsonb_build_object('credito', v_id, 'reais', v_reais));
  return json_build_object('id', v_id, 'reais', v_reais);
end $$;
grant execute on function public.amb_usar_coins_consumo(integer) to authenticated;

create or replace function public.amb_pedir_saque(_coins integer)
returns json language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s jsonb := public.amb_cfg('saque'); a public.ambassadors; v_saldo integer; v_reais numeric; v_id uuid;
begin
  if not coalesce((s->>'ligado')::boolean, false) then raise exception 'A troca por dinheiro ainda não está liberada.'; end if;
  if not public.amb_e_embaixadora(v_uid) then raise exception 'Seu acesso ao clube não está ativo.'; end if;
  select * into a from public.ambassadors where user_id = v_uid;
  if public.amb_ordem_nivel(a.level) < public.amb_ordem_nivel(coalesce(s->>'nivel_min', 'safira')) then raise exception 'Troca por dinheiro só a partir do nível %.', initcap(coalesce(s->>'nivel_min', 'safira')); end if;
  if coalesce(_coins, 0) < coalesce((s->>'minimo')::int, 4000) then raise exception 'Mínimo de % coins.', coalesce((s->>'minimo')::int, 4000); end if;
  if (select count(*) from public.amb_saques where ambassador_id = v_uid and status <> 'recusado'
        and date_trunc('month', criado_em at time zone 'America/Sao_Paulo') = date_trunc('month', now() at time zone 'America/Sao_Paulo')) >= coalesce((s->>'por_mes')::int, 1) then
    raise exception 'Você já pediu a troca deste mês.';
  end if;
  if coalesce(a.pix_key, '') = '' then raise exception 'Cadastre sua chave Pix no perfil.'; end if;
  perform pg_advisory_xact_lock(hashtext('amb-saldo:' || v_uid));
  v_saldo := public.amb_saldo(v_uid);
  if v_saldo < _coins then raise exception 'Faltam % coins.', _coins - v_saldo; end if;
  v_reais := round(_coins * coalesce((s->>'coin_reais')::numeric, 0.05), 2);
  insert into public.amb_saques (ambassador_id, coins, reais, pix_key) values (v_uid, _coins, v_reais, a.pix_key) returning id into v_id;
  insert into public.amb_coins_mov (ambassador_id, tipo, descricao, coins, detalhe)
  values (v_uid, 'saque', 'Troca por dinheiro (Pix)', -_coins, jsonb_build_object('saque', v_id, 'reais', v_reais));
  return json_build_object('id', v_id, 'reais', v_reais);
end $$;
grant execute on function public.amb_pedir_saque(integer) to authenticated;

create or replace function public.amb_decidir_saque(_saque_id uuid, _pago boolean, _motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare s public.amb_saques;
begin
  if not public.is_amb_operator() then raise exception 'Só a Lagun decide saques.'; end if;
  select * into s from public.amb_saques where id = _saque_id and status = 'pedido' for update;
  if s.id is null or not exists (select 1 from public.ambassadors a where a.user_id = s.ambassador_id and a.revisao = public.amb_sou_revisao()) then
    raise exception 'Pedido não encontrado ou já decidido.';
  end if;
  update public.amb_saques set status = case when _pago then 'pago' else 'recusado' end, motivo = nullif(trim(_motivo), ''), decidido_em = now(), decidido_por = auth.uid() where id = s.id;
  if not _pago then
    insert into public.amb_coins_mov (ambassador_id, tipo, descricao, coins, detalhe)
    values (s.ambassador_id, 'estorno', 'Troca por dinheiro recusada' || coalesce(': ' || nullif(trim(_motivo), ''), ''), s.coins, jsonb_build_object('saque', s.id));
  end if;
end $$;
grant execute on function public.amb_decidir_saque(uuid, boolean, text) to authenticated;

-- ── Boas-vindas na aprovação do cadastro ───────────────────────────────────
create or replace function public.amb_aprovar_embaixadora(_user_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare a public.ambassadors; v_bv integer;
begin
  if not public.is_amb_operator() then raise exception 'Só o operador do programa aprova cadastros.'; end if;
  select * into a from public.ambassadors where user_id = _user_id for update;
  if a.user_id is null or a.revisao is distinct from public.amb_sou_revisao() then raise exception 'Cadastro não encontrado.'; end if;
  if a.status = 'active' then raise exception 'Ela já está ativa.'; end if;
  update public.ambassadors set
    status = 'active', status_reason = null,
    joined_at = coalesce(joined_at, (now() at time zone 'America/Sao_Paulo')::date),
    approved_at = coalesce(approved_at, now()), approved_by = coalesce(approved_by, auth.uid()),
    card_code = coalesce(card_code, 'LGN-' || lpad(nextval('public.amb_cartao_seq')::text, 4, '0'))
   where user_id = _user_id returning * into a;
  insert into public.user_roles (user_id, role) values (_user_id, 'ambassador') on conflict do nothing;
  v_bv := public.amb_creditar(_user_id, 'bonus', 'Boas-vindas ao clube', coalesce((public.amb_cfg('bonus')->>'boas_vindas')::int, 300),
                              null, null, 'boasvindas', null, null, true);
  return json_build_object('nome', a.nome, 'phone', a.phone, 'card_code', a.card_code, 'reativada', a.approved_at < now() - interval '1 minute', 'boas_vindas', v_bv);
end $$;
grant execute on function public.amb_aprovar_embaixadora(uuid) to authenticated;

-- Nível agora é calculado: o operador não define mais à mão.
create or replace function public.amb_definir_nivel(_user_id uuid, _level text)
returns void language plpgsql security definer set search_path = public as $$
begin
  raise exception 'O nível é calculado pelos coins dos últimos 12 meses. Use "Ajustar coins" se precisar corrigir.';
end $$;

-- ── Fechamento do mês e recálculo diário ───────────────────────────────────
-- 4 check-ins no mês: pago no fim do mês (roda no dia 1 para o mês anterior).
create or replace function public.amb_fechar_mes(_mes date default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_mes date := coalesce(_mes, (date_trunc('month', now() at time zone 'America/Sao_Paulo') - interval '1 month')::date);
  b jsonb := public.amb_cfg('bonus'); r record; n integer := 0;
begin
  for r in select ambassador_id, count(*) c from public.amb_checkins
            where date_trunc('month', at at time zone 'America/Sao_Paulo')::date = v_mes group by 1
            having count(*) >= coalesce((b->>'checkins_mes_min')::int, 4) loop
    if public.amb_e_embaixadora(r.ambassador_id) and public.amb_creditar(r.ambassador_id, 'bonus', 'Bônus de ' || r.c || ' check-ins no mês',
         coalesce((b->>'checkins_mes_premio')::int, 200), null, null, 'checkins_mes:' || to_char(v_mes, 'YYYY-MM')) > 0 then
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.amb_fechar_mes(date) from public, anon, authenticated;

create or replace function public.amb_recalcular_niveis()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0; v text;
begin
  for r in select user_id, level from public.ambassadors where status = 'active' loop
    v := public.amb_atualizar_nivel(r.user_id);
    if v is distinct from r.level then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.amb_recalcular_niveis() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('amb-vencer-lotes', 'amb-subir-niveis', 'amb-fechar-mes', 'amb-recalcular-niveis');
    perform cron.schedule('amb-fechar-mes', '15 3 1 * *', 'select public.amb_fechar_mes()');
    perform cron.schedule('amb-recalcular-niveis', '20 3 * * *', 'select public.amb_recalcular_niveis()');
  end if;
end $$;

-- ── Relatório do mês (painel) ──────────────────────────────────────────────
create or replace function public.amb_relatorio_mes(_mes date default null)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_mes date := coalesce(_mes, date_trunc('month', now() at time zone 'America/Sao_Paulo')::date);
  v_rev boolean := public.amb_sou_revisao(); v_coin numeric := coalesce((public.amb_cfg('coin_reais'))::numeric, 0.10);
  v_orc numeric := coalesce((public.amb_cfg('orcamento_mensal_reais'))::numeric, 15000); v_dist integer; v_resg integer;
begin
  if not public.is_amb_operator() then raise exception 'Só a Lagun vê o relatório.'; end if;
  select coalesce(sum(m.coins) filter (where m.coins > 0 and m.tipo in ('tarefa', 'presenca', 'bonus', 'relampago', 'ajuste')), 0),
         coalesce(-sum(m.coins) filter (where m.tipo in ('resgate', 'consumo', 'saque')), 0)
    into v_dist, v_resg
    from public.amb_coins_mov m join public.ambassadors a on a.user_id = m.ambassador_id and a.revisao = v_rev
   where date_trunc('month', m.criado_em at time zone 'America/Sao_Paulo')::date = v_mes;
  return json_build_object(
    'mes', v_mes, 'coin_reais', v_coin, 'orcamento_reais', v_orc,
    'distribuidos_coins', v_dist, 'distribuidos_reais', round(v_dist * v_coin, 2),
    'resgatados_coins', v_resg, 'resgatados_reais', round(v_resg * v_coin, 2),
    'passou_orcamento', v_dist * v_coin > v_orc,
    'embaixadoras_ativas', (select count(*) from public.ambassadors where status = 'active' and revisao = v_rev),
    'envios_em_analise', (select count(*) from public.amb_envios e join public.ambassadors a on a.user_id = e.ambassador_id and a.revisao = v_rev where e.status = 'analise'),
    'resgates_a_entregar', (select count(*) from public.amb_redemptions r join public.ambassadors a on a.user_id = r.ambassador_id and a.revisao = v_rev where r.status = 'reserved'),
    'saques_pedidos', (select count(*) from public.amb_saques s join public.ambassadors a on a.user_id = s.ambassador_id and a.revisao = v_rev where s.status = 'pedido')
  );
end $$;
grant execute on function public.amb_relatorio_mes(date) to authenticated;

-- ── Saldo antigo (pontos) vira coins, uma vez ──────────────────────────────
-- Quem tinha pontos válidos nos lotes recebe o mesmo número em coins (ajuste de migração).
insert into public.amb_coins_mov (ambassador_id, tipo, descricao, coins, coins_nivel, chave, detalhe)
select l.ambassador_id, 'ajuste', 'Saldo do programa anterior', sum(l.remaining)::int, sum(l.points)::int, 'migracao:pontos-v1', jsonb_build_object('origem', 'amb_point_lots')
  from public.amb_point_lots l
 where l.remaining > 0 and (l.expires_at is null or l.expires_at > now())
 group by l.ambassador_id
having sum(l.remaining) > 0
on conflict do nothing;
select public.amb_recalcular_niveis();
