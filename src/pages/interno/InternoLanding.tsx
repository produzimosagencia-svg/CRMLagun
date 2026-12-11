import { useEffect, useRef, useState } from 'react';
import { Plus, Pencil, Trash2, Eye, EyeOff, GripVertical, ExternalLink, Globe, Upload, X, MousePointerClick, Handshake, Check } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import InternoLandingPhotos from './InternoLandingPhotos';

interface LandingEvent {
  id: string;
  nome: string;
  data: string | null;
  dia_semana: string | null;
  artista: string | null;
  guests: string | null;
  tag: string | null;
  link: string | null;
  flyer_mobile_url: string | null;
  flyer_desktop_url: string | null;
  show_on_landing: boolean;
  display_order: number;
  sem_parceiro: boolean;
  ingresso_a_partir: number | null;
}

interface LoungeOpcao { id: string; nome: string; capacidade: number; minimo: number; preco: number }
// Valor cheio (preco) e consumação (consumo) do lounge na noite; null = em branco.
// capacidade: pessoas no lounge nesta noite (começa com a do catálogo e pode ser trocada).
type ValorLounge = { preco: number | null; consumo: number | null; capacidade: number | null };
const vazio = (l: { capacidade: number }): ValorLounge => ({ preco: null, consumo: null, capacidade: l.capacidade });

interface ParceiroOpcao { id: string; nome: string; telefone: string | null }

const emptyEvent: Omit<LandingEvent, 'id'> = {
  nome: '',
  data: '',
  dia_semana: '',
  artista: '',
  guests: '',
  tag: 'ABERTO',
  link: '',
  flyer_mobile_url: '',
  flyer_desktop_url: '',
  show_on_landing: true,
  display_order: 0,
  sem_parceiro: false,
  ingresso_a_partir: null,
};

