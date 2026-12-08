-- Clube de Embaixadoras v2 (2026-12-07), complemento da 20261207220000.
-- 1. Vídeo do reels: o bucket dos prints passa a aceitar vídeo (até 200 MB).
-- 2. Portaria: check-in pelo código do QR da embaixadora (o mesmo "LGN-FP:..." do fast-pass, que muda
--    por noite). A leitura confere o código e chama amb_registrar_checkin (coins da noite).
-- 3. Arquivos que a Lagun sobe no painel (arte, moldura, vídeo do evento, logo de parceiro, arte do
--    relâmpago): bucket público amb-arquivos, só o operador grava.

update storage.buckets
   set file_size_limit = 209715200,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'video/mp4', 'video/quicktime']
 where id = 'amb-comprovacoes';

insert into storage.buckets (id, name, public, file_size_limit)
values ('amb-arquivos', 'amb-arquivos', true, 209715200)
on conflict (id) do update set public = true, file_size_limit = 209715200;
drop policy if exists "Operador do programa sobe arquivos" on storage.objects;
create policy "Operador do programa sobe arquivos" on storage.objects for insert to authenticated
  with check (bucket_id = 'amb-arquivos' and public.is_amb_operator());
drop policy if exists "Operador do programa troca arquivos" on storage.objects;
create policy "Operador do programa troca arquivos" on storage.objects for update to authenticated
  using (bucket_id = 'amb-arquivos' and public.is_amb_operator());

-- Lê o QR na portaria: devolve quem é e registra o check-in da noite.
create or replace function public.amb_checkin_por_codigo(_codigo text, _event_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_card text; v_hash text; a public.ambassadors; r json;
begin
  if not public.is_amb_operator() then raise exception 'Só a portaria registra check-in.'; end if;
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

-- Foto de perfil da embaixadora: ela mesma pode trocar foto_url e link_venda é da Lagun.
create or replace function public.amb_protege_cadastro() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_amb_operator() or auth.uid() is null then new.updated_at := now(); return new; end if;
  if new.instagram is distinct from old.instagram then new.instagram_verified := false; new.instagram_followers := null;
  else new.instagram_verified := old.instagram_verified; new.instagram_followers := old.instagram_followers; end if;
  new.level := old.level; new.status := old.status; new.status_reason := old.status_reason; new.card_code := old.card_code;
  new.qr_salt := old.qr_salt; new.joined_at := old.joined_at; new.approved_at := old.approved_at; new.approved_by := old.approved_by;
  new.nome := old.nome; new.phone := old.phone; new.birth_date := old.birth_date; new.cpf := old.cpf;
  new.referred_by := old.referred_by; new.referred_by_text := old.referred_by_text; new.user_id := old.user_id;
  new.link_venda := old.link_venda;
  new.created_at := old.created_at; new.updated_at := now();
  return new;
end $$;
