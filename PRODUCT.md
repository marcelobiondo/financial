# Financial — Produto e fluxos
## Objetivo
Responder rapidamente: quanto entrou, quanto está comprometido, qual o saldo do mês e onde estão os gastos. Registro manual em poucos segundos; nada de integração bancária.

## Escopo inicial implementado (v0.1)
- Abertura e login Access → home no mês atual → alternar meses.
- Entrada/saída → descrição, valor, categoria, vencimento, recorrência e opcionalmente confirmar agora → salvar → resumo atualizado.
- Movimentações → editar, confirmar/reverter pagamento, excluir uma ocorrência (tombstone para impedir recriação).
- Recorrência mensal fixa repete valor; variável usa estimativa editável por ocorrência. Regra inicia no mês escolhido. Fim de mês é limitado ao último dia. Em configurações, encerrar após mês selecionado; não apaga confirmações.
- Análises: despesas previstas por categoria. Lembretes: contas vencidas ou com vencimento em até 3 dias; ao abrir, marcam-se lidas por usuário; tocar vai ao mês correspondente.
- Todos os valores são BRL em centavos inteiros. Fuso America/Sao_Paulo. Cada mês começa em zero, sem saldo do anterior.
- Saldo atual = receitas confirmadas do mês - saídas confirmadas do mês. Saldo previsto = receitas planejadas - saídas planejadas. O saldo não representa o extrato bancário.
- Competência inicial baseada na data prevista (vencimento/recebimento); confirmação guarda data real sem mudar competência. Cada lançamento tem identificador e dono; sem duplicação por regra/competência.

## Implementado — Cartões
Fluxo: cadastrar cartão com nome e dias de fechamento e vencimento; compra à vista ou parcelada; gerar parcelas e atribuir a uma fatura; consultar fatura por mês; registrar pagamento total. Regra escolhida: compra no dia do fechamento entra na próxima fatura; dias 29–31 são limitados ao último dia do mês. Vencimento no mesmo número do fechamento (ou anterior) pertence ao mês seguinte. Quando fechamento/vencimento do mesmo ciclo caem no fim de um mês curto, podem coincidir.
Modelo: cards(owner,id,closing_day,due_day), card_purchases(owner,id,card_id,title,category,total_cents,purchased_on,installments), card_installments(owner,purchase_id,invoice_id,number,amount_cents), invoices(owner,card_id,month,close_date,due_date,paid_at). Chaves compostas e autorização do dono em todas as operações. Distribuir centavos restantes nas primeiras parcelas, garantir soma exata. Exibir categorias das parcelas; no saldo previsto somar parcelas do mês, no atual reconhecer pagamento conforme fatura. Nunca contar fatura e compra duas vezes. Sem saldo carregado, juros ou parcelamento do saldo da fatura nesta fase.

## Implementado — Push
Reutilizar padrão VAPID do Groceries com chaves próprias do Financial, subscriptions isoladas por usuário/dispositivo, cron e idempotência de envio, permissão após gesto explícito. Notificação não deve revelar valores em tela bloqueada por padrão. Cron diário às 09h (São Paulo): lembra vencimentos entre hoje e três dias à frente, inclusive faturas, uma mensagem por dispositivo por dia e sem dados financeiros na tela bloqueada. Testes usam transporte simulado; entrega real depende do navegador e da permissão.

## Posterior
Orçamentos, metas, saldo inicial/acumulado, espaço compartilhado (owner/members com isolamento), integração Groceries com referência idempotente à compra. Não antecipar complexidade de patrimônio.
