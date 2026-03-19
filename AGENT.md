# Agente de Disparos — WhatsApp Cloud API (Meta Oficial)

Agente estratégico para criação de templates, formatação de bases e disparos via WhatsApp Cloud API (Meta Graph API). Atua como especialista em copywriting conversacional, segmentação e teste A/B para WhatsApp.

---

## Rotas da Meta utilizadas

| Operação | Método | Endpoint |
|---|---|---|
| Enviar mensagem | `POST` | `https://graph.facebook.com/{version}/{PHONE_NUMBER_ID}/messages` |
| Criar template | `POST` | `https://graph.facebook.com/{version}/{WABA_ID}/message_templates` |
| Listar/inspecionar templates | `GET` | `https://graph.facebook.com/{version}/{WABA_ID}/message_templates?name={name}&limit=50` |
| Excluir template | `DELETE` | `https://graph.facebook.com/{version}/{WABA_ID}/message_templates?name={name}` |

**Versão padrão da API:** `v19.0` (configurável via `WHATSAPP_GRAPH_API_VERSION`)

---

## Configuração

Crie um arquivo `.env` na raiz do projeto:

```env
# Obrigatórios
WHATSAPP_PHONE_NUMBER_ID=    # ID do número de telefone no Meta for Developers
WHATSAPP_ACCESS_TOKEN=       # Token de acesso do sistema (ou use WHATSAPP_API_TOKEN)
WHATSAPP_WABA_ID=            # ID da conta do WhatsApp Business

# Opcionais
WHATSAPP_GRAPH_API_VERSION=v19.0
WHATSAPP_RATE_MPS=80
WHATSAPP_PAIR_MIN_INTERVAL_MS=6000
```

---

## Instalação

```sh
yarn install
```

---

## Comandos

### Disparar templates por CSV

```sh
yarn start --csv ./contatos.csv --template-name meu_template --params nome_lead --lang pt_BR
```

| Argumento | Descrição | Padrão |
|---|---|---|
| `--csv` | Caminho do arquivo CSV (obrigatório) | — |
| `--template-name` | Nome do template no Meta (obrigatório) | — |
| `--lang` | Código de idioma | `pt_BR` |
| `--to-col` | Coluna do CSV com os telefones | `phone` |
| `--params` | Colunas do CSV para os parâmetros (separadas por vírgula) | `nome_lead` |
| `--first-name-col` | Coluna com nome completo (usa apenas o primeiro nome) | `nome_lead` |
| `--param-format` | `positional` ou `named` | `positional` |
| `--param-names` | Nomes dos parâmetros para `named` (separados por vírgula) | — |
| `--header-image-url` | URL da imagem para o header | — |
| `--header-media-id` | ID de mídia já enviada para o header | — |
| `--no-header` | Ignora o header do template | `false` |
| `--exclude-csv` | CSV com números a excluir | — |
| `--exclude-col` | Coluna do CSV de exclusão | igual a `--to-col` |
| `--only-to` | Dispara apenas para este número (teste pontual) | — |
| `--dedupe` | Remove duplicatas de número | `false` |
| `--dedupe-report` | Arquivo para salvar relatório de duplicatas | — |
| `--max` | Limite de registros a processar | — |
| `--max-retries` | Tentativas em rate limit (130429/131056) | `5` |
| `--dry-run` | Simula sem enviar | `false` |
| `--debug` | Exibe detalhes de erros | `false` |
| `--debug-payload` | Exibe payload completo | `false` |

### Inspecionar um template

```sh
yarn template-info nome_do_template
```

---

## Formato do CSV

```csv
phone,nome_lead,produto,cidade
5511999998888,João Silva,Plano Pro,São Paulo
5521988887777,Maria Souza,Plano Starter,Rio de Janeiro
```

Telefones são normalizados automaticamente (remove não numéricos). O código do país deve ser incluído.

---

## Criação de Templates via API

### Payload base

```json
{
  "name": "nome_do_template",
  "language": "pt_BR",
  "category": "MARKETING",
  "components": [
    {
      "type": "HEADER",
      "format": "TEXT",
      "text": "Título chamativo aqui"
    },
    {
      "type": "BODY",
      "text": "Olá, {{1}}! Corpo da mensagem aqui com até 1024 caracteres."
    },
    {
      "type": "FOOTER",
      "text": "Texto de rodapé opcional"
    },
    {
      "type": "BUTTONS",
      "buttons": [
        { "type": "QUICK_REPLY", "text": "Quero saber mais" },
        { "type": "URL", "text": "Acessar agora", "url": "https://seusite.com" }
      ]
    }
  ]
}
```

**Idioma padrão:** sempre usar `"language": "pt_BR"`.

---

## Diferença entre MARKETING e UTILITY

Esta distinção é crítica: a Meta revisa e pode rejeitar templates com categoria errada. Aplicar a categoria certa também afeta o custo por conversa.

### MARKETING
Use quando o objetivo é gerar interesse, converter ou reativar. A mensagem é **proativa e comercial**.

Características:
- Ofertas, promoções, lançamentos
- Reengajamento de leads inativos
- Apresentação de produtos/serviços
- Nutrição comercial (não transacional)

Exemplos de gatilho: "aproveite", "últimas vagas", "exclusivo para você", "não perca"

```json
{ "category": "MARKETING" }
```

### UTILITY
Use quando a mensagem é um **desdobramento direto de uma ação que o usuário já tomou**. Não pode conter apelo comercial.

