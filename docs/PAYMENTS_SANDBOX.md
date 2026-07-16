# BORDO - Pagamentos em sandbox

## Objetivo

Validar assinatura recorrente e webhooks do Mercado Pago sem movimentar dinheiro real.

## Protecoes implementadas

- webhook Mercado Pago exige `MERCADOPAGO_WEBHOOK_SECRET`;
- assinatura HMAC e validade maxima de cinco minutos;
- providers genericos nao autenticados sao recusados;
- eventos repetidos sao reconhecidos e nao duplicados;
- URL alternativa da API e webhook `test` nunca funcionam com `NODE_ENV=production`;
- plano e empresa sao derivados da referencia criada pelo backend.

## Variaveis do Railway para sandbox

Use somente credenciais de teste fornecidas pelo Mercado Pago:

```env
MERCADOPAGO_ACCESS_TOKEN=TEST-...
MERCADOPAGO_WEBHOOK_SECRET=...
PUBLIC_APP_URL=https://bordo-app.vercel.app
```

Nao configure `MERCADOPAGO_API_BASE_URL` nem `BORDO_PAYMENT_TEST_SECRET` em producao.

## Endpoint de notificacao

```text
https://bordo-app-production.up.railway.app/api/assinaturas/webhook/mercadopago
```

Cadastre o endpoint no painel de desenvolvedores do Mercado Pago e selecione eventos de pagamentos e assinaturas/preapproval.

## Validacao antes de cobrar

1. Criar usuario comprador de teste no Mercado Pago.
2. Criar uma empresa descartavel no BORDO.
3. Iniciar checkout usando credenciais `TEST-`.
4. Concluir a assinatura com comprador de teste.
5. Confirmar `billing_status=active` no painel BORDO.
6. Reenviar a mesma notificacao e confirmar que nao duplica o evento.
7. Simular rejeicao/inadimplencia e confirmar bloqueio sem apagar dados.
8. So depois trocar para credenciais reais em uma janela controlada.

## Teste local automatizado

```bash
cd server
npm test
```

O teste inicia um provedor Mercado Pago simulado em `localhost`; nenhuma requisicao ou cobranca real e realizada.
