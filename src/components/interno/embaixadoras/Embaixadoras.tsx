// Embaixadoras: nível, saldo, ganhos, status; aprovar, bloquear, ajustar coins, extrato, envios e link de venda.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, UserCheck, UserX, Coins, Link2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { confirmDialog } from '@/components/ConfirmDialog';
import {
  db, rpc, buscarTudo, coins, dataHora, dataCurta, mesAtual, mesBrasilia, limparErro, TIPO_MOV, TAREFA_NOME, type Embaixadora, type Mov,
} from './base';
import { Carregando, Erro, Etiqueta, EtiquetaNivel, Indicador, Vazio } from './ui';

const STATUS: Record<string, { nome: string; tom: 'verde' | 'amarelo' | 'vermelho' }> = {
  active: { nome: 'Ativa', tom: 'verde' }, pending: { nome: 'Pendente', tom: 'amarelo' }, blocked: { nome: 'Bloqueada', tom: 'vermelho' },
};
const GANHO = new Set(['tarefa', 'presenca', 'bonus', 'relampago']);
const COLS = 'user_id, nome, phone, instagram, level, status, status_reason, joined_at, created_at, card_code, foto_url, link_venda, pix_key, referred_by, referred_by_text, birth_date, instagram_followers';

interface Totais { saldo: number; mes: number; m12: number }

