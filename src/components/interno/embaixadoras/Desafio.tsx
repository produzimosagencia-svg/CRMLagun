// Desafio da semana: meta (stories aprovados na semana, segunda a domingo) e prêmio (amb_config.bonus).
import { useCallback, useEffect, useState } from 'react';
import { Save, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { confirmDialog } from '@/components/ConfirmDialog';
import { db, buscarTudo, lerConfig, gravarConfig, coins, reais } from './base';
import { Bloco, CampoNumero, Carregando, Erro } from './ui';

export default function Desafio() {
  const [meta, setMeta] = useState<number | ''>('');
  const [premio, setPremio] = useState<number | ''>('');
  const [orig, setOrig] = useState<{ meta: number; premio: number; coin: number } | null>(null);
  const [semanas, setSemanas] = useState<{ semana: string; meninas: number; coins: number }[]>([]);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const desde = new Date(Date.now() - 56 * 86400_000).toISOString();
      const [c, movs] = await Promise.all([
        lerConfig(),
        buscarTudo<{ chave: string; coins: number }>((de, ate) =>
          db.from('amb_coins_mov').select('chave, coins').like('chave', 'desafio:%').gte('criado_em', desde).range(de, ate)),
      ]);
      setOrig({ meta: c.bonus.desafio_meta, premio: c.bonus.desafio_premio, coin: c.coin_reais });
      setMeta(c.bonus.desafio_meta);
      setPremio(c.bonus.desafio_premio);
      const m: Record<string, { meninas: number; coins: number }> = {};
      for (const x of movs) { const s = (m[x.chave.slice(8)] ??= { meninas: 0, coins: 0 }); s.meninas++; s.coins += Number(x.coins); }
      setSemanas(Object.entries(m).map(([semana, v]) => ({ semana, ...v })).sort((a, b) => b.semana.localeCompare(a.semana)));
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  async function salvar() {
    if (!orig) return;
    if (!(Number.isInteger(meta) && Number(meta) >= 1 && Number(meta) <= 20)) { toast.error('Meta: de 1 a 20 stories.'); return; }
    if (!(Number.isInteger(premio) && Number(premio) >= 0)) { toast.error('Prêmio: número inteiro de coins.'); return; }
    const ok = await confirmDialog({
      title: 'Salvar desafio da semana',
      description: `Postar ${meta} stories aprovados na semana vale +${coins(Number(premio))} coins. Vale a partir da próxima aprovação; quem já ganhou nesta semana não muda.`,
      confirmText: 'Salvar',
    });
    if (!ok) return;
    setSalvando(true);
    try {
      await gravarConfig('bonus', { desafio_meta: Number(meta), desafio_premio: Number(premio) }, true);
      toast.success('Desafio salvo.');
      await carregar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!orig) return <Carregando />;
  const mudou = meta !== orig.meta || premio !== orig.premio;

  return (
    <div className="space-y-5">
      <Bloco titulo="Meta e prêmio" descricao="Aparece na Início do app como card de jogo com as casinhas de progresso. Conta stories quaisquer (vídeo, flyer, link ou moldura) mandados na semana, de segunda a domingo, e é pago sozinho quando o story que fecha a meta é aprovado.">
        <div className="grid gap-3 sm:grid-cols-3 max-w-2xl">
          <CampoNumero rotulo="Meta" valor={meta} min={1} max={20} sufixo="stories" onChange={setMeta} />
          <CampoNumero rotulo="Prêmio" valor={premio} min={0} sufixo="coins" onChange={setPremio}
            ajuda={premio !== '' ? `${reais(Number(premio) * orig.coin)} em prêmio, mais o bônus do nível.` : undefined} />
        </div>
        <Button onClick={salvar} disabled={!mudou || salvando}><Save size={14} className="mr-1" />Salvar</Button>
      </Bloco>

      <Bloco titulo="Quem completou" descricao="Últimas 8 semanas (semana no formato ano-W número).">
        {semanas.length === 0
          ? <p className="text-sm text-muted-foreground">Ninguém completou o desafio nas últimas semanas.</p>
          : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {semanas.map((s) => (
                <div key={s.semana} className="flex items-center gap-3 rounded-lg border p-3">
                  <Trophy size={18} className="text-[#F3DC8C]" />
                  <div>
                    <p className="text-sm font-medium">{s.semana}</p>
                    <p className="text-xs text-muted-foreground">{s.meninas} menina(s) · {coins(s.coins)} coins</p>
                  </div>
                </div>
              ))}
            </div>
          )}
      </Bloco>
    </div>
  );
}
