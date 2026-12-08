// Peças visuais repetidas nas abas do painel de embaixadoras.
import { useRef, useState, type ReactNode } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { NIVEL_COR, nomeNivel, subirArquivo, ehVideo } from './base';

export function Indicador({ rotulo, valor, detalhe, alerta, onClick }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; alerta?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`rounded-xl border p-4 text-left ${alerta ? 'border-red-500/50 bg-red-500/5' : ''} ${onClick ? 'hover:bg-muted/40 transition-colors' : ''}`}>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="text-xl font-semibold mt-1 tabular-nums">{valor}</p>
      {detalhe && <p className="text-xs text-muted-foreground mt-1">{detalhe}</p>}
    </Tag>
  );
}

export function Bloco({ titulo, descricao, acoes, children, className = '' }: { titulo?: ReactNode; descricao?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border p-4 md:p-5 space-y-4 ${className}`}>
      {(titulo || acoes) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {titulo && <h2 className="text-base font-semibold">{titulo}</h2>}
            {descricao && <p className="text-sm text-muted-foreground mt-0.5">{descricao}</p>}
          </div>
          {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

const TONS: Record<string, string> = {
  verde: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  amarelo: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  vermelho: 'bg-red-500/15 text-red-600 dark:text-red-400',
  azul: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  roxo: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-400',
  cinza: 'bg-muted text-muted-foreground',
};
export function Etiqueta({ tom = 'cinza', children }: { tom?: keyof typeof TONS; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONS[tom]}`}>{children}</span>;
}

export function EtiquetaNivel({ nivel }: { nivel: string | null | undefined }) {
  const cor = NIVEL_COR[nivel ?? ''] ?? '#888';
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold" style={{ borderColor: `${cor}66`, color: cor }}>
      <span className="h-2 w-2 rounded-full" style={{ background: cor }} />
      {nomeNivel(nivel) || 'Sem nível'}
    </span>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{children}</div>;
}

export function Carregando() {
  return <div className="flex h-40 items-center justify-center"><div className="h-7 w-7 animate-spin rounded-full border-2 border-[#FFE14D] border-t-transparent" /></div>;
}

export function Erro({ msg, onTentar }: { msg: string; onTentar?: () => void }) {
  return (
    <div className="rounded-xl border border-red-500/40 bg-red-500/5 p-4 text-sm">
      <p className="text-red-600 dark:text-red-400">{msg}</p>
      {onTentar && <Button variant="outline" size="sm" className="mt-3" onClick={onTentar}>Tentar de novo</Button>}
    </div>
  );
}

export function SeletorMes({ valor, onChange }: { valor: string; onChange: (m: string) => void }) {
  return (
    <input
      type="month"
      value={valor}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      className="h-9 rounded-md border bg-background px-3 text-sm"
      aria-label="Mês"
    />
  );
}

/**
 * Arquivo do bucket público amb-arquivos: mostra o atual, troca ou retira.
 * onChange recebe a URL pública nova (ou null para retirar) e é quem grava no banco.
 */
export function CampoArquivo({ rotulo, url, pasta, aceita = 'image/*', onChange }: {
  rotulo: string; url: string | null; pasta: string; aceita?: string; onChange: (url: string | null) => Promise<void> | void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [subindo, setSubindo] = useState(false);
  const escolher = async (f: File | undefined) => {
    if (!f) return;
    setSubindo(true);
    try {
      const nova = await subirArquivo(f, pasta);
      await onChange(nova);
      toast.success(`${rotulo}: arquivo salvo.`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSubindo(false);
      if (ref.current) ref.current.value = '';
    }
  };
  return (
    <div className="rounded-lg border p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium">{rotulo}</p>
        {url && (
          <button type="button" className="text-muted-foreground hover:text-red-500" aria-label={`Retirar ${rotulo}`}
            onClick={async () => { try { await onChange(null); } catch (e) { toast.error((e as Error).message); } }}>
            <X size={14} />
          </button>
        )}
      </div>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="block">
          {ehVideo(url)
            ? <video src={url} className="h-28 w-full rounded object-cover bg-black" muted />
            : <img src={url} alt={rotulo} className="h-28 w-full rounded object-contain bg-black/40" />}
        </a>
      ) : (
        <div className="flex h-28 items-center justify-center rounded bg-muted/40 text-xs text-muted-foreground">Nenhum arquivo</div>
      )}
      <input ref={ref} type="file" accept={aceita} className="hidden" onChange={(e) => escolher(e.target.files?.[0])} />
      <Button type="button" variant="outline" size="sm" className="w-full" disabled={subindo} onClick={() => ref.current?.click()}>
        {subindo ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <Upload size={14} className="mr-1.5" />}
        {url ? 'Trocar' : 'Subir'}
      </Button>
    </div>
  );
}

export function CampoNumero({ rotulo, valor, onChange, min, max, passo, sufixo, ajuda }: {
  rotulo: string; valor: number | ''; onChange: (v: number | '') => void; min?: number; max?: number; passo?: number; sufixo?: string; ajuda?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-muted-foreground">{rotulo}</span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          value={typeof valor === 'number' && Number.isNaN(valor) ? '' : valor}
          min={min}
          max={max}
          step={passo ?? 1}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          className="h-9 w-full rounded-md border bg-background px-3 text-sm tabular-nums"
        />
        {sufixo && <span className="text-xs text-muted-foreground whitespace-nowrap">{sufixo}</span>}
      </div>
      {ajuda && <span className="block text-[11px] text-muted-foreground">{ajuda}</span>}
    </label>
  );
}
