// Loja: itens (amb_store_items, preço em coins automático), resgates (entregar/cancelar) e créditos de consumo.
import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, Search, PackageCheck, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { confirmDialog } from '@/components/ConfirmDialog';
import { db, rpc, lerConfig, coins, reais, dataHora, limparErro, CATEGORIAS } from './base';
import { Bloco, CampoArquivo, Carregando, Erro, Etiqueta, Vazio } from './ui';

interface Item {
  id: string; title: string; subtitle: string | null; cost: number; stock: number | null; active: boolean; marca: string | null;
  logo_url: string | null; image_url: string | null; valor_reais: number | null; categoria: string | null; vira_consumo: boolean; created_at: string;
}
interface Resgate {
  id: string; codigo: string | null; cost: number; status: 'reserved' | 'used' | 'cancelled'; created_at: string; used_at: string | null;
  ambassadors: { nome: string; phone: string } | null; amb_store_items: { title: string; marca: string | null; vira_consumo: boolean } | null;
}
interface Credito { id: string; coins: number; reais: number; status: string; criado_em: string; ambassadors: { nome: string } | null }
type FormItem = { id?: string; title: string; subtitle: string; marca: string; logo_url: string | null; categoria: string; valor_reais: number | ''; stock: number | ''; active: boolean; vira_consumo: boolean };

const VAZIO: FormItem = { title: '', subtitle: '', marca: '', logo_url: null, categoria: 'roupa', valor_reais: '', stock: '', active: true, vira_consumo: false };
const nomeCategoria = (c: string | null) => CATEGORIAS.find((x) => x.id === c)?.nome ?? 'Sem categoria';

