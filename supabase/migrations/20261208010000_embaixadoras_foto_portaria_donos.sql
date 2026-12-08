-- Clube de Embaixadoras v2 (2026-12-08), pedidos do Guilherme:
-- 1. Vídeo do reels até 50 MB (o limite do projeto; "não vai passar disso").
-- 2. Foto de perfil: qualquer embaixadora sobe a própria foto (bucket público amb-fotos, pasta <uid>/),
--    e o ranking mostra para as outras.
-- 3. Portaria: os donos (administradores do app Lagun Administração) também leem o QR e registram
--    check-in e amigo, além do operador do programa.

update storage.buckets set file_size_limit = 52428800 where id in ('amb-comprovacoes', 'amb-arquivos');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('amb-fotos', 'amb-fotos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
drop policy if exists "Embaixadora sobe a própria foto" on storage.objects;
create policy "Embaixadora sobe a própria foto" on storage.objects for insert to authenticated
  with check (bucket_id = 'amb-fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Embaixadora troca a própria foto" on storage.objects;
create policy "Embaixadora troca a própria foto" on storage.objects for update to authenticated
  using (bucket_id = 'amb-fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Embaixadora apaga a própria foto" on storage.objects;
create policy "Embaixadora apaga a própria foto" on storage.objects for delete to authenticated
  using (bucket_id = 'amb-fotos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Quem pode fazer a portaria do clube: operador do programa ou administrador (dono) do app Lagun Administração.
create or replace function public.amb_pode_portaria(_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_amb_operator(_user_id)
      or (exists (select 1 from public.lagun_admin_acessos where user_id = _user_id and cargo = 'administrador')
          and not public.amb_sou_revisao())
$$;
grant execute on function public.amb_pode_portaria(uuid) to authenticated;

create or replace function public.amb_registrar_checkin(_ambassador_id uuid, _event_id uuid, _em timestamptz default now(), _via text default 'qr')
returns json language plpgsql security definer set search_path = public as $$
declare
  v_ev record; v_check uuid; v_c integer := 0; v_cedo integer := 0; v_ind integer := 0; v_ref uuid; v_limite timestamptz;
  v_ate text := coalesce(public.amb_cfg('limites')->>'cedo_ate', '00:30'); v_rel record; v_base integer; v_primeiro boolean;
begin
  if not public.amb_pode_portaria() then raise exception 'Só a portaria registra check-in.'; end if;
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

create or replace function public.amb_registrar_amigo(_ambassador_id uuid, _event_id uuid, _ingresso_ref text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer; v_id uuid; v_max integer := coalesce((public.amb_cfg('limites')->>'amigos_por_evento')::int, 5); v_base integer; v_rel record; v_c integer;
begin
  if not public.amb_pode_portaria() then raise exception 'Só a portaria valida amigos.'; end if;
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
  return json_build_object('nome', a.nome, 'nivel', a.level, 'foto_url', a.foto_url,
                           'vantagens', (select n->>'vantagens' from jsonb_array_elements(public.amb_cfg('niveis')) n where n->>'id' = a.level),
                           'resultado', r);
end $$;
grant execute on function public.amb_checkin_por_codigo(text, uuid) to authenticated;

-- Os donos precisam ver as noites e quem entrou (leitura) para a tela da portaria.
drop policy if exists "Portaria lê os check-ins do clube" on public.amb_checkins;
create policy "Portaria lê os check-ins do clube" on public.amb_checkins for select to authenticated
  using (public.amb_pode_portaria());
