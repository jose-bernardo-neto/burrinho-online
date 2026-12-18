# Segurança — Burrinho Online

Revisão feita com a introdução de contas (Better Auth) e salas online com convites.
Este documento lista o que está protegido, o que foi corrigido na revisão e as
**lacunas que continuam abertas**, com a gravidade e a correção recomendada.

Gravidade: **Alta** (impede ir para produção pública) · **Média** (corrigir antes de
crescer) · **Baixa** (aceitável por agora, registar).

## O que já está protegido

| Área                          | Proteção                                                                                                                                | Onde                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Palavras-passe                | Hash scrypt (Better Auth); 8–128 caracteres; sessões revogadas ao redefinir                                                             | `apps/server/src/auth/auth.ts`          |
| Sessões                       | Cookie `HttpOnly`, `SameSite=Lax`, `Secure` quando `BETTER_AUTH_URL` é HTTPS; 30 dias                                                   | Better Auth                             |
| CSRF                          | Better Auth valida `Origin` em pedidos com cookies, também com `NODE_ENV=test`                                                          | `advanced.disableOriginCheck: false`    |
| WebSocket entre sites (CSWSH) | `Origin` tem de estar na lista de origens permitidas                                                                                    | `apps/server/src/ws/rotas.ts`           |
| Autoridade do jogo            | Estado só no servidor; o cliente envia intenções; `seq` contra repetições                                                               | `@burrinho/shared` (motor)              |
| Turnos online                 | Cada ligação só age por si: jogar/interrogar na sua vez, responder só o interrogado                                                     | `jogadorPodeAgir`                       |
| Salas                         | Criar exige conta (não anónima); máx. 3 salas abertas por conta; 2–8 jogadores; ações de anfitrião verificadas                          | `apps/server/src/salas/gestor-salas.ts` |
| Partidas locais               | Token aleatório por partida; não abre partidas de salas                                                                                 | `apps/server/src/partidas/gestor.ts`    |
| Força bruta no login          | Rate limit do Better Auth: login 10/min, registo 5/min, recuperação 3/5 min (ligado por omissão em produção)                            | `auth.ts`                               |
| Abuso das rotas de jogo       | Rate limit por IP: criar partida 20/min, consultar sala 60/min, mutações de sala 60/min                                                 | `apps/server/src/http/limitador.ts`     |
| Inundação por WebSocket       | 20 msg/s por ligação (acima: erro), > 100 msg/s fecha a ligação (1008); mensagens ≤ 2 KiB                                               | `ws/rotas.ts`                           |
| Entradas                      | Validação de esquema em todas as rotas (Elysia `t`), limites de tamanho; iniciais validadas por regex                                   | `http/*.ts`                             |
| XSS                           | React escapa todo o texto; não há `dangerouslySetInnerHTML`                                                                             | `apps/web`                              |
| Cabeçalhos                    | CSP `default-src 'self'` (sem scripts inline), HSTS em HTTPS, `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`; API com `no-store` | `app.ts`                                |
| Email                         | Verificação obrigatória antes da primeira sessão; links só por SMTP em produção (o servidor recusa arrancar sem `SMTP_URL`)             | `auth.ts`, `infra/composicao.ts`        |
| Estado partilhado             | Salas, partidas, presenças e limites em Redis (`REDIS_URL`) com escrita atómica por versão; várias réplicas possíveis                   | `adaptadores/redis/`                    |
| IP do cliente                 | O cabeçalho do proxy só conta se a ligação vier de um proxy de confiança (`TRUSTED_PROXIES`)                                            | `http/ip.ts`                            |
| Tokens OAuth                  | Cifrados em repouso (`encryptOAuthTokens`)                                                                                              | `auth.ts`                               |
| Contentor                     | Imagem slim, utilizador sem privilégios (`bun`), só `/data` gravável                                                                    | `Dockerfile`                            |
| Segredos                      | `BETTER_AUTH_SECRET` obrigatório (≥ 32) em produção; `.env` fora do Git                                                                 | `auth.ts`, `.gitignore`                 |

## Corrigido

Primeira revisão (contas e salas):

1. **Rate limit contornável com `X-Forwarded-For` forjado (Alta).** Sem proxy, o IP vem da
   ligação TCP; o cabeçalho do cliente é descartado. Teste:
   `salas.test.ts › mudar X-Forwarded-For não contorna o limite`.
2. **Criação de partidas sem limite (Média).** Rate limit por IP em `POST /api/partidas`, na
   consulta de códigos de sala e nas mutações de salas.
3. **Ligação de contas pelo Facebook (Média).** Só se liga automaticamente quando o fornecedor
   garante o email (o Google garante; o Facebook não).

Segunda revisão (portas e adaptadores, verificação de email):

4. **A1 — Links de email no log (Alta).** O envio passou a ser uma porta (`PortaEmail`) com
   dois adaptadores: SMTP (nodemailer) e uma caixa em memória para desenvolvimento e testes,
   exposta em `GET /api/dev/emails` **só fora de produção**. Em produção o servidor não arranca
   sem `SMTP_URL` + `EMAIL_FROM`. O log diz apenas que houve um envio, nunca o link.
