# Burrinho Online — Plano do MVP

> Documento vivo. Atualizar sempre que uma regra ou decisão mudar.

## 1. Visão geral

Jogo de palavras multiplayer por turnos, inspirado no _Burrinho_. No MVP joga-se em **pass-and-play** (mesmo dispositivo, desktop primeiro), com jogadores identificados por iniciais. O servidor é **autoritativo** desde o início (turnos, cronómetro, validação, estado), para evoluir depois para salas remotas sem reescrever o núcleo.

## 2. Decisões tomadas

| Tema                     | Decisão                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Posição da letra         | Só no **fim** da sequência                                                                                     |
| Fechar palavra           | **Quem põe a letra decide**, com o botão "Fechar palavra"; se for válida, essa pessoa inicia a próxima palavra |
| Resposta à interrogação  | Tem de começar exatamente com a mesa, existir no dicionário do tema e respeitar as regras da sala              |
| Tempo da interrogação    | **Configurável**: com ou sem cronómetro e duração própria                                                      |
| Tempo da jogada esgotado | O **jogador da vez é penalizado**                                                                              |
| Ecrã de resultado        | Depois de cada palavra terminada, mostra o que aconteceu e espera por **"Continuar"** (cronómetro parado)      |
| Fim de partida           | Quando resta **apenas um** jogador sem BURRINHO completo                                                       |
| Ordem dos turnos         | Ordem de cadastro, saltando eliminados                                                                         |
| Jogadores                | **2 a 8**; iniciais com **2 a 3 letras (A–Z)**, únicas                                                         |
| Palavras repetidas       | **Proibidas** na mesma partida (por entrada: `Irão` e `Irã` contam como a mesma palavra)                       |
| Espaço e hífen           | **Contam como letra** (ex.: `COSTA RICA`, `GUINÉ-BISSAU`)                                                      |
| Acentuação               | A mesa só aceita A–Z, Ç, espaço e hífen; a regra de acento pesa no **fecho** e na **interrogação**             |
| Grafias                  | Aceitar **pt-PT e pt-BR** (Irão/Irã, Quénia/Quênia, Vietname/Vietnã)                                           |
| Plataforma               | **Desktop primeiro** (teclado físico + teclado virtual)                                                        |
| Início do turno          | **Direto**, sem ecrã de transição entre jogadores                                                              |
| Recarregar página        | A partida é **retomada**                                                                                       |
| Temas                    | Países, Animais, Frutas, **sem aliases em inglês**                                                             |
| Base de dados            | **SQLite** (`bun:sqlite` + Drizzle)                                                                            |
| Histórico de partidas    | Fora do MVP                                                                                                    |
| Estrutura                | **Monorepo** com Bun workspaces                                                                                |
| Estilo                   | **Tailwind CSS**                                                                                               |
| Deploy                   | VPS própria via **Docker**; imagem construída no GitHub Actions e publicada no **GHCR**                        |
| Idioma da interface      | **pt-PT**                                                                                                      |

## 3. Regras formalizadas

### 3.1 Alfabeto e normalização

- **Teclas da mesa:** `A–Z`, `Ç` (só quando a sala exige acentos), `espaço`, `-`.
- Restrições estruturais (tecla desativada, sem penalização): a mesa não pode começar com espaço ou hífen nem ter dois separadores seguidos.
- Funções de normalização (em `packages/shared`):
  - `dobrar(s, exigirAcentos)`: maiúsculas → NFD → remove diacríticos. Se `exigirAcentos`, preserva o `Ç`; se não, `Ç → C`.
  - **Comparação de prefixo** (mesa × palavra): `dobrar(palavra)` tem de começar com a mesa.
  - **Comparação de palavra completa** (fecho e interrogação):
    - acentos ignorados → `dobrar(resposta) === dobrar(grafia)`;
    - acentos exigidos → resposta igual a uma das grafias do dicionário, sem diferença de maiúsculas e minúsculas, com os diacríticos.
  - **No fecho**, a mesa não tem acentos. Por isso, mesmo com acentos exigidos, compara-se `mesa === dobrar(grafia)`. A exigência de acentos só se aplica quando a palavra é **digitada** numa interrogação.

### 3.2 Validade

Uma **entrada** do dicionário tem uma ou mais grafias (ex.: `Irão`, `Irã`).

- **Fecho válido:** a mesa corresponde a uma grafia de uma entrada do tema, e essa entrada ainda não foi usada na partida.
- **Resposta de interrogação válida para a mesa `M`:**
  1. `dobrar(resposta)` começa com `M` (pode ser igual a `M`);
  2. a resposta corresponde a uma grafia de uma entrada do tema, segundo a regra de acentos;
  3. essa entrada ainda não foi usada nesta partida.

