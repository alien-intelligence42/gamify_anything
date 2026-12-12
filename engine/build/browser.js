export const browserOptions = {
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  legalComments: 'eof',
  loader: { '.woff2': 'dataurl', '.webp': 'dataurl', '.css': 'text', '.glsl': 'text', '.txt': 'text', '.md': 'text' },
  define: { __DEV__: 'false' },
  write: false,
};
