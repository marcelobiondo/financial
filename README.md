# Financial

Organizador financeiro mensal simples, manual, sem integração bancária. Irmão do Workout e Groceries.

## Primeira entrega

- Dashboard mensal: saldo previsto, saldo atual do mês e contas pendentes.
- Receitas/despesas pontuais ou mensais (fixas e variáveis), edição, exclusão por ocorrência, baixa de pagamento/recebimento.
- Categorias personalizadas, análise por categoria, central de lembretes de vencimento, tema claro/escuro.
- React + Carbon + Vite, Workers/D1, login por Cloudflare Access (JWT validado), usuários isolados.
- PWA standalone com ícones PNG 192/512 e máscara dedicada, animação e botão de instalação quando oferecido pelo navegador.

**Ainda não implementados:** cartão de crédito, parcelas, faturas, push remoto/cron (receptor no service worker preparado), login real até configuração do Access. Sem saldo inicial/acumulado por decisão de produto. Veja PRODUCT.md.

## Desenvolvimento
Node 22.19+ (recomendado 22 LTS recente; suporte a node:sqlite).
```bash
npm ci
npm run dev
npm run typecheck
npm test
npm run build
npm run storybook
```
O Vite usa SQLite local (.local) e uma identidade **fictícia isolada**, não um bypass no Worker. Não coloque finanças reais nessa base de desenvolvimento. Nunca commite dados, tokens ou credenciais.

## Deploy Cloudflare (pendente)
1. Crie um D1 exclusivo: `npx wrangler d1 create financial-db`. Substitua o UUID zero em wrangler.jsonc pelo ID real, nunca reutilize o D1 dos outros apps.
2. Configure uma aplicação Access self-hosted com política explícita das contas autorizadas no domínio `financial.marcelobiondo.com.br`. Configure `ACCESS_TEAM_DOMAIN` (URL HTTPS do time) e `ACCESS_AUD` (audience específica desta aplicação) como variáveis no Worker. Não copie o AUD dos outros apps. O Worker recusa API quando a configuração está ausente/inválida.
3. Aplique migração: `npm run db:remote`. Build: `npm run build`. Deploy: `npm run deploy`. O domínio personalizado está declarado; HTTPS e política de Access precisam estar ativos. Valide isolamento com 2 contas antes de inserir dados reais.
4. Para deploy pelo GitHub/Workers Builds, defina build `npm run build` e deploy `npm run deploy`; migração deve ser aplicada antes de publicar.
5. Valide o PWA em Chrome Android no domínio protegido: login, DevTools Application → Manifest (sem erros), Service Workers ativo, abrir URLs dos três ícones (PNG, 200, sem redirecionar para login), verificar instalação pelo menu ou botão interno quando o Chrome emitir beforeinstallprompt. Instalação depende do ambiente real, HTTPS, navegador e sessão. Se Access impedir o navegador de obter recursos PWA, ajuste estritamente os recursos públicos de instalação (manifest/ícones/SW), nunca /api/*. iOS: Safari → Compartilhar → Adicionar à Tela de Início.
6. Teste abrir pelo ícone e confirmar standalone, voltar online após offline, login e logout. Os dados financeiros **não são cacheados** pelo service worker.

Repositório público: código e exemplos genéricos somente. Não publique dados financeiros, e-mails pessoais, chaves, dump do D1 ou segredos.   
