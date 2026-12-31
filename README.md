# Mi Michi Studio

Site completo do Mi Michi Studio: miniaturas de pets pintadas à mão. O projeto tem loja com orçamento, páginas de produto, catálogo, lista de espera e uma área administrativa para editar o site sem mexer no código.

O código é todo seu: React + Tailwind no site e um servidor Node próprio que guarda os dados em arquivo. Não depende do Enter nem de nenhum serviço externo.

## Como rodar

Precisa do Node.js 18 ou mais recente.

```bash
npm install
cp .dev.vars.example .dev.vars   # e ajuste o ADMIN_CODE se quiser
npm run dev
```

- Site: http://localhost:5173
- Admin: http://localhost:5173/admin
- Código do admin (padrão): `mimichi123`

O `npm run dev` roda duas coisas: o Vite (site na porta 5173) e o Worker da API via `wrangler dev` (porta 8787, com D1 e R2 simulados na pasta `.wrangler/`). As variáveis locais ficam em `.dev.vars` (fora do Git).

Para rodar só a API: `npm run dev:api`. Para testar o site pronto no Worker: `npm run build && npx wrangler dev --port 8787` (nesse caso o Worker também serve a pasta `dist/` se você adicionar o binding de assets; no Freebuff isso vem do manifest).

### Publicar no Freebuff Sites

O projeto já está adaptado: a API roda como Worker (`worker/index.js`), os dados ficam no D1 (binding `DB`, tabela `state`) e as fotos no R2 (binding `FILES`). O manifest de deploy fica em `freebuff-site.json`, na pasta acima do projeto.

1. Rode `npm run build` para gerar `dist/`.
2. Publique pelo painel de Sites do Freebuff (o botão "Manage site").
3. Configure `ADMIN_CODE` em Sites → Secrets/Variáveis (não use o padrão em produção).

O SQL da tabela é criado sozinho na primeira chamada da API.

### Rodar como servidor Node (VPS, Render, Railway, Vercel)

O servidor Express continua em `server/index.js` e usa `.env`, `.data/db.json` e `uploads/`:

```bash
npm run dev:node   # desenvolvimento só com Node (API na porta 8787)
npm run build
npm start          # tudo em http://localhost:8787
```

Se mudar rotas ou regras na API, faça a mesma mudança em `worker/index.js` e em `server/index.js`.

## Configuração

Copie o arquivo `.env.example` para `.env` e ajuste:

| Variável | Padrão | Para que serve |
|---|---|---|
| `ADMIN_CODE` | `mimichi123` | Código de acesso da área administrativa. Troque antes de publicar. |
| `PORT` | `8787` | Porta do servidor Node. |
| `SUPERFRETE_TOKEN` | (vazio) | Token da SuperFrete para calcular frete. Opcional: também dá para salvar pela aba Frete do admin. |
| `SUPERFRETE_ENV` | `production` | Ambiente da SuperFrete: `production` (cotações reais) ou `sandbox` (testes). |
| `SUPERFRETE_ORIGIN_CEP` | (vazio) | CEP de onde os produtos são enviados (8 dígitos). |
| `MP_ACCESS_TOKEN` | (vazio) | Access Token do Mercado Pago (boleto, Linha de Crédito e débito). Opcional: também dá para salvar pela aba Pagamentos do admin. |
| `INFINITEPAY_HANDLE` | (vazio) | InfiniteTag (nome da conta sem o `$`) para o Checkout Integrado da InfinitePay (Pix e crédito). |
| `INFINITEPAY_API_KEY` | (vazio) | API Key da InfinitePay (`inchk_...`). Também pode ser salva pela aba Pagamentos. |
| `PUBLIC_URL` | (vazio) | Endereço público do site com `https`. Usado nos links de retorno e nos webhooks de pagamento. |

Outras configurações do negócio ficam em `src/lib/config.ts`: número do WhatsApp, redes sociais, prazo de entrega, taxa da lista de espera, parcelamento e limites de fotos.

## Onde ficam os dados

- `.data/db.json`: pedidos, lista de espera, textos e configurações alterados pelo admin. O arquivo é criado sozinho na primeira vez que o servidor roda.
- `uploads/`: fotos enviadas por clientes e fotos cadastradas no admin (catálogo e páginas de produto).