5. **A2 — Tomada de conta pré-registada (Alta).** `requireEmailVerification: true`: registar
   não dá sessão; entrar antes de confirmar devolve 403 e reenvia o link. O Better Auth só liga
   um login social a uma conta local cujo email já foi confirmado. Testes:
   `salas.test.ts › registo envia o email de confirmação e só dá sessão depois de confirmar`, `e2e/contas.e2e.ts`.
6. **M1 — Estado só em memória (Média).** Salas, partidas, presenças, barramento de eventos e
   contadores de rate limit (incluindo os do Better Auth) estão atrás de portas
   (`portas/armazenamento.ts`) com adaptadores em memória e em Redis. Com `REDIS_URL` várias
   réplicas partilham o estado: escrita com versão (compare-and-set em Lua), avisos por
   pub/sub e o `seq` do motor garante que um tempo esgotado só é aplicado uma vez. Teste:
   `salas/varias-instancias.test.ts`.
7. **M2 — Proxy mal configurado (Média).** `TRUSTED_PROXIES` (por omissão loopback e redes
   privadas): o cabeçalho do proxy é ignorado se a ligação vier de outro sítio, e lê-se da
   direita para a esquerda saltando proxies de confiança. Testes em `http/ip.test.ts` e
   `salas.test.ts › proxy confiável: cada cliente real tem o seu limite`.
8. **M3 — Sem CSP nem HSTS (Média).** CSP em todas as respostas (o tema é aplicado por
   `/tema.js`, não por script inline); HSTS quando `BETTER_AUTH_URL` é HTTPS.
9. **M4 — Anónimos acumulam-se (Média).** Limpeza periódica de utilizadores anónimos com mais
   de 24 h e sem sessão válida (`auth/limpeza.ts`).
10. **M5 — Tokens OAuth em claro (Média).** `account.encryptOAuthTokens: true`.
11. **B3 — Enumeração de emails (era Baixa).** Com a verificação obrigatória, registar um email
    que já existe responde como um registo novo e não altera a conta existente.

## Lacunas abertas

Não há lacunas altas nem médias conhecidas. Ficam as baixas, a tratar mais tarde.

### Baixa

**B1. Códigos de sala são "capacidades".** Quem tem o código (6 caracteres, ~2³⁰ combinações)
entra na sala enquanto está em espera. Com o rate limit, adivinhar um código ativo é
impraticável, mas um link partilhado num grupo público permite entrar.
_Mitigação existente:_ o anfitrião vê quem entra e pode expulsar.

**B2. Expulsos podem voltar.** Expulsar remove o jogador da lista, mas ele pode entrar de novo
com o mesmo código e, se tiver o WebSocket aberto, continua a receber as atualizações da sala
(sem poder jogar). _Correção:_ lista de expulsos por sala e fechar as ligações do expulso.

**B4. Token das partidas locais dá controlo total.** Quem tiver o token (guardado no
`localStorage`) pode jogar por todos — é o modelo pass-and-play. Não dar o token a terceiros.

**B5. Segredo de desenvolvimento.** Fora de produção há um `BETTER_AUTH_SECRET` fixo no código.
Nunca expor uma instância com `NODE_ENV` diferente de `production` à internet.

**B6. Sem eliminação de conta nem exportação de dados (RGPD).** Guardamos nome, email e IP/user
agent das sessões. _Correção:_ rota "apagar a minha conta" e política de privacidade.

**B7. A verificação de `Origin` no WebSocket só protege browsers.** Um cliente fora do browser
pode enviar qualquer `Origin`, mas precisa de um cookie de sessão válido — é o comportamento
esperado.

## Lista para produção

- [ ] `NODE_ENV=production`, `BETTER_AUTH_SECRET` aleatório (`openssl rand -base64 48`), `BETTER_AUTH_URL` em HTTPS
- [ ] `SMTP_URL` e `EMAIL_FROM` de um fornecedor real (o servidor não arranca sem eles)
- [ ] Proxy HTTPS à frente; `TRUST_PROXY_HEADER` definido, `TRUSTED_PROXIES` com o IP do proxy se não for de uma rede privada, porta 3000 não exposta
- [ ] Mais de uma réplica: `REDIS_URL` (Redis sem cluster, não exposto à internet, com palavra-passe)
- [ ] Backups do volume `/data` cifrados
- [ ] Credenciais OAuth com URLs de retorno restritas a `https://<domínio>/api/auth/callback/<fornecedor>`
- [ ] `AUTH_RATE_LIMIT` ligado (é o padrão em produção)

## Como testar

```sh
bun test                 # unitários + integração (inclui rate limit, origem, turnos, inundação)
TEST_REDIS_URL=redis://localhost:6379 bun test   # + contrato do adaptador Redis e várias réplicas
bun run e2e              # ponta a ponta com Playwright (Chrome local; Chromium no CI)
bun run stress           # 100 utilizadores simultâneos em 25 salas
```
