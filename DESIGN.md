# Financial — Design system
- Base real: @carbon/react, temas Gray 100 e Gray 10, foundations e shape reutilizados de Groceries/Workout; cantos de componentes de 8px, botões centralizados, tipografia Carbon.
- Marca Financial original: barras crescentes, verde suave, ícones PWA com safe zone; abertura com símbolo e palavra, mínimo 1,4 s, respeito a movimento reduzido.
- Mobile first: menu inferior, safe areas, campos 16px para iOS, modal acompanha visualViewport; desktop usa resumo em duas colunas e largura máxima de 1100px.
- O saldo previsto é principal; saldo atual e a pagar são subordinados. Estados de pagamento usam texto e ícone, não apenas cor.
- Central de notificações e configurações no header, navegação instantânea sem menus redundantes. Ação destrutiva exige confirmação.
- Storybook com resumo e ações. Não copiar valores reais de usuários no catálogo.
