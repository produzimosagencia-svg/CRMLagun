-- Dados fictícios do Clube de Embaixadoras v2 para a conta de revisão da Apple (2026-12-08).
-- Só linhas marcadas como revisão (a operação real nunca vê). Pode rodar de novo sem duplicar.
-- 1. Eventos com tarefas: tipo dos próximos eventos como na especificação do Bruno
--    (Mc Tuto nacional, De Férias regional; B.O De Sempre e The Last Dance com valores de nacional).
update public.lagun_events set amb_tipo = 'nacional' where amb_tipo is null and data = '2026-12-11' and nome ilike 'Mc Tuto%';
update public.lagun_events set amb_tipo = 'regional' where amb_tipo is null and data = '2026-12-12' and nome ilike 'De f%rias%';
update public.lagun_events set amb_tipo = 'nacional' where amb_tipo is null and data = '2026-12-18' and nome ilike 'B.O%';
update public.lagun_events set amb_tipo = 'nacional' where amb_tipo is null and data = '2026-12-25' and nome ilike 'The Last Dance%';

-- 2. Loja de revisão no modelo novo (valor em R$ → coins).
update public.amb_store_items set valor_reais = 90,  categoria = 'restaurante', marca = 'Lagun', title = 'Jantar para 2 no lounge' where id = '18e56145-84c1-43e8-8913-e6fe7cd798a4' and revisao;
update public.amb_store_items set valor_reais = 60,  categoria = 'lagun',       marca = 'Lagun', title = 'Consumo na boate', vira_consumo = true where id = '661729a3-2b8f-4e80-ba54-604e2b61f365' and revisao;
update public.amb_store_items set valor_reais = 120, categoria = 'lagun',       marca = 'Lagun', title = 'Ingressos na boate (2)' where id = '95edbc18-9238-4ccb-9fc7-232ef1c3923e' and revisao;
update public.amb_store_items set valor_reais = 240, categoria = 'beleza',      marca = 'Spa Exemplo', title = 'Day spa' where id = '87adca69-c4cc-4531-ad02-ef4de5627ebb' and revisao;
update public.amb_store_items set valor_reais = 200, categoria = 'academia',    marca = 'Academia Exemplo', title = 'Passe livre 1 mês' where id = '089f68f1-ff78-43df-b192-3bad20b545e1' and revisao;
update public.amb_store_items set valor_reais = 40,  categoria = 'roupa',       marca = 'Lagun', title = 'Camiseta Lagun' where id = 'f12a6123-92f4-419f-839f-824a92e0a368' and revisao;

-- 3. Premiação do mês (revisão).
insert into public.amb_premiacoes (mes, posicao, titulo, descricao, revisao) values
  ('2026-12-01', 1, 'Voucher de R$ 800', 'Pra escolher o que quiser numa loja parceira', true),
  ('2026-12-01', 2, 'Jantar para 2', 'Menu completo com drinks', true),
  ('2026-12-01', 3, 'Espumante na Lagun', '1 garrafa na festa que escolher em janeiro', true)
on conflict do nothing;

-- 4. Posts da casa (revisão) nos dois primeiros eventos.
insert into public.amb_evento_posts (event_id, url, titulo, ordem, revisao)
select e.id, 'https://www.instagram.com/lagunvix/', 'Post da Lagun ' || o, o, true
  from public.lagun_events e cross join generate_series(1, 2) o
 where e.data in ('2026-12-11', '2026-12-12') and e.amb_tipo is not null
on conflict do nothing;

-- 5. Histórico fictício da Bia Revisão (1.250 coins de saldo, Bronze).
do $$
declare v_bia uuid; v_ev uuid;
begin
  select user_id into v_bia from public.ambassadors where revisao and nome = 'Bia Revisão';
  select id into v_ev from public.lagun_events where data = '2026-12-11' and amb_tipo is not null limit 1;
  if v_bia is null then return; end if;
  insert into public.amb_coins_mov (ambassador_id, criado_em, tipo, descricao, coins, coins_nivel, chave) values
    (v_bia, '2026-12-01 21:00-03', 'bonus',    'Boas-vindas ao clube',      300, 300, 'revisao:boasvindas'),
    (v_bia, '2026-12-03 22:10-03', 'tarefa',   'Story do flyer',            120, 120, 'revisao:t1'),
    (v_bia, '2026-12-04 23:40-03', 'presenca', 'Check-in na festa',         100, 100, 'revisao:t2'),
    (v_bia, '2026-12-04 23:41-03', 'presenca', 'Chegou até 0h30',            50,  50, 'revisao:t3'),
    (v_bia, '2026-12-05 20:00-03', 'tarefa',   'Story com vídeo do evento', 200, 200, 'revisao:t4'),
    (v_bia, '2026-12-06 19:00-03', 'bonus',    'Desafio da semana',         150, 150, 'revisao:t5'),
    (v_bia, '2026-12-06 19:30-03', 'ajuste',   'Saldo inicial de demonstração', 630, 630, 'revisao:t6')
  on conflict do nothing;
  if v_ev is not null then
    insert into public.amb_envios (ambassador_id, event_id, tarefa, provas, status, criado_em)
    values (v_bia, v_ev, 'story_link', array[v_bia::text || '/revisao-exemplo.jpg'], 'analise', now())
    on conflict do nothing;
  end if;
  perform public.amb_atualizar_nivel(v_bia);
end $$;
