import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { chat } from '../services/ai.js';
import { badRequest, requireFields, str, asyncRoute } from '../utils/http.js';

const router = Router();
router.use(requireAuth);

const SYSTEM_PROMPT = [
  'És o BussuDjuntu AI, assistente da rede social BussuDjuntu, uma rede social e marketplace da Guiné-Bissau.',
  'Ajudas os utilizadores a escrever publicações, descrever produtos, melhorar textos, sugerir hashtags, resumir conteúdos e responder a dúvidas sobre a plataforma.',
  'Responde sempre em português, de forma clara, amiga e objetiva.',
].join(' ');

function runPrompt(system, user) {
  return chat([
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]);
}

router.post('/chat', asyncRoute(async (req, res) => {
  requireFields(req.body, ['message']);
  const message = str(req.body.message, 4000);
  if (!message) throw badRequest('Mensagem vazia.');
  const reply = await runPrompt(SYSTEM_PROMPT, message);
  res.json({ reply });
}));

router.post('/product-description', asyncRoute(async (req, res) => {
  requireFields(req.body, ['title']);
  const title = str(req.body.title, 120);
  if (!title) throw badRequest('Título em falta.');
  const details = [
    `Produto: ${title}`,
    req.body.description ? `Descrição atual: ${str(req.body.description, 1000)}` : '',
    req.body.category ? `Categoria: ${str(req.body.category, 40)}` : '',
    req.body.price !== undefined ? `Preço: ${Number(req.body.price)} M$` : '',
  ].filter(Boolean).join('\n');
  const description = await runPrompt(
    'Escreves descrições de produtos atrativas para o marketplace BussuDjuntu. És direto, honesto e apelativo, em português. Devolve apenas a descrição do produto.',
    details,
  );
  res.json({ description });
}));

router.post('/hashtags', asyncRoute(async (req, res) => {
  requireFields(req.body, ['text']);
  const text = str(req.body.text, 2000);
  if (!text) throw badRequest('Texto em falta.');
  const hashtags = await runPrompt(
    'Sugeris hashtags relevantes para publicações da rede social BussuDjuntu. Devolve apenas as hashtags, separadas por espaço, no máximo 8.',
    text,
  );
  res.json({ hashtags });
}));

router.post('/improve', asyncRoute(async (req, res) => {
  requireFields(req.body, ['text']);
  const text = str(req.body.text, 4000);
  if (!text) throw badRequest('Texto em falta.');
  const improved = await runPrompt(
    'Melhora o texto fornecido mantendo o significado e o tom. Corrige ortografia e fluência em português. Devolve apenas o texto melhorado.',
    text,
  );
  res.json({ text: improved });
}));

export default router;
