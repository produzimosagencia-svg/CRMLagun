-- Valor de consumação de cada lounge na noite (Guilherme, 02/12/2026): o
-- valor cheio é o preço e a consumação é quanto dá para consumir dentro dele
-- (ex.: R$ 5.000 com R$ 3.000 de consumação). Digitado no evento junto do preço.
alter table public.lagun_evento_lounges add column if not exists consumo numeric(12,2);
alter table public.lagun_evento_lounges drop constraint if exists lagun_evento_lounges_consumo_ok;
alter table public.lagun_evento_lounges add constraint lagun_evento_lounges_consumo_ok
  check (consumo is null or (consumo >= 0 and consumo <= preco));
