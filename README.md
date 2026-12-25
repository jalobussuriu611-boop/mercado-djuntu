# BussuDjuntu

**Rede social + Marketplace + Comunidade digital**, com identidade própria, preparada para a realidade da Guiné-Bissau e com potencial de expansão internacional.

Este repositório evolui o conceito do Mercado Djuntu para uma plataforma completa: publicações, feed inteligente, stories, vídeos, mensagens, marketplace integrado, inteligência artificial própria, notificações e administração.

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

## Funcionalidades implementadas (Fases 1–3)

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
npm start              # API em http://localhost:3000
npm test               # suite de testes da API
```

## Roadmap

- [ ] Frontend React (navegação responsiva, sidebar/bottom nav)
- [ ] FASE 4 — Seguidores, pesquisa e explore (frontend)
- [ ] FASE 5 — Stories e vídeos curtos
- [ ] FASE 6 — Mensagens em tempo real e notificações (SSE)
- [ ] FASE 7 — Marketplace integrado (produtos, avaliações, contacto a vendedores)
- [ ] FASE 8 — BussuDjuntu AI (assistant real via provider modular)
- [ ] FASE 9 — Administração, moderação e registos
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