### 3.3 Fluxo do turno

O jogador da vez pode:

- **Jogar letra:** escreve a letra (pré-visualização, que pode trocar) e confirma com `Enter` / "Jogar". A vez passa ao próximo jogador ativo.
- **Jogar letra e fechar palavra:** escreve a letra e confirma com `Ctrl+Enter` / "Fechar palavra". O servidor valida a mesa resultante.
- **Interrogar:** só se a mesa não estiver vazia. O interrogado é quem colocou a última letra.

A confirmação em dois passos (escolher → confirmar) evita erros de clique num jogo com cronómetro. Até ser confirmada, a letra não é enviada ao servidor.

### 3.4 Eventos

| Evento                                                      | Penalizado         | Palavra                               | Quem começa a próxima                       |
| ----------------------------------------------------------- | ------------------ | ------------------------------------- | ------------------------------------------- |
| Fecho válido                                                | —                  | Entrada passa a "usada"               | **Quem fechou**                             |
| Fecho inválido (não existe ou já foi usada)                 | Quem fechou        | Descartada                            | Próximo jogador ativo depois de quem fechou |
| Tempo da jogada esgotado                                    | **Jogador da vez** | Descartada                            | Próximo jogador ativo depois do penalizado  |
| Interrogação: resposta inválida, repetida ou tempo esgotado | Interrogado        | Descartada                            | **Quem interrogou**                         |
| Interrogação: resposta válida                               | Quem interrogou    | Descartada; a entrada passa a "usada" | **Quem interrogou**                         |

- **Penalização:** +1 letra de `B-U-R-R-I-N-H-O`. Com 8 letras o jogador é **eliminado**.
- Se quem devia começar a próxima palavra foi eliminado, começa o próximo jogador ativo na ordem de cadastro.
- Com 1 jogador ativo → **FIM**, e esse jogador vence.
- A primeira palavra da partida é iniciada pelo primeiro jogador cadastrado.
- Se a mesa forma uma palavra válida e ninguém a fecha, o jogo continua normalmente.

> **Assumido (confirmar):** depois de um fecho inválido ou de tempo esgotado, a palavra em curso é **descartada** e começa o jogador seguinte ao penalizado.

### 3.5 Máquina de estados da partida

```
CONFIG ──criar──▶ JOGADA ──letra──▶ JOGADA (próximo jogador)
                    ├─letra + fechar──▶ RESULTADO
                    ├─interrogar──▶ INTERROGACAO ──resposta/tempo──▶ RESULTADO
                    └─tempo esgotado──▶ RESULTADO
RESULTADO ──continuar──▶ JOGADA (nova palavra)  |  FIM (resta 1 ativo)
```

- Cada transição incrementa um `seq`. Ações e timeouts com `seq` antigo são ignorados, o que evita corridas entre um clique e o fim do tempo.
- Em `RESULTADO` não corre cronómetro. Mostra o que aconteceu (ex.: _"MC respondeu XPTO — não é um país. Ganha a letra R."_) e espera por "Continuar".

## 4. Arquitetura

### 4.1 Estrutura do monorepo

```
burrinho-online/
├─ apps/
│  ├─ web/                 Vite + React + TS + Tailwind (SPA)
│  └─ server/              Bun + Elysia + WebSocket + bun:sqlite + Drizzle
│     ├─ src/http/         /api/temas, /api/partidas, ficheiros estáticos da SPA
│     ├─ src/ws/           ligação, autenticação por token, difusão de estado
│     ├─ src/partidas/     gestor em memória, temporizadores, expiração
│     ├─ src/dicionario/   validação e sincronização dos seeds, carregamento SQLite → memória
│     ├─ src/db/           schema Drizzle e ligação (aplica migrações no arranque)
│     ├─ drizzle/          migrações SQL geradas (`bun run db:generate`)
│     └─ seeds/            paises.json, animais.json, frutas.json
├─ packages/
│  └─ shared/
│     ├─ src/motor/        motor de regras PURO (reducer) + testes
│     ├─ src/dicionario.ts índice em memória (procura por mesa e por resposta)
│     ├─ src/normalizar.ts
│     └─ src/protocolo.ts  tipos das mensagens cliente ↔ servidor
├─ Dockerfile
├─ docker-compose.example.yml
├─ .github/workflows/      ci.yml (testes) + docker.yml (build → GHCR)
└─ PLANO.md
```

### 4.2 Motor de regras (núcleo)

