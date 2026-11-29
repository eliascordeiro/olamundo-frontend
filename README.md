# Nexo Business - Frontend

Gestao de varejo multiloja em React + Vite, com identidade voltada a lojas de
moveis, eletro e vendas em geral: login responsivo, cadastro, visualizacao
de senha, restauracao de sessao, seletor de lojas,
catalogo, estoque, pedidos internos por loja e logout.

## Desenvolvimento

Inicie o backend na porta 8081 com o perfil `local`, MongoDB e PostgreSQL
disponiveis. Siga o README do backend para exportar a configuracao local.

```bash
npm ci
npm run dev
```

Abra http://localhost:5173. O Vite encaminha `/api` para http://localhost:8081.
`VITE_API_BASE_URL` deve ficar vazio (padrao) para usar o proxy de mesma origem.
O arquivo local antigo que apontava para 8080 deve ser removido ou atualizado.

No workspace Murimel, as tarefas do VS Code "Nexo: validar backend com JDK 21" e
"Nexo: frontend local" sobem backend (8081) e frontend (5173) juntos.

Nao existem credenciais padrao: clique em **Comecar agora** para criar sua conta.
O cadastro exige nome, e-mail e senha exclusiva de pelo menos 12 caracteres
e ate 72 bytes UTF-8.

## Seguranca e integracao

O frontend usa `credentials: include` e solicita token CSRF antes de cada
POST. Nao guarda senhas, identificadores de sessao ou JWT no localStorage.
O cookie HttpOnly e administrado pelo backend e inacessivel ao JavaScript.
Erros de rede e validacao sao exibidos; uma sessao expirada volta ao login.
O mural de mensagens usado para testar MongoDB foi removido da interface e da
API. Nenhuma requisicao de mensagens e feita. MongoDB continua obrigatorio no
backend para usuarios e sessoes; nao remova o servico ou suas variaveis.

## Dados remotos com React Query

TanStack Query gerencia a sessao, as lojas, os produtos, o estoque e os pedidos; formularios e senhas continuam
no estado local dos componentes. Os hooks ficam em `src/queries.js`, sobre
a camada HTTP existente em `src/api.js`, preservando cookies e CSRF.

- Consultas ficam frescas por 30 segundos e podem atualizar ao recuperar
  foco/conexao. Isso nao substitui polling, SSE ou WebSocket para tempo real.
- Apenas falhas de rede e HTTP 5xx de consultas recebem uma nova tentativa.
  Mutacoes nunca sao repetidas automaticamente.
- Logout, expiracao de sessao (401) e novo login cancelam consultas e removem
  dados privados anteriores. Consultas HTTP respeitam o sinal de cancelamento.
- O cache existe apenas em memoria, sem persistencia no navegador. Mutacoes
  de autenticacao sao resetadas apos a tentativa e descartadas quando inativas.

## Etapa 2 - lojas e catalogo

- O workspace lista as lojas da conta em paginas de 20, com **Carregar mais lojas**.
  A selecao e explicita e nao e persistida entre reloads ou sessoes.
- A navegacao agrupa **Visao geral**, **Vendas** (em preparacao), **Catalogo**,
  **Estoque**, **Pedidos internos** e **Equipe e vendedores**. Em telas grandes, o menu lateral acompanha
  a operacao; no celular, vira uma barra horizontal no topo da tela. A
  loja ativa permanece selecionada ao alternar entre as secoes.
  A troca de secao volta ao inicio da pagina, sem ocultar o novo conteudo
  na posicao de rolagem da tela anterior.
- O catalogo continua sendo a secao inicial. A visao geral oferece atalhos para
  a rotina do balcao e sinaliza uma selecao de pedido ainda nao salva. Nao exibe
  faturamento, contagens globais ou comissoes sem dados reais.
- Catalogo e estoque permitem buscar nome (sem distinguir acentos/caixa) ou SKU
  **somente na pagina carregada**, com essa limitacao explicita. A busca e limpa
  ao paginar ou trocar de loja. Nao e uma busca global no servidor.
- O cadastro de produto fica depois da listagem, acessivel por **Novo produto**,
  para priorizar consulta e atendimento sem alterar os campos ou a API.
- Cada loja tem catalogo paginado de 20 produtos. OWNER e MANAGER podem cadastrar;
  STAFF apenas consulta. A autorizacao definitiva sempre e feita pelo backend.
- O cadastro recebe nome, SKU, descricao opcional e preco em reais. Aceita virgula
  ou ponto decimal, ate duas casas e sem separadores de milhar. Envia o preco
  como texto decimal, sem calculos monetarios em ponto flutuante.
