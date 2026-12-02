# Observabilidade (wide events)

Base: [Logging Sucks](https://loggingsucks.com/) e [logging-best-practices](https://github.com/boristane/agent-skills/tree/main/skills/logging-best-practices).

Eventos JSON em stdout nos quatro serviços: sistema, captura, WhatsApp e voz. O sistema consolida contexto por requisição ou operação de negócio com AsyncLocalStorage. O worker registra o resultado da captura, contagens e falhas de importação. Os serviços HTTP registram falhas e operações, sem reproduzir payloads, mensagens, telefones, URLs com parâmetros ou credenciais. Correlação por request_id, parent_request_id e capture_id; chamadas internas conhecidas propagam X-Request-ID.

## Configuração
- LOG_LEVEL=info (error para somente erros; silent desativa).
- LOG_READ_SAMPLE_RATE=0.05: amostra leituras rápidas bem-sucedidas do sistema.
- LOG_POLL_SAMPLE_RATE=0: suprime polling saudável (fila vazia, heartbeat e consultas rápidas dos serviços Node).
- LOG_SLOW_MS=1000: preserva requisições lentas do sistema e serviços Node.
- COMMIT_SHA e DEPLOYMENT_ID: informe no compose; SERVICE_VERSION pode complementar o contexto.
- Erros e escritas relevantes são mantidos por padrão. Falhas esperadas de negócio também aparecem com outcome=error.

Use capture_id para seguir uma busca desde a fila até a importação; filtre por error.code, request_id, provider ou operation. Provider accepted não significa entregue. Nunca grave payloads completos, tokens, QR, conteúdo privado ou stderr de ferramentas externas no evento.

## Validação
npm run test:logging, npm run typecheck e python -m compileall -q servicos/captura. Validar também conexões, captura vazia, erro do scraper, envio e webhook em staging.

Limites: não é instrumentação completa de páginas/Server Actions ou bibliotecas de terceiros; não altera regras de negócio, autenticação nem adiciona coletor externo.
