// Valores: tabela de coins das tarefas, teto, valor do coin, bônus, limites, níveis, orçamento e contato (amb_config).
import { useCallback, useEffect, useState } from 'react';
import { Save, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { confirmDialog } from '@/components/ConfirmDialog';
import { lerConfig, gravarConfig, reais, coins, TAREFAS_TODAS, TAREFA_NOME, NIVEL_COR, type Config } from './base';
import { Bloco, CampoNumero, Carregando, Erro } from './ui';

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const num = (v: number | '') => (v === '' ? NaN : Number(v));

export default function Valores() {
  const [orig, setOrig] = useState<Config | null>(null);
  const [f, setF] = useState<Config | null>(null);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const c = await lerConfig();
      // Garante as 11 tarefas na tabela, mesmo se alguma chave faltar no banco.
      for (const k of TAREFAS_TODAS) c.tarefas[k] ??= { nacional: 0, regional: 0, titulo: TAREFA_NOME[k] };
      setOrig(structuredClone(c));
      setF(c);
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!f || !orig) return <Carregando />;

  const set = (patch: Partial<Config>) => setF({ ...f, ...patch });
  const setTarefa = (k: string, campo: 'nacional' | 'regional' | 'titulo', v: number | string) =>
    set({ tarefas: { ...f.tarefas, [k]: { ...f.tarefas[k], [campo]: v } } });
  const setNivel = (i: number, campo: 'nome' | 'min' | 'bonus' | 'vantagens', v: number | string) =>
    set({ niveis: f.niveis.map((n, j) => (j === i ? { ...n, [campo]: v } : n)) });

  function validar(): string | null {
    if (!(f.coin_reais > 0 && f.coin_reais <= 10)) return 'Valor do coin precisa ser maior que zero (ex.: 0,10).';
    if (!Number.isInteger(f.teto_mensal) || f.teto_mensal < 0) return 'Teto mensal precisa ser um número inteiro de coins.';
    if (!(f.orcamento_mensal_reais >= 0)) return 'Orçamento mensal inválido.';
    for (const k of TAREFAS_TODAS) {
      const t = f.tarefas[k];
      for (const c of ['nacional', 'regional'] as const) {
        if (!Number.isInteger(Number(t[c])) || Number(t[c]) < 0) return `${TAREFA_NOME[k]}: valor ${c} precisa ser inteiro, zero ou mais.`;
      }
      if (!String(t.titulo ?? '').trim()) return `${TAREFA_NOME[k]}: o título não pode ficar vazio (é o que ela lê no app).`;
    }
    const l = f.limites;
    if (!(l.posts_por_evento >= 1 && l.posts_por_evento <= 3)) return 'Posts da casa por evento: de 1 a 3.';
    if (!(l.amigos_por_evento >= 0 && l.amigos_por_evento <= 50)) return 'Amigos por evento: de 0 a 50.';
    if (!(l.reels_intervalo_dias >= 0 && l.reels_intervalo_dias <= 365)) return 'Intervalo do reels: de 0 a 365 dias.';
    if (!/^\d{2}:\d{2}$/.test(l.cedo_ate)) return 'Horário do "chegou cedo" no formato 00:30.';
    for (const [k, v] of Object.entries(f.bonus)) if (!Number.isInteger(Number(v)) || Number(v) < 0) return `Bônus "${k}" precisa ser inteiro, zero ou mais.`;
    if (f.niveis.length !== 7) return 'A configuração precisa ter os 7 níveis.';
    if (Number(f.niveis[0].min) !== 0) return 'O primeiro nível (Bronze) começa em 0 coin.';
    for (let i = 0; i < f.niveis.length; i++) {
      const n = f.niveis[i];
      if (!String(n.nome).trim()) return 'Todo nível precisa de nome.';
      if (!(Number(n.bonus) >= 0 && Number(n.bonus) <= 100)) return `${n.nome}: bônus de 0 a 100%.`;
      if (i > 0 && !(Number(n.min) > Number(f.niveis[i - 1].min))) return `${n.nome}: o mínimo precisa ser maior que o do nível anterior.`;
    }
    const w = (f.contato.whatsapp ?? '').replace(/\D/g, '');
    if (w && (w.length < 10 || w.length > 13)) return 'WhatsApp de contato: DDD + número (com ou sem 55).';
    return null;
  }

  async function salvar() {
    const msg = validar();
    if (msg) { toast.error(msg); return; }
    const contato = { whatsapp: (f.contato.whatsapp ?? '').replace(/\D/g, '') || null };
    const niveis = f.niveis.map((n) => ({ ...n, min: Number(n.min), bonus: Number(n.bonus) }));
    const tarefas = Object.fromEntries(Object.entries(f.tarefas).map(([k, t]) => [k, { ...t, nacional: Number(t.nacional), regional: Number(t.regional), titulo: String(t.titulo).trim() }]));
    const bonusSemDesafio = { boas_vindas: f.bonus.boas_vindas, indicacao: f.bonus.indicacao, checkins_mes_min: f.bonus.checkins_mes_min, checkins_mes_premio: f.bonus.checkins_mes_premio };
    const bonusOrig = { boas_vindas: orig.bonus.boas_vindas, indicacao: orig.bonus.indicacao, checkins_mes_min: orig.bonus.checkins_mes_min, checkins_mes_premio: orig.bonus.checkins_mes_premio };

    const mudancas: { chave: string; rotulo: string; valor: unknown; mesclar?: boolean }[] = [];
    if (f.coin_reais !== orig.coin_reais) mudancas.push({ chave: 'coin_reais', rotulo: `Valor do coin: ${reais(orig.coin_reais)} para ${reais(f.coin_reais)}`, valor: f.coin_reais });
    if (f.teto_mensal !== orig.teto_mensal) mudancas.push({ chave: 'teto_mensal', rotulo: `Teto mensal: ${coins(orig.teto_mensal)} para ${coins(f.teto_mensal)} coins`, valor: f.teto_mensal });
    if (f.orcamento_mensal_reais !== orig.orcamento_mensal_reais) mudancas.push({ chave: 'orcamento_mensal_reais', rotulo: `Orçamento: ${reais(orig.orcamento_mensal_reais)} para ${reais(f.orcamento_mensal_reais)}`, valor: f.orcamento_mensal_reais });
    if (!igual(tarefas, orig.tarefas)) {
      const quais = TAREFAS_TODAS.filter((k) => !igual(tarefas[k], orig.tarefas[k])).map((k) => TAREFA_NOME[k]);
      mudancas.push({ chave: 'tarefas', rotulo: `Tabela de tarefas (${quais.join(', ')})`, valor: tarefas });
    }
    if (!igual(f.limites, orig.limites)) mudancas.push({ chave: 'limites', rotulo: 'Limites', valor: f.limites, mesclar: true });
    if (!igual(bonusSemDesafio, bonusOrig)) mudancas.push({ chave: 'bonus', rotulo: 'Bônus (boas-vindas, indicação, check-ins do mês)', valor: bonusSemDesafio, mesclar: true });
    if (!igual(niveis, orig.niveis)) mudancas.push({ chave: 'niveis', rotulo: 'Níveis', valor: niveis });
    if (!igual(contato, { whatsapp: orig.contato.whatsapp ?? null })) mudancas.push({ chave: 'contato', rotulo: 'WhatsApp de contato', valor: contato, mesclar: true });

    if (!mudancas.length) { toast.info('Nada mudou.'); return; }
    const ok = await confirmDialog({
      title: 'Salvar valores do clube',
      description: `Muda: ${mudancas.map((m) => m.rotulo).join('; ')}. Vale na hora para todas as embaixadoras; o que já caiu no saldo não muda.${
        mudancas.some((m) => m.chave === 'coin_reais') ? ' O preço em coins dos itens da loja só muda quando o item for salvo de novo (ou em Loja e resgates, botão Recalcular preços).' : ''}${
        mudancas.some((m) => m.chave === 'niveis') ? ' Os níveis das meninas são recalculados toda madrugada (ou a cada novo crédito).' : ''}`,
      confirmText: 'Salvar',
    });
    if (!ok) return;
    setSalvando(true);
    try {
      for (const m of mudancas) await gravarConfig(m.chave, m.valor, m.mesclar);
      toast.success('Valores salvos.');
      await carregar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  const sujo = !igual(f, orig);
  const regionalX15 = () => set({
    tarefas: Object.fromEntries(Object.entries(f.tarefas).map(([k, t]) =>
      [k, (k === 'cedo' || k === 'amigo') ? t : { ...t, regional: Math.round((Number(t.nacional) * 1.5) / 5) * 5 }])),
  });

  return (
    <div className="space-y-5 pb-20">
      <Bloco titulo="Coin, teto e orçamento">
        <div className="grid gap-3 sm:grid-cols-3">
          <CampoNumero rotulo="Valor de 1 coin em prêmio" valor={f.coin_reais} passo={0.01} min={0.01} sufixo="R$"
            onChange={(v) => set({ coin_reais: num(v) })} ajuda={`1 coin = ${reais(f.coin_reais)}. Preço na loja = valor em R$ ÷ ${reais(f.coin_reais)}.`} />
          <CampoNumero rotulo="Teto mensal por embaixadora" valor={f.teto_mensal} min={0} sufixo="coins"
            onChange={(v) => set({ teto_mensal: num(v) })} ajuda="Passou disso, continua subindo de nível, mas não acumula no mês." />
          <CampoNumero rotulo="Orçamento de prêmios do mês" valor={f.orcamento_mensal_reais} min={0} sufixo="R$"
            onChange={(v) => set({ orcamento_mensal_reais: num(v) })} ajuda="A visão geral avisa quando os coins distribuídos passam disso." />
        </div>
      </Bloco>

      <Bloco titulo="Tarefas: quanto vale cada uma" descricao="Cada tarefa vale 1 vez por evento (comentar e compartilhar: 1 vez por post). O bônus do nível é somado em cima."
        acoes={<Button variant="outline" size="sm" onClick={regionalX15}><Wand2 size={14} className="mr-1" />Regional = Nacional x 1,5</Button>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr><th className="py-2 pr-3">Tarefa (título que aparece no app)</th><th className="py-2 pr-3 w-28">Nacional</th><th className="py-2 w-28">Regional</th></tr>
            </thead>
            <tbody>
              {TAREFAS_TODAS.map((k) => (
                <tr key={k} className="border-t">
                  <td className="py-2 pr-3"><Input value={f.tarefas[k].titulo ?? ''} onChange={(e) => setTarefa(k, 'titulo', e.target.value)} /></td>
                  <td className="py-2 pr-3"><Input type="number" min={0} value={f.tarefas[k].nacional} onChange={(e) => setTarefa(k, 'nacional', Number(e.target.value))} /></td>
                  <td className="py-2"><Input type="number" min={0} value={f.tarefas[k].regional} onChange={(e) => setTarefa(k, 'regional', Number(e.target.value))} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloco>

      <Bloco titulo="Limites">
        <div className="grid gap-3 sm:grid-cols-4">
          <CampoNumero rotulo="Posts da casa por evento" valor={f.limites.posts_por_evento} min={1} max={3} onChange={(v) => set({ limites: { ...f.limites, posts_por_evento: num(v) } })} />
          <CampoNumero rotulo="Amigos pagos por evento" valor={f.limites.amigos_por_evento} min={0} onChange={(v) => set({ limites: { ...f.limites, amigos_por_evento: num(v) } })} />
          <CampoNumero rotulo="Reels: 1 a cada" valor={f.limites.reels_intervalo_dias} min={0} sufixo="dias" onChange={(v) => set({ limites: { ...f.limites, reels_intervalo_dias: num(v) } })} />
          <label className="block space-y-1">
            <span className="text-xs text-muted-foreground">Chegou cedo: check-in até</span>
            <Input type="time" value={f.limites.cedo_ate} onChange={(e) => set({ limites: { ...f.limites, cedo_ate: e.target.value } })} />
            <span className="block text-[11px] text-muted-foreground">Da madrugada seguinte ao dia do evento.</span>
          </label>
        </div>
      </Bloco>

      <Bloco titulo="Bônus" descricao="O desafio da semana fica na aba Desafio da semana.">
        <div className="grid gap-3 sm:grid-cols-4">
          <CampoNumero rotulo="Boas-vindas (na aprovação do cadastro)" valor={f.bonus.boas_vindas} min={0} sufixo="coins" onChange={(v) => set({ bonus: { ...f.bonus, boas_vindas: num(v) } })} />
          <CampoNumero rotulo="Indique uma amiga (1º check-in dela)" valor={f.bonus.indicacao} min={0} sufixo="coins" onChange={(v) => set({ bonus: { ...f.bonus, indicacao: num(v) } })} />
          <CampoNumero rotulo="Check-ins no mês para ganhar" valor={f.bonus.checkins_mes_min} min={1} onChange={(v) => set({ bonus: { ...f.bonus, checkins_mes_min: num(v) } })} />
          <CampoNumero rotulo="Prêmio dos check-ins do mês" valor={f.bonus.checkins_mes_premio} min={0} sufixo="coins" onChange={(v) => set({ bonus: { ...f.bonus, checkins_mes_premio: num(v) } })} />
        </div>
      </Bloco>

      <Bloco titulo="Níveis" descricao="Nível = coins ganhos nos últimos 12 meses. Gastar na loja não derruba. O bônus % entra em tudo que ela ganha (menos boas-vindas).">
        <div className="space-y-3">
          {f.niveis.map((n, i) => (
            <div key={n.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[140px_130px_100px_1fr]">
              <label className="block space-y-1">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="h-2.5 w-2.5 rounded-full" style={{ background: n.cor || NIVEL_COR[n.id] }} />Nome</span>
                <Input value={n.nome} onChange={(e) => setNivel(i, 'nome', e.target.value)} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-muted-foreground">Mínimo (12 meses)</span>
                <Input type="number" min={0} disabled={i === 0} value={n.min} onChange={(e) => setNivel(i, 'min', Number(e.target.value))} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-muted-foreground">Bônus %</span>
                <Input type="number" min={0} max={100} value={n.bonus} onChange={(e) => setNivel(i, 'bonus', Number(e.target.value))} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-muted-foreground">Vantagens na Lagun</span>
                <Textarea rows={2} value={n.vantagens} onChange={(e) => setNivel(i, 'vantagens', e.target.value)} />
              </label>
            </div>
          ))}
        </div>
      </Bloco>

      <Bloco titulo="Contato" descricao='Número do botão "Fale com a Lagun" no app.'>
        <div className="max-w-xs">
          <Input value={f.contato.whatsapp ?? ''} placeholder="27 99999-9999" onChange={(e) => set({ contato: { whatsapp: e.target.value } })} />
        </div>
      </Bloco>

      <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-end gap-2 rounded-xl border bg-background/95 p-3 backdrop-blur">
        {sujo && <span className="mr-auto text-sm text-amber-500">Alterações não salvas</span>}
        <Button variant="outline" disabled={!sujo || salvando} onClick={() => setF(structuredClone(orig))}>Descartar</Button>
        <Button disabled={!sujo || salvando} onClick={salvar}><Save size={14} className="mr-1" />Salvar valores</Button>
      </div>
    </div>
  );
}