export default function Embaixadoras() {
  const [lista, setLista] = useState<Embaixadora[] | null>(null);
  const [totais, setTotais] = useState<Record<string, Totais>>({});
  const [filtro, setFiltro] = useState<'todas' | 'active' | 'pending' | 'blocked'>('todas');
  const [busca, setBusca] = useState('');
  const [aberta, setAberta] = useState<Embaixadora | null>(null);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const [{ data, error }, movs] = await Promise.all([
        db.from('ambassadors').select(COLS).order('nome'),
        buscarTudo<Mov>((de, ate) => db.from('amb_coins_mov').select('ambassador_id, coins, coins_nivel, tipo, criado_em').range(de, ate)),
      ]);
      if (error) throw new Error(limparErro(error.message));
      const mes = mesAtual();
      const corte12 = Date.now() - 365 * 86400_000;
      const t: Record<string, Totais> = {};
      for (const m of movs) {
        const x = (t[m.ambassador_id] ??= { saldo: 0, mes: 0, m12: 0 });
        x.saldo += Number(m.coins);
        if (Number(m.coins) > 0 && GANHO.has(m.tipo) && mesBrasilia(m.criado_em) === mes) x.mes += Number(m.coins);
        if (new Date(m.criado_em).getTime() > corte12) x.m12 += Number(m.coins_nivel);
      }
      setTotais(t);
      setLista((data ?? []) as Embaixadora[]);
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const contagem = useMemo(() => {
    const c = { todas: 0, active: 0, pending: 0, blocked: 0 };
    for (const a of lista ?? []) { c.todas++; c[a.status as 'active']++; }
    return c;
  }, [lista]);

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!lista) return <Carregando />;

  const b = busca.trim().toLowerCase();
  const visiveis = lista
    .filter((a) => filtro === 'todas' || a.status === filtro)
    .filter((a) => !b || a.nome.toLowerCase().includes(b) || (a.instagram ?? '').toLowerCase().includes(b) || (a.card_code ?? '').toLowerCase().includes(b) || a.phone.includes(b.replace(/\D/g, '') || '§'))
    .sort((x, y) => (x.status === 'pending' ? -1 : 0) - (y.status === 'pending' ? -1 : 0));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border p-0.5">
          {([['todas', 'Todas'], ['pending', 'Pendentes'], ['active', 'Ativas'], ['blocked', 'Bloqueadas']] as const).map(([v, n]) => (
            <button key={v} onClick={() => setFiltro(v)} className={`rounded-md px-3 py-1.5 text-sm ${filtro === v ? 'bg-muted font-medium' : 'text-muted-foreground'}`}>
              {n} <span className="text-xs text-muted-foreground">{contagem[v]}</span>
            </button>
          ))}
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, @, cartão ou telefone" className="h-9 w-64 pl-8" />
        </div>
      </div>

      {visiveis.length === 0 ? <Vazio>Nenhuma embaixadora aqui.</Vazio> : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground border-b">
              <tr>
                <th className="p-3">Embaixadora</th><th className="p-3">Nível</th><th className="p-3 text-right">Saldo</th>
                <th className="p-3 text-right">Ganhos no mês</th><th className="p-3 text-right">12 meses</th><th className="p-3">Status</th><th className="p-3">Entrada</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((a) => {
                const t = totais[a.user_id] ?? { saldo: 0, mes: 0, m12: 0 };
                const s = STATUS[a.status] ?? { nome: a.status, tom: 'amarelo' as const };
                return (
                  <tr key={a.user_id} className="border-b last:border-0 cursor-pointer hover:bg-muted/30" onClick={() => setAberta(a)}>
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        {a.foto_url ? <img src={a.foto_url} alt="" className="h-8 w-8 rounded-full object-cover" /> : <div className="h-8 w-8 rounded-full bg-muted" />}
                        <div className="min-w-0">
                          <p className="font-medium truncate">{a.nome}</p>
                          <p className="text-xs text-muted-foreground truncate">{a.instagram ? `@${a.instagram.replace(/^@/, '')}` : 'sem Instagram'}{a.card_code ? ` · ${a.card_code}` : ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3"><EtiquetaNivel nivel={a.level} /></td>
                    <td className="p-3 text-right tabular-nums font-medium">{coins(t.saldo)}</td>
                    <td className="p-3 text-right tabular-nums">{coins(t.mes)}</td>
                    <td className="p-3 text-right tabular-nums">{coins(t.m12)}</td>
                    <td className="p-3"><Etiqueta tom={s.tom}>{s.nome}</Etiqueta></td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">{a.joined_at ? dataCurta(a.joined_at) + '/' + a.joined_at.slice(2, 4) : `pediu ${dataHora(a.created_at)}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Detalhe a={aberta} totais={aberta ? totais[aberta.user_id] : undefined} onFechar={() => setAberta(null)}
        onMudou={(nova) => { if (nova) setAberta(nova); carregar(); }} />
    </div>
  );
}

interface MovDet { id: string; criado_em: string; tipo: string; descricao: string; coins: number; coins_nivel: number; lagun_events: { nome: string } | null }
interface EnvioDet { id: string; tarefa: string; status: string; coins: number | null; motivo: string | null; criado_em: string; lagun_events: { nome: string; data: string } | null }

function Detalhe({ a, totais, onFechar, onMudou }: { a: Embaixadora | null; totais?: Totais; onFechar: () => void; onMudou: (nova?: Embaixadora) => void }) {
  const [aba, setAba] = useState<'extrato' | 'envios' | 'dados'>('extrato');
  const [movs, setMovs] = useState<MovDet[] | null>(null);
  const [envios, setEnvios] = useState<EnvioDet[] | null>(null);
  const [link, setLink] = useState('');
  const [ajuste, setAjuste] = useState<number | ''>('');
  const [motivoAjuste, setMotivoAjuste] = useState('');
  const [motivoBloqueio, setMotivoBloqueio] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const id = a?.user_id;

  useEffect(() => {
    if (!id) return;
    setAba('extrato'); setMovs(null); setEnvios(null); setAjuste(''); setMotivoAjuste(''); setMotivoBloqueio('');
    setLink(a?.link_venda ?? '');
    let vivo = true;
    Promise.all([
      db.from('amb_coins_mov').select('id, criado_em, tipo, descricao, coins, coins_nivel, lagun_events(nome)').eq('ambassador_id', id).order('criado_em', { ascending: false }).limit(300),
      db.from('amb_envios').select('id, tarefa, status, coins, motivo, criado_em, lagun_events(nome, data)').eq('ambassador_id', id).order('criado_em', { ascending: false }).limit(200),
    ]).then(([m, e]) => {
      if (!vivo) return;
      setMovs((m.data ?? []) as unknown as MovDet[]);
      setEnvios((e.data ?? []) as unknown as EnvioDet[]);
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!a) return null;
  const primeiro = a.nome.split(' ')[0];

  async function aprovar() {
    const ok = await confirmDialog({
      title: a.status === 'blocked' ? 'Reativar embaixadora' : 'Aprovar cadastro',
      description: a.status === 'blocked'
        ? `${a.nome} volta a ter acesso ao clube. O saldo dela continua o mesmo.`
        : `${a.nome} entra no clube e ganha os coins de boas-vindas.`,
      confirmText: a.status === 'blocked' ? 'Reativar' : 'Aprovar',
    });
    if (!ok) return;
    setOcupado(true);
    try {
      const r = await rpc<{ card_code: string; boas_vindas?: number }>('amb_aprovar_embaixadora', { _user_id: a.user_id });
      toast.success(`${primeiro} está ativa (cartão ${r.card_code})${r.boas_vindas ? ` e ganhou +${coins(r.boas_vindas)} coins de boas-vindas` : ''}.`);
      onMudou({ ...a, status: 'active', card_code: r.card_code });
    } catch (e) { toast.error((e as Error).message); } finally { setOcupado(false); }
  }

  async function bloquear() {
    const ok = await confirmDialog({ title: 'Bloquear embaixadora', description: `${a.nome} perde o acesso ao app do clube. Nada é apagado: saldo e histórico ficam guardados e dá para reativar depois.`, confirmText: 'Bloquear', destructive: true });
    if (!ok) return;
    setOcupado(true);
    try {
      await rpc('amb_bloquear_embaixadora', { _user_id: a.user_id, _motivo: motivoBloqueio.trim() || null });
      toast.success(`${primeiro} foi bloqueada.`);
      onMudou({ ...a, status: 'blocked', status_reason: motivoBloqueio.trim() || null });
    } catch (e) { toast.error((e as Error).message); } finally { setOcupado(false); }
  }

  async function ajustar() {
    const n = Number(ajuste);
    if (!Number.isInteger(n) || n === 0) { toast.error('Informe os coins (negativo para tirar).'); return; }
    if (!motivoAjuste.trim()) { toast.error('Escreva o motivo: ela vê no histórico.'); return; }
    const ok = await confirmDialog({
      title: 'Ajustar coins',
      description: `${n > 0 ? 'Dar' : 'Tirar'} ${coins(Math.abs(n))} coins ${n > 0 ? 'para' : 'de'} ${a.nome}. Motivo: "${motivoAjuste.trim()}". Ajuste positivo conta para o nível, mas não para o ranking nem para o teto do mês.`,
      confirmText: 'Ajustar', destructive: n < 0,
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await rpc('amb_ajustar_coins', { _ambassador_id: a.user_id, _coins: n, _motivo: motivoAjuste.trim() });
      toast.success('Ajuste lançado.');
      setAjuste(''); setMotivoAjuste('');
      const { data } = await db.from('amb_coins_mov').select('id, criado_em, tipo, descricao, coins, coins_nivel, lagun_events(nome)').eq('ambassador_id', a.user_id).order('criado_em', { ascending: false }).limit(300);
      setMovs((data ?? []) as unknown as MovDet[]);
      onMudou();
    } catch (e) { toast.error((e as Error).message); } finally { setOcupado(false); }
  }

  async function salvarLink() {
    const v = link.trim();
    if (v && !/^https?:\/\//i.test(v)) { toast.error('Cole o link completo (https://...).'); return; }
    const { error } = await db.from('ambassadors').update({ link_venda: v || null }).eq('user_id', a.user_id);
    if (error) { toast.error(limparErro(error.message)); return; }
    toast.success('Link de venda salvo.');
    onMudou({ ...a, link_venda: v || null });
  }

  const t = totais ?? { saldo: 0, mes: 0, m12: 0 };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">{a.nome} <EtiquetaNivel nivel={a.level} /> <Etiqueta tom={STATUS[a.status]?.tom ?? 'amarelo'}>{STATUS[a.status]?.nome ?? a.status}</Etiqueta></DialogTitle>
          <DialogDescription>
            {a.instagram ? `@${a.instagram.replace(/^@/, '')}` : 'sem Instagram'}{a.instagram_followers ? ` (${coins(a.instagram_followers)} seguidores)` : ''} · {a.phone}
            {a.card_code ? ` · cartão ${a.card_code}` : ''}{a.status_reason ? ` · motivo: ${a.status_reason}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2">
          <Indicador rotulo="Saldo" valor={coins(t.saldo)} />
          <Indicador rotulo="Ganhos no mês" valor={coins(t.mes)} />
          <Indicador rotulo="Últimos 12 meses (nível)" valor={coins(t.m12)} />
        </div>

        <div className="flex flex-wrap gap-2">
          {a.status !== 'active' && <Button disabled={ocupado} onClick={aprovar}><UserCheck size={14} className="mr-1" />{a.status === 'blocked' ? 'Reativar' : 'Aprovar cadastro'}</Button>}
          {a.status !== 'blocked' && (
            <div className="flex flex-1 min-w-[260px] gap-2">
              <Input value={motivoBloqueio} onChange={(e) => setMotivoBloqueio(e.target.value)} placeholder="Motivo do bloqueio (opcional)" />
              <Button variant="outline" disabled={ocupado} onClick={bloquear}><UserX size={14} className="mr-1" />Bloquear</Button>
            </div>
          )}
        </div>

        <div className="inline-flex rounded-lg border p-0.5 self-start">
          {([['extrato', 'Extrato'], ['envios', 'Envios'], ['dados', 'Dados e link de venda']] as const).map(([v, n]) => (
            <button key={v} onClick={() => setAba(v)} className={`rounded-md px-3 py-1.5 text-sm ${aba === v ? 'bg-muted font-medium' : 'text-muted-foreground'}`}>{n}</button>
          ))}
        </div>

        {aba === 'extrato' && (
          <div className="space-y-3">
            {a.status === 'active' && (
              <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[120px_1fr_auto]">
                <Input type="number" value={ajuste} placeholder="+100 ou -100" onChange={(e) => setAjuste(e.target.value === '' ? '' : Number(e.target.value))} />
                <Input value={motivoAjuste} onChange={(e) => setMotivoAjuste(e.target.value)} placeholder="Motivo do ajuste (ela vê)" />
                <Button variant="outline" disabled={ocupado} onClick={ajustar}><Coins size={14} className="mr-1" />Ajustar coins</Button>
              </div>
            )}
            {!movs ? <Carregando /> : movs.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma movimentação.</p> : (
              <table className="w-full text-sm">
                <tbody>
                  {movs.map((m) => (
                    <tr key={m.id} className="border-t first:border-0">
                      <td className="py-2 pr-2 whitespace-nowrap text-xs text-muted-foreground">{dataHora(m.criado_em)}</td>
                      <td className="py-2 pr-2"><Etiqueta>{TIPO_MOV[m.tipo] ?? m.tipo}</Etiqueta></td>
                      <td className="py-2 pr-2">{m.descricao}{m.lagun_events ? <span className="text-muted-foreground"> · {m.lagun_events.nome}</span> : null}
                        {m.coins_nivel > m.coins && m.coins >= 0 && <span className="text-xs text-amber-500"> · teto cortou {coins(m.coins_nivel - m.coins)}</span>}</td>
                      <td className={`py-2 text-right tabular-nums font-medium ${m.coins < 0 ? 'text-red-500' : 'text-emerald-500'}`}>{m.coins > 0 ? '+' : ''}{coins(m.coins)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {aba === 'envios' && (!envios ? <Carregando /> : envios.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum envio.</p> : (
          <table className="w-full text-sm">
            <tbody>
              {envios.map((e) => (
                <tr key={e.id} className="border-t first:border-0">
                  <td className="py-2 pr-2 whitespace-nowrap text-xs text-muted-foreground">{dataHora(e.criado_em)}</td>
                  <td className="py-2 pr-2">{TAREFA_NOME[e.tarefa] ?? e.tarefa}<span className="text-muted-foreground"> · {e.lagun_events ? `${dataCurta(e.lagun_events.data)} ${e.lagun_events.nome}` : ''}</span>
                    {e.motivo && <span className="block text-xs text-muted-foreground">Motivo: {e.motivo}</span>}</td>
                  <td className="py-2 text-right">
                    {e.status === 'aprovado' ? <Etiqueta tom="verde">+{coins(e.coins)}</Etiqueta> : e.status === 'recusado' ? <Etiqueta tom="vermelho">Recusado</Etiqueta> : <Etiqueta tom="amarelo">Em análise</Etiqueta>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}

        {aba === 'dados' && (
          <div className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground flex items-center gap-1"><Link2 size={12} />Link de venda dela (ingresso comprado por aqui e validado na portaria conta como amigo)</span>
              <div className="flex gap-2">
                <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://..." />
                <Button variant="outline" onClick={salvarLink}><Save size={14} className="mr-1" />Salvar</Button>
              </div>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <Dado rotulo="Nascimento" valor={a.birth_date ? a.birth_date.split('-').reverse().join('/') : ''} />
              <Dado rotulo="Chave Pix" valor={a.pix_key ?? ''} />
              <Dado rotulo="Indicada por" valor={a.referred_by_text ?? ''} />
              <Dado rotulo="Pediu cadastro em" valor={dataHora(a.created_at)} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-lg border p-2.5">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="truncate">{valor || 'não informado'}</p>
    </div>
  );
}