- SKU e normalizado para maiusculas e deve ser unico apenas na loja selecionada.
  Falhas de cadastro mantem os campos preenchidos, sem repetir POST automaticamente.
- Hooks em `src/features/catalog/queries.js` isolam o cache por usuario, loja e
  pagina. Criar produto invalida somente o catalogo da loja correspondente.
  Trocar de loja desmonta o formulario e cancela consultas antigas.
- Erros de consulta sao mostrados com tentativa manual, sem fingir uma lista vazia.

Inclusao de membros continua pela API/Swagger; lojas sao criadas pela tela (proprietarios ativos). Ainda nao
existem telas para imagens, edicao/exclusao de produtos ou checkout.

## Equipe e vendedores

- Somente o proprietario da loja pode listar/cadastrar vendedores, corrigir
  nome, ativar/inativar e vincular/desvincular uma conta ja participante.
  Gerente/colaborador veem uma explicacao, sem formularios ou consultas de
  vendedores. O backend valida novamente todas as operacoes.
- O cadastro comercial pode existir sem login. Em **Conta de acesso** o
  proprietario informa o e-mail e marca, **pelo nome**, as lojas dele em que a
  pessoa entrara (a loja atual vem marcada e fixa), com perfil Colaborador ou
  Gerente por loja. Conta existente e vinculada na hora (cada loja ganha um
  cadastro de vendedor ligado a ela; quem ja era membro mantem o perfil). Sem
  conta, a tela mostra um **link de convite** (`/?acesso=...`, exibido uma unica
  vez, 7 dias, uso unico; nao ha envio de e-mail) e a pessoa define a propria
  senha. Cada conta tem no maximo um vendedor por loja (inclusive inativo).
  Desvincular remove so o vinculo comercial desta loja, nao os acessos.
- Inativar preserva o cadastro comercial, **nao bloqueia login nem revoga
  permissoes**. Nao existe exclusao fisica, comissao ou venda comercial nesta
  entrega. Nenhum dado ou senha do Murimel foi importado.
- Lista paginada em 20 registros, incluindo inativos. Dados/chaves por
  usuario e loja; logout limpa o cache. Mudanca de loja descarta formularios.
- Criacao usa requestId. Rede/timeout/5xx conserva o envio em memoria ao
  navegar entre secoes/lojas; **Confirmar mesmo cadastro** reenvia os mesmos
  dados sem duplicar. Reload/logout perde essa memoria: consulte a lista
  antes de iniciar outro cadastro depois de uma falha de resposta.
- Edicao e vinculo usam versao. Conflito ou resposta incerta exige
  **Recarregar cadastro**, conferir e reaplicar a alteracao. Recarregar
  descarta campos ainda nao salvos; o erro nunca e tratado como sucesso.
  Salvar vinculo nao descarta alteracoes comerciais ainda nao salvas.
- Nome e situacao comercial sao salvos separadamente do vinculo de conta.
  A tela informa o e-mail da conta vinculada. A autoria de criacao/ultima
  alteracao fica no backend; nao e um historico completo de edicoes.

No Railway, publique primeiro o backend com a migracao V8 (acesso por lojas) e
depois este
frontend. Nao sao necessarias novas variaveis. Valide o fluxo em uma loja
de teste como OWNER e confirme negacao para MANAGER/STAFF.

## Administracao da plataforma (Super)

Uma conta marcada como Super no backend (`platformAdmin` em `/api/auth/me`) ve
apenas o **console de proprietarios**, sem workspace de lojas. Lista
proprietarios (incluindo **Móveis Murimel**, pendente), cadastra novos e emite
convites. O link do convite aparece **uma unica vez** (valido por 7 dias, uso
unico); nao ha envio de e-mail, entregue-o por canal seguro. O convidado abre
`/?convite=...`, define nome e senha, e depois entra pelo login normal. O token
e removido da barra de enderecos ao carregar. Se o e-mail ja tem conta, o
proprietario e ativado sem convite. Nao importa dados do legado nem cria lojas.

Uma conta passa a **criar lojas** somente quando e proprietario ativo
(`platformOwner` em `/api/auth/me`): sem lojas, ou sem nenhuma selecionada, a
tela mostra **Criar loja**; a nova loja e selecionada e a conta vira seu
proprietario. Contas comuns veem apenas a orientacao de pedir um vinculo.

## Clientes

