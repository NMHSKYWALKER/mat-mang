import { execSync } from 'node:child_process';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { ART_DIR, buildArt } from './scripts/art/build.ts';

/** Rebuilds the sprite atlas (art/*.art) and the font (art/*.font) at startup and whenever one is saved. */
function artPipeline(): Plugin {
  let building: Promise<unknown> = Promise.resolve();
  return {
    name: 'mat-mang:art',
    async buildStart() {
      await buildArt({ log: (m) => console.log(m) });
    },
    configureServer(server) {
      const artDir = path.resolve(ART_DIR);
      const onChange = (file: string) => {
        if (!file.startsWith(artDir + path.sep) || !/\.(art|font)$/.test(file)) return;
        building = building.then(async () => {
          try {
            const res = await buildArt({ log: (m) => server.config.logger.info(m, { timestamp: true }) });
            if (res.changed.length) server.ws.send({ type: 'full-reload' });
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            server.config.logger.error(`art: ${message}`, { timestamp: true });
            server.ws.send({ type: 'error', err: { message: `Art build failed: ${message}`, stack: '', plugin: 'mat-mang:art' } });
          }
        });
      };
      server.watcher.add(artDir);
      server.watcher.on('change', onChange);
      server.watcher.on('add', onChange);
      server.watcher.on('unlink', onChange);
    },
  };
}

/** Prints log lines sent by devices running the dev build (src/debug/remote-log.ts). */
function remoteLog(): Plugin {
  return {
    name: 'mat-mang:remote-log',
    apply: 'serve',
    configureServer(server) {
      server.ws.on('mm:log', (data: { level?: string; message?: string }) => {
        const line = `[device] ${data.message ?? ''}`;
        if (data.level === 'error') server.config.logger.error(line, { timestamp: true });
        else if (data.level === 'warn') server.config.logger.warn(line, { timestamp: true });
        else server.config.logger.info(line, { timestamp: true });
      });
    },
  };
}

/** The commit this build is from ("3596287", "+" if there are uncommitted changes), for the offline page's version line. */
function buildId(): string {
  const git = (args: string) => execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  try {
    return git('rev-parse --short HEAD') + (git('status --porcelain --untracked-files=no') ? '+' : '');
  } catch {
    return '';
  }
}

export default defineConfig({
  define: { __BUILD__: JSON.stringify(buildId()) },
  // Relative asset paths: the build runs from any folder or host (GitHub Pages subpath included).
  base: './',
  plugins: [artPipeline(), remoteLog()],
  server: { port: 5173 },
  optimizeDeps: { include: ['phaser', 'lil-gui', 'zzfx'] },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000, // Phaser alone is ~1.2 MB minified
  },
});