Os dois ficam fora do Git (veja `.gitignore`). **Faça backup dessa pasta e do `.data`** antes de atualizar o site em produção.

## Páginas e recursos

### Site público

- **Início (`/`)**: hero, vagas de produção com previsão de entrega, produtos, catálogo, depoimentos (só aparece quando há feedbacks), passo a passo, dúvidas frequentes e rodapé. Quando as vagas do mês estão em 0, aparece a **lista de espera**. Controle de vagas escondido: abra `/` com `?adm=1` para editar o número de vagas direto na página.
- **Produto (`/produto/chaveiro`, `/produto/miniatura`, `/produto/acessorios`)**: galeria de fotos, descrição, preço, parcelamento, medidas, o que está incluso, calculadora de frete e o montador de pets (produto, opções, fotos). O botão **Adicionar ao carrinho** leva o item ao carrinho.
- **Carrinho (`/carrinho`)**: lista os itens, calcula o frete de **cada pet separadamente** pelo CEP e soma todos os fretes no total. O cliente escolhe a forma de pagamento (Pix, crédito até 12x, boleto, Linha de Crédito Mercado Pago ou débito), preenche os dados e é levado à página de pagamento do provedor. O pedido também aparece na aba Pedidos do admin.
- **Pedido (`/pedido/:token`)**: acompanha o status do pagamento (aguardando, aprovado ou cancelado) e tem botão para verificar de novo. O status muda sozinho quando o provedor confirma o pagamento. Depois de pago, mostra a linha do tempo do pedido (pagamento aprovado, em separação, em produção, preparando para envio, enviado e entregue) e, quando enviado, o código de rastreio e as movimentações da transportadora.
- **Meus pedidos (`/meus-pedidos`)**: o cliente informa o número do pedido e o telefone (com DDD) ou e-mail usado na compra e recebe o link para acompanhar cada pedido.
- **WhatsApp**: ficou como último recurso (link discreto no produto, no carrinho e na página do pedido). O ícone do rodapé continua.
- **Página não encontrada**: qualquer endereço inválido.

### Admin (`/admin`)

Entre com o código e edite. As mudanças aparecem no site na hora.

| Aba | O que faz |
|---|---|
| Pedidos | Lista os pedidos do orçamento com fotos, pets, mensagem enviada, status (compra efetuada, não efetuada, agendada) e anotações. |
| Pedidos online | Pedidos pagos pelo site: dados do cliente, endereço, itens e totais. Aqui você muda a **etapa do pedido** (pagamento aprovado, em separação, em produção, preparando para envio, enviado, entregue) e coloca o **código de rastreio** ao marcar como enviado. |
| Fotos | Fotos do catálogo: adicionar, remover e reordenar. |
| Feedbacks | Depoimentos exibidos no site. |
| Produtos | Textos, itens inclusos, medidas e fotos de cada página de produto. |
| Seções | Perguntas do FAQ e passos do "Como pedir". |
| Textos | Todos os textos fixos do site, com busca e botão de restaurar o padrão. |
| Preços | Preços dos produtos, das opções, desconto por quantidade de pets, frete e parcelamento. |
| Vagas | Número de vagas do mês. |
| Lista de espera | Inscrições da lista de espera, com anotações e exclusão. |
| Frete | Integração com a SuperFrete: token, ambiente, CEP de origem, serviços cotados e medidas de cada pacote. |
| Pagamentos | Access Token do Mercado Pago, InfiniteTag e API Key da InfinitePay e endereço público do site. Mostra quais formas de pagamento estão ativas e os endereços de webhook para cadastrar nos provedores. |

Na aba **Pedidos**, cada pedido tem um botão **Calcular frete**: ele usa o CEP do cliente e mostra preço e prazo de cada serviço da SuperFrete (Correios, Jadlog, Loggi). A última cotação fica salva no pedido.

Na página de detalhes de cada produto, o cliente informa o próprio CEP, vê as opções de frete com valor e prazo e escolhe uma. A opção escolhida entra na mensagem do WhatsApp com o tipo de frete, o valor e o prazo. Essa cotação pública usa sempre a configuração atual da aba **Frete** (CEP de origem, serviços marcados e embalagem): o que mudar no admin vale na hora para os clientes.

O token da SuperFrete fica só no servidor e nunca é enviado ao navegador.

