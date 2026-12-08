import { useState, useEffect, useCallback, Suspense, type ReactNode, type AnimationEvent } from 'react';
import { Navigate, Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useSidebarSettings, type SidebarKey } from '@/hooks/useSidebarSettings';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  LogOut, Menu, X, ChevronRight, Ticket, MessageCircle, Send, Settings, User, Sparkles, HelpCircle,
  Megaphone, BarChart3, Trophy, Users, ClipboardList, Cake, Globe, CalendarRange, LayoutDashboard,
  TrendingUp, MessagesSquare, ShoppingCart, RotateCcw, MousePointerClick, Zap, Crown, Database, Activity, Clock,
  type LucideIcon,
  Handshake, BadgeDollarSign, Target, UserPlus, Wallet, History,
  Gem, CheckSquare, CalendarDays, Store, Settings2, ScanLine, Banknote,
} from 'lucide-react';
import { useAmbOperador } from '@/components/interno/embaixadoras/base';
import SplashScreen from '@/components/SplashScreen';
import { AberturaSistema, SinalPaginaPronta, deveMostrarAbertura } from '@/components/interno/AberturaSistema';
import { EscolhaSessao } from '@/components/interno/EscolhaSessao';
import { SESSOES, CHAVES_COMUNS, esquecerSessao, noAppDesktop, useSessao } from '@/components/interno/sessoes';
import { LayoutGrid, Armchair } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { DefinirSenha } from '@/components/interno/DefinirSenha';
import { supabase } from '@/integrations/supabase/client';
import { useAppMobile } from '@/hooks/useAppMobile';
import { useManifestInterno } from '@/hooks/useManifestInterno';
import { AppMobile } from '@/components/interno/mobile/AppMobile';
import { CascaApp } from '@/app-desktop/CascaApp';
import flamingoLagun from '@/assets/flamingo-solo.png';
import logoPrive from '@/assets/logo-prive-preto.png';

interface EventItem { id: string; name: string }

// Módulos preservados no código, mas retirados da navegação interna do Lagun.
const DISABLED_SIDEBAR_MODULES = new Set(['prive', 'zig_tickets', 'blueticket']);

// ─── Estrutura de navegação ─────────────────────────────────────────────────
// Sidebar 1 (trilho): só ícones, nome no balão ao passar o mouse.
// Sidebar 2 (painel): sub-itens da seção ativa; só aparece quando a seção tem filhos.
export interface SubItem { label: string; to: string; end?: boolean; icon?: LucideIcon }
export interface Section {
  key: string;
  label: string;
  icon?: LucideIcon;
  render?: (active: boolean) => ReactNode; // ícone customizado (logo do Privê)
  to: string;                              // destino ao clicar no trilho
  isActive: (path: string) => boolean;
  children?: SubItem[];
}

/**
 * Envolve o conteúdo da página para a entrada em cascata (blocos e cards um
 * depois do outro) e se livra da classe assim que a última animação termina.
 * Enquanto a classe existe o navegador mantém camadas de composição; retirá-la
 * devolve os elementos ao fluxo normal e o scroll volta a repintar sem rastro.
 * Página carregada sob demanda (Suspense) também anima: os blocos que chegam
 * depois ainda encontram a classe. O limite de 2s garante a retirada.
 */
function TransicaoPagina({ chave, children }: { chave: string; children: ReactNode }) {
  const [animando, setAnimando] = useState(true);
  useEffect(() => {
    setAnimando(true);
    const t = window.setTimeout(() => setAnimando(false), 2000);
    return () => window.clearTimeout(t);
  }, [chave]);
  const terminou = (e: AnimationEvent<HTMLDivElement>) => {
    if (e.animationName !== 'n-cascata') return;
    const resta = e.currentTarget.getAnimations({ subtree: true })
      .some((a) => (a as CSSAnimation).animationName === 'n-cascata');
    if (!resta) setAnimando(false);
  };
  return (
    <div className={animando ? 'n-cascata' : undefined} onAnimationEnd={terminou}>
      {children}
    </div>
  );
}

/**
 * A abertura (ícones sobre o fundo de areia) fica aqui fora, num ponto fixo da
 * árvore: dentro do layout ela seria remontada a cada troca entre carregando,
 * celular e computador, e recomeçaria do zero.
 */
export default function InternoLayout() {
  const [abertura, setAbertura] = useState(deveMostrarAbertura);
  const fecharAbertura = useCallback(() => setAbertura(false), []);
  return (
    <>
      <AberturaSistema visivel={abertura} onFim={fecharAbertura} />
      <InternoLayoutConteudo />
    </>
  );
}

