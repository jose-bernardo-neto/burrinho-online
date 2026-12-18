<p align="center">
  <img src="apps/web/public/partilha.jpg" alt="Burrinho Online" width="640" />
</p>

<h1 align="center">Burrinho Online</h1>

<p align="center">
  O jogo de palavras onde mentir é permitido… até seres apanhado.
</p>

---

**Burrinho Online** é um jogo de palavras multijogador, por turnos, inspirado no clássico _Burrinho_.
Joga-se no mesmo dispositivo (passando o telemóvel de mão em mão) ou online, cada um no seu
telemóvel, numa sala partilhada por link ou código. Funciona no computador e no telemóvel, e
pode ser instalado como app (PWA).

## Como se joga

1. Escolhe-se um tema (Países, Animais, Frutas) e as regras da sala.
2. À vez, cada jogador acrescenta **uma letra no fim** da palavra que está na mesa. A ideia é
   formar uma palavra do tema sem ser o último a completá-la.
3. Na sua vez, o jogador pode:
   - **Jogar letra**: passa a vez ao seguinte;
   - **Jogar letra e fechar palavra**: diz que a mesa já forma uma palavra válida;
   - **Interrogar**: desconfia de quem pôs a última letra e obriga-o a dizer que palavra
     tinha em mente.
4. Quem erra (fecha mal, não responde, responde com algo inválido, deixa esgotar o tempo ou
   interroga quem estava a falar a verdade) ganha uma letra de **B‑U‑R‑R‑I‑N‑H‑O**.
5. Com as 8 letras, o jogador está eliminado. Ganha o último que sobrar.

