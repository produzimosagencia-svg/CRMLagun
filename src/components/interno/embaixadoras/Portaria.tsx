// Portaria: check-in pelo QR da embaixadora (amb_checkin_por_codigo), check-in manual e amigo validado.
// Pensado para o navegador do celular na porta: campo grande, leitura pela câmera quando o aparelho deixa.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, QrCode, UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { confirmDialog } from '@/components/ConfirmDialog';
import { db, rpc, coins, dataLonga, dataHora, hojeBrasilia, limparErro, nomeNivel } from './base';
import { Bloco, Carregando, Erro, EtiquetaNivel } from './ui';

interface Ev { id: string; nome: string; data: string }
interface Amb { user_id: string; nome: string; card_code: string | null; level: string }
interface Leitura {
  nome: string; nivel: string; foto_url: string | null; vantagens: string | null;
  resultado: { checkin?: number; cedo?: number; indicacao?: number; ja_tinha?: boolean };
}
interface Check { id: string; at: string; via: string; ambassadors: { nome: string; level: string } | null }

type Detector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;

export default function Portaria() {
  const [eventos, setEventos] = useState<Ev[] | null>(null);
  const [evento, setEvento] = useState('');
  const [ambs, setAmbs] = useState<Amb[]>([]);
  const [codigo, setCodigo] = useState('');
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [falha, setFalha] = useState('');
  const [checks, setChecks] = useState<Check[]>([]);
  const [lendo, setLendo] = useState(false);
  const [camera, setCamera] = useState(false);
  const [amigoDe, setAmigoDe] = useState('');
  const [ingresso, setIngresso] = useState('');
  const [manual, setManual] = useState('');
  const [erro, setErro] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  // A leitura pela câmera roda num laço próprio: lê o evento atual por aqui, não pelo valor da hora em que ligou.
  const eventoRef = useRef('');
  eventoRef.current = evento;

  const carregar = useCallback(async () => {
    setErro('');
    try {
      const hoje = hojeBrasilia();
      const ontem = new Date(Date.now() - 86400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
      const em7 = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
      const [{ data: evs, error }, { data: as }] = await Promise.all([
        db.from('lagun_events').select('id, nome, data').gte('data', ontem).lte('data', em7).order('data'),
        db.from('ambassadors').select('user_id, nome, card_code, level').eq('status', 'active').order('nome'),
      ]);
      if (error) throw new Error(limparErro(error.message));
      const l = (evs ?? []) as Ev[];
      setEventos(l);
      setAmbs((as ?? []) as Amb[]);
      // Antes das 8h a noite ainda é a de ontem.
      const hora = Number(new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit' }));
      const alvo = hora < 8 ? ontem : hoje;
      setEvento((atual) => atual || (l.find((e) => e.data === alvo) ?? l.find((e) => e.data >= hoje) ?? l[0])?.id || '');
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const carregarChecks = useCallback(async () => {
    if (!evento) { setChecks([]); return; }
    const { data } = await db.from('amb_checkins').select('id, at, via, ambassadors(nome, level)').eq('event_id', evento).order('at', { ascending: false });
    setChecks((data ?? []) as unknown as Check[]);
  }, [evento]);
  useEffect(() => { carregarChecks(); }, [carregarChecks]);

  const pararCamera = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
  }, []);
  useEffect(() => pararCamera, [pararCamera]);

  async function ler(texto: string) {
    const c = texto.trim();
    if (!c) return;
    const ev = eventoRef.current;
    if (!ev) { toast.error('Escolha o evento da noite.'); return; }
    setLendo(true); setFalha(''); setLeitura(null);
    try {
      const r = await rpc<Leitura>('amb_checkin_por_codigo', { _codigo: c, _event_id: ev });
      setLeitura(r);
      setCodigo('');
      carregarChecks();
    } catch (e) {
      setFalha((e as Error).message);
    } finally {
      setLendo(false);
      campo.current?.focus();
    }
  }

  async function ligarCamera() {
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Ctor) { toast.error('Este navegador não lê QR pela câmera. Use o leitor do celular e cole o código, ou digite.'); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      stream.current = s;
      setCamera(true);
      const det = new Ctor({ formats: ['qr_code'] });
      requestAnimationFrame(() => {
        if (!video.current) return;
        video.current.srcObject = s;
        video.current.play();
        let ultimo = '';
        const passo = async () => {
          if (!stream.current || !video.current) return;
          try {
            const achados = await det.detect(video.current);
            const v = achados[0]?.rawValue;
            if (v && v !== ultimo) { ultimo = v; await ler(v); window.setTimeout(() => { ultimo = ''; }, 4000); }
          } catch { /* quadro sem imagem ainda */ }
          window.setTimeout(passo, 350);
        };
        passo();
      });
    } catch {
      toast.error('Sem acesso à câmera. Libere a câmera para este site no navegador.');
    }
  }

  async function registrarManual() {
    const a = ambs.find((x) => x.user_id === manual);
    if (!a || !evento) return;
    const ok = await confirmDialog({ title: 'Check-in sem QR', description: `Registrar a entrada de ${a.nome} agora? Use só quando o QR dela não abrir (celular descarregado, por exemplo).`, confirmText: 'Registrar' });
    if (!ok) return;
    setLendo(true); setFalha(''); setLeitura(null);
    try {
      const r = await rpc<Leitura['resultado']>('amb_registrar_checkin', { _ambassador_id: a.user_id, _event_id: evento, _via: 'manual' });
      setLeitura({ nome: a.nome, nivel: a.level, foto_url: null, vantagens: null, resultado: r });
      setManual('');
      carregarChecks();
    } catch (e) { setFalha((e as Error).message); } finally { setLendo(false); }
  }

  async function registrarAmigo() {
    const a = ambs.find((x) => x.user_id === amigoDe);
    if (!a || !evento) { toast.error('Escolha a embaixadora.'); return; }
    if (!ingresso.trim()) { toast.error('Informe o código do ingresso do amigo.'); return; }
    try {
      const c = await rpc<number>('amb_registrar_amigo', { _ambassador_id: a.user_id, _event_id: evento, _ingresso_ref: ingresso.trim() });
      if (c > 0) toast.success(`Amigo validado: +${coins(c)} coins para ${a.nome.split(' ')[0]}.`);
      else toast.warning('Registrado sem coins: esse ingresso já tinha sido usado, ela já passou do limite de amigos da noite ou bateu o teto do mês.');
      setIngresso('');
    } catch (e) { toast.error((e as Error).message); }
  }

  if (erro) return <Erro msg={erro} onTentar={carregar} />;
  if (!eventos) return <Carregando />;

  const ev = eventos.find((e) => e.id === evento);
  const r = leitura?.resultado;
  return (
    <div className="space-y-4 max-w-3xl">
      <label className="block space-y-1">
        <span className="text-xs text-muted-foreground">Evento da noite</span>
        <select className="h-11 w-full rounded-md border bg-background px-3 text-base" value={evento} onChange={(e) => { setEvento(e.target.value); setLeitura(null); setFalha(''); }}>
          {eventos.length === 0 && <option value="">Nenhum evento entre ontem e os próximos 7 dias</option>}
          {eventos.map((e) => <option key={e.id} value={e.id}>{dataLonga(e.data)} · {e.nome}</option>)}
        </select>
      </label>

      <Bloco titulo="Check-in da embaixadora" descricao="Leia o QR do ingresso dela (o mesmo da tela Ingressos do app). O check-in libera os coins da noite, o bônus de chegar cedo e a indicação.">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ler(codigo); }}>
          <Input ref={campo} autoFocus value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="LGN-FP:..." className="h-12 text-base font-mono" />
          <Button type="submit" className="h-12" disabled={lendo || !codigo.trim()}><QrCode size={16} className="mr-1" />Ler</Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {camera
            ? <Button variant="outline" onClick={pararCamera}><CameraOff size={14} className="mr-1" />Desligar câmera</Button>
            : <Button variant="outline" onClick={ligarCamera}><Camera size={14} className="mr-1" />Ler com a câmera</Button>}
        </div>
        {camera && <video ref={video} muted playsInline className="w-full max-w-sm rounded-lg bg-black" />}

        {falha && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/50 bg-red-500/10 p-4">
            <AlertCircle className="mt-0.5 shrink-0 text-red-500" size={20} />
            <p className="text-base font-medium">{falha}</p>
          </div>
        )}
        {leitura && r && (
          <div className={`rounded-xl border p-4 space-y-2 ${r.ja_tinha ? 'border-amber-500/50 bg-amber-500/10' : 'border-emerald-500/50 bg-emerald-500/10'}`}>
            <div className="flex items-center gap-3">
              {leitura.foto_url ? <img src={leitura.foto_url} alt="" className="h-14 w-14 rounded-full object-cover" /> : <CheckCircle2 size={36} className={r.ja_tinha ? 'text-amber-500' : 'text-emerald-500'} />}
              <div>
                <p className="text-lg font-semibold">{leitura.nome}</p>
                <EtiquetaNivel nivel={leitura.nivel} />
              </div>
            </div>
            {r.ja_tinha
              ? <p className="font-medium">Ela já tinha feito check-in nesta noite. Pode entrar, sem coins novos.</p>
              : (
                <p className="font-medium">
                  Check-in feito: +{coins(r.checkin)} coins
                  {r.cedo ? ` · chegou cedo +${coins(r.cedo)}` : ''}
                  {r.indicacao ? ` · indicação +${coins(r.indicacao)} para quem indicou` : ''}
                </p>
              )}
            {leitura.vantagens && <p className="text-sm">Vantagens do nível {nomeNivel(leitura.nivel)}: <strong>{leitura.vantagens}</strong></p>}
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t pt-3">
          <select className="h-10 flex-1 min-w-[200px] rounded-md border bg-background px-3 text-sm" value={manual} onChange={(e) => setManual(e.target.value)}>
            <option value="">Sem QR? Escolha a embaixadora</option>
            {ambs.map((a) => <option key={a.user_id} value={a.user_id}>{a.nome}{a.card_code ? ` (${a.card_code})` : ''}</option>)}
          </select>
          <Button variant="outline" disabled={!manual || lendo} onClick={registrarManual}>Check-in manual</Button>
        </div>
      </Bloco>

      <Bloco titulo="Amigo com ingresso do link dela" descricao="Ingresso comprado pelo link de venda da embaixadora e validado na porta. Até 5 amigos pagos por noite (configurável em Valores).">
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <select className="h-10 rounded-md border bg-background px-3 text-sm" value={amigoDe} onChange={(e) => setAmigoDe(e.target.value)}>
            <option value="">Embaixadora</option>
            {ambs.map((a) => <option key={a.user_id} value={a.user_id}>{a.nome}</option>)}
          </select>
          <Input value={ingresso} onChange={(e) => setIngresso(e.target.value)} placeholder="Código do ingresso do amigo" />
          <Button onClick={registrarAmigo}><UserPlus size={14} className="mr-1" />Validar amigo</Button>
        </div>
      </Bloco>

      <Bloco titulo={`Check-ins da noite${ev ? ` (${checks.length})` : ''}`}>
        {checks.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma embaixadora entrou ainda.</p> : (
          <div className="space-y-1.5">
            {checks.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2">{c.ambassadors?.nome} <EtiquetaNivel nivel={c.ambassadors?.level} /></span>
                <span className="text-xs text-muted-foreground">{dataHora(c.at)} · {c.via === 'qr' ? 'QR' : c.via}</span>
              </div>
            ))}
          </div>
        )}
      </Bloco>
    </div>
  );
}
