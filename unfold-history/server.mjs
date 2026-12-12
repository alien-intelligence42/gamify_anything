// The optional model route is local to this workshop. The Pages preview
// and static builds never expose it.
import { preview } from '@gamify/engine/build';
import { createAuthor } from './author.mjs';

const pages = process.argv.includes('--pages');
await preview({
  port: Number(process.env.PORT) || (pages ? 4174 : 4173),
  mounts: { '/': new URL(pages ? './_site/' : './dist/', import.meta.url) },
  routes: pages ? {} : { '/api/story': createAuthor(process.env) },
});