A secao **Clientes** lista os clientes da **empresa** (compartilhados por todas as lojas dela),
com busca no servidor por nome, CPF/CNPJ ou telefone, paginacao de 20, cadastro e edicao.
Qualquer membro da loja pode consultar, cadastrar e editar. CPF/CNPJ invalido e duplicado sao
recusados pelo backend e exibidos. Cadastro com resposta perdida conserva o envio
(**Confirmar mesmo cadastro**) e a edicao usa versao (conflito exige **Recarregar cadastro**).
Dados de credito do legado nao existem no sistema. Publique o backend (migracao V10) antes deste frontend.

## Fornecedores e grupos de produtos

As secoes **Fornecedores** e **Grupos de produtos** mostram cadastros da **empresa**, compartilhados por todas as
lojas dela. Todos os membros consultam; so proprietario e gerente cadastram e editam (colaborador ve os dados sem
formularios). Fornecedores tem busca no servidor (nome, CNPJ/CPF, telefone), paginacao, edicao por versao e
ativar/inativar. Grupos mostram seus subgrupos; comissoes, markup e descontos sao guardados para as vendas e **ainda
nao tem efeito**. O catalogo passa a mostrar grupo/subgrupo de cada produto (somente leitura). Publique o backend
(migracao V11) antes deste frontend.

## Direcao de negocio e legado Murimel

A area **Vendas** explica o fluxo comercial levantado nos fontes do Murimel:
cliente/vendedor, grupos/subgrupos, descontos autorizados, pagamentos/parcelas,
caixa, entrega/montagem e comissoes por grupo com excecoes por vendedor.
**Ainda nao e um PDV**: nao grava vendas, calcula comissoes ou recebe pagamentos.
Os atalhos levam apenas as operacoes existentes, sem formularios ficticios.

O pedido interno continua sem cliente, vendedor comercial, pagamento ou
comissao. O perfil STAFF continua sendo de consulta; nao e convertido em
vendedor com permissao de escrita. Nenhuma API ou dado legado foi alterado
ou importado nesta etapa.

A analise estatica, seus pontos pendentes de validacao e as referencias dos
fontes estao em [docs/murimel/architecture_index.md](docs/murimel/architecture_index.md).
Ela nao certifica paridade de vendas: existem divergencias na base de comissao
e na selecao de vendedor dos relatorios que exigem validacao com o negocio.

## Etapa 3 - estoque

- A secao **Estoque** lista os produtos da loja; escolher um produto abre seu
  saldo e historico paginado (20 por pagina). Consultas sao feitas somente para
  o produto selecionado, sem uma requisicao por item da listagem. OWNER/MANAGER
  registram; STAFF apenas consulta.
- Quantidades inteiras, de 1 a 2147483647; saldo inicial zero. Entrada e saida
  exigem motivo. Nenhuma quantidade e presumida para os produtos existentes.
- Os hooks de `src/features/inventory/queries.js` isolam saldo e historico por
  usuario, loja e produto; pagina tambem integra a chave do historico.
  Confirmacao invalida somente o estoque desse produto.
- Cada operacao recebe requestId UUID. Falha de rede/timeout/5xx conserva
  identificador e dados em memoria, inclusive ao trocar de produto ou loja.
  **Confirmar mesmo envio** reenvia a mesma operacao, sem duplicar o saldo.
  Os campos ficam bloqueados enquanto o resultado for incerto.
- Nao ha retry automatico de POST. Rejeicoes definitivas (por exemplo, saldo
  insuficiente) preservam o rascunho e liberam correcao para uma nova tentativa.
  Logout e expiracao removem operacoes pendentes e dados privados do cache.
- Como o cache nao e persistido, reload/fechamento da aba perde o requestId
  pendente. Se houve erro de conexao, confira o historico antes de recarregar ou
  iniciar outra operacao; o servidor pode ter confirmado mesmo sem resposta.
- O historico mostra entrada/saida, saldo apos, motivo, data local e IDs do
  responsavel e da operacao. Nao e editavel. Novas movimentacoes podem deslocar
  paginas do historico. Ainda nao existem reservas ou transferencias; a etapa 4
  baixa estoque na confirmacao de pedido interno, nao no pagamento.

## Etapa 4 - pedidos internos

- OWNER/MANAGER usam **Adicionar ao pedido** no catalogo, inclusive em paginas
  diferentes; apos adicionar, a interface abre a secao **Pedidos**, onde ajustam
  as quantidades. Limite de 50 produtos distintos, quantidades inteiras de 1 a
  2147483647.
- **Salvar rascunho do pedido** consulta os precos no backend e guarda os
  valores usados. A interface nao envia precos nem calcula totais em ponto
  flutuante. Campos monetarios recebidos como strings sao formatados sem
  conversao para Number, inclusive totais grandes.
