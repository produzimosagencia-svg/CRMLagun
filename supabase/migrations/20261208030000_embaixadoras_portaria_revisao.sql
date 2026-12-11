-- Portaria do clube na conta de revisão da Apple (2026-12-08): o revisor precisa conseguir abrir a
-- tela nova (regra 2.3.1, nada escondido da revisão). As funções da portaria já filtram pelo "mundo"
-- (revisão só enxerga embaixadoras de revisão), então o dono de revisão pode usar sem ver dado real.
create or replace function public.amb_pode_portaria(_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_amb_operator(_user_id)
      or exists (select 1 from public.lagun_admin_acessos where user_id = _user_id and cargo = 'administrador')
$$;
grant execute on function public.amb_pode_portaria(uuid) to authenticated;
