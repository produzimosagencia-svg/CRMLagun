-- 2026-12-22: o app dos sócios contava pedido "descartado" (compra não concluída) como venda,
-- porque a regra só excluía cancelado e estornado. Passa a valer a mesma regra do painel, do
-- resumo e do bot (lagun_zig_totais etc.): só pedido finalizado. Bate com /tickets da Zig.
create or replace function public.soc_pedido_valido(_status text)
returns boolean language sql immutable as $$
  select lower(trim(coalesce(_status, ''))) = 'finalizado'
$$;