export default function Loja() {
  const [itens, setItens] = useState<Item[] | null>(null);
  const [coinReais, setCoinReais] = useState(0.1);
  const [resgates, setResgates] = useState<Resgate[]>([]);
  const [creditos, setCreditos] = useState<Credito[]>([]);
  const [filtro, setFiltro] = useState<'reserved' | 'used' | 'cancelled'>('reserved');
  const [busca, setBusca] = useState('');
  const [form, setForm] = useState<FormItem | null>(null);
  const [cancelando, setCancelando] = useState<Resgate | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const [{ data: its, error }, { data: rs }, { data: cs }, c] = await Promise.all([
        db.from('amb_store_items').select('id, title, subtitle, cost, stock, active, marca, logo_url, image_url, valor_reais, categoria, vira_consumo, created_at').order('active', { ascending: false }).order('categoria').order('title'),
        db.from('amb_redemptions').select('id, codigo, cost, status, created_at, used_at, ambassadors(nome, phone), amb_store_items(title, marca, vira_consumo)')
          .eq('status', filtro).order('created_at', { ascending: false }).limit(300),
        db.from('amb_consumo_creditos').select('id, coins, reais, status, criado_em, ambassadors(nome)').eq('status', 'pendente').order('criado_em'),
        lerConfig(),
      ]);
      if (error) throw new Error(limparErro(error.message));
      setItens((its ?? []) as Item[]);
      setResgates((rs ?? []) as unknown as Resgate[]);
      setCreditos((cs ?? []) as unknown as Credito[]);
      setCoinReais(c.coin_reais);
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [filtro]);
  useEffect(() => { carregar(); }, [carregar]);

  const precoCoins = (v: number | '' | null) => (v === '' || v == null ? 0 : Math.max(1, Math.round(Number(v) / coinReais)));

  async function salvarItem() {
    if (!form) return;
    if (!form.title.trim()) { toast.error('Dê um nome ao item.'); return; }
    if (!(Number(form.valor_reais) > 0)) { toast.error('Informe o valor em R$.'); return; }
    if (form.stock !== '' && (!Number.isInteger(form.stock) || Number(form.stock) < 0)) { toast.error('Estoque: número inteiro (vazio = sem limite).'); return; }
    const linha = {
      title: form.title.trim(), subtitle: form.subtitle.trim() || null, marca: form.marca.trim() || null, logo_url: form.logo_url,
      categoria: form.categoria || null, valor_reais: Number(form.valor_reais), stock: form.stock === '' ? null : Number(form.stock),
      active: form.active, vira_consumo: form.vira_consumo,
    };
    setOcupado(true);
    // cost é recalculado pelo banco (trigger amb_item_preco); vai junto só para passar no "not null" do insert.
    const { error } = form.id
      ? await db.from('amb_store_items').update(linha).eq('id', form.id)
      : await db.from('amb_store_items').insert({ ...linha, cost: precoCoins(form.valor_reais) });
    setOcupado(false);
    if (error) { toast.error(limparErro(error.message)); return; }
    toast.success('Item salvo.');
    setForm(null);
    carregar();
  }

  async function recalcularPrecos() {
    const comValor = (itens ?? []).filter((i) => i.valor_reais != null);
    const ok = await confirmDialog({
      title: 'Recalcular preços em coins',
      description: `Os ${comValor.length} itens com valor em R$ passam a custar valor ÷ ${reais(coinReais)}. Resgates já feitos não mudam.`,
      confirmText: 'Recalcular',
    });
    if (!ok) return;
    setOcupado(true);
    try {
      for (const i of comValor) {
        const { error } = await db.from('amb_store_items').update({ valor_reais: i.valor_reais }).eq('id', i.id);
        if (error) throw new Error(limparErro(error.message));
      }
      toast.success('Preços recalculados.');
      carregar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function entregar(r: Resgate) {
    const ok = await confirmDialog({ title: 'Marcar como entregue', description: `${r.amb_store_items?.title ?? 'Prêmio'} para ${r.ambassadors?.nome ?? ''} (código ${r.codigo ?? ''}).`, confirmText: 'Entregue' });
    if (!ok) return;
    try {
      await rpc('amb_entregar_resgate', { _redemption_id: r.id });
      toast.success('Entregue.');
      setResgates((l) => l.filter((x) => x.id !== r.id));
    } catch (e) { toast.error((e as Error).message); }
  }

  async function cancelar() {
    if (!cancelando) return;
    setOcupado(true);
    try {
      await rpc('amb_cancelar_resgate', { _redemption_id: cancelando.id, _motivo: motivo.trim() || null });
      toast.success(`Cancelado. ${coins(cancelando.cost)} coins voltaram para ${cancelando.ambassadors?.nome?.split(' ')[0] ?? 'ela'}.`);
      setResgates((l) => l.filter((x) => x.id !== cancelando.id));
      setCancelando(null);
      setMotivo('');
      carregar();
    } catch (e) { toast.error((e as Error).message); } finally { setOcupado(false); }
  }

  async function creditado(c: Credito) {
    const ok = await confirmDialog({ title: 'Crédito lançado no cartão', description: `Confirme que ${reais(c.reais)} já foram lançados no cartão de consumo de ${c.ambassadors?.nome ?? ''}.`, confirmText: 'Já lancei' });
    if (!ok) return;
    const { error } = await db.from('amb_consumo_creditos').update({ status: 'creditado', creditado_em: new Date().toISOString() }).eq('id', c.id);
    if (error) { toast.error(limparErro(error.message)); return; }
    setCreditos((l) => l.filter((x) => x.id !== c.id));
  }

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!itens) return <Carregando />;

  const b = busca.trim().toLowerCase();
  const resgatesVisiveis = resgates.filter((r) => !b || (r.codigo ?? '').toLowerCase().includes(b) || (r.ambassadors?.nome ?? '').toLowerCase().includes(b));

  return (
    <div className="space-y-5">
      <Bloco titulo="Resgates" descricao="Cada resgate gera um código (LGN-XXXX-XXXX) que aparece no Histórico do app. Cancelar devolve os coins e o estoque.">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border p-0.5">
            {([['reserved', 'A entregar'], ['used', 'Entregues'], ['cancelled', 'Cancelados']] as const).map(([v, n]) => (
              <button key={v} onClick={() => setFiltro(v)} className={`rounded-md px-3 py-1.5 text-sm ${filtro === v ? 'bg-muted font-medium' : 'text-muted-foreground'}`}>{n}</button>
            ))}
          </div>
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Código ou nome" className="h-9 w-56 pl-8" />
          </div>
        </div>
        {resgatesVisiveis.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum resgate aqui.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-2 pr-3">Código</th><th className="py-2 pr-3">Embaixadora</th><th className="py-2 pr-3">Prêmio</th><th className="py-2 pr-3">Coins</th><th className="py-2 pr-3">Pedido em</th><th className="py-2"></th></tr></thead>
              <tbody>
                {resgatesVisiveis.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap">{r.codigo ?? 'sem código'}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{r.ambassadors?.nome}</td>
                    <td className="py-2 pr-3">{r.amb_store_items?.title}{r.amb_store_items?.marca ? <span className="text-muted-foreground"> · {r.amb_store_items.marca}</span> : null}</td>
                    <td className="py-2 pr-3 tabular-nums">{coins(r.cost)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">{dataHora(r.created_at)}{r.used_at ? ` · entregue ${dataHora(r.used_at)}` : ''}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {r.status === 'reserved' && (
                        <div className="inline-flex gap-1.5">
                          <Button size="sm" onClick={() => entregar(r)}><PackageCheck size={13} className="mr-1" />Entregue</Button>
                          <Button size="sm" variant="outline" onClick={() => { setCancelando(r); setMotivo(''); }}><Ban size={13} className="mr-1" />Cancelar</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>

      {creditos.length > 0 && (
        <Bloco titulo="Créditos de consumo pendentes" descricao='Pedidos de "Usar coins" no cartão de consumo. A integração com a OnTicket ainda não existe: lance o valor no cashless e marque aqui.'>
          <div className="space-y-2">
            {creditos.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <span>{c.ambassadors?.nome} · <strong>{reais(c.reais)}</strong> ({coins(c.coins)} coins) · {dataHora(c.criado_em)}</span>
                <Button size="sm" variant="outline" onClick={() => creditado(c)}>Marcar creditado</Button>
              </div>
            ))}
          </div>
        </Bloco>
      )}

      <Bloco titulo="Itens da loja" descricao={`Preço em coins = valor em R$ ÷ ${reais(coinReais)} (calculado pelo banco). Todos os prêmios ficam liberados para todos os níveis.`}
        acoes={<>
          <Button variant="outline" size="sm" disabled={ocupado} onClick={recalcularPrecos}><RefreshCw size={13} className="mr-1" />Recalcular preços</Button>
          <Button size="sm" onClick={() => setForm({ ...VAZIO })}><Plus size={13} className="mr-1" />Novo item</Button>
        </>}>
        {itens.length === 0 ? <Vazio>Nenhum item cadastrado.</Vazio> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {itens.map((i) => (
              <div key={i.id} className={`flex gap-3 rounded-xl border p-3 ${i.active ? '' : 'opacity-60'}`}>
                {i.logo_url || i.image_url
                  ? <img src={i.logo_url || i.image_url || ''} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-white/90 object-contain p-1" />
                  : <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-muted text-[10px] text-muted-foreground">sem logo</div>}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium leading-tight">{i.title}</p>
                  <p className="text-xs text-muted-foreground">{i.marca ? `${i.marca} · ` : ''}{nomeCategoria(i.categoria)}</p>
                  <div className="flex flex-wrap gap-1">
                    <Etiqueta tom="amarelo">{coins(i.cost)} coins</Etiqueta>
                    {i.valor_reais != null ? <Etiqueta>{reais(i.valor_reais)}</Etiqueta> : <Etiqueta tom="vermelho">sem valor em R$</Etiqueta>}
                    <Etiqueta tom={i.stock === 0 ? 'vermelho' : 'cinza'}>{i.stock == null ? 'sem limite' : `${i.stock} em estoque`}</Etiqueta>
                    {i.vira_consumo && <Etiqueta tom="azul">vira consumo</Etiqueta>}
                    {!i.active && <Etiqueta tom="vermelho">inativo</Etiqueta>}
                  </div>
                </div>
                <button className="self-start text-muted-foreground hover:text-foreground" aria-label="Editar item"
                  onClick={() => setForm({ id: i.id, title: i.title, subtitle: i.subtitle ?? '', marca: i.marca ?? '', logo_url: i.logo_url, categoria: i.categoria ?? '', valor_reais: i.valor_reais ?? '', stock: i.stock ?? '', active: i.active, vira_consumo: i.vira_consumo })}>
                  <Pencil size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </Bloco>

      <Dialog open={!!form} onOpenChange={(o) => { if (!o) setForm(null); }}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form?.id ? 'Editar item' : 'Novo item da loja'}</DialogTitle>
            <DialogDescription>Ex.: Voucher NV R$ 800 vira {coins(Math.round(800 / coinReais))} coins.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 sm:col-span-2"><span className="text-xs text-muted-foreground">Nome do prêmio</span><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Voucher R$ 300" /></label>
              <label className="block space-y-1"><span className="text-xs text-muted-foreground">Marca / parceiro</span><Input value={form.marca} onChange={(e) => setForm({ ...form, marca: e.target.value })} /></label>
              <label className="block space-y-1"><span className="text-xs text-muted-foreground">Categoria</span>
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                  {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
              <label className="block space-y-1"><span className="text-xs text-muted-foreground">Valor em R$</span>
                <Input type="number" min={0} step={0.01} value={form.valor_reais} onChange={(e) => setForm({ ...form, valor_reais: e.target.value === '' ? '' : Number(e.target.value) })} />
                <span className="block text-[11px] text-muted-foreground">Preço no app: <strong>{coins(precoCoins(form.valor_reais))} coins</strong> (automático)</span>
              </label>
              <label className="block space-y-1"><span className="text-xs text-muted-foreground">Estoque (vazio = sem limite)</span>
                <Input type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value === '' ? '' : Number(e.target.value) })} />
              </label>
              <label className="block space-y-1 sm:col-span-2"><span className="text-xs text-muted-foreground">Descrição curta (opcional)</span><Textarea rows={2} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} /></label>
              <div className="sm:col-span-2"><CampoArquivo rotulo="Logo do parceiro" url={form.logo_url} pasta="loja" onChange={(u) => setForm((f) => (f ? { ...f, logo_url: u } : f))} /></div>
              <label className="flex items-center gap-2 text-sm"><Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />Ativo na loja</label>
              <label className="flex items-center gap-2 text-sm"><Switch checked={form.vira_consumo} onCheckedChange={(v) => setForm({ ...form, vira_consumo: v })} />Vira crédito de consumo</label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
            <Button disabled={ocupado} onClick={salvarItem}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelando} onOpenChange={(o) => { if (!o) setCancelando(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar resgate</DialogTitle>
            <DialogDescription>{cancelando && `${cancelando.amb_store_items?.title} de ${cancelando.ambassadors?.nome}. Os ${coins(cancelando.cost)} coins voltam para o saldo dela.`}</DialogDescription>
          </DialogHeader>
          <Textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (aparece no histórico dela)" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelando(null)}>Voltar</Button>
            <Button variant="destructive" disabled={ocupado} onClick={cancelar}>Cancelar resgate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
