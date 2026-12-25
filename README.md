# BussuDjuntu

**Rede social + Marketplace + Comunidade digital**, com identidade própria, preparada para a realidade da Guiné-Bissau e com potencial de expansão internacional.

Este repositório evolui o conceito do Mercado Djuntu para uma plataforma completa: publicações, feed inteligente, stories, vídeos, mensagens, marketplace integrado, inteligência artificial própria, notificações e administração.

## Capturas de ecrã

| Login | Feed |
| --- | --- |
| ![Login](docs/screenshots/01-login.png) | ![Feed](docs/screenshots/02-feed.png) |

![Marketplace](docs/screenshots/03-marketplace.png)

| Chat em tempo real | BussuDjuntu AI |
| --- | --- |
| ![Chat](docs/screenshots/05-chat.png) | ![AI](docs/screenshots/06-ai.png) |

![Mobile](docs/screenshots/07-mobile.png)

## Stack

| Camada | Tecnologia |
| --- | --- |
| Backend | Node.js + Express (API REST modular) |
| Base de dados | SQLite relacional (`node:sqlite`, sem dependências nativas) |
| Autenticação | Passwords com scrypt + sessões opacas revocáveis |
| Uploads | Validação de tipo/tamanho (imagem, vídeo, áudio; máx. 100MB) |
| Frontend | React + Vite (`web/`, em implementação) |
| IA | Provider modular (Mistral primeiro), sem simulações |
| Tempo real | Server-Sent Events (plano) |

Sem dependência obrigatória do Supabase — a arquitetura permite migração futura.

## Funcionalidades implementadas

- **Autenticação**: registo, login (email ou utilizador), logout com invalidação de sessão, gestão de perfil (bio, avatar, capa, conta privada, visibilidade online)
- **Utilizadores**: perfis públicos com estatísticas, seguidores/seguidos, sugestões, pesquisa, bloqueio e silenciamento
- **Publicações**: texto, link, imagem/vídeo/áudio com múltiplas imagens, edição, eliminação, partage (repost), menções `@utilizador`
- **Feed**: feed personalizado (próprio + seguidos) e explore global, paginação por cursor, ocultar bloqueados/silenciados, contas privadas só para seguidores
- **Interações**: 6 reações, comentários com respostas, guardar publicações, denunciar conteúdo
- **Notificações**: follows, likes, comentários, respostas, menções e partilhas, com central de lidas/não lidas

## Como correr

```bash
npm install
cp .env.example .env   # ajustar valores
npm start              # API + frontend em http://localhost:3000 (precisa de `npm run build:web`)
npm test               # suite de testes da API
npm run build:web      # compila o frontend React (web/dist)
```

Desenvolvimento do frontend com hot-reload (dous terminais):

```bash
npm start              # API na porta 3000
npm --prefix web run dev   # Vite na porta 5173, com proxy para a API
```

## Roadmap

- [x] Frontend React v1 — auth, feed, explore, perfil, notificações (sidebar desktop + bottom nav mobile)
- [x] FASE 4 — Pesquisa de pessoas e sugestões com follow (frontend + backend)
- [x] FASE 5 — Stories backend (24h, views únicas, lista de visualizadores)
- [x] FASE 6 — Messages backend + SSE em tempo real (individuais, grupos, medias, não lidas)
- [x] FASE 7 — Marketplace backend (produtos, fotos, pesquisa/filtros, avaliações, contacto a vendedor)
- [x] FASE 8 — BussuDjuntu AI backend (provider modular Mistral: chat, descrições, hashtags, improve)
- [x] FASE 9 — Administration backend (denúncias, moderação, roles, verificação, logs de auditoria)
- [x] Frontend das fases 5–9 (stories, mensagens SSE, marketplace, AI, admin)
- [ ] FASE 10 — Testes E2E, otimizações e launch

## Estrutura

```
server/
  db/schema.sql      # schema relacional completo (todas as fases)
  routes/            # auth, users, posts, notifications
  services/          # sessions, posts (feed/visibilidade), notifications
  middleware/        # auth, upload
  utils/             # passwords (scrypt), serializers, erros HTTP
tests/api.test.js    # testes de integração da API
```
