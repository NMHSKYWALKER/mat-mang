// npm run art           → rebuild the sprite atlas from art/*.art
// npm run art:preview   → also write enlarged contact sheets to art-preview/
import { buildArt } from './art/build.ts';

const preview = process.argv.includes('--preview');
try {
  await buildArt({ preview, log: (m) => console.log(m) });
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
