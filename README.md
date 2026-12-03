<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-escuro.png">
    <img src="docs/logo.png" alt="garimpo" width="360">
  </picture>
</p>

<p align="center">Prospecção do começo ao fim: do Google Maps ao Pix, sem planilha no meio.</p>


## ✨ Novidades da v0.3: prévias no ar e rastreamento

- **Prévias no Cloudflare Pages:** publique cada prévia como um site próprio e, se quiser, publique automaticamente.
- **Rastreamento:** veja visitas, cliques, rolagem e contatos; o mapa de calor aparece sobre a prévia real.
- **Painel renovado:** acompanhe o caminho dos negócios e os resultados das prévias, com tema claro ou escuro.
- **LeadTrack:** fluxo de captura com qualificação de sites e análise de comentários públicos do Instagram.

Para atualizar, pare o sistema e rode `git pull && npm install && npm run setup && npm run tudo`. O setup preserva os tokens existentes.

## 🎙️ Novidades da v0.2: IA, voz, travas e custos

Pedido da galera (issues [#1](https://github.com/matheusmongarde/garimpo/issues/1) e [#2](https://github.com/matheusmongarde/garimpo/issues/2)) e mais um pouco:

**Conversas**
- ✅ **Cara de WhatsApp.** Balões, ✓✓, separador de dia, bolinha verde de não lida, etiqueta de **Resposta automática** e de mensagem escrita pela **IA**.
- ✅ **Todas as conversas.** Antes só aparecia quem você chamou. Agora o botão **Todas as conversas** mostra quem te chamou de fora da esteira; um clique e vira negócio.
- ✅ **Áudio transcrito.** Lead que responde por áudio aparece com o texto embaixo do player, nos 4 WhatsApps (Baileys, Evolution, Meta, Z-API). "Pare de mandar" e "quero falar com uma pessoa" também valem no áudio.
- ✅ **Grave e mande áudio.** Toque no microfone, fale, envie. Chega como nota de voz de verdade.
- ✅ **Pedir para a IA.** Escreva "confirma o valor e pergunta se dá pra ligar amanhã": a IA escreve no tom da conversa e já manda, em texto ou em áudio.

**IA e voz**
- ✅ **Conecte a IA que quiser** (Conexões → IA): Claude, ChatGPT, Gemini, Grok, DeepSeek, OpenRouter ou qualquer endpoint compatível (Groq, Ollama, LM Studio).
- ✅ **A IA responde sozinha** (Conversas → IA): desligada, rascunho (você aprova) ou automática. Passa pelas travas e pela lista negra; se escrever termo proibido, reescreve.
- ✅ **Voz grátis.** 5 vozes em português que rodam no seu computador (Dii, Faber, Jeff, Cadu, Miro): sem chave, sem token, sem custo. Vem no `npm run tudo`.
- ✅ **ElevenLabs e clonar a sua voz.** Leia um texto de 1 minuto e a ElevenLabs cria uma voz igual à sua (precisa de plano pago lá).

**Controle**
- ✅ **Travas** (menu Operação): cada trava liga, desliga e se ajusta sozinha. Pausa, modo teste, limite por dia, intervalo, **horário de envio**, limites da IA e **teto de gasto por dia**.
- ✅ **Custos** (menu Dinheiro): quanto a IA, a transcrição e a voz gastaram, por modelo, por função, por conversa, por dia, custo por lead que respondeu e por negócio fechado. Agentes externos (Claude Code, OpenClaw, n8n) aparecem com as chamadas à API e os tokens que reportarem. A tabela de preços é editável.

**Prévias**
- ✅ **3 modelos prontos**: Clínica (saúde), Editorial (advocacia e psicologia) e Bento (nutrição). Importar o seu HTML continua igual.

**Qual transcrição e qual voz usar?** Transcrição: **Groq** (Whisper large v3 turbo) é a mais rápida e quase de graça; **ElevenLabs Scribe v2** é a mais precisa com sotaque e barulho. Voz: a **grátis** para começar; **ElevenLabs** (`eleven_v3`, ou a sua voz clonada) para soar como gente.

**Como atualizar (o banco não é mexido, só ganha colunas e tabelas novas):** pare o sistema, faça uma cópia da pasta `dados` e rode:

```bash
git pull && npm install && npm run setup && npm run tudo
```

O `npm run setup` mantém os seus tokens; responda "sim" na pergunta nova (voz grátis). Na VPS com pm2: `git pull && npm install && (cd servicos/voz && npm install) && npm run build && pm2 restart all && pm2 start ecosystem.config.cjs --only garimpo-voz`.

> Evolution API: ligue **Webhook base64** na instância para o áudio chegar mais rápido (sem isso o Garimpo pede o áudio à Evolution, também funciona).

---

## Pedágio

O Garimpo é grátis para sempre. O pedágio é outro, e não custa nada:

1. Seguir o **[@mongarde_](https://x.com/mongarde_)** no X.
2. Cadastrar o seu projeto no ranking do **[mamaevireidev.com.br](https://mamaevireidev.com.br)**.
3. Dar uma força ao **[Clara Finance](https://github.com/cesaroeduardo/clara-finance?utm_source=mamaevireidev&utm_medium=ranking&utm_campaign=clara-finance&mvd_cid=zVTQdltE9CLQS7Yf)**, projeto de um amigo (uma estrela já ajuda).
4. Visitar o **[deidegraca.com.br](https://deidegraca.com.br)**.
5. Entrar na **[comunidade do X no WhatsApp](https://chat.whatsapp.com/GBKvnYBUEaaBqsJtzibh4r?s=cl&p=i&iam=2)**.

Dentro do sistema, a seção **Pedágio** tem os mesmos links.

Sistema de prospecção completo, aberto e grátis. Você baixa, sobe onde quiser (seu computador, uma VPS, a Vercel) e liga as suas próprias contas:

- **Captura de leads (LeadTrack)** — busca no Google Maps, verifica a qualidade dos sites, prioriza negócios e encontra potenciais clientes nos comentários do Instagram.
- **Rastreamento das prévias** — acompanhamento de visitas, cliques, rolagem e contatos, com mapa de calor sobre a página.
- **Esteira** — cada negócio anda sozinho: encontrado → prévia pronta → contatado → respondeu → fechado.
- **Prévias** — importe **qualquer página HTML** e ela vira modelo. Cada negócio ganha um link com o nome, telefone, nota e endereço dele.
- **Conversas** — com cara de WhatsApp. QR code (Baileys), Evolution API, API oficial da Meta ou Z-API. Toda mensagem passa por travas (modo teste, limite por dia, intervalo entre mensagens frias) e pela lista negra. Áudio chega transcrito; dá para responder em voz.
- **IA nas conversas** — conecte Claude, ChatGPT, Gemini, Grok, DeepSeek, OpenRouter ou qualquer IA compatível. Ela responde em rascunho ou sozinha, dentro das travas.
- **Voz** — grave áudio, deixe a IA falar (voz grátis no seu computador, ElevenLabs ou a sua voz clonada).
- **Travas e Custos** — cada trava liga e desliga sozinha, com teto de gasto por dia; e cada token gasto aparece em Custos.
- **Lista negra** — o que nunca pode sair num texto. Bloqueia o envio.
- **Skills dos agentes** — os manuais (SKILL.md) que o seu agente lê. Já vem com as 8 skills do [skill-prospeccao](https://github.com/matheusmongarde/skill-prospeccao) e importa qualquer repositório do GitHub.
- **Cobranças** — link de pagamento por Mercado Pago, Stripe, Asaas, Vendria ou Pix direto (QR com a sua chave). Pagou, o negócio fecha sozinho.
- **API completa** — tudo que o painel faz, um agente (Claude Code, Codex, n8n…) faz por `/api/v1`.

Nada de chave minha aqui dentro: cada pessoa cola as dela no painel, e elas ficam cifradas no seu banco.

---

## Começar em 3 comandos

Precisa do [Node.js 20.19+](https://nodejs.org) (Mac, Windows ou Linux).

```bash
git clone https://github.com/Isaaccelso/garimpo.git
cd garimpo
npm install
npm run setup     # escolhe o banco, gera o .env e instala LeadTrack, WhatsApp e voz
npm run tudo      # sobe o sistema + LeadTrack + WhatsApp + voz
```

Abra **http://localhost:3000**. A primeira tela cria a sua conta (nome, e-mail, senha) e depois pergunta, um por vez, o checkout, o WhatsApp, a captura de leads e o e-mail. Todo passo tem **pular por agora**: dá para ligar depois em **Conexões**.

> Sem paciência? `npm install && npm run dev` já funciona com banco local, sem setup nenhum. LeadTrack e WhatsApp você liga depois.

### Captura LeadTrack

No painel, abra **Captura** para buscar por consultas de nicho e cidade ou marcar áreas e raios no mapa. O pipeline verifica telefone, nota e site, remove negócios com site adequado e ordena os resultados por score. A fonte padrão no Docker é o `google-maps-scraper`; também dá para selecionar Google Places API em **Conexões → Captura**.

Para analisar comentários do Instagram, conecte a IA em **Conexões → IA**. Gere uma sessão local com o ambiente Python instalado pelo setup e envie o JSON pela tela:

```powershell
# Windows
servicos/captura/.venv/Scripts/python.exe servicos/captura/instagram/login.py seu_usuario
```

```bash
# macOS/Linux
servicos/captura/.venv/bin/python servicos/captura/instagram/login.py seu_usuario
```

O login e o 2FA ocorrem no computador onde o comando roda. Depois selecione um post público e o LeadTrack agrupa comentários por autor, enriquece perfis públicos, classifica com a IA conectada e importa os perfis qualificados. O uso da IA aparece em **Custos**. Se o Instagram interromper a sessão, os dados parciais ficam no volume do serviço.

## Banco de dados

| Onde roda | Banco | `DATABASE_URL` |
| --- | --- | --- |
| Seu computador, VPS | SQLite (arquivo em `dados/`) | `file:./dados/garimpo.db` |
| Vercel, ou quer na nuvem | Postgres (Supabase, Neon…) | `postgresql://usuario:senha@host:5432/postgres` |

Trocou a URL? Rode `npm run db` (gera o cliente e cria as tabelas).

**Supabase:** Project Settings → Database → Connection string → URI.

## Subir em produção

### VPS (Ubuntu/Debian)

```bash
npm install && npm run setup     # escolha o banco; o endereço público é o seu domínio
npm run build
npm i -g pm2 && pm2 start ecosystem.config.cjs && pm2 save
```

Na VPS, o PM2 inicia `garimpo-captura` (LeadTrack) junto com o painel. O Docker compila o scraper gosom durante o build. Para usar PM2 sem Docker, instale o scraper gosom ou escolha Google Places; defina `GOOGLE_MAPS_SCRAPER_BIN` no `.env` para apontar para o executável.

### Docker

```bash
npm run setup          # só para gerar o .env com os tokens
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d
```

Abra **http://localhost:3000**. Se essa porta estiver ocupada, defina `SISTEMA_PORT=3001` no `.env` e acesse **http://localhost:3001**. Use os mesmos dois arquivos `-f` nos comandos de atualização e parada do ambiente local.

### Dokploy

Use `docker-compose.yml` como arquivo Compose e configure o domínio para o serviço **sistema**, porta interna **3000**. Cadastre no ambiente do Dokploy as variáveis do `.env.example`, incluindo `APP_SECRET`, `APP_URL` com o domínio público e os tokens dos serviços.

O Compose principal mantém a porta 3000 na rede interna do Docker; o proxy do Dokploy atende o domínio por HTTPS. A porta 3000 da VPS já é usada pelo painel do Dokploy. O arquivo `docker-compose.local.yml` serve para publicar uma porta no computador durante o uso local e deve ficar fora da configuração de produção.

### Vercel

1. Crie um banco no Supabase e copie a URI.
2. Importe o repositório na Vercel e crie as variáveis `DATABASE_URL` (Postgres) e `APP_SECRET` (32+ caracteres aleatórios).
3. Deploy. Abra o site e crie a conta.

O serviço LeadTrack e o WhatsApp por QR precisam de uma máquina ligada: rode-os no seu computador ou numa VPS e informe o endereço em **Conexões**. Se o LeadTrack estiver em outra máquina, defina `GARIMPO_URL` no ambiente dele com o endereço público do painel. Ou use Evolution, Meta ou Z-API no WhatsApp, que não precisam de nada rodando.

## Modelos de prévia

1. **Prévias e modelos → Importar modelo**: envie um `.html`, vários `.zip` ou selecione a pasta que contém vários sites. Cada modelo recebe o nome da pasta/ZIP, e CSS, fontes, imagens e scripts locais são incorporados ao HTML.
2. O sistema acha o nome, telefone, endereço, link do WhatsApp e do Maps e sugere a troca. Você confirma.
3. Ou escreva direto no HTML: `{{nome}}`, `{{cidade}}`, `{{telefone}}`, `{{whatsapp_link}}`, `{{endereco}}`, `{{nota}}`, `{{avaliacoes}}`, `{{maps_link}}`, `{{categoria}}`, `{{instagram}}`, `{{foto}}`, `{{iniciais}}`, `{{ano}}`.
4. Qualquer nome novo (`{{slogan}}`) vira um campo na hora de gerar.

A prévia fica em `/p/{link}`, conta as visitas e sai do ar depois de 30 dias (ajustável). Ela roda isolada: o HTML importado não alcança o painel.

## Agentes e API

1. **API e chaves → Nova chave** (uma por agente; o nome aparece no histórico).
2. Cole no seu agente:

```
Você opera a prospecção pelo sistema em https://SEU-ENDERECO.
1. Leia GET /api/v1 (o mapa da API) e GET /api/v1/skills?conteudo=1.
2. Siga a skill 00-operador-garimpo e as de prospecção.
3. Use sempre o header Authorization: Bearer <CHAVE>.
```

O mapa (`GET /api/v1`) lista cada rota com exemplo. OpenAPI em `/api/v1/openapi.json`.

| Área | O que dá para fazer |
| --- | --- |
| Negócios | listar, criar (sem duplicar), editar, mover de etapa, anotar |
| Captura | enfileirar captura no Maps ou Instagram e consultar o resultado |
| Prévias | criar/editar modelos, gerar prévia, mudar status |
| Conversas | enviar texto ou áudio (com travas), ler respostas novas (com transcrição), todas as conversas, mudar as travas |
| IA | ligar/desligar, sugerir, pedir para a IA escrever e mandar, aprovar rascunhos, clonar voz |
| Travas | ver e mudar cada trava (inclui horário e teto de gasto) |
| Custos | resumo por modelo/função/conversa/agente, reportar gasto do agente, tabela de preços |
| Lista negra | listar, adicionar, conferir e limpar um texto |
| Skills | listar, ler, criar, editar, apagar, importar do GitHub |
| Cobranças | criar link, conferir, marcar paga, cancelar |
| Conexões | ver, salvar chaves, testar |
| Sistema | nome, endereço público, trocar senha |

## Webhooks

Em **Conexões**, cada provedor mostra o endereço para colar no painel dele. Para a Vendria, cadastre `/api/webhooks/vendria`, assine `order.paid` e informe o segredo `whsec_` nas configurações. Sem webhook também funciona: a página de pagamento confere sozinha quando é aberta.

## Esqueci a senha

- Com e-mail (Resend ou MillionSend) ligado: **Esqueci a senha** na tela de entrada.
- Sem e-mail: o link aparece no terminal onde o sistema roda, ou rode `npm run senha`.

## Comandos

| Comando | Faz |
| --- | --- |
| `npm run setup` | instalação guiada no terminal |
| `npm run tudo` | sistema + LeadTrack + WhatsApp + voz juntos (`-- --prod` em produção) |
| `npm run dev` | só o sistema, em desenvolvimento |
| `npm run build && npm start` | produção |
| `npm run db` | aplica o banco depois de trocar a `DATABASE_URL` |
| `npm run senha` | troca a senha de alguém direto no banco |

## Problemas comuns

- **`better-sqlite3` não instala (npm 11 bloqueando scripts):** `npm approve-scripts better-sqlite3 prisma @prisma/engines` e `npm install` de novo.
- **LeadTrack "fora do ar":** confira se o ambiente Python de `servicos/captura` foi instalado por `npm run setup` e se `CAPTURA_URL` e `CAPTURA_TOKEN` apontam para o mesmo serviço.
- **Scraper do Maps ausente localmente:** use a fonte Google Places ou instale o `google-maps-scraper` e defina `GOOGLE_MAPS_SCRAPER_BIN`. O Docker já compila e inclui o executável.
- **Classificação do Instagram indisponível:** conecte uma IA em **Conexões → IA** e confira o limite de gastos em **Custos**.
- **Imagem da tela de entrada:** troque `public/entrada.jpg` (ou use .png/.webp).
- **Logo:** os arquivos ficam em `marca/` (símbolo em SVG) e `docs/` (PNG claro e escuro).

## Estrutura

```
src/app/(painel)   telas do painel
src/app/api/v1     API dos agentes
src/lib            regras: conversa, travas, checkout, WhatsApp, prévias, lista negra, skills
prisma/            banco (schema.base.prisma vira SQLite ou Postgres)
servicos/captura   serviço LeadTrack (Maps, diagnóstico de sites, Instagram)
servicos/whatsapp  WhatsApp por QR code (Baileys)
skills/            skills que entram na instalação
```

MIT. Use, mude, venda o seu serviço com ele. Só não esquece de seguir o [@mongarde_](https://x.com/mongarde_). 
