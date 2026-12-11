-- Quantidade de pessoas de cada lounge por noite (Guilherme, 02/12/2026):
-- capacidade digitada no evento (sem ela, vale a do catálogo). O mínimo do
-- catálogo nunca passa da capacidade da noite.
alter table public.lagun_evento_lounges add column if not exists capacidade int;
alter table public.lagun_evento_lounges drop constraint if exists lagun_evento_lounges_capacidade_ok;
alter table public.lagun_evento_lounges add constraint lagun_evento_lounges_capacidade_ok check (capacidade is null or capacidade between 1 and 100);

-- Reserva: mesma função de antes, só passando a usar a capacidade da noite.
CREATE OR REPLACE FUNCTION public.lagun_lounge_reserva_calcula()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_preco numeric(12,2);
  v_capacidade int;
  v_minimo int;
  v_pontos int;
begin
  select coalesce(el.preco, l.preco), coalesce(el.capacidade, l.capacidade), least(l.minimo, coalesce(el.capacidade, l.capacidade)) into v_preco, v_capacidade, v_minimo
    from public.lagun_lounges l
    left join public.lagun_evento_lounges el on el.lounge_id = l.id and el.event_id = new.event_id
   where l.id = new.lounge_id and l.ativo;
  if v_preco is null then raise exception 'Lounge indisponível.'; end if;
  if exists (select 1 from public.lagun_evento_lounges where event_id = new.event_id)
     and not exists (select 1 from public.lagun_evento_lounges where event_id = new.event_id and lounge_id = new.lounge_id) then
    raise exception 'Esse lounge não abre nessa noite.';
  end if;
  if new.pessoas > v_capacidade then raise exception 'Esse lounge recebe até % pessoas.', v_capacidade; end if;
  if new.pessoas < v_minimo then raise exception 'Esse lounge é a partir de % pessoas.', v_minimo; end if;
  new.preco := v_preco;
  if new.origem in ('whatsapp', 'site') then
    new.sinal := v_preco;
    new.desconto := 0;
    new.pago := v_preco;
    return new;
  end if;
  new.sinal := round(v_preco * 0.5, 2);
  select coalesce(sum(pontos), 0) into v_pontos from public.lagun_clube_pontos where cliente_id = new.cliente_id;
  new.desconto := case when v_pontos >= 1000 then round(new.sinal * 0.10, 2) else 0 end;
  new.pago := new.sinal - new.desconto;
  return new;
end $function$;
