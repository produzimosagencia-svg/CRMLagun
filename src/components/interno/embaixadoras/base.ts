// Painel do Clube de Embaixadoras (Lagun Coins): acesso ao banco, formatos e tipos.
// Banco descrito em app-iphone/docs/app-clube-embaixadoras-2026-12-07/CONTRATO-BANCO.md
// (migrações 20261207220000 e 20261207230000). A RLS e as funções conferem
// profiles.is_amb_operator; aqui só se esconde o que a pessoa não pode usar.
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

/** As tabelas amb_* ainda não estão no types.ts gerado: cliente sem tipos de esquema. */
export const db = supabase as unknown as SupabaseClient;

/** Chama uma função do banco e devolve o resultado; erro vira Error com a mensagem em português do banco. */
export async function rpc<T = unknown>(nome: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(nome, args ?? {});
  if (error) throw new Error(limparErro(error.message));
  return data as T;
}

export function limparErro(msg: string | undefined | null): string {
  if (!msg) return 'Algo deu errado.';
  if (/row-level security|permission denied/i.test(msg)) return 'Sem permissão. Seu usuário precisa ser operador do clube.';
  return msg;
}

/** Busca todas as linhas, em páginas de 1000 (limite padrão do Supabase). */
export async function buscarTudo<T>(montar: (de: number, ate: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const todos: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await montar(de, de + 999);
    if (error) throw new Error(limparErro(error.message));
    const linhas = (data ?? []) as T[];
    todos.push(...linhas);
    if (linhas.length < 1000) break;
  }
  return todos;
}

