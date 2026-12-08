// Ranking do mês: pódio (amb_ranking), premiação dos 3 lugares (amb_premiacoes) e entrega.
import { useCallback, useEffect, useState } from 'react';
import { Crown, Save, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { db, rpc, buscarTudo, coins, dataHora, mesAtual, mesBrasilia, nomeMes, limparErro } from './base';
import { Bloco, Carregando, Erro, Etiqueta, SeletorMes } from './ui';

interface Top { posicao: number; nome: string; foto_url: string | null; coins: number }
interface Rank { mes: string; fecha_em: string; top: Top[] }
interface Premio { mes: string; posicao: number; titulo: string; descricao: string | null; entregue_em: string | null }
interface Linha { user_id: string; nome: string; coins: number }

export default function Ranking() {
  const [mes, setMes] = useState(mesAtual());
  const [rank, setRank] = useState<Rank | null>(null);
  const [geral, setGeral] = useState<Linha[]>([]);
  const [premios, setPremios] = useState<Record<number, Premio>>({});
  const [form, setForm] = useState<Record<number, { titulo: string; descricao: string }>>({});
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const dia1 = `${mes}-01`;
      const [y, m] = mes.split('-').map(Number);
      // Folga de 1 dia nas pontas por causa do fuso; o filtro fino é pelo mês em Brasília.
      const de = new Date(Date.UTC(y, m - 1, 0)).toISOString();
      const ate = new Date(Date.UTC(y, m, 2)).toISOString();
      const [r, { data: ps, error }, { data: ambs }, movs] = await Promise.all([
        rpc<Rank>('amb_ranking', { _mes: dia1 }),
        db.from('amb_premiacoes').select('mes, posicao, titulo, descricao, entregue_em').eq('mes', dia1),
        db.from('ambassadors').select('user_id, nome, status'),
        buscarTudo<{ ambassador_id: string; coins: number; criado_em: string }>((a, b) =>
          db.from('amb_coins_mov').select('ambassador_id, coins, criado_em').gt('coins', 0)
            .in('tipo', ['tarefa', 'presenca', 'bonus', 'relampago']).gte('criado_em', de).lt('criado_em', ate).range(a, b)),
      ]);
      if (error) throw new Error(limparErro(error.message));
      setRank(r);
      const mapa: Record<number, Premio> = {};
      for (const p of (ps ?? []) as Premio[]) mapa[p.posicao] = p;
      setPremios(mapa);
      setForm(Object.fromEntries([1, 2, 3].map((n) => [n, { titulo: mapa[n]?.titulo ?? '', descricao: mapa[n]?.descricao ?? '' }])));
      const nomes = new Map(((ambs ?? []) as { user_id: string; nome: string; status: string }[]).filter((a) => a.status === 'active').map((a) => [a.user_id, a.nome]));
      const soma: Record<string, number> = {};
      for (const x of movs) if (nomes.has(x.ambassador_id) && mesBrasilia(x.criado_em) === mes) soma[x.ambassador_id] = (soma[x.ambassador_id] ?? 0) + Number(x.coins);
      setGeral(Object.entries(soma).map(([user_id, c]) => ({ user_id, nome: nomes.get(user_id) ?? '', coins: c })).sort((a, b) => b.coins - a.coins).slice(0, 15));
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [mes]);
  useEffect(() => { setRank(null); carregar(); }, [carregar]);

  async function salvarPremio(pos: number) {
    const f = form[pos];
    if (!f?.titulo.trim()) { toast.error('Escreva o prêmio.'); return; }
    const dia1 = `${mes}-01`;
    const linha = { titulo: f.titulo.trim(), descricao: f.descricao.trim() || null };
    const { error } = premios[pos]
      ? await db.from('amb_premiacoes').update(linha).eq('mes', dia1).eq('posicao', pos)
      : await db.from('amb_premiacoes').insert({ mes: dia1, posicao: pos, ...linha });
    if (error) { toast.error(limparErro(error.message)); return; }
    toast.success(`Prêmio do ${pos}º lugar salvo.`);
    carregar();
  }

  async function marcarEntregue(pos: number, entregue: boolean) {
    const { error } = await db.from('amb_premiacoes').update({ entregue_em: entregue ? new Date().toISOString() : null }).eq('mes', `${mes}-01`).eq('posicao', pos);
    if (error) { toast.error(limparErro(error.message)); return; }
    carregar();
  }

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!rank) return <Carregando />;

  const podio = [2, 1, 3].map((p) => rank.top.find((t) => t.posicao === p));
  const aberto = mes === mesAtual();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <SeletorMes valor={mes} onChange={setMes} />
        <span className="text-sm text-muted-foreground">{nomeMes(mes)} · {aberto ? `fecha em ${dataHora(rank.fecha_em)}` : 'fechado'} · prêmios entregues até o dia 5</span>
      </div>

      <Bloco titulo="Pódio" descricao="Conta os coins ganhos no mês (não o saldo). Ajustes manuais não entram. No app aparece só o pódio, com o primeiro nome.">
        <div className="grid grid-cols-3 items-end gap-3 max-w-xl">
          {podio.map((t, i) => {
            const pos = [2, 1, 3][i];
            return (
              <div key={pos} className={`rounded-xl border p-3 text-center ${pos === 1 ? 'pb-6 border-[#C38D55]/60' : ''}`}>
                {pos === 1 && <Crown size={18} className="mx-auto text-[#F3DC8C]" />}
                <p className="text-2xl font-semibold">{pos}º</p>
                {t?.foto_url
                  ? <img src={t.foto_url} alt="" className="mx-auto my-2 h-12 w-12 rounded-full object-cover" />
                  : <div className="mx-auto my-2 h-12 w-12 rounded-full bg-muted" />}
                <p className="text-sm font-medium truncate">{t?.nome ?? 'Ninguém ainda'}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{t ? `${coins(t.coins)} coins` : ''}</p>
              </div>
            );
          })}
        </div>
      </Bloco>

      <Bloco titulo="Premiação do mês" descricao="Os 3 prêmios aparecem no mesmo card do pódio, na Início do app. Ex.: 1º Voucher NV R$ 800, 2º Jantar para 2 no Tetto, 3º Espumante na Lagun.">
        <div className="space-y-3">
          {[1, 2, 3].map((pos) => {
            const p = premios[pos];
            const ganhadora = rank.top.find((t) => t.posicao === pos);
            return (
              <div key={pos} className="grid gap-2 rounded-lg border p-3 md:grid-cols-[50px_1fr_1fr_auto] md:items-center">
                <p className="text-lg font-semibold">{pos}º</p>
                <Input value={form[pos]?.titulo ?? ''} placeholder="Prêmio" onChange={(e) => setForm({ ...form, [pos]: { ...form[pos], titulo: e.target.value } })} />
                <Input value={form[pos]?.descricao ?? ''} placeholder="Detalhe (opcional)" onChange={(e) => setForm({ ...form, [pos]: { ...form[pos], descricao: e.target.value } })} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => salvarPremio(pos)}><Save size={13} className="mr-1" />Salvar</Button>
                  {p && !aberto && (p.entregue_em
                    ? <button onClick={() => marcarEntregue(pos, false)} title="Desmarcar"><Etiqueta tom="verde"><CheckCircle2 size={12} />Entregue {dataHora(p.entregue_em)}</Etiqueta></button>
                    : <Button size="sm" onClick={() => marcarEntregue(pos, true)}>Marcar entregue{ganhadora ? ` (${ganhadora.nome})` : ''}</Button>)}
                </div>
              </div>
            );
          })}
          {aberto && <p className="text-xs text-muted-foreground">Marcar entregue fica disponível depois que o mês fechar.</p>}
        </div>
      </Bloco>

      <Bloco titulo="Classificação completa" descricao="Só para a Lagun (o app mostra apenas o pódio).">
        {geral.length === 0 ? <p className="text-sm text-muted-foreground">Ninguém ganhou coins neste mês.</p> : (
          <table className="w-full text-sm">
            <tbody>
              {geral.map((l, i) => (
                <tr key={l.user_id} className="border-t first:border-0">
                  <td className="py-2 w-10 font-semibold tabular-nums">{i + 1}º</td>
                  <td className="py-2">{l.nome}</td>
                  <td className="py-2 text-right tabular-nums">{coins(l.coins)} coins</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Bloco>
    </div>
  );
}