export default function InternoLanding() {
  const [events, setEvents] = useState<LandingEvent[]>([]);
  const [clicks, setClicks] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<LandingEvent, 'id'>>(emptyEvent);
  const [saving, setSaving] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [uploadingDesktop, setUploadingDesktop] = useState(false);
  const [managingPhotos, setManagingPhotos] = useState(false);
  // Parceiros: lista cadastrada (Admin → Parceiros), vínculos de cada evento
  // e os escolhidos no formulário aberto.
  const [parceiros, setParceiros] = useState<ParceiroOpcao[]>([]);
  const [parceirosPorEvento, setParceirosPorEvento] = useState<Record<string, string[]>>({});
  const [parceirosEscolhidos, setParceirosEscolhidos] = useState<string[]>([]);
  // Lounges do app: catálogo (Admin) e os que abrem neste evento, com preço.
  const [lounges, setLounges] = useState<LoungeOpcao[]>([]);
  const [loungesPorEvento, setLoungesPorEvento] = useState<Record<string, Record<string, ValorLounge>>>({});
  // Valor de cada lounge aberto na noite: obrigatório e digitado no evento (base da precificação). null = em branco.
  const [loungesEscolhidos, setLoungesEscolhidos] = useState<Record<string, ValorLounge>>({});
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);

  async function uploadFlyer(file: File, slot: 'mobile' | 'desktop') {
    const setter = slot === 'mobile' ? setUploadingMobile : setUploadingDesktop;
    setter(true);
    const ext = file.name.split('.').pop();
    const path = `flyers/${Date.now()}-${slot}.${ext}`;
    const { error } = await (supabase as any).storage.from('landing-flyers').upload(path, file, { upsert: true });
    if (error) { toast.error('Erro no upload: ' + error.message); setter(false); return; }
    const { data: { publicUrl } } = (supabase as any).storage.from('landing-flyers').getPublicUrl(path);
    setForm((f) => ({ ...f, [slot === 'mobile' ? 'flyer_mobile_url' : 'flyer_desktop_url']: publicUrl }));
    setter(false);
    toast.success(`Flyer ${slot} enviado!`);
  }

  async function fetchEvents() {
    setLoading(true);
    const [{ data: evData }, { data: clickData }] = await Promise.all([
      (supabase as any)
        .from('lagun_events')
        .select('id, nome, data, dia_semana, artista, guests, tag, link, flyer_mobile_url, flyer_desktop_url, show_on_landing, display_order, sem_parceiro, ingresso_a_partir')
        .order('show_on_landing', { ascending: false })
        .order('display_order', { ascending: true }),
      (supabase as any)
        .from('link_clicks')
        .select('event_id'),
    ]);
    const [{ data: listaParceiros }, { data: vinculos }] = await Promise.all([
      (supabase as any).from('lagun_partners').select('id, nome, telefone').eq('tipo', 'parceiro').order('nome'),
      (supabase as any).from('lagun_event_partners').select('event_id, partner_id'),
    ]);
    setParceiros((listaParceiros || []) as ParceiroOpcao[]);
    const porEvento: Record<string, string[]> = {};
    ((vinculos || []) as { event_id: string; partner_id: string }[]).forEach(({ event_id, partner_id }) => {
      (porEvento[event_id] ||= []).push(partner_id);
    });
    setParceirosPorEvento(porEvento);
    if (evData) setEvents(evData as LandingEvent[]);
    if (clickData) {
      const map: Record<string, number> = {};
      (clickData as { event_id: string }[]).forEach(({ event_id }) => {
        map[event_id] = (map[event_id] || 0) + 1;
      });
      setClicks(map);
    }
    setLoading(false);
  
    const [{ data: cat }, { data: evl }] = await Promise.all([
      (supabase as any).from('lagun_lounges').select('id, nome, capacidade, minimo, preco').eq('ativo', true).order('ordem'),
      (supabase as any).from('lagun_evento_lounges').select('event_id, lounge_id, preco, consumo, capacidade'),
    ]);
    const catalogo = ((cat ?? []) as any[]).map((l) => ({ ...l, preco: Number(l.preco) }));
    setLounges(catalogo);
    const loungesEv: Record<string, Record<string, ValorLounge>> = {};
    for (const r of (evl ?? []) as any[]) (loungesEv[r.event_id] ??= {})[r.lounge_id] = { preco: Number(r.preco), consumo: r.consumo == null ? null : Number(r.consumo), capacidade: r.capacidade == null ? (catalogo.find((l) => l.id === r.lounge_id)?.capacidade ?? null) : Number(r.capacidade) };
    setLoungesPorEvento(loungesEv);
  }

  useEffect(() => { fetchEvents(); }, []);

  function openNew() {
    setEditingId(null);
    setForm(emptyEvent);
    setParceirosEscolhidos([]);
    setLoungesEscolhidos(Object.fromEntries(lounges.map((l) => [l.id, vazio(l)])));
    setModalOpen(true);
  }

  function openEdit(ev: LandingEvent) {
    setEditingId(ev.id);
    setForm({
      nome: ev.nome,
      data: ev.data ? ev.data.slice(0, 10) : '',
      dia_semana: ev.dia_semana ?? '',
      artista: ev.artista ?? '',
      guests: ev.guests ?? '',
      tag: ev.tag ?? 'ABERTO',
      link: ev.link ?? '',
      flyer_mobile_url: ev.flyer_mobile_url ?? '',
      flyer_desktop_url: ev.flyer_desktop_url ?? '',
      show_on_landing: ev.show_on_landing ?? true,
      display_order: ev.display_order ?? 0,
      sem_parceiro: ev.sem_parceiro ?? false,
      ingresso_a_partir: ev.ingresso_a_partir ?? null,
    });
    setParceirosEscolhidos(parceirosPorEvento[ev.id] || []);
    setLoungesEscolhidos(loungesPorEvento[ev.id] ?? Object.fromEntries(lounges.map((l) => [l.id, vazio(l)])));
    setModalOpen(true);
  }

  async function toggleVisible(ev: LandingEvent) {
    await (supabase as any)
      .from('lagun_events')
      .update({ show_on_landing: !ev.show_on_landing })
      .eq('id', ev.id);
    setEvents((prev) =>
      prev.map((e) => e.id === ev.id ? { ...e, show_on_landing: !ev.show_on_landing } : e)
    );
  }

  async function handleSave() {
    if (!form.nome.trim()) { toast.error('Nome é obrigatório'); return; }
    // Regra dos parceiros: todo evento diz quem são os parceiros, ou marca
    // explicitamente que não tem. Não dá para salvar sem uma das duas.
    const semParceiro = parceirosEscolhidos.length === 0 && form.sem_parceiro;
    if (parceirosEscolhidos.length === 0 && !semParceiro) {
      toast.error('Selecione os produtores parceiros do evento, ou marque "Sem parceiro".');
      return;
    }
    // Regra dos lounges (Guilherme, 02/12): todo evento abre pelo menos um lounge
    // e cada lounge aberto tem o valor digitado. É a base da precificação.
    const abertos = Object.entries(loungesEscolhidos);
    if (abertos.length === 0) { toast.error('Abra pelo menos um lounge e preencha o valor.'); return; }
    const nomeL = (id: string) => lounges.find((l) => l.id === id)?.nome ?? 'lounge';
    const semValor = abertos.filter(([, v]) => !(Number(v.preco) > 0) || !(Number(v.consumo) > 0)).map(([id]) => nomeL(id));
    if (semValor.length) { toast.error(`Preencha o valor cheio e a consumação de: ${semValor.join(', ')}`); return; }
    const semPessoas = abertos.filter(([, v]) => !Number.isInteger(Number(v.capacidade)) || !(Number(v.capacidade) >= 1 && Number(v.capacidade) <= 100)).map(([id]) => nomeL(id));
    if (semPessoas.length) { toast.error(`Confira a quantidade de pessoas (1 a 100) de: ${semPessoas.join(', ')}`); return; }
    const consumoAlto = abertos.filter(([, v]) => Number(v.consumo) > Number(v.preco)).map(([id]) => nomeL(id));
    if (consumoAlto.length) { toast.error(`A consumação não pode passar do valor cheio: ${consumoAlto.join(', ')}`); return; }
    setSaving(true);
    const payload = {
      nome: form.nome.trim(),
      data: form.data || null,
      dia_semana: form.dia_semana || null,
      artista: form.artista || null,
      guests: form.guests || null,
      tag: form.tag || 'ABERTO',
      link: form.link || null,
      flyer_mobile_url: form.flyer_mobile_url || null,
      flyer_desktop_url: form.flyer_desktop_url || null,
      show_on_landing: form.show_on_landing,
      display_order: Number(form.display_order) || 0,
      sem_parceiro: semParceiro,
      ingresso_a_partir: form.ingresso_a_partir != null && String(form.ingresso_a_partir) !== '' ? Number(form.ingresso_a_partir) : null,
    };

    let error: any = null;
    let eventId = editingId;
    if (editingId) {
      ({ error } = await (supabase as any).from('lagun_events').update(payload).eq('id', editingId));
    } else {
      const res = await (supabase as any).from('lagun_events').insert(payload).select('id').single();
      error = res.error; eventId = res.data?.id ?? null;
    }

    // Vínculos com parceiros: substitui os do evento pelos escolhidos agora.
    if (!error && eventId) {
      const { error: erroApagar } = await (supabase as any).from('lagun_event_partners').delete().eq('event_id', eventId);
      if (erroApagar) error = erroApagar;
      else if (parceirosEscolhidos.length > 0) {
        ({ error } = await (supabase as any).from('lagun_event_partners')
          .insert(parceirosEscolhidos.map((partner_id) => ({ event_id: eventId, partner_id }))));
      }
    }

    // Lounges da noite: substitui pelos escolhidos (com o preço de cada um).
    if (!error && eventId) {
      const { error: erroLounges } = await (supabase as any).from('lagun_evento_lounges').delete().eq('event_id', eventId);
      if (erroLounges) error = erroLounges;
      else {
        const linhas = Object.entries(loungesEscolhidos).map(([lounge_id, v]) => ({ event_id: eventId, lounge_id, preco: v.preco, consumo: v.consumo, capacidade: v.capacidade }));
        if (linhas.length > 0) ({ error } = await (supabase as any).from('lagun_evento_lounges').insert(linhas));
      }
    }

    setSaving(false);
    if (error) { toast.error('Erro ao salvar: ' + error.message); return; }
    toast.success(editingId ? 'Evento atualizado!' : 'Evento criado!');
    setModalOpen(false);
    fetchEvents();
  }

  async function handleDelete(id: string) {
    const { error } = await (supabase as any).from('lagun_events').delete().eq('id', id);
    if (error) { toast.error('Erro ao excluir'); return; }
    toast.success('Evento removido');
    setDeleteConfirm(null);
    fetchEvents();
  }

  const field = (label: string, key: keyof typeof form, type = 'text', placeholder = '') => (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      <input
        type={type}
        value={String(form[key] ?? '')}
        onChange={(e) => setForm((f) => ({ ...f, [key]: type === 'number' ? Number(e.target.value) : e.target.value }))}
        placeholder={placeholder}
        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#D9B14E] focus:border-transparent"
      />
    </div>
  );

  if (managingPhotos) return <InternoLandingPhotos onBack={() => setManagingPhotos(false)} />;

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 max-md:mb-4">
        <div className="max-md:hidden">
          <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">Landing Page</h2>
          <p className="text-sm text-gray-400 mt-0.5">Gerencie os eventos exibidos no site público</p>
        </div>
        <div className="flex items-center gap-3 max-md:w-full max-md:gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-[#D9B14E] border border-gray-200 rounded-lg px-3 py-2 transition-colors"
          >
            <Globe size={14} /> Ver site
          </a>
          <button
            onClick={() => setManagingPhotos(true)}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-[#D9B14E] border border-gray-200 rounded-lg px-3 py-2 transition-colors"
          >
            <Globe size={14} /> Fotos
          </button>
          <button
            onClick={openNew}
            className="max-md:ml-auto flex items-center gap-2 bg-[#D9B14E] hover:bg-[#B98F35] text-white shadow-[0_2px_12px_rgba(168,85,247,0.35)] dark:bg-gradient-to-br dark:from-[#E8C766] dark:via-[#e8b830] dark:to-[#E8C766] dark:hover:brightness-105 dark:text-[#1A0800] text-sm font-semibold px-4 py-2 rounded-lg transition-all dark:shadow-[0_2px_12px_rgba(232,184,48,0.35)]"
          >
            <Plus size={16} /> Novo evento
          </button>
        </div>
      </div>

      {/* Events list */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="h-6 w-6 border-2 border-[#D9B14E] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Globe size={40} className="text-gray-300 mb-3" />
          <p className="text-gray-400 text-sm">Nenhum evento cadastrado ainda</p>
          <button onClick={openNew} className="mt-4 text-[#D9B14E] text-sm font-medium hover:underline">
            Adicionar primeiro evento
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {events.map((ev) => (
            <div
              key={ev.id}
              className={`flex items-center gap-4 rounded-xl border bg-white dark:bg-[#1A1916] p-4 transition-all max-md:flex-wrap max-md:gap-x-3 max-md:gap-y-2 max-md:p-3 ${
                ev.show_on_landing
                  ? 'border-gray-200 dark:border-[#34322B]'
                  : 'border-dashed border-gray-200 dark:border-[#34322B] opacity-60'
              }`}
            >
              {/* Flyer thumb */}
              <div
                className="shrink-0 rounded-lg overflow-hidden bg-gray-100 dark:bg-[#242320]"
                style={{ width: 64, height: 64 }}
              >
                {ev.flyer_mobile_url ? (
                  <img
                    src={ev.flyer_mobile_url}
                    alt={ev.nome}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Globe size={20} className="text-gray-300" />
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0 max-md:basis-[calc(100%-76px)]">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-gray-900 dark:text-gray-100 text-sm truncate">{ev.nome}</p>
                  {ev.tag && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full border border-amber-400 text-amber-600 dark:text-amber-400 shrink-0">
                      {ev.tag}
                    </span>
                  )}
                </div>
                {(ev.data || ev.dia_semana) && (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {ev.data}{ev.dia_semana ? ` · ${ev.dia_semana}` : ''}
                  </p>
                )}
                {ev.guests && (
                  <p className="text-xs text-gray-400 truncate">guests: {ev.guests}</p>
                )}
                {ev.link && (
                  <a
                    href={ev.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-[#D9B14E] hover:underline flex items-center gap-1 mt-0.5 max-md:min-w-0"
                  >
                    <ExternalLink size={10} className="max-md:shrink-0" /> <span className="max-md:truncate">{ev.link.length > 50 ? ev.link.slice(0, 50) + '…' : ev.link}</span>
                  </a>
                )}
              </div>

              {/* Click counter */}
              <div className="flex flex-col items-center shrink-0 min-w-[52px] max-md:ml-[76px] max-md:min-w-0 max-md:flex-row max-md:gap-1" title="Cliques no botão de ingresso">
                <div className="flex items-center gap-1 text-[#D9B14E]">
                  <MousePointerClick size={13} />
                  <span className="text-sm font-bold">{(clicks[ev.id] || 0).toLocaleString('pt-BR')}</span>
                </div>
                <span className="text-[10px] text-gray-400 mt-0.5 max-md:mt-0">cliques</span>
              </div>

              {/* Order badge */}
              <div className="flex items-center gap-1 shrink-0 text-gray-400">
                <GripVertical size={14} />
                <span className="text-xs">#{ev.display_order}</span>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1 shrink-0 max-md:ml-auto">
                <button
                  onClick={() => toggleVisible(ev)}
                  title={ev.show_on_landing ? 'Ocultar no site' : 'Mostrar no site'}
                  className={`p-2 rounded-lg transition-colors ${
                    ev.show_on_landing
                      ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'
                      : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-[#242320]'
                  }`}
                >
                  {ev.show_on_landing ? <Eye size={15} /> : <EyeOff size={15} />}
                </button>
                <button
                  onClick={() => openEdit(ev)}
                  className="p-2 rounded-lg text-gray-400 hover:text-[#D9B14E] hover:bg-[#D9B14E]/10 dark:hover:bg-[#D9B14E]/25 transition-colors"
                >
                  <Pencil size={15} />
                </button>
                <button
                  onClick={() => setDeleteConfirm(ev.id)}
                  className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit / Create Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-4xl w-full max-h-[92vh] overflow-hidden p-0 flex flex-col">
          <DialogHeader className="px-6 pt-5 pb-0 shrink-0">
            <DialogTitle>{editingId ? 'Editar evento' : 'Novo evento'}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-1 overflow-hidden min-h-0">

            {/* ── LEFT: form ── */}
            <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-4 min-w-0">
              {field('Nome do evento *', 'nome', 'text', 'ex: Bero All Night')}

              <div className="grid grid-cols-2 gap-3">
                {field('Data', 'data', 'date', '')}
                {field('Dia da semana', 'dia_semana', 'text', 'ex: Sábado')}
              </div>

              {field('Artista principal', 'artista', 'text', 'ex: Bero Costa (vazio se não tiver)')}
              {field('Guests / line-up', 'guests', 'text', 'ex: BeLeiTe + Dj Lukão')}

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Tag</label>
                <select
                  value={form.tag ?? 'ABERTO'}
                  onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#D9B14E]"
                >
                  <option value="VENDAS EM BREVE">Vendas em breve!</option>
                  <option value="VENDAS ABERTAS">Vendas abertas!</option>
                  <option value="SOLDOUT EM BREVE">Soldout em breve!</option>
                  <option value="SOLDOUT">Soldout!</option>
                  {['VENDAS EM BREVE', 'VENDAS ABERTAS', 'SOLDOUT EM BREVE', 'SOLDOUT'].includes(form.tag ?? '') ? null : <option value={form.tag ?? 'ABERTO'}>{form.tag || 'ABERTO'} (antigo)</option>}
                </select>
                <p className="mt-1 text-[11px] text-gray-400">No app, "Evento passado" entra sozinho pela data.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {field('Link de ingressos', 'link', 'url', 'https://...')}
                {field('Ingresso a partir de (R$)', 'ingresso_a_partir', 'number', 'ex: 60')}
              </div>

              {/* Lounges que abrem nesta noite (app do cliente) */}
              <div className="border-t border-gray-100 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Lounges da noite (app)</p>
                  <span className="text-[11px] text-gray-400">{Object.keys(loungesEscolhidos).length} de {lounges.length} abertos</span>
                </div>
                {lounges.length === 0 ? (
                  <p className="text-xs text-gray-400">Nenhum lounge no catálogo.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {lounges.map((l) => {
                      const aberto = l.id in loungesEscolhidos;
                      return (
                        <div key={l.id} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${aberto ? 'border-[#D9B14E]/60 bg-[#D9B14E]/5' : 'border-gray-200'}`}>
                          <input type="checkbox" checked={aberto} className="accent-[#D9B14E]"
                            onChange={(e) => setLoungesEscolhidos((a) => { const n = { ...a }; if (e.target.checked) n[l.id] = vazio(l); else delete n[l.id]; return n; })} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-800">{l.nome}</p>
                            <p className="text-[11px] text-gray-400">Padrão do catálogo: até {l.capacidade} pessoas</p>
                          </div>
                          {(['capacidade', 'preco', 'consumo'] as const).map((campo) => {
                            const v = aberto ? loungesEscolhidos[l.id]?.[campo] : null;
                            const ruim = aberto && (!(Number(v) > 0) || (campo === 'consumo' && Number(v) > Number(loungesEscolhidos[l.id]?.preco)) || (campo === 'capacidade' && (!Number.isInteger(Number(v)) || Number(v) > 100)));
                            return (
                              <label key={campo} className="flex flex-col text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                                {campo === 'preco' ? 'Valor cheio' : campo === 'consumo' ? 'Consumação' : 'Pessoas'}
                                <span className="flex items-center gap-1 text-xs font-normal normal-case text-gray-500">{campo !== 'capacidade' && 'R$'}
                                  <input type="number" min={campo === 'capacidade' ? 1 : 0} step={campo === 'capacidade' ? 1 : 50} disabled={!aberto} required={aberto} placeholder={aberto ? (campo === 'capacidade' ? 'Qtd.' : 'Valor') : ''}
                                    value={v ?? ''}
                                    onChange={(e) => setLoungesEscolhidos((a) => ({ ...a, [l.id]: { ...(a[l.id] ?? vazio(l)), [campo]: e.target.value === '' ? null : Number(e.target.value) } }))}
                                    className={`${campo === 'capacidade' ? 'w-16' : 'w-24'} rounded-md border px-2 py-1 text-sm text-gray-800 disabled:opacity-40 ${ruim ? 'border-red-300 bg-red-50' : 'border-gray-200'}`} />
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}
                <p className="mt-1 text-[11px] text-gray-400">Obrigatório em cada lounge aberto nesta noite: valor cheio e quanto dele vira consumação (ex.: R$ 5.000 com R$ 3.000 de consumação). Desmarcado = não abre no app.</p>
              </div>

              {/* Produtores parceiros (obrigatório escolher: parceiros ou "sem parceiro") */}
              <div className="border-t border-gray-100 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    <Handshake size={13} /> Produtores parceiros *
                  </p>
                  <span className="text-[11px] text-gray-400">
                    {parceirosEscolhidos.length > 0
                      ? `${parceirosEscolhidos.length} selecionado${parceirosEscolhidos.length === 1 ? '' : 's'}`
                      : form.sem_parceiro ? 'sem parceiro' : 'escolha obrigatória'}
                  </span>
                </div>
                {parceiros.length === 0 ? (
                  <p className="mb-2 text-xs text-gray-400">Nenhum parceiro cadastrado. Cadastre em Admin → Parceiros.</p>
                ) : (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {parceiros.map((p) => {
                      const ativo = parceirosEscolhidos.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setParceirosEscolhidos((atual) => ativo ? atual.filter((id) => id !== p.id) : [...atual, p.id]);
                            if (!ativo) setForm((f) => ({ ...f, sem_parceiro: false }));
                          }}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            ativo ? 'border-[#D9B14E] bg-[#D9B14E]/15 text-[#D9B14E]' : 'border-gray-200 text-gray-500 hover:border-gray-300'
                          }`}
                          title={p.telefone ?? undefined}
                        >
                          {ativo && <Check size={11} />} {p.nome}
                        </button>
                      );
                    })}
                  </div>
                )}
                <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-500">
                  <input
                    type="checkbox"
                    checked={parceirosEscolhidos.length === 0 && form.sem_parceiro}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, sem_parceiro: e.target.checked }));
                      if (e.target.checked) setParceirosEscolhidos([]);
                    }}
                    className="accent-[#D9B14E]"
                  />
                  Sem parceiro (evento só da casa)
                </label>
              </div>

              {/* Flyers */}
              <div className="border-t border-gray-100 pt-3">
                <p className="text-xs font-semibold text-gray-500 mb-3 uppercase tracking-wide">Imagens</p>

                {/* Mobile flyer */}
                <div className="mb-3">
                  <label className="block text-xs font-medium text-gray-500 mb-1">Flyer Mobile (quadrado)</label>
                  {form.flyer_mobile_url ? (
                    <div className="relative rounded-lg overflow-hidden border border-gray-200 bg-gray-50" style={{ height: 80 }}>
                      <img src={form.flyer_mobile_url} alt="mobile" className="h-full w-full object-cover" />
                      <button type="button" onClick={() => setForm((f) => ({ ...f, flyer_mobile_url: '' }))} className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5 text-white hover:bg-black/80"><X size={12} /></button>
                      <button type="button" onClick={() => mobileInputRef.current?.click()} className="absolute bottom-1 right-1 bg-black/60 rounded text-white text-[10px] px-1.5 py-0.5 hover:bg-black/80">Trocar</button>
                    </div>
                  ) : (
                    <div onClick={() => mobileInputRef.current?.click()} className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-200 bg-gray-50 cursor-pointer hover:border-[#D9B14E] hover:bg-[#D9B14E]/10 transition-colors" style={{ height: 80 }}>
                      {uploadingMobile ? <div className="h-5 w-5 border-2 border-[#D9B14E] border-t-transparent rounded-full animate-spin" /> : <><Upload size={18} className="text-gray-400 mb-1" /><span className="text-[11px] text-gray-400">Clique para enviar</span></>}
                    </div>
                  )}
                  <input ref={mobileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFlyer(f, 'mobile'); }} />
                </div>

                {/* Desktop flyer */}
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Flyer Desktop (banner largo)</label>
                  <div onClick={() => !form.flyer_desktop_url && desktopInputRef.current?.click()} className={`relative rounded-lg overflow-hidden border-2 border-dashed border-gray-200 bg-gray-50 transition-colors ${!form.flyer_desktop_url ? 'cursor-pointer hover:border-[#D9B14E] hover:bg-[#D9B14E]/10' : ''}`} style={{ height: 70 }}>
                    {form.flyer_desktop_url ? (
                      <>
                        <img src={form.flyer_desktop_url} alt="desktop" className="h-full w-full object-cover" />
                        <button type="button" onClick={() => setForm((f) => ({ ...f, flyer_desktop_url: '' }))} className="absolute top-1 right-1 bg-black/60 rounded-full p-0.5 text-white hover:bg-black/80"><X size={12} /></button>
                        <button type="button" onClick={() => desktopInputRef.current?.click()} className="absolute bottom-1 right-1 bg-black/60 rounded text-white text-[10px] px-1.5 py-0.5 hover:bg-black/80">Trocar</button>
                      </>
                    ) : uploadingDesktop ? (
                      <div className="h-full flex items-center justify-center"><div className="h-5 w-5 border-2 border-[#D9B14E] border-t-transparent rounded-full animate-spin" /></div>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center"><Upload size={18} className="text-gray-400 mb-1" /><span className="text-[11px] text-gray-400">Clique para enviar (banner)</span></div>
                    )}
                  </div>
                  <input ref={desktopInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFlyer(f, 'desktop'); }} />
                </div>
              </div>

              {/* Order + Visible */}
              <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-3">
                {field('Ordem', 'display_order', 'number', '1')}
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Exibir no site</label>
                  <button type="button" onClick={() => setForm((f) => ({ ...f, show_on_landing: !f.show_on_landing }))}
                    className={`w-full flex items-center justify-center gap-2 py-2 rounded-lg border text-sm font-medium transition-colors ${form.show_on_landing ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-gray-50 border-gray-200 text-gray-500'}`}>
                    {form.show_on_landing ? <><Eye size={14} /> Visível</> : <><EyeOff size={14} /> Oculto</>}
                  </button>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-1 pb-2">
                <button onClick={() => setModalOpen(false)} className="flex-1 py-2.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">Cancelar</button>
                <button onClick={handleSave} disabled={saving} className="flex-1 py-2.5 rounded-lg bg-[#D9B14E] hover:bg-[#B98F35] text-white text-sm font-medium transition-colors disabled:opacity-60">
                  {saving ? 'Salvando…' : 'Salvar'}
                </button>
              </div>
            </div>

            {/* ── RIGHT: live preview ── */}
            <div className="w-72 shrink-0 border-l border-gray-100 overflow-y-auto flex flex-col max-md:hidden" style={{ backgroundColor: '#1A0800' }}>
              <p className="text-[10px] tracking-[0.3em] uppercase px-4 pt-4 pb-3" style={{ color: 'rgba(245,212,112,0.5)' }}>Preview</p>

              {/* Mobile card preview */}
              <div className="px-3 mb-5">
                <p className="text-[9px] uppercase tracking-wider mb-2" style={{ color: 'rgba(255,255,255,0.25)' }}>Mobile</p>
                <div className="flex items-center gap-3 p-3 rounded-2xl" style={{ backgroundColor: '#2B0E00', border: '1px solid rgba(245,212,112,0.12)' }}>
                  {/* Thumb */}
                  <div className="shrink-0 rounded-xl overflow-hidden" style={{ width: 56, height: 56, backgroundColor: '#3a1500' }}>
                    {form.flyer_mobile_url
                      ? <img src={form.flyer_mobile_url} alt="" className="w-full h-full object-cover" />
                      : <div className="w-full h-full flex items-center justify-center text-lg">🎶</div>
                    }
                  </div>
                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-white text-xs leading-tight truncate">{form.nome || 'Nome do evento'}</p>
                    {form.artista && <p className="text-[11px] font-semibold truncate mt-0.5" style={{ color: '#E8C766' }}>{form.artista}</p>}
                    {form.guests && <p className="text-[10px] truncate" style={{ color: 'rgba(255,255,255,0.4)' }}>{form.guests}</p>}
                    <p className="text-[10px] mt-0.5" style={{ color: 'rgba(255,255,255,0.45)' }}>
                      {form.data
                        ? <><span style={{ color: 'rgba(255,255,255,0.75)', fontWeight: 700 }}>{form.data.slice(5).split('-').reverse().join('/')}</span>{form.dia_semana ? ` · ${form.dia_semana}` : ''}</>
                        : <span style={{ color: 'rgba(255,255,255,0.25)' }}>dd/mm · dia</span>
                      }
                    </p>
                  </div>
                  {/* Ticket btn */}
                  <div className="shrink-0 flex items-center justify-center rounded-xl" style={{ width: 38, height: 38, backgroundColor: '#E8C766' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1A0800" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 9a1 1 0 0 1 0-2V5a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v2a1 1 0 0 1 0 2v2a1 1 0 0 1 0 2v2a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-2a1 1 0 0 1 0-2V9z"/>
                      <line x1="9" y1="4" x2="9" y2="20" strokeDasharray="2 2"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* Desktop card preview */}
              <div className="px-3 pb-6">
                <p className="text-[9px] uppercase tracking-wider mb-2" style={{ color: 'rgba(255,255,255,0.25)' }}>Desktop</p>
                <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: '#2B0E00', border: '1px solid rgba(245,212,112,0.15)' }}>
                  {/* Banner */}
                  <div className="relative w-full overflow-hidden flex items-center justify-center" style={{ aspectRatio: '800/300', backgroundColor: '#1A0800', borderBottom: '1px solid rgba(245,212,112,0.1)' }}>
                    {form.flyer_desktop_url
                      ? <img src={form.flyer_desktop_url} alt="" className="w-full h-full object-cover" />
                      : <span className="text-3xl opacity-20">🖼</span>
                    }
                  </div>
                  {/* Body */}
                  <div className="p-3 flex flex-col gap-2">
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] tracking-widest px-2 py-0.5 rounded-full"
                        style={{ border: `1px solid ${(form.tag ?? '').includes('ABERT') ? '#E8C766' : 'rgba(255,255,255,0.15)'}`, color: (form.tag ?? '').includes('ABERT') ? '#E8C766' : 'rgba(255,255,255,0.35)' }}>
                        {form.tag || 'ABERTO'}
                      </span>
                      <span className="text-[10px]" style={{ color: 'rgba(255,255,255,0.4)' }}>
                        {form.data ? form.data.slice(5).split('-').reverse().join('/') : 'dd/mm'}{form.dia_semana ? ` · ${form.dia_semana}` : ''}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white leading-tight">{form.nome || 'Nome do evento'}</p>
                      {form.artista && <p className="text-xs font-semibold mt-0.5" style={{ color: '#E8C766' }}>{form.artista}</p>}
                      {form.guests && <p className="text-[10px] mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>special guests: <span style={{ color: 'rgba(255,255,255,0.65)' }}>{form.guests}</span></p>}
                    </div>
                    <div className="text-center text-[9px] tracking-widest py-2 rounded-xl font-bold" style={{ background: 'linear-gradient(135deg,#E8C766 0%,#e8b830 50%,#E8C766 100%)', color: '#1A0800' }}>
                      COMPRAR INGRESSO
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Excluir evento?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-gray-500 mt-1">
            Essa ação não pode ser desfeita. O evento será removido permanentemente.
          </p>
          <div className="flex gap-3 mt-4">
            <button
              onClick={() => setDeleteConfirm(null)}
              className="flex-1 py-2.5 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={() => deleteConfirm && handleDelete(deleteConfirm)}
              className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors"
            >
              Excluir
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