- O pedido salvo mostra nome/SKU, quantidade, preco unitario, subtotal e total.
  Nao e editavel; nao reserva estoque. Lista e detalhe ficam na secao
  **Pedidos**; STAFF somente consulta.
- **Confirmar pedido** mostra um segundo passo explicito. **Confirmar e baixar
  estoque** baixa todos os itens ou nenhum; falta de saldo mantem o pedido em
  rascunho e permite tentar novamente. Confirmado nao significa pago.
- Sem pagamento, frete ou cliente; cancelamento integral esta na etapa 5.
  Valide com produtos de teste; nao confirme uma venda real que dependa desses fluxos.
- Hooks em `src/features/orders/queries.js` isolam lista, detalhe, carrinho e
  criacao pendente por conta/loja. Carrinho e operacoes incertas persistem em
  memoria ao trocar de loja, mas somem no logout, expiracao ou reload.
- Criacao e estoque compartilham `src/useIdempotentOperation.js`: resposta
  perdida conserva requestId/corpo para reenvio manual, sem POST automatico.
  Confira a lista antes de criar outro pedido se ja recarregou apos falha.
  Confirmacao usa o ID do pedido salvo e pode ser repetida sem nova baixa,
  inclusive depois de reload; primeiro consulte seu estado.
- Sucesso na confirmacao atualiza o pedido e invalida apenas os saldos/historicos
  dos produtos envolvidos na mesma conta/loja.

## Etapa 5 - cancelamento integral

- OWNER/MANAGER usam **Cancelar pedido**, informam motivo de 2 a 500 caracteres
  e executam **Confirmar cancelamento definitivo**. **Manter pedido** abandona
  o formulario sem enviar nada. STAFF somente consulta.
- Rascunho cancelado nao altera estoque. Confirmado cancelado devolve todos
  os itens ou nenhum; se um saldo excederia o limite, o pedido segue confirmado
  e o erro e exibido. Nao ha cancelamento parcial, reabertura ou reembolso.
- O detalhe e a lista mostram Cancelado. O detalhe preserva itens/valores,
  confirmador/data anteriores e motivo, responsavel e data de cancelamento.
  **Atualizar pedido** consulta a situacao atual, inclusive apos operacao
  em outra aba ou resposta perdida.
- Cancelamento usa o ID do pedido salvo. Repetir com o mesmo motivo retorna
  o resultado original sem outro estorno; motivo diferente retorna 409.
  A autorizacao definitiva continua sendo do servidor.
- O hook compartilhado conserva o motivo de cancelamento incerto em cache
  por usuario/loja/pedido, bloqueando edicao e confirmacao ate resolver o envio.
  Nao ha POST automatico. O UUID local do hook identifica a tentativa no cache;
  a API recebe somente o motivo e usa o pedido como chave idempotente.
  Rejeicao definitiva libera a correcao do motivo; rede/timeout/5xx preservam
  o mesmo envio. Logout/401/reload removem o cache, nao o pedido salvo.
  Apos reload, consulte o estado antes de reenviar.
- Confirmacao/cancelamento compartilham bloqueio de envio no mesmo pedido.
  Sucesso cancela uma consulta antiga do detalhe antes de atualizar o cache
  e invalida apenas a lista da loja e estoque/historico dos itens envolvidos.

## Validacao

```bash
npm run lint
npm run build
npx playwright install chromium
npm test
```

Os testes E2E iniciam o Vite automaticamente, mas exigem backend real disponivel
em localhost:8081 e MongoDB/PostgreSQL de **testes**, sem dados reais. Eles criam contas
`nexo-e2e-...@example.com`; descarte esse banco isolado ao terminar.
Cobrem cadastro, login invalido, sessao apos reload, cookies, CSRF, ausencia do mural,
logout e viewport movel. Nao rode contra producao.

Os testes `query-*.spec.js`, `catalog.spec.js`, `inventory.spec.js`, `orders.spec.js`
e `workspace-navigation.spec.js` / `retail-workspace.spec.js` validam a integracao do React Query no navegador
com API interceptada: sessao, CSRF, ausencia de requisicoes de mensagens, retries, erros e
isolamento/cancelamento entre sessoes e lojas, papeis, precos decimais, paginacao,
cadastro, estoque/historico, pedidos, cancelamento com estorno integral,
resposta perdida com reenvio idempotente, navegacao por secao e layout movel.
O recorte de varejo tambem verifica busca limitada a pagina, ausencia de
escritas comerciais ficticias, preservacao do pedido ao visitar Vendas e
layouts de 320, 390, 768 e 1280 pixels.
Nao exigem backend:

