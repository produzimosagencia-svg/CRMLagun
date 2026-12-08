// Troca por dinheiro: liga/desliga e regras (amb_config.saque) e fila de pedidos (amb_saques).
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Save, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { confirmDialog } from '@/components/ConfirmDialog';
import { db, rpc, lerConfig, gravarConfig, coins, reais, dataHora, limparErro, nomeNivel, NIVEIS_ORDEM, type Config } from './base';
import { Bloco, CampoNumero, Carregando, Erro, Etiqueta, EtiquetaNivel } from './ui';

interface Saque {
  id: string; coins: number; reais: number; pix_key: string | null; status: 'pedido' | 'pago' | 'recusado'; motivo: string | null;
  criado_em: string; decidido_em: string | null; ambassadors: { nome: string; phone: string; level: string } | null;
}

export default function Saques() {
  const [regra, setRegra] = useState<Config['saque'] | null>(null);
  const [orig, setOrig] = useState<Config['saque'] | null>(null);
  const [lista, setLista] = useState<Saque[]>([]);
  const [filtro, setFiltro] = useState<'pedido' | 'pago' | 'recusado'>('pedido');
  const [recusando, setRecusando] = useState<Saque | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const [c, { data, error }] = await Promise.all([
        lerConfig(),
        db.from('amb_saques').select('id, coins, reais, pix_key, status, motivo, criado_em, decidido_em, ambassadors(nome, phone, level)')
          .eq('status', filtro).order('criado_em', { ascending: filtro === 'pedido' }).limit(200),
      ]);
      if (error) throw new Error(limparErro(error.message));
      setRegra(c.saque); setOrig(c.saque);
      setLista((data ?? []) as unknown as Saque[]);
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [filtro]);
  useEffect(() => { carregar(); }, [carregar]);

  async function ligar(v: boolean) {
    const ok = await confirmDialog({
      title: v ? 'Ligar a troca por dinheiro' : 'Desligar a troca por dinheiro',
      description: v
        ? 'O Bruno ia validar com o contador antes de liberar. Confirme que isso já foi feito. Com a troca ligada, embaixadoras a partir do nível mínimo podem pedir Pix pelo app.'
        : 'Novos pedidos ficam bloqueados no app. Pedidos já feitos continuam na fila para pagar ou recusar.',
      confirmText: v ? 'Ligar' : 'Desligar',
      destructive: v,
    });
    if (!ok) return;
    try {
      await gravarConfig('saque', { ligado: v }, true);
      toast.success(v ? 'Troca por dinheiro ligada.' : 'Troca por dinheiro desligada.');
      carregar();
    } catch (e) { toast.error((e as Error).message); }
  }

  async function salvarRegra() {
    if (!regra) return;
    if (!(regra.coin_reais > 0 && regra.coin_reais <= 1)) { toast.error('Valor do coin na troca: entre R$ 0,01 e R$ 1,00.'); return; }
    if (!(Number.isInteger(regra.minimo) && regra.minimo > 0)) { toast.error('Mínimo: número inteiro de coins.'); return; }
    if (!(Number.isInteger(regra.por_mes) && regra.por_mes >= 1)) { toast.error('Pedidos por mês: 1 ou mais.'); return; }
    const ok = await confirmDialog({
      title: 'Salvar regras da troca',
      description: `1 coin = ${reais(regra.coin_reais)} em Pix, mínimo de ${coins(regra.minimo)} coins, a partir do nível ${nomeNivel(regra.nivel_min)}, ${regra.por_mes} pedido(s) por mês.`,
      confirmText: 'Salvar',
    });
    if (!ok) return;
    try {
      await gravarConfig('saque', { coin_reais: regra.coin_reais, minimo: regra.minimo, nivel_min: regra.nivel_min, por_mes: regra.por_mes }, true);
      toast.success('Regras salvas.');
      carregar();
    } catch (e) { toast.error((e as Error).message); }
  }

  async function pagar(s: Saque) {
    const ok = await confirmDialog({
      title: 'Marcar como pago',
      description: `Você já fez o Pix de ${reais(s.reais)} para ${s.ambassadors?.nome ?? ''}${s.pix_key ? ` (chave ${s.pix_key})` : ''}? Isso só registra o pagamento: o Pix é feito fora do sistema.`,
      confirmText: 'Já paguei',
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await rpc('amb_decidir_saque', { _saque_id: s.id, _pago: true, _motivo: null });
      toast.success('Pagamento registrado.');
      setLista((l) => l.filter((x) => x.id !== s.id));
    } catch (e) { toast.error((e as Error).message); } finally { setOcupado(false); }
  }

  async function recusar() {
    if (!recusando) return;
    if (!motivo.trim()) { toast.error('Escreva o motivo.'); return; }
    setOcupado(true);
    try {
      await rpc('amb_decidir_saque', { _saque_id: recusando.id, _pago: false, _motivo: motivo.trim() });
      toast.success(`Recusado. ${coins(recusando.coins)} coins voltaram para ela.`);
      setLista((l) => l.filter((x) => x.id !== recusando.id));
      setRecusando(null); setMotivo('');
    } catch (e) { toast.error((e as Error).message); } finally { setOcupado(false); }
  }

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!regra || !orig) return <Carregando />;
  const mudou = JSON.stringify({ ...regra, ligado: orig.ligado }) !== JSON.stringify(orig);

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-500" />
        <p>O Bruno vai validar a troca por dinheiro com o contador antes de liberar. Deixe desligado até essa confirmação.</p>
      </div>

      <Bloco titulo="Liga e desliga" acoes={<label className="flex items-center gap-2 text-sm font-medium"><Switch checked={orig.ligado} onCheckedChange={ligar} />{orig.ligado ? 'Ligada' : 'Desligada'}</label>}>
        <div className="grid gap-3 sm:grid-cols-4">
          <CampoNumero rotulo="1 coin vale no Pix" valor={regra.coin_reais} passo={0.01} sufixo="R$" onChange={(v) => setRegra({ ...regra, coin_reais: v === '' ? NaN : v })} ajuda="Metade da loja na especificação (R$ 0,05)." />
          <CampoNumero rotulo="Mínimo por pedido" valor={regra.minimo} sufixo="coins" onChange={(v) => setRegra({ ...regra, minimo: v === '' ? NaN : v })} ajuda={`${reais(regra.minimo * regra.coin_reais)} no mínimo.`} />
          <label className="block space-y-1">
            <span className="text-xs text-muted-foreground">A partir do nível</span>
            <select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={regra.nivel_min} onChange={(e) => setRegra({ ...regra, nivel_min: e.target.value })}>
              {NIVEIS_ORDEM.map((n) => <option key={n} value={n}>{nomeNivel(n)}</option>)}
            </select>
          </label>
          <CampoNumero rotulo="Pedidos por mês" valor={regra.por_mes} min={1} onChange={(v) => setRegra({ ...regra, por_mes: v === '' ? NaN : v })} />
        </div>
        <Button variant="outline" disabled={!mudou} onClick={salvarRegra}><Save size={14} className="mr-1" />Salvar regras</Button>
      </Bloco>

      <Bloco titulo="Pedidos" descricao="Os coins saem do saldo dela na hora do pedido. Recusar devolve.">
        <div className="inline-flex rounded-lg border p-0.5">
          {([['pedido', 'A pagar'], ['pago', 'Pagos'], ['recusado', 'Recusados']] as const).map(([v, n]) => (
            <button key={v} onClick={() => setFiltro(v)} className={`rounded-md px-3 py-1.5 text-sm ${filtro === v ? 'bg-muted font-medium' : 'text-muted-foreground'}`}>{n}</button>
          ))}
        </div>
        {lista.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum pedido aqui.</p> : (
          <div className="space-y-2">
            {lista.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                <div className="space-y-0.5">
                  <p className="font-medium flex items-center gap-2">{s.ambassadors?.nome} <EtiquetaNivel nivel={s.ambassadors?.level} /></p>
                  <p className="text-muted-foreground"><strong className="text-foreground">{reais(s.reais)}</strong> · {coins(s.coins)} coins · Pix: {s.pix_key || 'sem chave'}</p>
                  <p className="text-xs text-muted-foreground">Pedido em {dataHora(s.criado_em)}{s.decidido_em ? ` · decidido em ${dataHora(s.decidido_em)}` : ''}{s.motivo ? ` · ${s.motivo}` : ''}</p>
                </div>
                {s.status === 'pedido' ? (
                  <div className="flex gap-2">
                    <Button size="sm" disabled={ocupado} onClick={() => pagar(s)}><Check size={13} className="mr-1" />Pago</Button>
                    <Button size="sm" variant="outline" disabled={ocupado} onClick={() => { setRecusando(s); setMotivo(''); }}><X size={13} className="mr-1" />Recusar</Button>
                  </div>
                ) : <Etiqueta tom={s.status === 'pago' ? 'verde' : 'vermelho'}>{s.status === 'pago' ? 'Pago' : 'Recusado'}</Etiqueta>}
              </div>
            ))}
          </div>
        )}
      </Bloco>

      <Dialog open={!!recusando} onOpenChange={(o) => { if (!o) setRecusando(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recusar troca por dinheiro</DialogTitle>
            <DialogDescription>{recusando && `${recusando.ambassadors?.nome}: os ${coins(recusando.coins)} coins voltam para o saldo dela.`}</DialogDescription>
          </DialogHeader>
          <Textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (ela vê no histórico)" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecusando(null)}>Voltar</Button>
            <Button variant="destructive" disabled={ocupado || !motivo.trim()} onClick={recusar}>Recusar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