### Acompanhamento do pedido

- O status do pedido pago é definido por você na aba **Pedidos online**. Cada mudança fica no histórico e aparece na página do cliente (que se atualiza sozinha a cada minuto).
- Para marcar como **Enviado**, o código de rastreio é obrigatório. O código só aparece para o cliente quando o pedido está como Enviado ou Entregue.
- O rastreio usa a API pública de rastreamento da SuperFrete (`https://rastreamento.superfrete.com/public/tracking/CODIGO`), que não precisa de chave nem de token. Funciona melhor com etiquetas geradas pela SuperFrete (Correios, Jadlog, Loggi e outras).
- Códigos no padrão dos Correios (ex.: `BR123456789BR`) também ganham um botão para acompanhar no site dos Correios.
- O resultado do rastreio fica guardado por 5 minutos no servidor. O cliente pode clicar em **Atualizar rastreio** para consultar de novo.
- Quando o rastreio mostra **Entregue**, a linha do tempo do cliente também marca a entrega, mesmo que você ainda não tenha mudado a etapa no admin.

### Pagamentos pelo site

| Forma de pagamento | Provedor | Como funciona |
|---|---|---|
| Pix | InfinitePay | Link de pagamento da InfinitePay (`payment_methods_enabled: ["pix"]`). A página da InfinitePay sempre mostra o cartão também; não é possível esconder o cartão no link. |
| Cartão de crédito até 12x | InfinitePay | Link de pagamento da InfinitePay com cartão; o parcelamento e os juros são calculados na página do provedor. |
| Boleto bancário | Mercado Pago | Checkout Pro com os outros meios excluídos; o boleto vence em 3 dias. O Mercado Pago não permite excluir "Dinheiro em conta", então ele também aparece nessa tela. |
| Linha de Crédito Mercado Pago | Mercado Pago | Checkout Pro com `purpose: onboarding_credits`; o cliente entra na conta Mercado Pago e escolhe as parcelas. |
| Débito Caixa | Mercado Pago | Checkout Pro limitado a cartão de débito (o Mercado Pago sempre mostra "Dinheiro em conta" junto). Atenção: o **débito virtual CAIXA** do Mercado Pago só aparece no Checkout Transparente (embutido no site), não no Checkout Pro redirecionado. |

- Preços e fretes são recalculados **no servidor** no momento do pagamento; o valor cobrado não vem do navegador.
- O pedido só é marcado como pago depois que o servidor confirma no provedor: no Mercado Pago pelo `GET /v1/payments/:id`, e na InfinitePay pelo `POST /payment_check` (o webhook da InfinitePay não tem assinatura).
- Webhooks: `/api/payments/webhook/mercadopago` e `/api/payments/webhook/infinitepay`. Use `PUBLIC_URL` com `https` em produção.
- Sem as credenciais de um provedor, as formas de pagamento dele aparecem como **Indisponível no momento** no carrinho.
- A InfinitePay não tem ambiente de teste: o teste é uma compra real (mínimo R$ 1,00), que pode ser estornada depois.

## Estrutura do projeto

```
mimichi-studio/
├── public/                 logos e favicon
├── server/
│   └── index.js            API e servidor de produção
├── src/
│   ├── admin/              abas da área administrativa
│   ├── components/         cabeçalho, rodapé, botões, ícones
│   ├── lib/                configuração, textos padrão, API e utilidades
│   ├── pages/              Início, Produto, Admin e 404
│   ├── sections/           seções da página inicial
│   ├── App.tsx             rotas
│   └── main.tsx
├── .env.example
├── index.html
├── package.json
├── tailwind.config.ts
└── vite.config.ts
```

## Textos e preços: onde mexer

- **Textos padrão**: `src/lib/defaults.ts`. O admin sobrescreve esses valores sem alterar o arquivo.
- **Regras de negócio**: `src/lib/config.ts`.
- **Cores, fontes e sombras**: `tailwind.config.ts` e `src/index.css`.
- **Novo produto**: adicione o slug em `PRODUCT_ORDER` e em `DEFAULT_PRICING` (`src/lib/config.ts`) e crie os textos `products.<slug>.*` em `src/lib/defaults.ts`. A página `/produto/<slug>` e o orçamento passam a aceitar o produto.
- **Integrações**: toda chamada ao servidor está em `src/lib/api.ts`; as rotas estão em `server/index.js`.

