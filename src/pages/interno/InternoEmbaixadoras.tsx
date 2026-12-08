// Painel da Lagun do Clube de Embaixadoras v2 (Lagun Coins), seção 8 da especificação do Bruno
// (app-iphone/docs/app-clube-embaixadoras-2026-12-07). Cada aba é uma subpágina
// /interno/embaixadoras/<aba>; o menu lateral lista as mesmas abas.
import { lazy, Suspense, type ComponentType } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useAmbOperador } from '@/components/interno/embaixadoras/base';
import { Carregando } from '@/components/interno/embaixadoras/ui';

const VisaoGeral = lazy(() => import('@/components/interno/embaixadoras/VisaoGeral'));
const Aprovacao = lazy(() => import('@/components/interno/embaixadoras/Aprovacao'));
const Eventos = lazy(() => import('@/components/interno/embaixadoras/Eventos'));
const Embaixadoras = lazy(() => import('@/components/interno/embaixadoras/Embaixadoras'));
const Loja = lazy(() => import('@/components/interno/embaixadoras/Loja'));
const Relampagos = lazy(() => import('@/components/interno/embaixadoras/Relampagos'));
const Desafio = lazy(() => import('@/components/interno/embaixadoras/Desafio'));
const Ranking = lazy(() => import('@/components/interno/embaixadoras/Ranking'));
const Valores = lazy(() => import('@/components/interno/embaixadoras/Valores'));
const Portaria = lazy(() => import('@/components/interno/embaixadoras/Portaria'));
const Saques = lazy(() => import('@/components/interno/embaixadoras/Saques'));

/** Abas do painel (o menu lateral do InternoLayout e a casca do celular listam as mesmas, na mesma ordem). */
const ABAS_EMBAIXADORAS = [
  { aba: 'visao-geral', nome: 'Visão geral' },
  { aba: 'aprovacao', nome: 'Aprovação' },
  { aba: 'eventos', nome: 'Eventos' },
  { aba: 'embaixadoras', nome: 'Embaixadoras' },
  { aba: 'loja', nome: 'Loja e resgates' },
  { aba: 'relampago', nome: 'Bônus Relâmpago' },
  { aba: 'desafio', nome: 'Desafio da semana' },
  { aba: 'ranking', nome: 'Ranking do mês' },
  { aba: 'valores', nome: 'Valores' },
  { aba: 'portaria', nome: 'Portaria' },
  { aba: 'saques', nome: 'Troca por dinheiro' },
] as const;

const COMPONENTES: Record<string, ComponentType> = {
  'visao-geral': VisaoGeral, aprovacao: Aprovacao, eventos: Eventos, embaixadoras: Embaixadoras, loja: Loja,
  relampago: Relampagos, desafio: Desafio, ranking: Ranking, valores: Valores, portaria: Portaria, saques: Saques,
};

export default function InternoEmbaixadoras() {
  const { user } = useAuth();
  const operador = useAmbOperador(user?.id);
  const { aba = 'visao-geral' } = useParams();
  const Componente = COMPONENTES[aba];

  if (!Componente) return <Navigate to="/interno/embaixadoras/visao-geral" replace />;
  if (operador === null) return <Carregando />;

  if (!operador) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <div className="rounded-xl border p-6 text-center space-y-3">
          <ShieldAlert className="mx-auto text-amber-500" size={32} />
          <h1 className="text-lg font-semibold">Acesso só para quem opera o Clube de Embaixadoras</h1>
          <p className="text-sm text-muted-foreground">
            Seu usuário ainda não está liberado como operador do clube. Peça para a Lagun (Bruno) ou para a Produzimos
            ativar o acesso de operador no seu perfil.
          </p>
        </div>
      </div>
    );
  }

  const atual = ABAS_EMBAIXADORAS.find((a) => a.aba === aba);
  return (
    <div className="space-y-5 max-w-7xl">
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Clube de Embaixadoras · Lagun Coins</p>
        <h1 className="text-2xl font-semibold">{atual?.nome}</h1>
      </div>
      <Suspense fallback={<Carregando />}>
        <Componente />
      </Suspense>
    </div>
  );
}
