// Aprovação: fila de prints e vídeos (amb_envios). Aprovar, recusar com motivo, desfazer.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, X, Undo2, Zap, ExternalLink, Film, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { confirmDialog } from '@/components/ConfirmDialog';
import { db, rpc, lerConfig, coins, dataHora, dataCurta, ehVideo, TAREFA_NOME, limparErro, type Config } from './base';
import { Carregando, Erro, Etiqueta, EtiquetaNivel, Vazio } from './ui';

interface Envio {
  id: string; ambassador_id: string; event_id: string; tarefa: string; post_id: string | null; provas: string[]; link: string | null;
  nota: string | null; status: 'analise' | 'aprovado' | 'recusado'; motivo: string | null; coins: number | null;
  revisado_em: string | null; criado_em: string;
  ambassadors: { nome: string; instagram: string | null; level: string } | null;
  lagun_events: { nome: string; data: string; amb_tipo: string | null } | null;
  amb_evento_posts: { titulo: string | null; url: string; ordem: number } | null;
}
interface Relampago { id: string; nome: string; event_id: string | null; tarefa: string; tipo: string; valor: number; inicio: string; fim: string; nivel_min: string; ativo: boolean }
interface Resultado { coins: number; relampago: number; completo: number; desafio: number }

const SELECT = 'id, ambassador_id, event_id, tarefa, post_id, provas, link, nota, status, motivo, coins, revisado_em, criado_em, ambassadors(nome, instagram, level), lagun_events(nome, data, amb_tipo), amb_evento_posts(titulo, url, ordem)';
const MOTIVOS = ['Print sem a marcação @lagunvix', 'Print cortado ou ilegível', 'Story de outro evento', 'Print repetido', 'Vídeo fora do padrão da Lagun', 'Postado fora do horário do bônus'];

