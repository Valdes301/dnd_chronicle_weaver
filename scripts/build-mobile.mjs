import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { generateWebAppIcons } from './generate-app-icons.mjs';

const apiDir = path.join(process.cwd(), 'src', 'app', 'api');
const tempApiDir = path.join(process.cwd(), 'src', 'app', '_api_temp');

async function main() {
  console.log('📱 [Mobile Build] Preparazione export statico mobile (isolamento API routes)...');
  await generateWebAppIcons(process.cwd(), false);
  
  let apiMoved = false;
  if (fs.existsSync(apiDir)) {
    if (fs.existsSync(tempApiDir)) {
      fs.rmSync(tempApiDir, { recursive: true, force: true });
    }
    fs.renameSync(apiDir, tempApiDir);
    apiMoved = true;
    console.log('📂 [Mobile Build] Cartella src/app/api temporaneamente nascosta.');
  }

  const env = {
    ...process.env,
    BUILD_TARGET: 'mobile',
    NEXT_PUBLIC_BUILD_TARGET: 'mobile',
  };

  console.log('🚀 [Mobile Build] Esecuzione next build...');
  const child = spawn('npx', ['next', 'build'], {
    stdio: 'inherit',
    env,
    shell: true,
  });

  child.on('close', (code) => {
    if (apiMoved && fs.existsSync(tempApiDir)) {
      if (fs.existsSync(apiDir)) {
        fs.rmSync(apiDir, { recursive: true, force: true });
      }
      fs.renameSync(tempApiDir, apiDir);
      console.log('📂 [Mobile Build] Cartella src/app/api ripristinata con successo.');
    }

    if (code === 0) {
      console.log('✨ [Mobile Build] Export statico completato con successo nella cartella out/ !');
      process.exit(0);
    } else {
      console.error(`❌ [Mobile Build] Errore durante il build (codice uscita: ${code}).`);
      process.exit(code || 1);
    }
  });
}

main().catch((err) => {
  if (fs.existsSync(tempApiDir) && !fs.existsSync(apiDir)) {
    fs.renameSync(tempApiDir, apiDir);
  }
  console.error('❌ [Mobile Build] Errore fatale:', err);
  process.exit(1);
});
