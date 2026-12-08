// Bônus Relâmpago (seção 2.3): criar, editar e desligar. A notificação push ainda não sai (só fica gravada).
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { BellOff, Pencil, Plus, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { db, buscarTudo, coins, dataHora, dataCurta, hojeBrasilia, isoParaLocal, localParaIso, limparErro, nomeNivel, NIVEIS_ORDEM, TAREFAS_RELAMPAGO, TAREFA_NOME } from './base';
import { CampoArquivo, Carregando, Erro, Etiqueta, Vazio } from './ui';

interface Relampago {
  id: string; nome: string; event_id: string | null; tarefa: string; tipo: 'multiplicador' | 'fixo'; valor: number; inicio: string; fim: string;
  nivel_min: string; limite_meninas: number | null; limite_coins: number | null; arte_url: string | null; notif_texto: string | null;
  notif_em: string | null; lembrete_1h: boolean; ativo: boolean; criado_em: string;
}
interface Ev { id: string; nome: string; data: string }
type Form = Omit<Relampago, 'id' | 'criado_em' | 'valor' | 'limite_meninas' | 'limite_coins'> & { id?: string; valor: number | ''; limite_meninas: number | ''; limite_coins: number | '' };

const VAZIO: Form = {
  nome: '', event_id: null, tarefa: 'story_link', tipo: 'multiplicador', valor: 2, inicio: '', fim: '', nivel_min: 'bronze',
  limite_meninas: '', limite_coins: '', arte_url: null, notif_texto: '', notif_em: null, lembrete_1h: true, ativo: true,
};

function situacao(r: Relampago): { rotulo: string; tom: 'verde' | 'azul' | 'cinza' | 'vermelho' } {
  const agora = new Date().toISOString();
  if (!r.ativo) return { rotulo: 'Desligado', tom: 'vermelho' };
  if (agora < r.inicio) return { rotulo: 'Agendado', tom: 'azul' };
  if (agora > r.fim) return { rotulo: 'Encerrado', tom: 'cinza' };
  return { rotulo: 'Valendo agora', tom: 'verde' };
}

export default function Relampagos() {
  const [lista, setLista] = useState<Relampago[] | null>(null);
  const [eventos, setEventos] = useState<Ev[]>([]);
  const [uso, setUso] = useState<Record<string, { meninas: number; coins: number }>>({});
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const desde = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
      const [{ data, error }, { data: evs }, movs] = await Promise.all([
        db.from('amb_relampagos').select('*').order('inicio', { ascending: false }).limit(200),
        db.from('lagun_events').select('id, nome, data').gte('data', desde).order('data'),
        buscarTudo<{ relampago_id: string; ambassador_id: string; coins: number }>((de, ate) =>
          db.from('amb_coins_mov').select('relampago_id, ambassador_id, coins').not('relampago_id', 'is', null).range(de, ate)),
      ]);
      if (error) throw new Error(limparErro(error.message));
      setLista((data ?? []) as Relampago[]);
      setEventos((evs ?? []) as Ev[]);
      const m: Record<string, { meninas: Set<string>; coins: number }> = {};
      for (const x of movs) { const u = (m[x.relampago_id] ??= { meninas: new Set(), coins: 0 }); u.meninas.add(x.ambassador_id); u.coins += Number(x.coins); }
      setUso(Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { meninas: v.meninas.size, coins: v.coins }])));
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  async function salvar() {
    if (!form) return;
    if (!form.nome.trim()) { toast.error('Dê um nome ao bônus.'); return; }
    if (!form.inicio || !form.fim) { toast.error('Informe início e fim.'); return; }
    if (new Date(form.fim) <= new Date(form.inicio)) { toast.error('O fim precisa ser depois do início.'); return; }
    const valor = Number(form.valor);
    if (!(valor > 0)) { toast.error('Informe o valor do bônus.'); return; }
    if (form.tipo === 'multiplicador' && !(valor > 1)) { toast.error('Multiplicador precisa ser maior que 1 (ex.: 2 = 2x).'); return; }
    if (form.tipo === 'fixo' && !Number.isInteger(valor)) { toast.error('Coins a mais: número inteiro.'); return; }
    const { data: u } = await supabase.auth.getUser();
    const linha = {
      nome: form.nome.trim(), event_id: form.event_id || null, tarefa: form.tarefa, tipo: form.tipo, valor,
      inicio: localParaIso(form.inicio), fim: localParaIso(form.fim), nivel_min: form.nivel_min,
      limite_meninas: form.limite_meninas === '' ? null : Number(form.limite_meninas),
      limite_coins: form.limite_coins === '' ? null : Number(form.limite_coins),
      arte_url: form.arte_url, notif_texto: (form.notif_texto ?? '').trim() || null, notif_em: form.notif_em ? localParaIso(form.notif_em) : null,
      lembrete_1h: form.lembrete_1h, ativo: form.ativo,
    };
    setSalvando(true);
    const { error } = form.id
      ? await db.from('amb_relampagos').update(linha).eq('id', form.id)
      : await db.from('amb_relampagos').insert({ ...linha, criado_por: u.user?.id ?? null });
    setSalvando(false);
    if (error) { toast.error(limparErro(error.message)); return; }
    toast.success(form.id ? 'Bônus atualizado.' : 'Bônus criado.');
    setForm(null);
    carregar();
  }

  async function ligar(r: Relampago, ativo: boolean) {
    const { error } = await db.from('amb_relampagos').update({ ativo }).eq('id', r.id);
    if (error) { toast.error(limparErro(error.message)); return; }
    setLista((l) => (l ?? []).map((x) => (x.id === r.id ? { ...x, ativo } : x)));
    toast.success(ativo ? 'Bônus ligado.' : 'Bônus desligado.');
  }

  const editar = (r: Relampago) => setForm({
    ...r, inicio: isoParaLocal(r.inicio), fim: isoParaLocal(r.fim), notif_em: r.notif_em ? isoParaLocal(r.notif_em) : null,
    limite_meninas: r.limite_meninas ?? '', limite_coins: r.limite_coins ?? '', valor: Number(r.valor), notif_texto: r.notif_texto ?? '',
  });

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!lista) return <Carregando />;

  const hoje = hojeBrasilia();
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
        <BellOff size={18} className="mt-0.5 shrink-0 text-amber-500" />
        <p>
          <strong>A notificação push ainda não está ligada.</strong> O app das embaixadoras ainda não recebe push remoto, então o texto, o horário
          e o lembrete ficam gravados, mas nada é enviado por enquanto. O bônus em si já vale: a tarefa sobe com a etiqueta e os coins extras caem na aprovação.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Turbina uma tarefa por um período. Vale pelo horário em que ela mandou o envio (ou do check-in na portaria).</p>
        <Button onClick={() => setForm({ ...VAZIO })}><Plus size={14} className="mr-1" />Novo bônus relâmpago</Button>
      </div>

      {lista.length === 0 && <Vazio>Nenhum bônus relâmpago criado ainda.</Vazio>}

      <div className="grid gap-3 md:grid-cols-2">
        {lista.map((r) => {
          const s = situacao(r);
          const ev = eventos.find((e) => e.id === r.event_id);
          const u = uso[r.id];
          return (
            <div key={r.id} className="rounded-xl border p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold flex items-center gap-1.5"><Zap size={15} className="text-fuchsia-400" />{r.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    {TAREFA_NOME[r.tarefa] ?? r.tarefa} · {r.event_id ? (ev ? `${dataCurta(ev.data)} ${ev.nome}` : 'evento') : 'qualquer evento'}
                  </p>
                </div>
                <Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Etiqueta tom="roxo">{r.tipo === 'multiplicador' ? `${Number(r.valor)}x` : `+${coins(r.valor)} coins`}</Etiqueta>
                {r.nivel_min !== 'bronze' && <Etiqueta>A partir de {nomeNivel(r.nivel_min)}</Etiqueta>}
                {r.limite_meninas && <Etiqueta>Primeiras {r.limite_meninas} meninas</Etiqueta>}
                {r.limite_coins && <Etiqueta>Até {coins(r.limite_coins)} coins</Etiqueta>}
              </div>
              <p className="text-xs text-muted-foreground">{dataHora(r.inicio)} até {dataHora(r.fim)}</p>
              <p className="text-xs text-muted-foreground">Usado: {u ? `${u.meninas} menina(s) · ${coins(u.coins)} coins` : 'ninguém ainda'}</p>
              {r.notif_texto && <p className="text-xs italic text-muted-foreground">Notificação (não enviada): "{r.notif_texto}"{r.notif_em ? ` · ${dataHora(r.notif_em)}` : ''}</p>}
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-sm"><Switch checked={r.ativo} onCheckedChange={(v) => ligar(r, v)} />{r.ativo ? 'Ligado' : 'Desligado'}</label>
                <Button variant="outline" size="sm" onClick={() => editar(r)}><Pencil size={13} className="mr-1" />Editar</Button>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={!!form} onOpenChange={(o) => { if (!o) setForm(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form?.id ? 'Editar bônus relâmpago' : 'Novo bônus relâmpago'}</DialogTitle>
            <DialogDescription>Exemplo: "Virada de lote · Mc Tuto", story do link de venda, 3x, sexta das 18h às 22h.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Nome" larga><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Virada de lote · Mc Tuto" /></Campo>
              <Campo rotulo="Evento">
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.event_id ?? ''} onChange={(e) => setForm({ ...form, event_id: e.target.value || null })}>
                  <option value="">Qualquer evento</option>
                  {eventos.filter((e) => e.data >= hoje || e.id === form.event_id).map((e) => <option key={e.id} value={e.id}>{dataCurta(e.data)} · {e.nome}</option>)}
                </select>
              </Campo>
              <Campo rotulo="Tarefa">
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.tarefa} onChange={(e) => setForm({ ...form, tarefa: e.target.value })}>
                  {TAREFAS_RELAMPAGO.map((t) => <option key={t} value={t}>{TAREFA_NOME[t]}</option>)}
                </select>
              </Campo>
              <Campo rotulo="Tipo">
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as Form['tipo'], valor: e.target.value === 'multiplicador' ? 2 : 50 })}>
                  <option value="multiplicador">Multiplicador (2x, 3x)</option>
                  <option value="fixo">Coins fixos a mais</option>
                </select>
              </Campo>
              <Campo rotulo={form.tipo === 'multiplicador' ? 'Multiplicador (2 = 2x)' : 'Coins a mais'}>
                <Input type="number" min={form.tipo === 'multiplicador' ? 1.1 : 1} step={form.tipo === 'multiplicador' ? 0.5 : 10} value={form.valor}
                  onChange={(e) => setForm({ ...form, valor: e.target.value === '' ? '' : Number(e.target.value) })} />
              </Campo>
              <Campo rotulo="Início"><Input type="datetime-local" value={form.inicio} onChange={(e) => setForm({ ...form, inicio: e.target.value })} /></Campo>
              <Campo rotulo="Fim"><Input type="datetime-local" value={form.fim} onChange={(e) => setForm({ ...form, fim: e.target.value })} /></Campo>
              <Campo rotulo="Público">
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.nivel_min} onChange={(e) => setForm({ ...form, nivel_min: e.target.value })}>
                  {NIVEIS_ORDEM.map((n) => <option key={n} value={n}>{n === 'bronze' ? 'Todas' : `A partir de ${nomeNivel(n)}`}</option>)}
                </select>
              </Campo>
              <Campo rotulo="Limite: primeiras N meninas (vazio = sem limite)">
                <Input type="number" min={1} value={form.limite_meninas} onChange={(e) => setForm({ ...form, limite_meninas: e.target.value === '' ? '' : Number(e.target.value) })} />
              </Campo>
              <Campo rotulo="Limite: até gastar X coins (vazio = sem limite)">
                <Input type="number" min={1} value={form.limite_coins} onChange={(e) => setForm({ ...form, limite_coins: e.target.value === '' ? '' : Number(e.target.value) })} />
              </Campo>
              <div className="sm:col-span-2">
                <CampoArquivo rotulo="Arte para baixar no app" url={form.arte_url} pasta="relampagos" onChange={(u) => setForm((f) => (f ? { ...f, arte_url: u } : f))} />
              </div>
              <div className="sm:col-span-2 rounded-lg border border-dashed p-3 space-y-3">
                <p className="text-xs text-muted-foreground flex items-center gap-1.5"><BellOff size={13} />Notificação: fica gravada, ainda não é enviada.</p>
                <Campo rotulo="Texto da notificação"><Textarea rows={2} value={form.notif_texto ?? ''} onChange={(e) => setForm({ ...form, notif_texto: e.target.value })} placeholder="Bônus relâmpago: story do link vale 3x até as 22h!" /></Campo>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo rotulo="Horário de envio"><Input type="datetime-local" value={form.notif_em ?? ''} onChange={(e) => setForm({ ...form, notif_em: e.target.value || null })} /></Campo>
                  <label className="flex items-center gap-2 text-sm self-end pb-2"><Switch checked={form.lembrete_1h} onCheckedChange={(v) => setForm({ ...form, lembrete_1h: v })} />Lembrete 1h antes de acabar</label>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm"><Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} />Ligado</label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Campo({ rotulo, larga, children }: { rotulo: string; larga?: boolean; children: ReactNode }) {
  return (
    <label className={`block space-y-1 ${larga ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs text-muted-foreground">{rotulo}</span>
      {children}
    </label>
  );
}