As regras completas, incluindo acentos, grafias pt-PT/pt-BR e palavras repetidas, estão em
[PLANO.md](PLANO.md#3-regras-formalizadas).

## Funcionalidades

- **Dois modos de jogo**
  - _Neste dispositivo_ (pass-and-play), de 2 a 8 jogadores, sem conta.
  - _Online_: quem cria a sala precisa de conta; os convidados entram pelo link ou pelo
    código de 6 caracteres, sem conta.
- **Servidor autoritativo**: o servidor decide turnos, cronómetros e validações, e envia o
  estado por WebSocket. Recarregar a página retoma a partida.
- **Contas** com [Better Auth](https://www.better-auth.com/)
  - Email e palavra-passe, com verificação de email obrigatória e recuperação de palavra-passe.
  - Google e Facebook, opcionais: só aparecem se estiverem configurados.
- **Três temas visuais**, escolhidos por dispositivo: **Oceano** (padrão, branco e azul),
  **Arcada** (vermelho, preto e amarelo) e **Minimal** (preto e branco).
- **Telemóvel e PWA**: interface adaptada a ecrãs pequenos, teclado no ecrã, instalável, com
  página offline.
- **Pré-visualização de links**: os convites (`/s/CODIGO`) mostram título, descrição e imagem
  próprios quando são partilhados no WhatsApp, Telegram, etc.
- **Escala horizontal**: com Redis, várias instâncias do servidor partilham salas, partidas e
  limites de pedidos.

## Tecnologias

| Parte          | Tecnologia                                                                  |
| -------------- | --------------------------------------------------------------------------- |
| Runtime        | [Bun](https://bun.sh) (workspaces, `bun:sqlite`, `bun test`, cliente Redis) |
| Servidor       | [Elysia](https://elysiajs.com) com HTTP e WebSockets                        |
| Base de dados  | SQLite com [Drizzle ORM](https://orm.drizzle.team)                          |
| Autenticação   | Better Auth                                                                 |
| Estado ao vivo | Em memória ou Redis (portas e adaptadores)                                  |
| Email          | SMTP (Nodemailer) ou caixa em memória para desenvolvimento                  |
| Web            | React, Vite, Tailwind CSS v4, Font Awesome                                  |
| Qualidade      | TypeScript estrito, Biome, testes com `bun test` e Playwright               |
| Entrega        | Docker; imagem publicada no GHCR pelo GitHub Actions                        |

## Estrutura do repositório

```
apps/
  server/            servidor de jogo (Elysia)
    src/
      partidas/      gestor de partidas e cronómetros
      salas/         salas online (link + código)
      ws/            protocolo e rotas WebSocket
      auth/          Better Auth e limpeza de contas anónimas
      http/          rotas HTTP, ficheiros estáticos, link preview, limites
      portas/        interfaces (email, armazenamento ao vivo)
      adaptadores/   implementações: memória, Redis, SMTP
      infra/         composição das dependências a partir do ambiente
      dicionario/    temas e palavras (seeds e sincronização com o SQLite)
      db/            esquema Drizzle
    drizzle/         migrações
    stress/          teste de carga
  web/               interface React (ecrãs, componentes, PWA)
packages/
  shared/            motor de regras, normalização e protocolo, partilhados entre servidor e web
e2e/                 testes ponta a ponta com Playwright
```

O **motor de regras** (`packages/shared/src/motor`) é puro e determinístico: recebe o estado e
uma ação e devolve o novo estado. O servidor só o orquestra (cronómetros, ligações, persistência).

## Começar

Pré-requisito: [Bun](https://bun.sh) 1.4 ou superior.

```sh
bun install
bun run dev
```

- Interface: <http://localhost:5173> (Vite, com o servidor em proxy)
- Servidor: <http://localhost:3000>

Em desenvolvimento não é preciso configurar nada:

- A base de dados SQLite é criada em `apps/server/data/`.
- Os emails (verificação de conta, recuperação) ficam numa caixa em memória, que se consulta em
  <http://localhost:3000/api/dev/emails>. O ecrã de confirmação tem um atalho para ela.

### Scripts

| Comando             | O que faz                                                 |
| ------------------- | --------------------------------------------------------- |
| `bun run dev`       | Servidor e interface em modo de desenvolvimento           |
| `bun run build`     | Compila a interface para `apps/web/dist`                  |
| `bun run test`      | Testes unitários e de integração                          |
| `bun run e2e`       | Testes ponta a ponta (Playwright)                         |
| `bun run lint`      | Biome (formatação e regras)                               |
| `bun run format`    | Corrige a formatação                                      |
| `bun run typecheck` | Verificação de tipos em todos os pacotes                  |
| `bun run stress`    | Teste de carga com muitos jogadores e salas em simultâneo |

Para correr também os testes contra Redis, define `TEST_REDIS_URL` (ex.:
`redis://localhost:6379`).

## Configuração

O servidor lê tudo das variáveis de ambiente. Em desenvolvimento podem ficar em
`apps/server/.env`, que nunca vai para o Git.

| Variável                                        | Obrigatória em produção | Descrição                                                                |
| ----------------------------------------------- | :---------------------: | ------------------------------------------------------------------------ |
| `BETTER_AUTH_SECRET`                            |           sim           | Segredo das sessões (`openssl rand -base64 48`)                          |
| `BETTER_AUTH_URL`                               |           sim           | URL público do site (ex.: `https://burrinho.exemplo.ao`)                 |
| `SMTP_URL`                                      |           sim           | Servidor de email (ex.: `smtps://user:pass@smtp.exemplo.com:465`)        |
| `EMAIL_FROM`                                    |           sim           | Remetente dos emails                                                     |
| `REDIS_URL`                                     |                         | Estado ao vivo partilhado; sem ele fica em memória (uma única instância) |
| `REDIS_PREFIX`                                  |                         | Prefixo das chaves no Redis (padrão `burrinho`)                          |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`     |                         | Ativa "Continuar com Google"                                             |
| `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET` |                         | Ativa "Continuar com Facebook"                                           |
| `TRUST_PROXY_HEADER`                            |                         | Cabeçalho com o IP real, atrás de um proxy (ex.: `x-forwarded-for`)      |
| `TRUSTED_PROXIES`                               |                         | IPs/redes de onde se aceita esse cabeçalho (padrão: loopback e privadas) |
| `TRUSTED_ORIGINS`                               |                         | Outras origens autorizadas, separadas por vírgulas                       |
| `AUTH_RATE_LIMIT`                               |                         | `off` desliga o limite de tentativas de login (ligado em produção)       |
| `PORT`                                          |                         | Porta HTTP (padrão `3000`)                                               |
| `DATABASE_PATH`                                 |                         | Caminho do SQLite (padrão `data/burrinho.db`)                            |
| `STATIC_DIR`                                    |                         | Pasta da interface compilada (padrão `apps/web/dist`)                    |

URLs de retorno a registar no Google e no Facebook:
`https://<domínio>/api/auth/callback/google` e `https://<domínio>/api/auth/callback/facebook`.

## Produção (Docker)

A cada push para `main`, o GitHub Actions corre os testes, constrói a imagem e publica-a em
`ghcr.io/jose-bernardo-neto/burrinho-online`.

Numa VPS:

```sh
cp docker-compose.example.yml docker-compose.yml   # ajustar domínio e email
# criar um .env ao lado com BETTER_AUTH_SECRET, SMTP_URL, etc.
docker compose pull && docker compose up -d
```

O compose de exemplo inclui o Redis e explica como configurar o reverse proxy (Nginx ou Caddy).
O proxy trata do HTTPS e tem de permitir o upgrade de WebSocket em `/ws`.

## Segurança

As medidas aplicadas e os pontos ainda em aberto estão em [SEGURANCA.md](SEGURANCA.md). Entre
elas: CSP sem scripts inline, cookies seguros, tokens OAuth cifrados, limite de pedidos
partilhado entre instâncias e proteção contra enumeração de contas.

## Documentação

- [PLANO.md](PLANO.md): regras formalizadas, arquitetura, protocolo e etapas do projeto.
- [SEGURANCA.md](SEGURANCA.md): análise de segurança.

---

<p align="center">Desenvolvido por <strong>Um Programador Qualquer</strong></p>
