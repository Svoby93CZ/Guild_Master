import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

/** Soubory složky public/ (relativní cesty), které se kopírují do buildu. */
function listPublicFiles(dir: string, prefix = ''): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap(name => {
    const full = path.join(dir, name);
    const relative = prefix + name;
    return statSync(full).isDirectory() ? listPublicFiles(full, `${relative}/`) : [relative];
  });
}

/**
 * Doplní šablonu src/service-worker.js o seznam souborů buildu a verzi
 * a vloží ji do výstupu jako sw.js. Verze je otisk obsahu, takže se nový
 * service worker (a s ním nabídka „Aktualizovat“) objeví jen po změně hry.
 */
function serviceWorker(): Plugin {
  let publicDir = '';
  return {
    name: 'guild-master-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const files: string[] = [];

      for (const [fileName, output] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        if (fileName.endsWith('.map')) continue;
        files.push(fileName === 'index.html' ? './' : fileName);
        hash.update(fileName);
        hash.update(output.type === 'chunk' ? output.code : output.source);
      }
      for (const fileName of listPublicFiles(publicDir).sort()) {
        files.push(fileName);
        hash.update(fileName);
        hash.update(readFileSync(path.join(publicDir, fileName)));
      }

      const template = readFileSync(path.resolve(__dirname, 'src/service-worker.js'), 'utf8');
      const source = template
        .replace('__CACHE_VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE_FILES__', JSON.stringify(files, null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig(() => {
  return {
    // Na GitHub Pages hra běží v podadresáři podle názvu repozitáře, jinde
    // v kořeni. Cestu nastavuje proměnná BASE_PATH (viz .github/workflows/
    // deploy.yml); bez ní se staví pro kořen, takže `npm run dev` i hosting
    // typu Netlify fungují beze změny.
    base: process.env.BASE_PATH || '/',
    plugins: [react(), tailwindcss(), serviceWorker()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
