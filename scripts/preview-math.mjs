import { preview } from '../engine/build/index.js';

await preview({
  port: Number(process.env.PORT) || 4175,
  mounts: {
    '/': new URL('../examples/math/', import.meta.url),
    '/engine/': new URL('../engine/', import.meta.url),
  },
});
