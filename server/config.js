import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export const config = {
  root,
  port: Number(process.env.PORT || 3000),
  databasePath: process.env.DATABASE_PATH || path.join(root, 'data', 'bussudjuntu.db'),
  uploadDir: process.env.UPLOAD_DIR || path.join(root, 'uploads'),
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS || 30),
  isProd: process.env.NODE_ENV === 'production',
  ai: {
    provider: process.env.AI_PROVIDER || 'mistral',
    mistralApiKey: process.env.MISTRAL_API_KEY || '',
    mistralBase: process.env.MISTRAL_API_BASE || 'https://api.mistral.ai/v1',
    mistralModel: process.env.MISTRAL_MODEL || 'mistral-small-latest',
  },
};