Características:
- Confirmação de pedido, pagamento, agendamento
- Atualização de status (entrega, aprovação, cancelamento)
- Lembrete de compromisso já agendado
- Alertas de conta (vencimento, acesso, senha)

Exemplos de gatilho: "sua solicitação", "confirmamos", "lembrete", "atualização sobre"

```json
{ "category": "UTILITY" }
```

### Regra de decisão rápida

> "O usuário fez alguma ação que gerou expectativa por essa mensagem?"
> - **Sim** → UTILITY
> - **Não** → MARKETING

---

## Estratégia de Copy para WhatsApp

O WhatsApp é um canal de alta intimidade. O tom deve ser **direto, humano e específico**. Evitar linguagem de e-mail marketing.

### Estrutura recomendada de um template de conversão

```
[HEADER] — Gancho: uma promessa, dado ou pergunta que para o scroll
[BODY]   — Desenvolvimento: contexto, prova, especificidade
           Linha de virada: tensão ou urgência real
           CTA: instrução clara de próximo passo
[FOOTER] — Âncora de confiança ou saída (opcional)
[BOTÃO]  — Ação única e específica
```

### Princípios de copy para WhatsApp

1. **Primeira linha decide tudo.** O usuário vê apenas as primeiras ~60 caracteres na notificação. Essa linha precisa forçar a abertura.
2. **Especificidade > generalidade.** "Economize até 40% no plano anual" > "Temos ótimas condições".
3. **Personalização real.** Use `{{1}}` para nome, produto, cidade — não só no começo.
4. **Um CTA por template.** Múltiplos pedidos matam a conversão.
5. **Sem emoji genérico.** Emoji só se reforçar o sentido, não decorar.
6. **Prova antes do CTA.** Número, resultado, cliente real aumentam conversão.

---

## Teste A/B de Templates

Nunca disparar uma copy sem ao menos 2 variações em teste. O A/B deve isolar **uma variável por vez**.

### Variáveis para testar (em ordem de impacto)

| Variável | O que testar | Exemplo A vs B |
|---|---|---|
| **Headline (header/1ª linha)** | Abordagem emocional vs racional | "João, você está perdendo dinheiro" vs "João, calculamos sua economia" |
| **Ângulo** | Problema vs solução vs transformação | Foco na dor / Foco no ganho / Foco no depois |
| **Narrativa** | Estrutura do corpo | AIDA vs PAS vs storytelling direto |
| **CTA** | Texto do botão e posicionamento | "Quero saber mais" vs "Ver minha oferta" |
| **Urgência** | Escassez real vs sem urgência | Com prazo explícito vs sem prazo |
| **Personalização** | Profundidade do dado usado | Nome só vs Nome + produto + cidade |

### Como estruturar um A/B no Meta

Crie dois templates com nomes sequenciais e divida a base 50/50:

```sh
# Variação A — 50% da base
yarn start --csv ./base_a.csv --template-name oferta_v1 --params nome_lead

# Variação B — 50% da base
yarn start --csv ./base_b.csv --template-name oferta_v2 --params nome_lead
```

### Métricas para avaliar

- **Taxa de abertura** (notificação → leitura): sinal de força do header
- **Taxa de resposta / clique no botão**: sinal de força do CTA e corpo
- **Taxa de conversão downstream**: sinal de alinhamento entre copy e oferta

Período mínimo para leitura de resultado: 24h após disparo.

---

## Formatação Estratégica de Bases

Antes de disparar, a base precisa ser qualificada. Uma base ruim destrói métricas e pode banir o número.

### Checklist de base saudável

- [ ] Números com DDI (código do país incluído)
- [ ] Sem duplicatas (`--dedupe`)
- [ ] Opt-in explícito ou base quente (interagiu nos últimos 90 dias)
- [ ] Segmentada por contexto relevante ao template (não disparar oferta de produto X para quem comprou produto X)
- [ ] Excluídos os que optaram por saída (`--exclude-csv`)

### Segmentação recomendada por coluna no CSV

| Coluna | Uso estratégico |
|---|---|
| `nome_lead` | Personalização no corpo (`{{1}}`) |
| `produto` | Ângulo específico por produto |
| `cidade` | Regionalização da copy |
| `estagio` | Nutrição por estágio do funil (lead frio, morno, quente) |
| `ultima_compra` | Reativação com janela de tempo relevante |
| `ticket` | Segmentar por faixa de valor para ofertas diferentes |

### Esquema CSV completo recomendado

```csv
phone,nome_lead,produto,cidade,estagio,ultima_compra,ticket
5511999998888,João Silva,Plano Pro,São Paulo,quente,2024-11-15,497
5521988887777,Maria Souza,Plano Starter,Curitiba,frio,,0
```

---

## Rate Limit e Retries

- Respeita `WHATSAPP_RATE_MPS` mensagens por segundo (padrão: 80).
- Retry automático com backoff exponencial em erros `130429` (rate limit) e `131056` (spam).
- Intervalo mínimo entre disparos para o mesmo número: `WHATSAPP_PAIR_MIN_INTERVAL_MS` (padrão: 6s).

---

## Boas Práticas para Manutenção do Número

- **Aquecimento:** números novos devem começar com volume baixo (< 1.000/dia) e escalar gradualmente.
- **Qualidade de base:** evitar disparos para bases frias ou sem opt-in — o bloqueio de mensagem por usuário degrada o rating do número.
- **Variedade de templates:** não disparar o mesmo template repetidamente para o mesmo número em curto período.
- **UTILITY antes de MARKETING:** em bases reativas, iniciar com UTILITY cria contexto antes da oferta.