```bash
npm test -- e2e/orders.spec.js e2e/inventory.spec.js e2e/catalog.spec.js e2e/query-session.spec.js e2e/query-isolation.spec.js e2e/workspace-navigation.spec.js e2e/retail-workspace.spec.js
```

Esses testes nao substituem os testes HTTP do backend com bancos reais nem
a validacao manual da integracao completa no Railway.

## Producao / Railway

O Dockerfile compila o React e usa nginx para servir a SPA e encaminhar `/api/`
ao backend. Configure:

| Variavel em runtime | Exemplo | Finalidade |
| --- | --- | --- |
| `PORT` | `80` | Porta nginx, normalmente definida pela hospedagem |
| `BACKEND_URL` | `https://olamundo-production-f50d.up.railway.app` | URL padrao do backend, **sem barra final e sem /api** |

`VITE_API_BASE_URL` permanece vazio no build. A imagem usa por padrao
`https://olamundo-production-f50d.up.railway.app`. No Railway, remova qualquer
override `BACKEND_URL=http://backend:8081` ou substitua-o pela URL real do
servico Java, pois variaveis do servico prevalecem sobre o padrao da imagem.
Se usar a rede privada, informe um hostname que resolva nesse ambiente.
O navegador conversa somente com o dominio do frontend; o proxy repassa os
cookies sem Domain e os mantem na mesma origem. Use HTTPS publico e mantenha
`SESSION_COOKIE_SECURE=true` no backend. Para HTTPS upstream, nginx envia SNI.
Configure tambem `CORS_ALLOWED_ORIGINS` no backend com a origem exata do
frontend (incluindo protocolo); isso permite POSTs pelo proxy com Origin.

### Fundacao multiloja - etapa 1

O Swagger usa `/api/docs` e recursos em `/api/swagger-ui/`, encaminhados pelo
proxy `/api/` existente, sem mudar a infraestrutura do frontend. Quando o backend habilitar
`API_DOCS_ENABLED=true`, entre pelo frontend e abra `/api/docs` no mesmo dominio.
A documentacao usa a sessao existente; `/api/openapi` retorna a especificacao.
Swagger fica desativado por padrao no backend e nunca dispensa CSRF ou permissoes.

### Catalogo multiloja - etapa 2

Publique primeiro o backend com as rotas de produtos e a migracao V2. Confirme
healthcheck, preservacao das lojas e ausencia de erros de migracao antes de
publicar este frontend. Nao sao necessarias novas variaveis de ambiente.

Valide no Railway cadastro como OWNER/MANAGER, leitura como STAFF, repeticao de
SKU na mesma loja e isolamento ao trocar de loja. Confira preco e persistencia
apos reload, alem de logout/login. Se precisar reverter, publique o
frontend anterior antes de reverter o backend, sem apagar tabelas do banco.

O nginx aplica CSP, bloqueio de frames e protecao contra MIME sniffing.
OAuth, recuperacao de senha e MFA nao sao simulados na interface.

### Estoque multiloja - etapa 3

Publique primeiro o backend com migracao V3, confirme healthcheck e preservacao
dos produtos antes deste frontend. Nao ha novas variaveis ou configuracao nginx.
Valide entrada de 10, saida de 3 (saldo 7), bloqueio de saida de 8, historico,
consulta como STAFF e isolamento entre lojas. Para rollback, frontend anterior
primeiro, depois backend, sem apagar tabelas nem historico.

### Pedidos internos - etapa 4

Publique o backend com migracao V4 e confirme saude/preservacao dos saldos
antes do frontend. Nao ha novas variaveis ou mudancas no proxy.
Valide rascunho sem baixa, valores preservados, confirmacao com baixa unica,
falta de saldo sem baixa parcial, leitura como STAFF e isolamento por loja.
Rollback preserva pedidos e baixas ja confirmadas: frontend anterior primeiro,
backend depois, sem apagar tabelas ou desfazer movimentos no banco.

### Cancelamento integral - etapa 5

Publique primeiro o backend com V5, confira healthcheck e preservacao dos
pedidos existentes; depois publique o frontend. Nao ha novas variaveis,
dependencias ou mudancas no proxy.
Valide cancelamento de rascunho sem movimentacao e de confirmado com devolucao
integral, auditoria apos reload, reenvio sem novo estorno, STAFF e isolamento.
Use somente produtos de teste autorizados.

Depois de existir um pedido CANCELLED, o backend e o frontend da etapa 4 nao
reconhecem esse estado. Preserve o suporte em qualquer versao de recuperacao
ou interrompa pedidos enquanto aplica correcao progressiva. Nao volte aos
binarios anteriores nem altere estados/saldos por SQL para contornar o rollback.
