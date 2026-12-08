-- Portaria dos donos (2026-12-08): a leitura devolve o id da embaixadora (para validar amigo dela)
-- e uma lista de quem entrou na noite com nome, nível e foto, para quem passa em amb_pode_portaria().
-- O dono não lê a tabela ambassadors: só o que a portaria precisa, por estas funções.

create or replace function public.amb_checkin_por_codigo(_codigo text, _event_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_card text; v_hash text; a public.ambassadors; r json;
begin
  if not public.amb_pode_portaria() then raise exception 'Só a portaria registra check-in.'; end if;
  if coalesce(_codigo, '') !~ '^LGN-FP:[^:]+:[0-9a-f]{12}$' then raise exception 'QR inválido.'; end if;
  v_card := split_part(_codigo, ':', 2);
  v_hash := split_part(_codigo, ':', 3);
  select * into a from public.ambassadors
   where (card_code = v_card or left(user_id::text, 8) = v_card) and revisao = public.amb_sou_revisao()
   limit 1;
  if a.user_id is null then raise exception 'Embaixadora não encontrada.'; end if;
  if left(md5(a.user_id::text || ':' || _event_id::text || ':' || a.qr_salt::text), 12) <> v_hash then
    raise exception 'Esse QR não é desta noite.';
  end if;
  if a.status <> 'active' then raise exception 'Acesso de % está pausado.', split_part(a.nome, ' ', 1); end if;
  r := public.amb_registrar_checkin(a.user_id, _event_id, now(), 'qr');
  return json_build_object('ambassador_id', a.user_id, 'nome', a.nome, 'nivel', a.level, 'foto_url', a.foto_url,
                           'vantagens', (select n->>'vantagens' from jsonb_array_elements(public.amb_cfg('niveis')) n where n->>'id' = a.level),
                           'resultado', r);
end $$;
grant execute on function public.amb_checkin_por_codigo(text, uuid) to authenticated;

create or replace function public.amb_portaria_noite(_event_id uuid)
returns table (ambassador_id uuid, nome text, nivel text, foto_url text, entrou_em timestamptz, via text, amigos integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.amb_pode_portaria() then raise exception 'Só a portaria vê quem entrou.'; end if;
  return query
    select a.user_id, a.nome, a.level, a.foto_url, c.at, c.via,
           (select count(*)::int from public.amb_amigos m where m.ambassador_id = a.user_id and m.event_id = _event_id)
      from public.amb_checkins c join public.ambassadors a on a.user_id = c.ambassador_id
     where c.event_id = _event_id and a.revisao = public.amb_sou_revisao()
     order by c.at desc;
end $$;
grant execute on function public.amb_portaria_noite(uuid) to authenticated;