## API (resumo)

| Método e rota | Para que serve |
|---|---|
| `GET /api/site` | Textos e configurações públicas. |
| `POST /api/upload` | Envia uma foto (`multipart/form-data`, campo `file`, até 10 MB). |
| `POST /api/leads` | Salva um pedido do orçamento. |
| `POST /api/waitlist` | Salva uma inscrição na lista de espera. |
| `POST /api/admin/login` | Confere o código do admin. |
| `GET/PATCH/DELETE /api/admin/leads/:id` | Consulta, edita status/anotações e exclui pedidos. |
| `GET/PATCH/DELETE /api/admin/waitlist/:id` | O mesmo para a lista de espera. |
| `PUT/DELETE /api/admin/content` | Salva ou restaura textos do site. |
| `PUT /api/admin/settings` | Salva configurações (`pricing`, `catalog`, `testimonials`, `product_pages`, `faq`, `howto`). |
| `PUT /api/admin/slots` | Atualiza as vagas do mês. |
| `GET/PUT /api/admin/shipping-config` | Configuração da SuperFrete (sem devolver o token). |
| `POST /api/admin/leads/:id/shipping` | Calcula o frete de um pedido pelo CEP do cliente. |
| `POST /api/shipping/quote` | Cotação pública de frete na página do produto (CEP do cliente; usa a configuração do admin). |
| `GET /api/payments/status` | Mostra quais formas de pagamento estão disponíveis (sem expor tokens). |
| `POST /api/orders/checkout` | Fecha o pedido do carrinho: recalcula preços e fretes, cria o pedido e devolve o link de pagamento do provedor. |
| `GET /api/orders/:token` | Consulta pública do pedido (status, itens, frete e total). |
| `POST /api/orders/:token/refresh` | Verifica o pagamento de novo no provedor e atualiza o status. |
| `GET /api/orders/:token/tracking` | Rastreio do pedido enviado (SuperFrete). |
| `POST /api/orders/lookup` | Área do cliente: busca pedidos por número + telefone ou e-mail da compra. |
| `GET /api/admin/orders` | Lista os pedidos feitos pelo site (para a aba Pedidos online). |
| `PATCH /api/admin/orders/:id` | Atualiza a etapa do pedido e o código de rastreio. |
| `POST /api/payments/webhook/mercadopago` | Aviso de pagamento do Mercado Pago. |
| `POST /api/payments/webhook/infinitepay` | Aviso de pagamento da InfinitePay (confere com `payment_check`). |
| `GET/PUT /api/admin/payments-config` | Configuração dos pagamentos (sem devolver tokens). |

As rotas `/api/admin/*` exigem o cabeçalho `x-admin-code`.

## Publicar

O servidor Node precisa de um disco que não apague os arquivos (para manter `.data/` e `uploads/`). Funciona em VPS, Render, Railway, Fly.io e similares:

1. Defina `ADMIN_CODE` forte e `PORT` (se o provedor exigir).
2. Comando de build: `npm install && npm run build`.
3. Comando de início: `npm start`.
4. Aponte o domínio para o serviço e configure o HTTPS no provedor.

Se preferir hospedar o site em um serviço só de arquivos estáticos, serão necessárias mudanças: o `npm run build` gera `dist/`, mas as rotas `/api` e `/uploads` precisam do Node.

## Diferenças em relação ao site original (Enter)

- O banco na nuvem (Supabase) foi trocado por um servidor próprio com dados em `.data/db.json` e fotos em `uploads/`.
- O selo "Build with Enter" foi removido.
- Recursos que dependiam do painel do Enter (como disparo de mensagens em massa) não foram trazidos.
- O restante foi recriado: mesmas páginas, textos, preços, regras de desconto, prazo estimado, lista de espera e abas do admin.

## Próximos passos sugeridos

- Trocar `.data/db.json` por SQLite ou Postgres quando o volume de pedidos crescer.
- Guardar as fotos em um serviço de armazenamento (S3, Cloudflare R2) se o site for para várias instâncias.
- Adicionar proteção extra no admin (login por e-mail, limite de tentativas).
- Integrar notificação de novo pedido (e-mail ou WhatsApp) para a dona do ateliê.
