// Visão geral e financeiro: relatório do mês (amb_relatorio_mes) contra o orçamento e as filas.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { db, rpc, coins, reais, mesAtual, nomeMes, hojeBrasilia, dataCurta } from './base';
import { Bloco, Carregando, Erro, Indicador, SeletorMes, Etiqueta } from './ui';

interface Relatorio {
  mes: string; coin_reais: number; orcamento_reais: number; distribuidos_coins: number; distribuidos_reais: number;
  resgatados_coins: number; resgatados_reais: number; passou_orcamento: boolean; embaixadoras_ativas: number;
  envios_em_analise: number; resgates_a_entregar: number; saques_pedidos: number;
}

export default function VisaoGeral() {
  const navigate = useNavigate();
  const [mes, setMes] = useState(mesAtual());
  const [rel, setRel] = useState<Relatorio | null>(null);
  const [pendentes, setPendentes] = useState(0);
  const [semTipo, setSemTipo] = useState<{ id: string; nome: string; data: string }[]>([]);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const [r, { count }, { data: evs }] = await Promise.all([
        rpc<Relatorio>('amb_relatorio_mes', { _mes: `${mes}-01` }),
        db.from('ambassadors').select('user_id', { count: 'exact', head: true }).eq('status', 'pending'),
        db.from('lagun_events').select('id, nome, data, amb_tipo').gte('data', hojeBrasilia()).is('amb_tipo', null).order('data').limit(10),
      ]);
      setRel(r);
      setPendentes(count ?? 0);
      setSemTipo((evs ?? []) as { id: string; nome: string; data: string }[]);
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [mes]);

  useEffect(() => { setRel(null); carregar(); }, [carregar]);

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!rel) return <Carregando />;

  const orc = Number(rel.orcamento_reais) || 0;
  const pct = orc > 0 ? Math.round((Number(rel.distribuidos_reais) / orc) * 100) : 0;
  const perto = !rel.passou_orcamento && pct >= 80;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <SeletorMes valor={mes} onChange={setMes} />
        <span className="text-sm text-muted-foreground">{nomeMes(mes)} · 1 coin = {reais(rel.coin_reais)}</span>
      </div>

      {rel.passou_orcamento && (
        <div className="flex items-start gap-3 rounded-xl border border-red-500/50 bg-red-500/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 shrink-0 text-red-500" size={18} />
          <p>
            <strong>Passou do orçamento.</strong> Foram distribuídos {reais(rel.distribuidos_reais)} em coins neste mês, contra
            um orçamento de {reais(orc)} ({pct}%).
          </p>
        </div>
      )}
      {perto && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 shrink-0 text-amber-500" size={18} />
          <p>Já foram {pct}% do orçamento do mês ({reais(rel.distribuidos_reais)} de {reais(orc)}).</p>
        </div>
      )}

      <Bloco titulo="Financeiro do mês" descricao="Coins que caíram no saldo das meninas (tarefas, presença, bônus, relâmpago e ajustes positivos) e o que saiu em resgates, consumo e troca por dinheiro.">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Indicador rotulo="Distribuídos" valor={reais(rel.distribuidos_reais)} detalhe={`${coins(rel.distribuidos_coins)} coins`} alerta={rel.passou_orcamento} />
          <Indicador rotulo="Orçamento do mês" valor={reais(orc)} detalhe={`Usado: ${pct}%`} />
          <Indicador rotulo="Resgatados" valor={reais(rel.resgatados_reais)} detalhe={`${coins(rel.resgatados_coins)} coins`} />
          <Indicador rotulo="Embaixadoras ativas" valor={coins(rel.embaixadoras_ativas)} onClick={() => navigate('/interno/embaixadoras/embaixadoras')} />
        </div>
        <div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full ${rel.passou_orcamento ? 'bg-red-500' : perto ? 'bg-amber-500' : 'bg-[#F3DC8C]'}`}
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Custo real estimado com o desconto de 30% nos parceiros: {reais(Number(rel.resgatados_reais) * 0.7)} dos resgates.
          </p>
        </div>
      </Bloco>

      <Bloco titulo="O que está esperando a Lagun">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Indicador rotulo="Envios em análise" valor={coins(rel.envios_em_analise)} detalhe="Prints e vídeos para aprovar" alerta={rel.envios_em_analise > 0} onClick={() => navigate('/interno/embaixadoras/aprovacao')} />
          <Indicador rotulo="Resgates a entregar" valor={coins(rel.resgates_a_entregar)} detalhe="Prêmios da loja" onClick={() => navigate('/interno/embaixadoras/loja')} />
          <Indicador rotulo="Pedidos de troca por dinheiro" valor={coins(rel.saques_pedidos)} detalhe="Pix a pagar" onClick={() => navigate('/interno/embaixadoras/saques')} />
          <Indicador rotulo="Cadastros pendentes" valor={coins(pendentes)} detalhe="Meninas esperando aprovação" alerta={pendentes > 0} onClick={() => navigate('/interno/embaixadoras/embaixadoras')} />
        </div>
      </Bloco>

      {semTipo.length > 0 && (
        <Bloco titulo="Próximos eventos sem tarefas" descricao="Esses eventos não aparecem no app das embaixadoras até serem marcados como Nacional ou Regional."
          acoes={<button className="text-sm underline" onClick={() => navigate('/interno/embaixadoras/eventos')}>Abrir eventos</button>}>
          <div className="flex flex-wrap gap-2">
            {semTipo.map((e) => <Etiqueta key={e.id} tom="amarelo">{dataCurta(e.data)} · {e.nome}</Etiqueta>)}
          </div>
        </Bloco>
      )}
    </div>
  );
}
