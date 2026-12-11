#!/bin/zsh
# Conecta a conta AbacatePay da Lagun ao bot e ao site de lounges (26/11/2026).
# Pede a chave sem mostrar na tela, grava nos secrets do Supabase da Lagun, publica a função
# bot-lounges e cadastra o webhook na AbacatePay. Não liga a venda (site e bot continuam desligados).
set -e
REF=xwxiijbovreucnrbyput
cd "$(dirname "$0")/.."
# A chave vem da área de transferência (copie a chave na AbacatePay e rode o script). Depois o clipboard é limpo.
ARQ="$HOME/Downloads/chave-abacatepay.txt"
if [[ -f "$ARQ" ]]; then CHAVE="$(cat "$ARQ")"; rm -P "$ARQ" 2>/dev/null || rm -f "$ARQ"; print "Chave lida do arquivo e arquivo apagado."
else CHAVE="$(pbpaste)"; fi
CHAVE="${CHAVE//[[:space:]]/}"
case "$CHAVE" in
  abc_dev_*)  AMB="TESTE (abc_dev)";;
  abc_prod_*) AMB="PRODUÇÃO (abc_prod)";;
  *) print -n "" | pbcopy; print "O que está copiado não começa com abc_dev_ nem abc_prod_. Confira se é uma chave versão 2."; exit 1;;
esac
print "Ambiente da chave: $AMB"
# 1) Confere se a chave funciona
COD=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $CHAVE" https://api.abacatepay.com/v2/webhooks/list)
if [[ "$COD" != "200" ]]; then print "A AbacatePay recusou a chave (HTTP $COD). Confira versão 2 e permissões WEBHOOK:READ/CREATE e TRANSPARENT:READ/CREATE."; exit 1; fi
print "Chave aceita pela AbacatePay."
# 2) Secrets
SEG=$(openssl rand -hex 32)
supabase secrets set --project-ref $REF ABACATEPAY_API_KEY="$CHAVE" ABACATEPAY_WEBHOOK_SECRET="$SEG" --yes >/dev/null
print "Secrets gravados no Supabase da Lagun."
# 3) Publica a função para ela ler a chave nova
supabase functions deploy bot-lounges --project-ref $REF --no-verify-jwt --yes >/dev/null 2>&1 || supabase functions deploy bot-lounges --project-ref $REF --no-verify-jwt
print "Função bot-lounges publicada."
# 4) Webhook (vale só para o ambiente desta chave)
EP="https://$REF.supabase.co/functions/v1/bot-lounges?abacate=1"
if curl -s -H "Authorization: Bearer $CHAVE" https://api.abacatepay.com/v2/webhooks/list | grep -q "$EP"; then
  print "Webhook já existia para este ambiente (o secret antigo continua nele; avise o Claude)."
else
  R=$(curl -s -X POST https://api.abacatepay.com/v2/webhooks/create -H "Authorization: Bearer $CHAVE" -H "Content-Type: application/json" \
    -d "{\"name\":\"Lagun lounges\",\"endpoint\":\"$EP\",\"secret\":\"$SEG\",\"events\":[\"transparent.completed\"]}")
  if print "$R" | grep -q '"error":null\|"success":true'; then print "Webhook cadastrado."; else print "Resposta do webhook: $(print "$R" | sed -E 's/whsec_[A-Za-z0-9]+/whsec_***/g' | head -c 300)"; fi
fi
unset CHAVE SEG
print -n "" | pbcopy
print "Área de transferência limpa."
print "Pronto. Avise o Claude: \"chave colocada\"."
