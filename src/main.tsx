import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";
import App from "./App.tsx";
import { Toaster } from "sonner";
import { ConfirmDialogHost } from "./components/ConfirmDialog.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { AuthProvider } from "./hooks/useAuth.tsx";
import "./index.css";
import "./app-desktop/app.css";

const InternoLogin = lazy(() => import("./pages/InternoLogin.tsx"));
const InternoCadastro = lazy(() => import("./pages/InternoCadastro.tsx"));
const InternoLayout = lazy(() => import("./pages/interno/InternoLayout.tsx"));
const InternoDashboardSocial = lazy(() => import("./pages/interno/InternoDashboardSocial.tsx"));
const InternoCrmVisaoGeral = lazy(() => import("./pages/interno/InternoCrmVisaoGeral.tsx"));
const InternoTrafegoGPT = lazy(() => import("./pages/interno/InternoTrafegoGPT.tsx"));
const CrmCustomers = lazy(() => import("./pages/crm/CrmCustomers.tsx"));
const CrmCustomerForm = lazy(() => import("./pages/crm/CrmCustomerForm.tsx"));
const CrmCustomerDetail = lazy(() => import("./pages/crm/CrmCustomerDetail.tsx"));
const CrmSuperclientes = lazy(() => import("./pages/crm/CrmSuperclientes.tsx"));
const CrmCreators = lazy(() => import("./pages/crm/CrmCreators.tsx"));
const CrmAniversariantes = lazy(() => import("./pages/crm/CrmAniversariantes.tsx"));
const InternoMarketing = lazy(() => import("./pages/interno/InternoMarketing.tsx"));
const InternoDivulgadores = lazy(() => import("./pages/interno/InternoDivulgadores.tsx"));
const InternoDivulgadoresInstagram = lazy(() => import("./pages/interno/InternoDivulgadoresInstagram.tsx"));
const InternoReferencias = lazy(() => import("./pages/interno/InternoReferencias.tsx"));
const InternoDesign = lazy(() => import("./pages/interno/InternoDesign.tsx"));
const InternoSocialMedia = lazy(() => import("./pages/interno/InternoSocialMedia.tsx"));
const InternoComentarios = lazy(() => import("./pages/interno/InternoComentarios.tsx"));
const InternoCampanhas = lazy(() => import("./pages/interno/InternoCampanhas.tsx"));
const InternoRelatorios = lazy(() => import("./pages/interno/InternoRelatorios.tsx"));
const InternoVendedores = lazy(() => import("./pages/interno/InternoVendedores.tsx"));
const InternoPagamentos = lazy(() => import("./pages/interno/InternoPagamentos.tsx"));
const InternoRelatorioEvento = lazy(() => import("./pages/interno/InternoRelatorioEvento.tsx"));
const InternoCriativosCampeoes = lazy(() => import("./pages/interno/InternoCriativosCampeoes.tsx"));
const InternoAdsCriarCampanha = lazy(() => import("./pages/interno/InternoAdsCriarCampanha.tsx"));
const InternoAdsGerenciar = lazy(() => import("./pages/interno/InternoAdsGerenciar.tsx"));
const InternoAdsPixel = lazy(() => import("./pages/interno/InternoAdsPixel.tsx"));
const InternoLeBai = lazy(() => import("./pages/interno/InternoLeBai.tsx"));
const InternoAura = lazy(() => import("./pages/interno/InternoAura.tsx"));
const InternoBase = lazy(() => import("./pages/interno/InternoBase.tsx"));
const InternoInstagram = lazy(() => import("./pages/interno/InternoInstagram.tsx"));
const InternoWhatsApp = lazy(() => import("./pages/interno/InternoWhatsApp.tsx"));
const InternoWhatsAppChat = lazy(() => import("./pages/interno/InternoWhatsAppChat.tsx"));
const InternoRanking = lazy(() => import("./pages/interno/InternoRanking.tsx"));
const InternoWhatsAppDashboard = lazy(() => import("./pages/interno/InternoWhatsAppDashboard.tsx"));
const InternoWhatsApp24h = lazy(() => import("./pages/interno/InternoWhatsApp24h.tsx"));
const InternoWhatsAppCampaign = lazy(() => import("./pages/interno/InternoWhatsAppCampaign.tsx"));
const InternoRastreamento = lazy(() => import("./pages/interno/InternoRastreamento.tsx"));
const InternoResumoProdutores = lazy(() => import("./pages/interno/InternoResumoProdutores.tsx"));
const TrackedRedirect = lazy(() => import("./pages/TrackedRedirect.tsx"));
const RelatorioEvento = lazy(() => import("./pages/RelatorioEvento.tsx"));
const AtendimentoDisparo = lazy(() => import("./pages/AtendimentoDisparo.tsx"));
const SaudadeConvite = lazy(() => import("./pages/SaudadeConvite.tsx"));
const SaudadeKaduConvite = lazy(() => import("./pages/SaudadeKaduConvite.tsx"));
const SaudadeCoquetelConvite = lazy(() => import("./pages/SaudadeCoquetelConvite.tsx"));
const LandingPhotos = lazy(() => import("./pages/LandingPhotos.tsx"));
const InternoBluetick = lazy(() => import("./pages/interno/InternoBluetick.tsx"));
const InternoZigTickets = lazy(() => import("./pages/interno/InternoZigTickets.tsx"));
const InternoZigTicketsGeral = lazy(() => import("./pages/interno/InternoZigTicketsGeral.tsx"));
const InternoVisaoGeral = lazy(() => import("./pages/interno/InternoVisaoGeral.tsx"));
const InternoEmail = lazy(() => import("./pages/interno/InternoEmail.tsx"));
const InternoAdmin = lazy(() => import("./pages/interno/InternoAdmin.tsx"));
const InternoTarefas = lazy(() => import("./pages/interno/InternoTarefas.tsx"));
const InternoOrcamentoSite = lazy(() => import("./pages/interno/InternoOrcamentoSite.tsx"));
const InternoPerfil = lazy(() => import("./pages/interno/InternoPerfil.tsx"));
const InternoGrafos = lazy(() => import("./pages/interno/InternoGrafos.tsx"));
const InternoGrafosLista = lazy(() => import("./pages/interno/InternoGrafosLista.tsx"));
const InternoDados = lazy(() => import("./pages/interno/InternoDados.tsx"));
const InternoLanding = lazy(() => import("./pages/interno/InternoLanding.tsx"));
const InternoLounges = lazy(() => import("./pages/interno/InternoLounges.tsx"));
const InternoEmbaixadoras = lazy(() => import("./pages/interno/InternoEmbaixadoras.tsx"));
const LoungesPage = lazy(() => import("./pages/LoungesPage.tsx"));
const InternoCalendario = lazy(() => import("./pages/interno/InternoCalendario.tsx"));
const InternoAutomacoes = lazy(() => import("./pages/interno/InternoAutomacoes.tsx"));
const InternoAutomacaoEditor = lazy(() => import("./pages/interno/InternoAutomacaoEditor.tsx"));
const IgLinkRedirect = lazy(() => import("./pages/IgLinkRedirect.tsx"));
const InternoPrive = lazy(() => import("./pages/interno/InternoPrive.tsx"));
const PrivePage = lazy(() => import("./pages/PrivePage.tsx"));
const Privacidade = lazy(() => import("./pages/Privacidade.tsx"));
const PrivacidadeApp = lazy(() => import("./pages/PrivacidadeApp.tsx"));
const PrivacidadeAppCliente = lazy(() => import("./pages/PrivacidadeAppCliente.tsx"));
const Termos = lazy(() => import("./pages/Termos.tsx"));
const ExclusaoDados = lazy(() => import("./pages/ExclusaoDados.tsx"));
const InfluenciadorConectar = lazy(() => import("./pages/InfluenciadorConectar.tsx"));
const InfluenciadorCallback = lazy(() => import("./pages/InfluenciadorCallback.tsx"));
const InfluenciadorPortal   = lazy(() => import("./pages/InfluenciadorPortal.tsx"));

const Fallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#06060A]">
    <div className="h-8 w-8 border-2 border-[#FFE14D] border-t-transparent rounded-full animate-spin" />
  </div>
);

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <AuthProvider>
    <BrowserRouter>
    <Toaster />
    <ConfirmDialogHost />
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/prive" element={<PrivePage />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="/privacidade/app" element={<PrivacidadeApp />} />
        <Route path="/privacidade/app-lagun" element={<PrivacidadeAppCliente />} />
        <Route path="/termos" element={<Termos />} />
        <Route path="/exclusao-de-dados" element={<ExclusaoDados />} />
        <Route path="/influenciadores/conectar" element={<InfluenciadorConectar />} />
        <Route path="/influenciadores/callback" element={<InfluenciadorCallback />} />
        <Route path="/influenciadores/portal"   element={<InfluenciadorPortal />} />
        <Route path="/r/:token" element={<TrackedRedirect />} />
        <Route path="/relatorio/:token" element={<RelatorioEvento />} />
        <Route path="/atendimento/:token" element={<AtendimentoDisparo />} />
        <Route path="/saudade" element={<SaudadeConvite />} />
        <Route path="/saudade-2" element={<SaudadeConvite semKit />} />
        {/* Endereços antigos do convite: continuam abrindo, para links já enviados. */}
        <Route path="/saudade-convite" element={<SaudadeConvite />} />
        <Route path="/saudade-convite-2" element={<SaudadeConvite semKit />} />
        <Route path="/saudade-kadu" element={<SaudadeKaduConvite />} />
        <Route path="/saudade-coquetel" element={<SaudadeCoquetelConvite />} />
        <Route path="/l/:slug" element={<IgLinkRedirect />} />
        <Route path="/fotos" element={<LandingPhotos />} />
        <Route path="/lounges" element={<LoungesPage />} />

        <Route path="/interno/login" element={<InternoLogin />} />
        <Route path="/interno/cadastro" element={<InternoCadastro />} />
        <Route path="/interno/trafego-gpt" element={<InternoTrafegoGPT />} />
        <Route path="/interno" element={<InternoLayout />}>
          <Route index element={<Navigate to="/interno/dashboard" replace />} />
          <Route path="dashboard" element={<InternoDashboardSocial />} />
          <Route path="visao-geral" element={<InternoVisaoGeral />} />
          <Route path="crm-visao-geral" element={<InternoCrmVisaoGeral />} />
          <Route path="vendedores" element={<Navigate to="/interno/vendedores/ranking" replace />} />
          <Route path="vendedores/:aba" element={<InternoVendedores />} />
          <Route path="pagamentos" element={<Navigate to="/interno/pagamentos/a-pagar" replace />} />
          <Route path="pagamentos/:aba" element={<InternoPagamentos />} />
          <Route path="zig-tickets" element={<InternoZigTicketsGeral />} />
          <Route path="zig-tickets/geral" element={<InternoZigTicketsGeral />} />
          <Route path="zig-tickets/:eventId" element={<InternoZigTickets />} />
          <Route path="clientes" element={<CrmCustomers />} />
          <Route path="clientes/novo" element={<CrmCustomerForm />} />
          <Route path="clientes/:id" element={<CrmCustomerDetail />} />
          <Route path="clientes/:id/editar" element={<CrmCustomerForm />} />
          <Route path="superclientes" element={<CrmSuperclientes />} />
          <Route path="aniversariantes" element={<CrmAniversariantes />} />
          <Route path="instagram" element={<InternoInstagram />} />
          <Route path="comentarios" element={<InternoComentarios />} />
          <Route path="automacoes" element={<InternoAutomacoes />} />
          <Route path="automacoes/:id" element={<InternoAutomacaoEditor />} />
          <Route path="whatsapp" element={<InternoWhatsApp />} />
          <Route path="whatsapp/status" element={<InternoWhatsApp inicial="status" />} />
          <Route path="whatsapp/24h" element={<InternoWhatsApp24h />} />
          <Route path="whatsapp/dashboard" element={<InternoWhatsAppDashboard />} />
          <Route path="whatsapp/chat" element={<InternoWhatsAppChat />} />
          <Route path="ranking" element={<InternoRanking />} />
          <Route path="whatsapp/carrinho-abandonado" element={<InternoWhatsAppCampaign campaignKey="carrinho_abandonado" />} />
          <Route path="whatsapp/aniversario" element={<InternoWhatsAppCampaign campaignKey="aniversario" />} />
          <Route path="whatsapp/estornos" element={<InternoWhatsAppCampaign campaignKey="estornos" />} />
          <Route path="whatsapp/rastreamento" element={<InternoRastreamento />} />
          <Route path="whatsapp/resumo-produtores" element={<InternoResumoProdutores />} />
          <Route path="lebai" element={<InternoLeBai />} />
          <Route path="aura" element={<InternoAura />} />
          <Route path="prive" element={<InternoPrive />} />
          <Route path="base" element={<InternoBase />} />
          <Route path="blueticket" element={<InternoBluetick />} />
          <Route path="blueticket/:eventId" element={<InternoBluetick />} />
          <Route path="email" element={<InternoEmail />} />
          <Route path="ads/campanhas" element={<InternoRelatorios />} />
          <Route path="ads/campanhas/evento/:eventId" element={<InternoRelatorioEvento />} />
          <Route path="ads/criativos" element={<InternoCriativosCampeoes />} />
          <Route path="ads/criar" element={<InternoAdsCriarCampanha />} />
          <Route path="ads/gerenciar" element={<InternoAdsGerenciar />} />
          <Route path="ads/pixel" element={<InternoAdsPixel />} />
          <Route path="zig-tickets" element={<InternoZigTickets />} />
          <Route path="zig-tickets/:eventId" element={<InternoZigTickets />} />
          <Route path="tarefas" element={<InternoTarefas />} />
          <Route path="orcamento-site" element={<InternoOrcamentoSite />} />
          <Route path="divulgadores" element={<InternoDivulgadores />} />
          <Route path="divulgadores/instagram" element={<InternoDivulgadoresInstagram />} />
          <Route path="admin" element={<InternoAdmin />} />
          <Route path="perfil" element={<InternoPerfil />} />
          <Route path="grafos" element={<InternoGrafosLista />} />
          <Route path="grafos/:id" element={<InternoGrafos />} />
          <Route path="dados" element={<InternoDados />} />
          <Route path="landing" element={<InternoLanding />} />
          <Route path="lounges" element={<InternoLounges />} />
          <Route path="embaixadoras" element={<Navigate to="/interno/embaixadoras/visao-geral" replace />} />
          <Route path="embaixadoras/:aba" element={<InternoEmbaixadoras />} />
          <Route path="calendario" element={<InternoCalendario />} />
          <Route path="marketing" element={<InternoMarketing />}>
            <Route index element={null} />
            <Route path="creators" element={<CrmCreators />} />
            <Route path="divulgadores" element={<InternoDivulgadores />} />
            <Route path="referencias" element={<InternoReferencias />} />
            <Route path="design" element={<InternoDesign />} />
            <Route path="social-media" element={<InternoSocialMedia />} />
            <Route path="campanhas" element={<InternoCampanhas />} />
            <Route path="relatorios" element={<InternoRelatorios />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
    </BrowserRouter>
    </AuthProvider>
  </ErrorBoundary>
);