function InternoLayoutConteudo() {
  const { user, loading, isPartner, isAdmin, roles, signOut } = useAuth();
  // Pagamentos: só quem está na lista lagun_pagamentos_usuarios (Bruno e Peset).
  const [podePagar, setPodePagar] = useState(false);
  useEffect(() => {
    if (!user) { setPodePagar(false); return; }
    let vivo = true;
    (supabase as any).from('lagun_pagamentos_usuarios').select('user_id').eq('user_id', user.id).maybeSingle()
      .then(({ data }: { data: unknown }) => { if (vivo) setPodePagar(!!data); });
    return () => { vivo = false; };
  }, [user?.id]);
  // Clube de Embaixadoras: só quem tem profiles.is_amb_operator (a RLS e as funções conferem de novo).
  const ambOperador = useAmbOperador(user?.id) === true;
  const { isEnabled: isEnabledSetting } = useSidebarSettings();
  const isEnabled = (key: SidebarKey) => !DISABLED_SIDEBAR_MODULES.has(key) && isEnabledSetting(key);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [zigEvents, setZigEvents] = useState<EventItem[]>([]);
  // Splash pós-login: flag gravado pelo InternoLogin apenas em autenticação
  // bem-sucedida; consumido uma única vez aqui (não dispara em rotas internas).
  const [splash, setSplash] = useState(() => sessionStorage.getItem('interno-splash') === '1');
  // Primeiro acesso com a senha geral: null = ainda verificando.
  const [precisaDefinirSenha, setPrecisaDefinirSenha] = useState<boolean | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname;
  // Celular (abaixo de 768px): casca de aplicativo no lugar do trilho e da gaveta.
  const appMobile = useAppMobile();
  // App de computador: sessão escolhida (Marketing, Vendedores, Financeiro, Admin).
  const [sessao, setSessao] = useSessao();
  // "Trocar sessão": a escolha aparece por cima do painel atual.
  const [trocando, setTrocando] = useState(false);
  // Sair: o painel esmaece antes de encerrar a sessão (o login entra em seguida).
  const [saindoConta, setSaindoConta] = useState(false);
  // Conta as escolhas de sessão: cada uma faz o menu e a página entrarem de novo.
  const [revela, setRevela] = useState(0);
  useManifestInterno();

  useEffect(() => { if (splash) sessionStorage.removeItem('interno-splash'); }, [splash]);

  // O painel tem um modo só (noturno). A classe `dark` continua ligada porque
  // as telas usam variantes dark: do Tailwind; sem ela o texto sairia claro.
  useEffect(() => {
    document.documentElement.classList.add('dark');
    localStorage.removeItem('interno-tema');
    localStorage.removeItem('interno-theme');
  }, []);

  useEffect(() => {
    supabase.from('webhook_logs').select('payload, source').eq('source', 'zig_tickets').then(({ data }) => {
      if (!data) return;
      const map = new Map<string, string>();
      for (const row of data) {
        const p = (row.payload as any)?.payload;
        if (p?.event?.id && p?.event?.name) map.set(String(p.event.id), p.event.name);
      }
      setZigEvents(Array.from(map, ([id, name]) => ({ id, name })));
    });
  }, []);

  useEffect(() => {
    if (!user?.id) { setPrecisaDefinirSenha(null); return; }
    let vivo = true;
    (supabase as any).from('profiles').select('precisa_definir_senha').eq('id', user.id).maybeSingle()
      .then(({ data }: { data: { precisa_definir_senha?: boolean } | null }) => {
        if (vivo) setPrecisaDefinirSenha(Boolean(data?.precisa_definir_senha));
      });
    return () => { vivo = false; };
  }, [user?.id]);

  // Overlay da splash: fica ACIMA de tudo (z-100) enquanto o app carrega por
  // baixo — inclusive sobre o spinner de loading, evitando qualquer piscada.
  const splashOverlay = splash ? <SplashScreen onComplete={() => setSplash(false)} /> : null;

  // Espera também a checagem da senha, senão o painel pisca antes da tela de cadastro.
  if (loading || (user && precisaDefinirSenha === null)) {
    return (
      <>
        {splashOverlay}
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="h-8 w-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
        </div>
      </>
    );
  }

  if (!user || !isPartner) return <Navigate to="/interno/login" replace />;

  // Bloqueia o painel até a pessoa trocar a senha geral por uma própria.
  if (precisaDefinirSenha) {
    const primeiroNome = (user.user_metadata?.full_name as string | undefined)?.split(' ')[0] ?? '';
    return <DefinirSenha nome={primeiroNome} onConcluido={() => setPrecisaDefinirSenha(false)} onSair={signOut} />;
  }

  const userName = user.user_metadata?.full_name
    ? (user.user_metadata.full_name as string).split(' ')[0]
    : user.email?.split('@')[0] ?? 'Usuário';

  // Role-based visibility
  const hasDesignRole = roles.includes('design');
  const hasTrafegoRole = roles.includes('trafego');
  const isFullAccess = isAdmin || (!hasDesignRole && !hasTrafegoRole);
  const canSeeHome = isFullAccess;
  const canSeeCRM = isFullAccess;
  const canSeeWhatsApp = isFullAccess || hasTrafegoRole;
  const canSeeZigTickets = isFullAccess;
  const canSeeAds = isFullAccess || hasTrafegoRole;
  const canSeeDesign = isFullAccess || hasDesignRole;

  // Redirect design-only users away from routes they can't access
  if (hasDesignRole && !isFullAccess) {
    const designAllowed = ['/interno/marketing/design', '/interno/marketing/referencias', '/interno/perfil'];
    if (!designAllowed.some((p) => path.startsWith(p))) return <Navigate to="/interno/marketing/design" replace />;
  }

  const startsWith = (...prefixes: string[]) => (p: string) => prefixes.some((x) => p.startsWith(x));
  const exact = (...paths: string[]) => (p: string) => paths.includes(p);

  // Navegação em grupos — cada grupo vira um bloco separado por uma linha fina
  // no trilho. Ordem definida com o time.
  const navGroups: Section[][] = [
    // Visão geral
    [
      canSeeHome && isEnabled('dashboard') && { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, to: '/interno/dashboard', isActive: exact('/interno/dashboard') },
      canSeeHome && { key: 'visao_geral', label: 'Visão geral', icon: Activity, to: '/interno/visao-geral', isActive: exact('/interno/visao-geral') },
      canSeeDesign && !canSeeHome && { key: 'referencias', label: 'Referências', icon: Sparkles, to: '/interno/marketing/referencias', isActive: startsWith('/interno/marketing/referencias') },
      canSeeHome && isEnabled('landing') && { key: 'landing', label: 'Landing Page', icon: Globe, to: '/interno/landing', isActive: startsWith('/interno/landing') },
      canSeeHome && { key: 'lounges', label: 'Lounges', icon: Armchair, to: '/interno/lounges', isActive: startsWith('/interno/lounges') },
      ambOperador && {
        key: 'embaixadoras', label: 'Embaixadoras', icon: Gem, to: '/interno/embaixadoras/visao-geral', isActive: startsWith('/interno/embaixadoras'),
        children: [
          { label: 'Visão geral', to: '/interno/embaixadoras/visao-geral', icon: LayoutDashboard },
          { label: 'Aprovação', to: '/interno/embaixadoras/aprovacao', icon: CheckSquare },
          { label: 'Eventos', to: '/interno/embaixadoras/eventos', icon: CalendarDays },
          { label: 'Embaixadoras', to: '/interno/embaixadoras/embaixadoras', icon: Users },
          { label: 'Loja e resgates', to: '/interno/embaixadoras/loja', icon: Store },
          { label: 'Bônus Relâmpago', to: '/interno/embaixadoras/relampago', icon: Zap },
          { label: 'Desafio da semana', to: '/interno/embaixadoras/desafio', icon: Target },
          { label: 'Ranking do mês', to: '/interno/embaixadoras/ranking', icon: Trophy },
          { label: 'Valores', to: '/interno/embaixadoras/valores', icon: Settings2 },
          { label: 'Portaria', to: '/interno/embaixadoras/portaria', icon: ScanLine },
          { label: 'Troca por dinheiro', to: '/interno/embaixadoras/saques', icon: Banknote },
        ],
      },
    ],
    // O que chega do público
    [
      canSeeWhatsApp && isEnabled('chat') && { key: 'chat', label: 'Chat', icon: MessageCircle, to: '/interno/whatsapp/chat', isActive: exact('/interno/whatsapp/chat') },
      canSeeHome && isEnabled('social_media') && { key: 'social_media', label: 'Social Media', icon: BarChart3, to: '/interno/marketing/social-media', isActive: startsWith('/interno/marketing/social-media') },
      canSeeHome && isEnabled('comentarios') && { key: 'comentarios', label: 'Comentários', icon: MessagesSquare, to: '/interno/comentarios', isActive: startsWith('/interno/comentarios') },
    ],
    // O que a gente dispara
    [
      canSeeHome && isEnabled('automacoes') && { key: 'automacoes', label: 'Automações', icon: Zap, to: '/interno/automacoes', isActive: startsWith('/interno/automacoes') },
      canSeeWhatsApp && isEnabled('whatsapp') && {
        key: 'whatsapp', label: 'Disparo', icon: Send, to: '/interno/whatsapp',
        isActive: (p) => p.startsWith('/interno/whatsapp') && p !== '/interno/whatsapp/chat',
        children: [
          { label: 'Dashboard', to: '/interno/whatsapp', end: true, icon: BarChart3 },
          { label: 'Status', to: '/interno/whatsapp/status', icon: Activity },
          { label: 'Janela de 24h', to: '/interno/whatsapp/24h', icon: Clock },
          { label: 'Carrinho Abandonado', to: '/interno/whatsapp/carrinho-abandonado', icon: ShoppingCart },
          { label: 'Aniversário', to: '/interno/whatsapp/aniversario', icon: Cake },
          { label: 'Estornos', to: '/interno/whatsapp/estornos', icon: RotateCcw },
          { label: 'Rastreamento', to: '/interno/whatsapp/rastreamento', icon: MousePointerClick },
          { label: 'Resumo para produtores', to: '/interno/whatsapp/resumo-produtores', icon: Handshake },
        ],
      },
      canSeeAds && isEnabled('ads') && {
        key: 'ads', label: 'Performance', icon: TrendingUp, to: '/interno/ads/campanhas', isActive: startsWith('/interno/ads', '/interno/trafego-gpt'),
        children: [
          { label: 'Campanhas', to: '/interno/ads/campanhas', icon: BarChart3 },
          { label: 'Criativos Campeões', to: '/interno/ads/criativos', icon: Trophy },
        ],
      },
    ],
    // Dados e organização (bilheteria entra aqui quando reativada no Admin)
    [
      canSeeCRM && isEnabled('crm') && {
        key: 'crm', label: 'CRM', icon: Users, to: '/interno/crm-visao-geral',
        isActive: startsWith('/interno/crm-visao-geral', '/interno/eventos', '/interno/clientes', '/interno/aniversariantes', '/interno/divulgadores', '/interno/superclientes', '/interno/base', '/interno/ranking'),
        children: [
          { label: 'Visão geral', to: '/interno/crm-visao-geral', end: true, icon: LayoutDashboard },
          { label: 'Clientes', to: '/interno/clientes', icon: Users },
          { label: 'Superclientes', to: '/interno/superclientes', icon: Crown },
          { label: 'Aniversariantes', to: '/interno/aniversariantes', icon: Cake },
          { label: 'Ranking de interação', to: '/interno/ranking', icon: Trophy },
          { label: 'Influenciadores', to: '/interno/divulgadores', icon: Megaphone },
          ...(canSeeHome && isEnabled('base') ? [{ label: 'Base', to: '/interno/base', icon: Database }] : []),
        ],
      },
      canSeeCRM && isEnabled('vendedores') && {
        key: 'vendedores', label: 'Vendedores', icon: BadgeDollarSign, to: '/interno/vendedores/ranking', isActive: startsWith('/interno/vendedores'),
        children: [
          { label: 'Ranking mensal', to: '/interno/vendedores/ranking', icon: Trophy },
          { label: 'Panorama geral', to: '/interno/vendedores/panorama', icon: LayoutDashboard },
          { label: 'Performance', to: '/interno/vendedores/performance', icon: TrendingUp },
          { label: 'Metas pessoais', to: '/interno/vendedores/metas', icon: Target },
          { label: 'Cadastro', to: '/interno/vendedores/cadastro', icon: UserPlus },
        ],
      },
      podePagar && isEnabled('pagamentos') && {
        key: 'pagamentos', label: 'Pagamentos', icon: Wallet, to: '/interno/pagamentos/a-pagar', isActive: startsWith('/interno/pagamentos'),
        children: [
          { label: 'A pagar', to: '/interno/pagamentos/a-pagar', icon: Send },
          { label: 'Histórico', to: '/interno/pagamentos/historico', icon: History },
          { label: 'Favorecidos', to: '/interno/pagamentos/favorecidos', icon: UserPlus },
        ],
      },
      isEnabled('tarefas') && { key: 'tarefas', label: 'Tarefas', icon: ClipboardList, to: '/interno/tarefas', isActive: startsWith('/interno/tarefas') },
      isEnabled('calendario') && { key: 'calendario', label: 'Calendário', icon: CalendarRange, to: '/interno/calendario', isActive: startsWith('/interno/calendario') },
      canSeeHome && isEnabled('blueticket') && {
        key: 'blueticket', label: 'Blueticket', icon: Ticket, to: '/interno/blueticket', isActive: startsWith('/interno/blueticket', '/interno/lebai', '/interno/aura'),
        children: [{ label: 'Painel', to: '/interno/blueticket', end: true }, { label: 'Le Bai', to: '/interno/lebai' }, { label: 'Aura', to: '/interno/aura' }],
      },
      canSeeHome && isEnabled('prive') && {
        key: 'prive', label: 'Privê', to: '/interno/prive', isActive: startsWith('/interno/prive'),
        render: (active) => <img src={logoPrive} alt="Privê" className={`h-3.5 w-auto invert transition-opacity ${active ? 'opacity-100' : 'opacity-60'}`} />,
      },
      canSeeZigTickets && isEnabled('zig_tickets') && {
        key: 'zig_tickets', label: 'Zig Tickets', icon: Ticket, to: '/interno/zig-tickets/geral', isActive: startsWith('/interno/zig-tickets'),
        children: [{ label: 'Geral', to: '/interno/zig-tickets/geral', end: true }, ...zigEvents.map((e) => ({ label: e.name, to: `/interno/zig-tickets/${e.id}` }))],
      },
    ],
  ].map((g) => g.filter(Boolean) as Section[]).filter((g) => g.length > 0);

  // Conta e sessão ficam no rodapé do trilho, fora dos grupos.
  const contaSections: Section[] = [
    isAdmin && { key: 'admin', label: 'Admin', icon: Settings, to: '/interno/admin', isActive: startsWith('/interno/admin') },
    { key: 'perfil', label: 'Perfil', icon: User, to: '/interno/perfil', isActive: startsWith('/interno/perfil') },
  ].filter(Boolean) as Section[];

  const sections: Section[] = [...navGroups.flat(), ...contaSections];

  const activeSection = sections.find((s) => s.isActive(path));
  const panelItems = activeSection?.children ?? [];

  // App de computador: o painel se divide em sessões (ver sessoes.ts). Cada
  // pessoa vê as sessões que têm ao menos uma seção liberada para ela.
  const modoSessoes = noAppDesktop() && !appMobile;
  const sessoesDisponiveis = SESSOES.filter((s) => s.chaves.some((k) => sections.some((x) => x.key === k)));
  const sessaoAtual = modoSessoes ? sessoesDisponiveis.find((s) => s.id === sessao) : undefined;
  const naSessao = (s: Section) => !sessaoAtual || sessaoAtual.chaves.includes(s.key) || CHAVES_COMUNS.has(s.key);
  // Dentro de uma sessão o menu segue a ordem da sessão (ex.: Vendedores antes
  // do CRM) e as seções comuns ficam num grupo à parte, embaixo.
  const ordem = (s: Section) => sessaoAtual?.chaves.indexOf(s.key) ?? 0;
  const gruposVisiveis = sessaoAtual
    ? [
        navGroups.flat().filter((s) => sessaoAtual.chaves.includes(s.key)).sort((a, b) => ordem(a) - ordem(b)),
        navGroups.flat().filter((s) => CHAVES_COMUNS.has(s.key)),
      ].filter((g) => g.length > 0)
    : navGroups.map((g) => g.filter(naSessao)).filter((g) => g.length > 0);
  const contaVisivel = contaSections.filter(naSessao);
  const inicioDaSessao = (id: string) => {
    const def = SESSOES.find((x) => x.id === id);
    for (const chave of def?.chaves ?? []) {
      const s = sections.find((x) => x.key === chave);
      if (s) return s.to;
    }
    return undefined;
  };

  const sair = () => {
    if (saindoConta) return;
    setSaindoConta(true);
    window.setTimeout(() => { esquecerSessao(); signOut(); }, 360);
  };

  // A escolha de sessão é uma camada por cima do painel, sempre no mesmo ponto
  // da árvore (primeiro filho), para poder animar a saída quando o painel entra.
  const mostrarEscolha = modoSessoes && sessoesDisponiveis.length > 0 && (!sessaoAtual || trocando);
  const camadaEscolha = (
    <AnimatePresence>
      {mostrarEscolha && (
        <EscolhaSessao
          key="escolha"
          sessoes={sessoesDisponiveis}
          nome={userName}
          onSair={sair}
          onEscolher={(id) => {
            const destino = inicioDaSessao(id);
            setSessao(id);
            setTrocando(false);
            setRevela((n) => n + 1);
            if (destino) navigate(destino, { replace: true });
          }}
        />
      )}
    </AnimatePresence>
  );

  // Ainda sem sessão escolhida: só a escolha, sobre preto.
  if (modoSessoes && !sessaoAtual && sessoesDisponiveis.length > 0) {
    return (
      <>
        {camadaEscolha}
        {splashOverlay}
        <div className="h-screen bg-black" />
      </>
    );
  }

  // Página de outra sessão: leva para o início da sessão atual.
  if (sessaoAtual && activeSection && !naSessao(activeSection)) {
    const destino = inicioDaSessao(sessaoAtual.id);
    if (destino) return <Navigate to={destino} replace />;
  }

  const getPageTitle = () => {
    if (path === '/interno/dashboard') return 'Redes Sociais';
    if (path.startsWith('/interno/vendedores')) return 'Vendedores';
    if (path.startsWith('/interno/pagamentos')) return 'Pagamentos';
    if (path.startsWith('/interno/trafego-gpt')) return 'TráfegoGPT';
    if (path.startsWith('/interno/ads/campanhas')) return 'Campanhas';
    if (path === '/interno/ads/criativos') return 'Criativos Campeões';
    if (path === '/interno/ads/criar') return 'Nova Campanha';
    if (path === '/interno/ads/gerenciar') return 'Gerenciar Meta Ads';
    if (path === '/interno/ads/pixel') return 'Pixel & Públicos';
    if (path.startsWith('/interno/ads')) return 'Performance';
    if (path === '/interno/visao-geral') return 'Visão geral';
    if (path === '/interno/crm-visao-geral') return 'Visão Geral - CRM';
    if (path === '/interno/eventos') return 'Eventos';
    if (path.startsWith('/interno/clientes')) return 'Clientes';
    if (path.startsWith('/interno/superclientes')) return 'Superclientes';
    if (path.startsWith('/interno/aniversariantes')) return 'Aniversariantes';
    if (path.startsWith('/interno/divulgadores')) return 'Influenciadores';
    if (path === '/interno/zig-tickets/geral' || path === '/interno/zig-tickets') return 'Zig Tickets - Geral';
    if (path.startsWith('/interno/zig-tickets')) return 'Zig Tickets';
    if (path === '/interno/tarefas') return 'Tarefas';
    if (path === '/interno/whatsapp/chat') return 'Chat';
    if (path === '/interno/comentarios') return 'Comentários';
    if (path === '/interno/ranking') return 'Ranking de interação';
    if (path.startsWith('/interno/automacoes')) return 'Automações';
    if (path === '/interno/marketing/social-media') return 'Social Media';
    if (path.startsWith('/interno/whatsapp')) return 'Disparo';
    if (path.startsWith('/interno/marketing/design')) return 'Design';
    if (path.startsWith('/interno/marketing/referencias')) return 'Referências';
    if (path.startsWith('/interno/perfil')) return 'Perfil';
    if (path.startsWith('/interno/grafos')) return 'RMKT (Grafos)';
    if (path.startsWith('/interno/dados')) return 'Dados';
    if (path === '/interno/lebai') return 'Le Bai';
    if (path === '/interno/aura') return 'Aura';
    if (path.startsWith('/interno/prive')) return 'Privê';
    if (path === '/interno/base') return 'Base';
    if (path === '/interno/landing') return 'Landing Page';
    if (path === '/interno/lounges') return 'Lounges';
    if (path.startsWith('/interno/embaixadoras')) return 'Embaixadoras';
    if (path === '/interno/calendario') return 'Calendário';
    if (path === '/interno/admin') return 'Admin';
    if (path === '/interno') return 'Home';
    return 'Interno';
  };

  const isHome = path === '/interno';

  const railButtonClass = (active: boolean) =>
    `relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors duration-150 ${
      active ? 'text-[#FFE14D] bg-[#FFE14D]/[0.10]' : 'text-[#8B8A9B] hover:bg-white/[0.06] hover:text-[#F2F1F7]'
    }`;

  // Item do trilho: ícone + balão com o nome ao passar o mouse.
  const RailItem = ({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: ReactNode }) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" onClick={onClick} aria-label={label} aria-current={active ? 'page' : undefined} className={railButtonClass(active)}>
          {active && <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-[#FFE14D]" />}
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={10} className="bg-[#0A0A0F] text-[#F2F1F7] border-white/10 text-xs font-medium">
        {label}
      </TooltipContent>
    </Tooltip>
  );

  const go = (to: string) => { navigate(to); setSidebarOpen(false); };

  const carregandoPagina = <div className="flex h-[60vh] items-center justify-center"><div className="h-7 w-7 animate-spin rounded-full border-2 border-[#FFE14D] border-t-transparent" /></div>;

  // App de computador: casca própria (src/app-desktop). Site é uma coisa, app é outra.
  if (modoSessoes && sessaoAtual) {
    return (
      <>
        {camadaEscolha}
        <CascaApp
          sessao={sessaoAtual}
          grupos={gruposVisiveis}
          conta={contaVisivel}
          ativa={activeSection}
          subitens={panelItems}
          titulo={getPageTitle()}
          nome={userName}
          revela={revela}
          saindo={saindoConta}
          onTrocar={() => setTrocando(true)}
          onSair={sair}
          onIr={go}
          sobreposicao={splashOverlay}
        >
          {/* A casca cuida da transição e do esqueleto (Suspense fica lá dentro). */}
          <Outlet />
          <SinalPaginaPronta />
        </CascaApp>
      </>
    );
  }

  if (appMobile) {
    return (
      <AppMobile
        path={path}
        secoes={sections}
        conta={contaSections}
        nomeUsuario={userName}
        onSair={signOut}
        sobreposicao={splashOverlay}
      >
        <TransicaoPagina key={path} chave={path}>
          <Suspense fallback={carregandoPagina}>
            <Outlet />
                <SinalPaginaPronta />
          </Suspense>
        </TransicaoPagina>
      </AppMobile>
    );
  }

  return (
    <>
    {camadaEscolha}
    <TooltipProvider delayDuration={80}>
      {/* Altura fixa e sem rolagem aqui: o único container que rola é o <main>.
          Com min-h-screen quem rolava era a janela, e a barra lateral (altura
          cheia, sticky e com transform) era repintada a cada quadro — era daí
          que vinha o rastro preto. */}
      <div className={`interno-noturno flex h-screen overflow-hidden bg-background transition-opacity duration-300 ease-out ${saindoConta ? 'opacity-0' : ''}`}>
        {splashOverlay}
        {sidebarOpen && !isHome && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* Sidebar 1 + Sidebar 2 (no mobile viram uma gaveta só) */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex h-full transition-transform duration-300
            lg:static lg:z-auto lg:translate-x-0 lg:transition-none
            ${isHome ? '-translate-x-full lg:hidden' : sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
        >
          {/* ── Trilho de ícones ── */}
          <motion.nav data-app-trilho key={`trilho-${revela}`} className="flex w-[64px] flex-col items-center bg-[#0A0A0F] border-r border-white/[0.06]"
            initial={revela ? { opacity: 0, x: -18 } : false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}>
            <div data-app-topo className="flex h-14 w-full items-center justify-center border-b border-white/[0.06]">
              <img data-app-logo-trilho src={flamingoLagun} alt="Lagun" className="h-6 w-auto" />
            </div>
            <div className="flex-1 w-full flex flex-col items-center gap-1 py-2 overflow-y-auto">
              {sessaoAtual && (
                <>
                  <RailItem label={`${sessaoAtual.nome} · trocar sessão`} active={false} onClick={() => setTrocando(true)}>
                    <LayoutGrid size={18} />
                  </RailItem>
                  <span aria-hidden className="my-2 h-px w-8 bg-white/[0.16]" />
                </>
              )}
              {gruposVisiveis.map((grupo, gi) => (
                <div key={gi} className="flex w-full flex-col items-center gap-1">
                  {gi > 0 && <span aria-hidden className="my-2 h-px w-8 bg-white/[0.16]" />}
                  {grupo.map((s) => {
                    const Icon = s.icon;
                    return (
                      <RailItem key={s.key} label={s.label} active={activeSection?.key === s.key} onClick={() => go(s.to)}>
                        {s.render ? s.render(activeSection?.key === s.key) : Icon ? <Icon size={19} /> : null}
                      </RailItem>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="w-full flex flex-col items-center gap-1 py-2 border-t border-white/[0.06]">
              {contaVisivel.map((s) => {
                const Icon = s.icon!;
                return (
                  <RailItem key={s.key} label={s.label} active={activeSection?.key === s.key} onClick={() => go(s.to)}>
                    <Icon size={18} />
                  </RailItem>
                );
              })}
              <Tooltip>
                <TooltipTrigger asChild>
                  <a href="https://wa.me/5527996528524" target="_blank" rel="noopener noreferrer" aria-label="Suporte"
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#FFEC8A] hover:bg-[#FFE14D]/15 transition-colors">
                    <HelpCircle size={18} />
                  </a>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={10} className="bg-[#0A0A0F] text-[#F2F1F7] border-white/10 text-xs font-medium">Suporte</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button type="button" onClick={sair} aria-label={`Sair (${userName})`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#8B8A9B] hover:bg-red-950/40 hover:text-red-400 transition-colors">
                    <LogOut size={18} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={10} className="bg-[#0A0A0F] text-[#F2F1F7] border-white/10 text-xs font-medium">
                  Sair · {userName}
                </TooltipContent>
              </Tooltip>
            </div>
          </motion.nav>

          {/* ── Painel de sub-itens da seção ativa ── */}
          {panelItems.length > 0 && activeSection && (
            <div key={activeSection.key} className="n-painel flex w-[196px] flex-col bg-[#0D0D14] border-r border-white/[0.06]">
              <div data-app-topo className="flex h-14 items-center justify-between px-4 border-b border-white/[0.06]">
                <span className="text-[13px] font-semibold text-[#F2F1F7] truncate">{activeSection.label}</span>
                <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-[#6B6A7B] hover:text-[#F2F1F7]" aria-label="Fechar menu">
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
                {panelItems.map((item, i) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setSidebarOpen(false)}
                      style={{ animationDelay: `${i * 28}ms` }}
                      className={({ isActive }) =>
                        `n-item flex h-9 items-center gap-2.5 rounded-md px-3 text-[13px] transition-colors duration-150 ${
                          isActive ? 'text-[#FFE14D] font-medium bg-[#FFE14D]/[0.08]' : 'text-[#8B8A9B] hover:text-[#F2F1F7] hover:bg-white/[0.04]'
                        }`
                      }
                    >
                      {Icon ? <Icon size={15} className="shrink-0" /> : <ChevronRight size={13} className="shrink-0 opacity-50" />}
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Main content */}
        <div className="relative flex min-h-0 flex-1 flex-col min-w-0">
          {/* Só no app de computador: faixa fina no topo para arrastar a janela. */}
          <div data-app-arrastar aria-hidden className="absolute inset-x-0 top-0 z-40 h-3" />
          {/* A faixa do topo saiu para ganhar altura: o nome da página já está no
              trilho e no painel lateral. No celular ela continua, porque é de lá
              que se abre o menu. */}
          {!isHome && (
            <header className="sticky top-0 z-30 flex h-12 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-sm lg:hidden">
              <button onClick={() => setSidebarOpen(true)} className="text-muted-foreground hover:text-foreground" aria-label="Abrir menu">
                <Menu size={20} />
              </button>
              <h1 className="font-display text-[15px] font-medium tracking-tight text-foreground">{getPageTitle()}</h1>
            </header>
          )}
          <main className="flex-1 overflow-auto bg-background p-4 lg:p-6">
            {/* key por rota: a animação de entrada roda a cada troca de página */}
            {/* Depois de escolher a sessão, a página entra enquanto a escolha esmaece. */}
            <motion.div key={`pagina-${revela}`}
              initial={revela ? { opacity: 0, y: 16 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.38, ease: [0.16, 1, 0.3, 1] }}>
            <TransicaoPagina key={path} chave={path}>
              {/* Suspense aqui: trocar de página só troca o conteúdo, o menu fica. */}
              <Suspense fallback={<div className="flex h-[60vh] items-center justify-center"><div className="h-7 w-7 animate-spin rounded-full border-2 border-[#FFE14D] border-t-transparent" /></div>}>
                <Outlet />
                <SinalPaginaPronta />
              </Suspense>
            </TransicaoPagina>
            </motion.div>
          </main>
        </div>
      </div>
    </TooltipProvider>
    </>
  );
}