export default function Aprovacao() {
  const [visao, setVisao] = useState<'analise' | 'decididos'>('analise');
  const [envios, setEnvios] = useState<Envio[] | null>(null);
  const [relampagos, setRelampagos] = useState<Relampago[]>([]);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [evento, setEvento] = useState('');
  const [porEvento, setPorEvento] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [resultados, setResultados] = useState<Record<string, Resultado>>({});
  const [recusando, setRecusando] = useState<Envio | null>(null);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      let q = db.from('amb_envios').select(SELECT);
      q = visao === 'analise'
        ? q.eq('status', 'analise').order('criado_em', { ascending: false }).limit(300)
        : q.neq('status', 'analise').order('revisado_em', { ascending: false, nullsFirst: false }).limit(100);
      const [{ data, error }, { data: rel }, c] = await Promise.all([
        q,
        db.from('amb_relampagos').select('id, nome, event_id, tarefa, tipo, valor, inicio, fim, nivel_min, ativo').eq('ativo', true),
        lerConfig(),
      ]);
      if (error) throw new Error(limparErro(error.message));
      const lista = (data ?? []) as unknown as Envio[];
      setEnvios(lista);
      setRelampagos((rel ?? []) as Relampago[]);
      setCfg(c);
      // Links assinados (bucket privado), válidos por 1 hora.
      const caminhos = Array.from(new Set(lista.flatMap((e) => e.provas ?? [])));
      if (caminhos.length) {
        const { data: ass } = await db.storage.from('amb-comprovacoes').createSignedUrls(caminhos, 3600);
        const m: Record<string, string> = {};
        for (const a of ass ?? []) if (a.path && a.signedUrl) m[a.path] = a.signedUrl;
        setUrls(m);
      } else setUrls({});
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [visao]);

  useEffect(() => { setEnvios(null); carregar(); }, [carregar]);

  const eventos = useMemo(() => {
    const m = new Map<string, { id: string; nome: string; data: string; n: number }>();
    for (const e of envios ?? []) {
      const x = m.get(e.event_id) ?? { id: e.event_id, nome: e.lagun_events?.nome ?? 'Evento', data: e.lagun_events?.data ?? '', n: 0 };
      x.n++;
      m.set(e.event_id, x);
    }
    return Array.from(m.values()).sort((a, b) => b.data.localeCompare(a.data));
  }, [envios]);

  const visiveis = (envios ?? []).filter((e) => !evento || e.event_id === evento);
  const grupos: { chave: string; titulo: string; itens: Envio[] }[] = porEvento
    ? eventos.filter((ev) => !evento || ev.id === evento).map((ev) => ({ chave: ev.id, titulo: `${dataCurta(ev.data)} · ${ev.nome}`, itens: visiveis.filter((e) => e.event_id === ev.id) }))
    : [{ chave: 'todos', titulo: '', itens: visiveis }];

  const relampagoDe = (e: Envio) => relampagos.filter((r) => r.tarefa === e.tarefa && (!r.event_id || r.event_id === e.event_id)
    && e.criado_em >= r.inicio && e.criado_em <= r.fim);
  const valorBase = (e: Envio) => (cfg && e.lagun_events?.amb_tipo ? Number(cfg.tarefas[e.tarefa]?.[e.lagun_events.amb_tipo as 'nacional' | 'regional'] ?? 0) : 0);

  async function aprovar(e: Envio) {
    setOcupado(e.id);
    try {
      const r = await rpc<Resultado>('amb_aprovar_envio', { _envio_id: e.id });
      setResultados((m) => ({ ...m, [e.id]: r }));
      const partes = [`+${coins(r.coins)} coins`];
      if (r.relampago) partes.push(`relâmpago +${coins(r.relampago)}`);
      if (r.completo) partes.push(`evento completo +${coins(r.completo)}`);
      if (r.desafio) partes.push(`desafio da semana +${coins(r.desafio)}`);
      toast.success(`Aprovado para ${primeiro(e)}: ${partes.join(' · ')}`);
      if (r.coins === 0) toast.warning('Caiu 0 coin: ela já bateu o teto mensal (o nível continua contando).');
      setEnvios((l) => (l ?? []).map((x) => (x.id === e.id ? { ...x, status: 'aprovado', coins: r.coins + r.relampago } : x)));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function recusar() {
    if (!recusando) return;
    if (!motivo.trim()) { toast.error('Escreva o motivo: ela vê no app.'); return; }
    setOcupado(recusando.id);
    try {
      await rpc('amb_recusar_envio', { _envio_id: recusando.id, _motivo: motivo.trim() });
      toast.success(`Recusado. ${primeiro(recusando)} pode mandar de novo.`);
      const id = recusando.id;
      setEnvios((l) => (l ?? []).map((x) => (x.id === id ? { ...x, status: 'recusado', motivo: motivo.trim() } : x)));
      setRecusando(null);
      setMotivo('');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function desfazer(e: Envio) {
    const ok = await confirmDialog({
      title: 'Desfazer decisão',
      description: e.status === 'aprovado'
        ? `Os coins desta tarefa (e do relâmpago, se teve) saem do saldo de ${primeiro(e)} e o envio volta para análise. Bônus de evento completo e desafio já pagos não são estornados automaticamente.`
        : `O envio de ${primeiro(e)} volta para análise.`,
      confirmText: 'Desfazer',
      destructive: true,
    });
    if (!ok) return;
    setOcupado(e.id);
    try {
      await rpc('amb_desfazer_envio', { _envio_id: e.id });
      toast.success('Voltou para análise.');
      setResultados((m) => { const n = { ...m }; delete n[e.id]; return n; });
      setEnvios((l) => (l ?? []).map((x) => (x.id === e.id ? { ...x, status: 'analise', coins: null, motivo: null } : x)));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!envios) return <Carregando />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border p-0.5">
          {(['analise', 'decididos'] as const).map((v) => (
            <button key={v} onClick={() => setVisao(v)}
              className={`rounded-md px-3 py-1.5 text-sm ${visao === v ? 'bg-muted font-medium' : 'text-muted-foreground'}`}>
              {v === 'analise' ? 'Em análise' : 'Decididos (últimos 100)'}
            </button>
          ))}
        </div>
        <select value={evento} onChange={(e) => setEvento(e.target.value)} className="h-9 rounded-md border bg-background px-3 text-sm">
          <option value="">Todos os eventos</option>
          {eventos.map((ev) => <option key={ev.id} value={ev.id}>{dataCurta(ev.data)} · {ev.nome} ({ev.n})</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={porEvento} onChange={(e) => setPorEvento(e.target.checked)} />
          Separar por evento
        </label>
        <Button variant="outline" size="sm" onClick={carregar}>Atualizar</Button>
      </div>

      <p className="text-xs text-muted-foreground">
        Confira se o print mostra a marcação @lagunvix (ou o link, ou a moldura) e o horário. Bônus relâmpago vale pelo horário em que
        ela mandou o envio. Reels: aprove o vídeo antes de ela postar; depois ela manda o link pelo app.
      </p>

      {visiveis.length === 0 && <Vazio>{visao === 'analise' ? 'Nenhum envio esperando aprovação.' : 'Nenhum envio decidido ainda.'}</Vazio>}

      {grupos.map((g) => g.itens.length > 0 && (
        <div key={g.chave} className="space-y-3">
          {g.titulo && <h3 className="text-sm font-semibold text-muted-foreground">{g.titulo}</h3>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {g.itens.map((e) => {
              const rels = relampagoDe(e);
              const res = resultados[e.id];
              const base = valorBase(e);
              return (
                <article key={e.id} className="rounded-xl border p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{e.ambassadors?.nome ?? 'Embaixadora'}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {e.ambassadors?.instagram ? `@${e.ambassadors.instagram.replace(/^@/, '')}` : 'sem Instagram'}
                      </p>
                    </div>
                    <EtiquetaNivel nivel={e.ambassadors?.level} />
                  </div>

                  <div className="space-y-1 text-sm">
                    <p className="font-medium flex items-center gap-1.5">
                      {e.tarefa === 'reels' && <Film size={14} />}
                      {TAREFA_NOME[e.tarefa] ?? e.tarefa}
                      {e.amb_evento_posts && <span className="text-muted-foreground font-normal">· post {e.amb_evento_posts.ordem}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {e.lagun_events ? `${dataCurta(e.lagun_events.data)} · ${e.lagun_events.nome}` : 'Evento'}
                      {e.lagun_events?.amb_tipo && ` · ${e.lagun_events.amb_tipo === 'regional' ? 'Regional' : 'Nacional'}`}
                    </p>
                    <p className="text-xs text-muted-foreground">Enviado em {dataHora(e.criado_em)}{base ? ` · vale ${coins(base)} coins + bônus do nível` : ''}</p>
                    {e.amb_evento_posts && (
                      <a href={e.amb_evento_posts.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs underline">
                        {e.amb_evento_posts.titulo || 'Post da Lagun'} <ExternalLink size={11} />
                      </a>
                    )}
                    {rels.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {rels.map((r) => (
                          <Etiqueta key={r.id} tom="roxo"><Zap size={11} /> {r.nome} ({r.tipo === 'multiplicador' ? `${Number(r.valor)}x` : `+${coins(r.valor)}`})</Etiqueta>
                        ))}
                      </div>
                    )}
                    {e.tarefa === 'reels' && e.status === 'analise' && <Etiqueta tom="amarelo">Aprovar o vídeo antes de ela postar</Etiqueta>}
                    {e.nota && <p className="text-xs italic text-muted-foreground">"{e.nota}"</p>}
                    {e.link && <a href={e.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs underline">Link enviado <ExternalLink size={11} /></a>}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {(e.provas ?? []).map((p) => {
                      const u = urls[p];
                      if (!u) return <div key={p} className="flex h-40 items-center justify-center rounded bg-muted/40 text-xs text-muted-foreground">Arquivo indisponível</div>;
                      return ehVideo(p)
                        ? <video key={p} src={u} controls playsInline className="h-40 w-full rounded bg-black object-contain" />
                        : <a key={p} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Print enviado" className="h-40 w-full rounded bg-black/40 object-contain" loading="lazy" /></a>;
                    })}
                  </div>

                  {e.status !== 'analise' && (
                    <div className="text-sm">
                      {e.status === 'aprovado'
                        ? <Etiqueta tom="verde">Aprovado · {coins(e.coins)} coins</Etiqueta>
                        : <Etiqueta tom="vermelho">Recusado</Etiqueta>}
                      {e.motivo && <p className="mt-1 text-xs text-muted-foreground">Motivo: {e.motivo}</p>}
                      {e.revisado_em && <p className="mt-1 text-xs text-muted-foreground">Decidido em {dataHora(e.revisado_em)}</p>}
                    </div>
                  )}
                  {res && (
                    <div className="rounded-lg bg-emerald-500/10 p-2.5 text-xs space-y-0.5">
                      <p><strong>+{coins(res.coins)}</strong> coins da tarefa</p>
                      {res.relampago > 0 && <p>+{coins(res.relampago)} do bônus relâmpago</p>}
                      {res.completo > 0 && <p>+{coins(res.completo)} de evento completo (os 4 stories)</p>}
                      {res.desafio > 0 && <p>+{coins(res.desafio)} do desafio da semana</p>}
                    </div>
                  )}

                  <div className="flex gap-2">
                    {e.status === 'analise' ? (
                      <>
                        <Button size="sm" className="flex-1" disabled={ocupado === e.id} onClick={() => aprovar(e)}>
                          {ocupado === e.id ? <Loader2 size={14} className="mr-1 animate-spin" /> : <Check size={14} className="mr-1" />}Aprovar
                        </Button>
                        <Button size="sm" variant="outline" className="flex-1" disabled={ocupado === e.id} onClick={() => { setRecusando(e); setMotivo(''); }}>
                          <X size={14} className="mr-1" />Recusar
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="outline" disabled={ocupado === e.id} onClick={() => desfazer(e)}>
                        <Undo2 size={14} className="mr-1" />Desfazer
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}

      <Dialog open={!!recusando} onOpenChange={(o) => { if (!o) setRecusando(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recusar envio</DialogTitle>
            <DialogDescription>
              {recusando && `${recusando.ambassadors?.nome ?? ''} · ${TAREFA_NOME[recusando.tarefa] ?? recusando.tarefa}. `}
              Ela vê o motivo no app e pode mandar de novo.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {MOTIVOS.map((m) => (
              <button key={m} type="button" onClick={() => setMotivo(m)} className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted">{m}</button>
            ))}
          </div>
          <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo da recusa" rows={3} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecusando(null)}>Voltar</Button>
            <Button variant="destructive" disabled={!motivo.trim() || ocupado === recusando?.id} onClick={recusar}>Recusar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const primeiro = (e: Envio) => (e.ambassadors?.nome ?? 'ela').split(' ')[0];