- Implementado em `packages/shared/src/motor/`.
- Função pura `aplicar(estado, acao, ctx) → { ok: true, estado } | { ok: false, erro }`. O desfecho de cada palavra fica em `estado.resultado` (fecho, tempo, interrogação, penalização), por isso não há lista de eventos à parte.
- `ctx` injeta `agora` e o índice do dicionário (`procurarPorMesa`, `procurarPorResposta`, que devolvem a entrada ou `null`). Isto torna o motor 100% testável com `bun test`, sem rede nem relógio real.
- Ações: `JOGAR_LETRA { letra, fechar }`, `INTERROGAR`, `RESPONDER { palavra }`, `TEMPO_ESGOTADO`, `CONTINUAR`.
- O servidor é o único que chama `aplicar`. O cliente só envia intenções e desenha o estado que recebe.

### 4.3 Servidor

- **HTTP:**
  - `GET /api/saude`;
  - `GET /api/temas` → `[{ slug, nome }]`;
  - `POST /api/partidas` → `201 { ok: true, partidaId, token }`, `400 { ok: false, erros }` (configuração inválida ou `TEMA_INEXISTENTE`) ou `422` (corpo com forma errada);
  - estáticos da SPA: ficheiro existente ou `index.html`. `/assets/*` com cache imutável; `/api/*` desconhecido → 404.
- **WebSocket** `/ws`: o cliente envia `entrar { partidaId, token }` e recebe o **snapshot completo**. Depois disso, cada mudança chega a todas as ligações da partida.
- **Estado ao vivo:** `GestorPartidas` (`src/partidas/gestor.ts`) guarda as partidas num `Map` em memória e aplica as ações através do motor.
- **Temporizadores:** a cada mudança, o gestor cancela o temporizador anterior e, se houver `prazo`, agenda o `TEMPO_ESGOTADO` com o `seq` atual. Se o temporizador disparar antes do prazo, é reagendado. O relógio e o agendador são injetáveis, por isso os testes controlam o tempo.
- **Retoma:** `partidaId` e `token` ficam no `localStorage`; ao recarregar, o cliente reentra e recebe o snapshot. O prazo continua a contar no servidor durante a recarga. Um reinício do servidor perde as partidas em curso (aceite no MVP).
- **Expiração:** a cada 10 min são removidas as partidas sem atividade de jogadores há mais de 6 h. Criar, entrar e jogar contam como atividade; os timeouts não.
- **Token:** no MVP há um token aleatório (24 bytes) por partida, comparado em tempo constante. O dispositivo controla todos os jogadores. No modo remoto haverá um token por jogador.
- **Variáveis de ambiente:**
  - `PORT` (3000);
  - `DATABASE_PATH` (`data/burrinho.db`);
  - `STATIC_DIR` (`apps/web/dist`; se não existir `index.html`, o servidor só expõe a API e o WebSocket).

### 4.4 Protocolo WebSocket

```ts
// cliente → servidor
{ t: 'entrar', partidaId, token }
{ t: 'letra', seq, letra, fechar: boolean }
{ t: 'interrogar', seq }
{ t: 'responder', seq, palavra }
{ t: 'continuar', seq }

// servidor → cliente
{ t: 'estado', agoraServidor, partidaId, partida }   // snapshot completo a cada mudança
{ t: 'erro', codigo }
```

Códigos de erro: os do motor (`SEQ_DESATUALIZADO`, `FASE_INVALIDA`, `PRAZO_ESGOTADO`, …) mais `MENSAGEM_INVALIDA`, `PARTIDA_INEXISTENTE`, `NAO_AUTORIZADO` e `NAO_ENTROU` (ação antes de `entrar`). Uma ação aceite não tem resposta direta: o novo estado chega pela difusão.

O snapshot inclui `prazo` e `agoraServidor`. Com eles o cliente calcula o desfasamento de relógio e mostra o cronómetro certo.

### 4.5 Base de dados (SQLite + Drizzle)

```
temas    (id, slug único, nome, versao_seed)
entradas (id texto estável, ex. "paises:irao"; tema_id → temas, on delete cascade)
grafias  (id, entrada_id → entradas, on delete cascade; grafia; ordem — 0 = principal)
```

- **Formato dos seeds** (`apps/server/seeds/*.json`):

  ```json
  { "slug": "paises", "nome": "Países", "entradas": [["Irão", "Irã"], ["Guiné-Bissau"]] }
  ```

  A primeira grafia de cada entrada é a pt-PT, mostrada na interface. As restantes são variantes (pt-BR, grafia antiga, nome alternativo) e contam como a mesma palavra.
