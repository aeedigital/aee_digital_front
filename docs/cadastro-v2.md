# Cadastro anual v2

Nova interface do cadastro anual, em `/v2/`. Convive com as telas atuais até a troca; nada das rotas antigas foi alterado.

## Onde está
- `app/(v2)/` — layout raiz **próprio** (sem o cabeçalho, o login e o Tailwind do resto do site) e a página `/v2`.
  O visual vem do protótipo aprovado e é copiado como está (`lib/v2/estilos/*.css`); por isso ele não pode herdar o Tailwind.
- `app/(legado)/` — as rotas que já existiam, movidas para um grupo de rotas (a URL não muda).
- `lib/v2/core/` — regras do cadastro (schema, validação, revisão, métricas, planilhas, apresentação em PowerPoint). Funções puras, com testes em `tests/unit/v2/`.
- `lib/v2/dados/` — cliente da API (`/auth`, `/v2`) e o "espelho" que repete cada alteração no servidor.
- `lib/v2/ui/` — componentes React: casca (`app.jsx`), janelas e avisos (`ui.jsx`), gráficos em SVG (`graficos.jsx`), formulários (`formulario.jsx`).
- `lib/v2/telas/` — uma tela por arquivo.

## Como roda
- O site é exportado como estático (`output: "export"`), então as rotas do cadastro usam `#/` (por exemplo `/v2/#/painel`), como no protótipo.
- `NEXT_PUBLIC_API_URL` precisa apontar para a API. Sem ela, `/v2` mostra "Cadastro anual indisponível".
- A sessão fica só no `sessionStorage` da aba (token que expira); nenhuma senha é guardada.
- Perfis: `presidente` (casa) vê a revisão anual do próprio centro; `coord_regional` e administrador veem o painel, as regionais, os centros, o relatório e a consulta pública.

## Desenvolvimento
```bash
NEXT_PUBLIC_API_URL=http://localhost:5000 npm run dev   # abre http://localhost:3000/v2/
npm run test:run                                      # inclui tests/unit/v2
```

## Decisões
- Estilo: o CSS do protótipo é mantido (não foi reescrito em Tailwind) para o visual e as animações ficarem idênticos. Migrar para um único estilo é possível depois da troca.
- As transições entre telas usam a View Transitions API do navegador (`startViewTransition` + `flushSync`), com os mesmos nomes do protótipo.
- Filtros e ordens de cada tela são lembrados enquanto a pessoa navega (`ui/memoria.js`) e limpos ao sair.

## Carregamento do histórico em partes
O painel não espera mais o histórico inteiro: ao entrar, o administrador recebe só a base leve (`GET /v2/dados/base`) e o histórico do formulário antigo chega depois, uma regional por vez (`GET /v2/dados/legado?parte=<id>`), até 3 ao mesmo tempo.
- Lazy: nada do histórico é pedido até a pessoa abrir uma tela que depende dele; a regional da tela aberta vai na frente (`ui/historico.jsx`, `partesDaTela`).
- Enquanto faltam partes, a tela mostra um esqueleto e uma faixa com o andamento ("N de M"), para ninguém ler número incompleto. A faixa some quando tudo chegou.
- Se uma regional falha, a faixa avisa qual e oferece "Tentar de novo" só para ela; as outras continuam.
- API antiga sem a rota nova (404) cai em `GET /v2/dados`, que devolve tudo de uma vez.
- Código: `lib/v2/dados/espelho.js` (`carregarHistorico`, `tentarDeNovo`, `AEE.historicoPronto`), `lib/v2/ui/app.jsx`.
