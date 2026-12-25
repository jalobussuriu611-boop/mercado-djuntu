import { config } from '../config.js';
import { HttpError } from '../utils/http.js';

const providers = {
  async mistral({ messages, temperature = 0.7 }) {
    const apiKey = config.ai.mistralApiKey;
    if (!apiKey) {
      throw new HttpError(503, 'ai_not_configured', 'BussuDjuntu AI ainda não está configurada: define MISTRAL_API_KEY no .env.');
    }
    let res;
    try {
      res = await fetch(`${config.ai.mistralBase}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: config.ai.mistralModel, messages, temperature }),
      });
    } catch {
      throw new HttpError(502, 'ai_provider_error', 'Não foi possível contactar o provider de IA.');
    }
    if (!res.ok) {
      throw new HttpError(502, 'ai_provider_error', `O provider de IA respondeu com erro (${res.status}).`);
    }
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new HttpError(502, 'ai_provider_error', 'Resposta inválida do provider de IA.');
    return content;
  },
};

export async function chat(messages, options = {}) {
  const provider = providers[config.ai.provider];
  if (!provider) {
    throw new HttpError(503, 'ai_not_configured', `Provider de IA '${config.ai.provider}' não suportado.`);
  }
  return provider({ messages, ...options });
}
