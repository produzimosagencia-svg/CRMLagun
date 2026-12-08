// Eventos: Nacional/Regional/sem tarefas, arquivos para baixar no app e os posts da casa (1 a 3).
import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { confirmDialog } from '@/components/ConfirmDialog';
import { db, lerConfig, maximoEvento, coins, dataLonga, hojeBrasilia, limparErro, type Config, type Evento } from './base';
import { Bloco, CampoArquivo, Carregando, Erro, Etiqueta, Vazio } from './ui';

interface Post { id: string; event_id: string; url: string; titulo: string | null; ordem: number }
const COLS = 'id, nome, data, status, amb_tipo, amb_arte_url, amb_moldura_url, amb_video_url, flyer_mobile_url, flyer_desktop_url, imagem_url';

export default function Eventos() {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [verPassados, setVerPassados] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const desde = new Date(Date.now() - (verPassados ? 120 : 15) * 86400_000).toISOString().slice(0, 10);
      const [{ data: evs, error }, { data: ps }, c] = await Promise.all([
        db.from('lagun_events').select(COLS).gte('data', desde).order('data', { ascending: true }).limit(200),
        db.from('amb_evento_posts').select('id, event_id, url, titulo, ordem').order('ordem'),
        lerConfig(),
      ]);
      if (error) throw new Error(limparErro(error.message));
      setEventos((evs ?? []) as Evento[]);
      setPosts((ps ?? []) as Post[]);
      setCfg(c);
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [verPassados]);

  useEffect(() => { carregar(); }, [carregar]);

  async function atualizar(id: string, campos: Partial<Evento>) {
    const { error } = await db.from('lagun_events').update(campos).eq('id', id);
    if (error) throw new Error(limparErro(error.message));
    setEventos((l) => (l ?? []).map((e) => (e.id === id ? { ...e, ...campos } : e)));
  }

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!eventos || !cfg) return <Carregando />;

  const hoje = hojeBrasilia();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-2xl">
          O evento (nome, data e flyer) é criado em <a href="/interno/landing" className="underline">Landing Page</a>. Aqui se marca se ele tem tarefas
          para as embaixadoras, os arquivos que elas baixam e os posts da casa para comentar e compartilhar.
        </p>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={verPassados} onChange={(e) => setVerPassados(e.target.checked)} />
          Mostrar eventos dos últimos 4 meses
        </label>
      </div>

      {eventos.length === 0 && <Vazio>Nenhum evento no período.</Vazio>}

      <div className="space-y-2">
        {eventos.map((e) => {
          const ps = posts.filter((p) => p.event_id === e.id).sort((a, b) => a.ordem - b.ordem);
          const max = maximoEvento(cfg, e.amb_tipo, ps.length);
          const flyer = e.flyer_mobile_url || e.flyer_desktop_url || e.imagem_url;
          const passou = e.data < hoje;
          const ab = aberto === e.id;
          return (
            <div key={e.id} className={`rounded-xl border ${passou ? 'opacity-75' : ''}`}>
              <button className="flex w-full items-center gap-3 p-3 text-left" onClick={() => setAberto(ab ? null : e.id)}>
                {flyer
                  ? <img src={flyer} alt="" className="h-14 w-11 shrink-0 rounded object-cover bg-muted" />
                  : <div className="flex h-14 w-11 shrink-0 items-center justify-center rounded bg-muted text-xs font-semibold">{e.data.slice(8, 10)}</div>}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold truncate">{e.nome}</p>
                  <p className="text-xs text-muted-foreground">{dataLonga(e.data)}{passou ? ' · já passou' : ''}</p>
                </div>
                <div className="hidden sm:flex flex-wrap items-center justify-end gap-1.5">
                  {e.amb_tipo === 'nacional' && <Etiqueta tom="azul">Nacional</Etiqueta>}
                  {e.amb_tipo === 'regional' && <Etiqueta tom="roxo">Regional</Etiqueta>}
                  {!e.amb_tipo && <Etiqueta>Sem tarefas</Etiqueta>}
                  {e.amb_tipo && <Etiqueta tom="amarelo">até {coins(max)} coins</Etiqueta>}
                  {e.amb_tipo && <Etiqueta tom={ps.length ? 'verde' : 'vermelho'}>{ps.length} post{ps.length === 1 ? '' : 's'} da casa</Etiqueta>}
                </div>
                {ab ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {ab && (
                <div className="border-t p-4 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium mr-1">Tarefas neste evento:</span>
                    {([['nacional', 'Nacional'], ['regional', 'Regional (1,5x)'], [null, 'Sem tarefas']] as const).map(([v, nome]) => (
                      <button key={String(v)}
                        onClick={async () => { try { await atualizar(e.id, { amb_tipo: v }); toast.success('Salvo.'); } catch (err) { toast.error((err as Error).message); } }}
                        className={`rounded-full border px-3 py-1.5 text-sm ${e.amb_tipo === v ? 'border-[#FFE14D]/60 bg-[#FFE14D]/10 text-[#FFE14D]' : 'text-muted-foreground hover:bg-muted/40'}`}>
                        {nome}
                      </button>
                    ))}
                  </div>
                  {e.amb_tipo && (
                    <p className="text-xs text-muted-foreground">
                      Máximo do evento pela tabela: <strong>{coins(max)} coins</strong> (reels, 4 stories, evento completo, {ps.length} post{ps.length === 1 ? '' : 's'} para
                      comentar e compartilhar, check-in, chegar cedo e {cfg.limites.amigos_por_evento} amigos), sem o bônus do nível e sem relâmpago.
                    </p>
                  )}

                  <div className="grid gap-3 sm:grid-cols-3">
                    <CampoArquivo rotulo="Arte para baixar" url={e.amb_arte_url} pasta={`eventos/${e.id}`} onChange={(u) => atualizar(e.id, { amb_arte_url: u })} />
                    <CampoArquivo rotulo="Moldura" url={e.amb_moldura_url} pasta={`eventos/${e.id}`} onChange={(u) => atualizar(e.id, { amb_moldura_url: u })} />
                    <CampoArquivo rotulo="Vídeo do evento" url={e.amb_video_url} pasta={`eventos/${e.id}`} aceita="video/*" onChange={(u) => atualizar(e.id, { amb_video_url: u })} />
                  </div>
                  {!flyer && <p className="text-xs text-amber-500">Este evento ainda não tem flyer. Suba o flyer em Landing Page.</p>}

                  <PostsDoEvento evento={e} posts={ps} maximo={cfg.limites.posts_por_evento ?? 3}
                    onMudou={(novos) => setPosts((l) => [...l.filter((p) => p.event_id !== e.id), ...novos])} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PostsDoEvento({ evento, posts, maximo, onMudou }: { evento: Evento; posts: Post[]; maximo: number; onMudou: (p: Post[]) => void }) {
  const [url, setUrl] = useState('');
  const [titulo, setTitulo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const limite = Math.min(3, maximo || 3);

  async function adicionar() {
    const u = url.trim();
    if (!/^https?:\/\//i.test(u)) { toast.error('Cole o link completo do post (https://...).'); return; }
    const livres = [1, 2, 3].filter((n) => n <= limite && !posts.some((p) => p.ordem === n));
    if (!livres.length) { toast.error(`No máximo ${limite} posts por evento.`); return; }
    setSalvando(true);
    const { data, error } = await db.from('amb_evento_posts')
      .insert({ event_id: evento.id, url: u, titulo: titulo.trim() || null, ordem: livres[0] })
      .select('id, event_id, url, titulo, ordem').single();
    setSalvando(false);
    if (error) { toast.error(limparErro(error.message)); return; }
    onMudou([...posts, data as Post]);
    setUrl(''); setTitulo('');
    toast.success('Post adicionado.');
  }

  async function retirar(p: Post) {
    const { count } = await db.from('amb_envios').select('id', { count: 'exact', head: true }).eq('post_id', p.id);
    const ok = await confirmDialog({
      title: 'Retirar post da casa',
      description: count
        ? `Já existem ${count} envio(s) ligados a este post. Eles continuam no histórico, mas perdem a referência ao post. Retirar mesmo assim?`
        : 'O post sai das tarefas deste evento no app.',
      confirmText: 'Retirar',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await db.from('amb_evento_posts').delete().eq('id', p.id);
    if (error) { toast.error(limparErro(error.message)); return; }
    onMudou(posts.filter((x) => x.id !== p.id));
  }

  return (
    <Bloco titulo="Posts da casa" descricao={`De 1 a ${limite} posts do Instagram da Lagun para as meninas comentarem e compartilharem.`}>
      {posts.length === 0 && <p className="text-sm text-muted-foreground">Nenhum post cadastrado. Sem post, as tarefas de comentar e compartilhar não aparecem.</p>}
      <div className="space-y-2">
        {posts.map((p) => (
          <div key={p.id} className="flex items-center gap-2 rounded-lg border p-2.5 text-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">{p.ordem}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{p.titulo || 'Post da Lagun'}</p>
              <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-xs text-muted-foreground underline">
                <span className="truncate">{p.url}</span> <ExternalLink size={11} className="shrink-0" />
              </a>
            </div>
            <button onClick={() => retirar(p)} className="text-muted-foreground hover:text-red-500" aria-label="Retirar post"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      {posts.length < limite && (
        <div className="grid gap-2 sm:grid-cols-[1fr_200px_auto]">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/p/..." />
          <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Título (opcional)" />
          <Button onClick={adicionar} disabled={salvando || !url.trim()}><Plus size={14} className="mr-1" />Adicionar</Button>
        </div>
      )}
    </Bloco>
  );
}