// ── Formatos ────────────────────────────────────────────────────────────────
const fmtInt = new Intl.NumberFormat('pt-BR');
export const coins = (n: number | null | undefined) => fmtInt.format(Math.round(Number(n ?? 0)));
export const reais = (n: number | null | undefined) =>
  Number(n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataHora = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
export const dataCurta = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
export const dataLonga = (d: string | null | undefined) =>
  d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';

/** Hoje em Brasília, AAAA-MM-DD. */
export const hojeBrasilia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
/** Mês de uma data (ISO) em Brasília, AAAA-MM. */
export const mesBrasilia = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
/** Mês atual em Brasília, AAAA-MM. */
export const mesAtual = () => hojeBrasilia().slice(0, 7);
export const nomeMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  const t = new Date(a, m - 1, 15).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** ISO (UTC) para o valor de um input datetime-local no fuso do navegador. */
export function isoParaLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const localParaIso = (v: string) => (v ? new Date(v).toISOString() : null);

// ── Domínio ─────────────────────────────────────────────────────────────────
export const NIVEIS_ORDEM = ['bronze', 'prata', 'ouro', 'safira', 'esmeralda', 'rubi', 'pink'] as const;
export type NivelId = (typeof NIVEIS_ORDEM)[number];
export const NIVEL_COR: Record<string, string> = {
  bronze: '#A9713F', prata: '#C4C8CF', ouro: '#D4AF37', safira: '#4C8BF5', esmeralda: '#2FBF85', rubi: '#E0344F', pink: '#FF5FA2',
};
export const nomeNivel = (id: string | null | undefined) => (id ? id.charAt(0).toUpperCase() + id.slice(1) : '');

/** Tarefas com print (amb_envios). */
export const TAREFAS_ENVIO = ['reels', 'story_video', 'story_flyer', 'story_link', 'story_moldura', 'comentar', 'compartilhar'] as const;
/** Todas as chaves da tabela de valores, na ordem da especificação (seção 2.1). */
export const TAREFAS_TODAS = ['reels', 'story_video', 'story_flyer', 'story_link', 'story_moldura', 'completo', 'comentar', 'compartilhar', 'checkin', 'cedo', 'amigo'] as const;
/** Tarefas que um relâmpago pode turbinar. */
export const TAREFAS_RELAMPAGO = ['reels', 'story_video', 'story_flyer', 'story_link', 'story_moldura', 'comentar', 'compartilhar', 'checkin', 'cedo', 'amigo'] as const;
export const TAREFA_NOME: Record<string, string> = {
  reels: 'Conteúdo orgânico (reels)',
  story_video: 'Story com vídeo do evento',
  story_flyer: 'Story do flyer',
  story_link: 'Story com link de venda',
  story_moldura: 'Story com moldura',
  completo: 'Bônus evento completo',
  comentar: 'Comentar post da Lagun',
  compartilhar: 'Compartilhar post da Lagun',
  checkin: 'Check-in na festa',
  cedo: 'Chegou até 0h30',
  amigo: 'Amigo com ingresso do link',
};

export const TIPO_MOV: Record<string, string> = {
  tarefa: 'Tarefa', presenca: 'Presença', bonus: 'Bônus', relampago: 'Relâmpago', resgate: 'Resgate',
  consumo: 'Consumo', saque: 'Troca por dinheiro', ajuste: 'Ajuste', estorno: 'Estorno',
};

export const CATEGORIAS: { id: string; nome: string }[] = [
  { id: 'roupa', nome: 'Roupas' },
  { id: 'academia', nome: 'Academia' },
  { id: 'restaurante', nome: 'Restaurantes' },
  { id: 'lagun', nome: 'Lagun' },
  { id: 'ingressos', nome: 'Ingressos' },
  { id: 'beleza', nome: 'Beleza' },
];

export interface ValorTarefa { nacional: number; regional: number; titulo: string }
export interface Nivel { id: string; nome: string; min: number; bonus: number; cor: string; tom: string | null; vantagens: string }
export interface Config {
  coin_reais: number;
  teto_mensal: number;
  orcamento_mensal_reais: number;
  tarefas: Record<string, ValorTarefa>;
  limites: { posts_por_evento: number; amigos_por_evento: number; reels_intervalo_dias: number; cedo_ate: string };
  bonus: { boas_vindas: number; desafio_meta: number; desafio_premio: number; indicacao: number; checkins_mes_min: number; checkins_mes_premio: number };
  niveis: Nivel[];
  saque: { ligado: boolean; coin_reais: number; minimo: number; nivel_min: string; por_mes: number };
  contato: { whatsapp: string | null };
}

/** Lê toda a amb_config como objeto. */
export async function lerConfig(): Promise<Config> {
  const { data, error } = await db.from('amb_config').select('chave, valor');
  if (error) throw new Error(limparErro(error.message));
  const c: Record<string, unknown> = {};
  for (const l of (data ?? []) as { chave: string; valor: unknown }[]) c[l.chave] = l.valor;
  return {
    coin_reais: Number(c.coin_reais ?? 0.1),
    teto_mensal: Number(c.teto_mensal ?? 8000),
    orcamento_mensal_reais: Number(c.orcamento_mensal_reais ?? 15000),
    tarefas: (c.tarefas ?? {}) as Config['tarefas'],
    limites: { posts_por_evento: 3, amigos_por_evento: 5, reels_intervalo_dias: 60, cedo_ate: '00:30', ...((c.limites ?? {}) as object) },
    bonus: { boas_vindas: 300, desafio_meta: 3, desafio_premio: 150, indicacao: 300, checkins_mes_min: 4, checkins_mes_premio: 200, ...((c.bonus ?? {}) as object) },
    niveis: (Array.isArray(c.niveis) ? c.niveis : []) as Nivel[],
    saque: { ligado: false, coin_reais: 0.05, minimo: 4000, nivel_min: 'safira', por_mes: 1, ...((c.saque ?? {}) as object) },
    contato: { whatsapp: null, ...((c.contato ?? {}) as object) },
  };
}

/**
 * Grava uma chave da configuração. Para objetos, relê o valor atual e mescla só os campos
 * passados, para não apagar o que outra aba (ou outra pessoa) mudou no meio do caminho.
 */
export async function gravarConfig(chave: string, valor: unknown, mesclar = false): Promise<void> {
  let final = valor;
  if (mesclar && valor && typeof valor === 'object' && !Array.isArray(valor)) {
    const { data } = await db.from('amb_config').select('valor').eq('chave', chave).maybeSingle();
    const atual = (data?.valor ?? {}) as Record<string, unknown>;
    final = { ...atual, ...(valor as Record<string, unknown>) };
  }
  const { data: u } = await supabase.auth.getUser();
  const { error } = await db.from('amb_config')
    .upsert({ chave, valor: final, atualizado_em: new Date().toISOString(), atualizado_por: u.user?.id ?? null }, { onConflict: 'chave' });
  if (error) throw new Error(limparErro(error.message));
}

/** Máximo de coins de um evento pela tabela (sem bônus de nível e sem relâmpago). */
export function maximoEvento(cfg: Config, tipo: string | null, posts: number): number {
  if (!tipo) return 0;
  const v = (k: string) => Number(cfg.tarefas[k]?.[tipo as 'nacional' | 'regional'] ?? 0);
  const n = Math.min(posts, cfg.limites.posts_por_evento ?? 3);
  return v('reels') + v('story_video') + v('story_flyer') + v('story_link') + v('story_moldura') + v('completo')
    + n * (v('comentar') + v('compartilhar')) + v('checkin') + v('cedo') + v('amigo') * (cfg.limites.amigos_por_evento ?? 5);
}

/** Sobe um arquivo no bucket público amb-arquivos e devolve a URL pública. */
export async function subirArquivo(arquivo: File, pasta: string): Promise<string> {
  const ext = (arquivo.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const caminho = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await db.storage.from('amb-arquivos').upload(caminho, arquivo, { contentType: arquivo.type || undefined, upsert: false });
  if (error) throw new Error(limparErro(error.message));
  return db.storage.from('amb-arquivos').getPublicUrl(caminho).data.publicUrl;
}

export const ehVideo = (caminho: string) => /\.(mp4|mov|m4v|webm|qt)$/i.test(caminho.split('?')[0]);

/** O usuário logado é operador do clube? null = ainda conferindo. */
export function useAmbOperador(userId: string | undefined): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (!userId) { setOk(false); return; }
    let vivo = true;
    setOk(null);
    db.from('profiles').select('is_amb_operator').eq('id', userId).maybeSingle()
      .then(({ data }) => { if (vivo) setOk(Boolean((data as { is_amb_operator?: boolean } | null)?.is_amb_operator)); });
    return () => { vivo = false; };
  }, [userId]);
  return ok;
}

// ── Linhas ──────────────────────────────────────────────────────────────────
export interface Embaixadora {
  user_id: string; nome: string; phone: string; instagram: string | null; level: string; status: string;
  status_reason: string | null; joined_at: string | null; created_at: string; card_code: string | null;
  foto_url: string | null; link_venda: string | null; pix_key: string | null; referred_by: string | null; referred_by_text: string | null;
  birth_date: string | null; instagram_followers: number | null;
}
export interface Evento {
  id: string; nome: string; data: string; amb_tipo: string | null; amb_arte_url: string | null; amb_moldura_url: string | null;
  amb_video_url: string | null; flyer_mobile_url: string | null; flyer_desktop_url: string | null; imagem_url: string | null; status: string | null;
}
export interface Mov { ambassador_id: string; coins: number; coins_nivel: number; tipo: string; criado_em: string }