- **Validação dos seeds** (no arranque e nos testes):
  - só letras, `Ç`, espaço simples e hífen simples;
  - sem espaços a mais nem grafias repetidas;
  - entradas diferentes não podem coincidir depois de tirar os acentos.

  Um seed inválido impede o arranque do servidor.
- **Sincronização no arranque:** os seeds são a fonte de verdade.
  - Tema novo → criado.
  - Seed alterado (o hash SHA-256 difere de `versao_seed`) → as entradas são substituídas.
  - Tema sem seed → removido.
  - Corrigir um dicionário é editar o JSON e reiniciar.
- **Carregamento:** a seguir à sincronização, os dicionários vão para memória (`criarIndice` do `shared`), o que dá validação instantânea. O índice por chave sem acentos e com cedilha é feito em memória, por isso a base não guarda chaves normalizadas.
- **Base:** `DATABASE_PATH` (por omissão `data/burrinho.db`, relativo à pasta do servidor).
- **Volume inicial:** 195 países, 205 animais, 72 frutas.
- `partidas_historico` fica para depois do MVP.

### 4.6 Frontend (desktop primeiro, pt-PT)

- **Início:** "Nova partida" / "Continuar partida" (se houver uma no `localStorage`).
- **Configuração:**
  - tema;
  - jogadores: 2–8, iniciais únicas de 2–3 letras, ordem arrastável;
  - acentos (ignorar/exigir);
  - cronómetro da jogada (10/15/30/60 s);
  - interrogação com cronómetro (sim/não + duração).
- **Jogo:**
  - mesa em destaque, com a letra em pré-visualização;
  - jogador da vez e cronómetro;
  - teclado físico + teclado virtual;
  - botões **Jogar** (`Enter`), **Fechar palavra** (`Ctrl+Enter`) e **Interrogar**;
  - placar com `B U R R I N H O` por jogador;
  - lista de palavras usadas.
- **Interrogação:** campo para a palavra completa, com cronómetro opcional.
- **Resultado:** o que aconteceu e botão "Continuar".
- **Fim:** vencedor e "Revanche" com a mesma configuração.

### 4.7 Docker e CI/CD

- **Dockerfile multi-stage:** `oven/bun` → instala → `vite build` → imagem final `oven/bun:slim` com o servidor e o `dist/` da SPA. Uma só porta (3000) serve HTTP, WS e estáticos.
- **Volume** `/data` para o `burrinho.db`.
- **`.github/workflows/ci.yml`:** `bun install` → typecheck → `bun test` em PRs e na `main`.
- **`.github/workflows/docker.yml`:** em push na `main` e em tags `v*`:
  - `docker/login-action` no `ghcr.io` com `GITHUB_TOKEN` (`permissions: packages: write`);
  - `docker/metadata-action` com tags `latest`, `sha-<curto>` e semver;
  - `docker/build-push-action` com cache `gha`;
  - imagem: `ghcr.io/<owner>/burrinho-online`.
- **`docker-compose.example.yml`** para a VPS, com uma nota: o reverse proxy tem de permitir upgrade de WebSocket.

## 5. Etapas de implementação

0. ✅ **Fundações:** Bun workspaces, TS config partilhada, Biome (lint + format), Tailwind.
1. ✅ **`shared`:** normalização, tipos, protocolo e motor de regras, com testes de todos os cenários da secção 3.
2. ✅ **Dicionários:** seeds (Países, Animais, Frutas; grafias pt-PT + pt-BR), schema Drizzle, sincronização e carregamento em memória, `GET /api/temas`.
3. ✅ **Servidor:** HTTP, WS, gestor de partidas, temporizadores, retoma, expiração e estáticos da SPA.
4. ✅ **Web:** ecrãs, cliente WS com reconexão automática, sincronização de relógio, teclado. Identidade arcade (vermelho primário, preto secundário, amarelo em detalhes), Font Awesome, fontes Bungee + Chakra Petch, animações CSS e sons sintetizados com Web Audio (sem ficheiros).
5. ✅ **Entrega:** Dockerfile multi-stage (só dependências de produção do servidor, utilizador `bun`, healthcheck em `/api/saude`, encerramento limpo em SIGTERM), `docker-compose.example.yml`, `ci.yml` (PRs e outras branches) e `docker.yml` (na `main` e em tags `v*`: corre o CI e publica `ghcr.io/jose-bernardo-neto/burrinho-online` para `linux/amd64`).
6. **Afinação:** jogo de ponta a ponta, revisão dos dicionários, acessibilidade básica.

**Fora do MVP:** salas remotas multi-dispositivo, login, histórico/ranking, aliases em inglês, novos temas.
