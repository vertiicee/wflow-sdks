import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const sourceProto = resolve(rootDir, '../contract/wflow_service.proto');
const targetDir = resolve(rootDir, 'proto');
const targetProto = resolve(targetDir, 'wflow_service.proto');

mkdirSync(targetDir, { recursive: true });

if (existsSync(sourceProto)) {
  copyFileSync(sourceProto, targetProto);
  console.log(`Copiado ${sourceProto} -> ${targetProto}`);
} else if (!existsSync(targetProto)) {
  console.error(`Arquivo proto não encontrado em ${sourceProto} nem em ${targetProto}.`);
  process.exit(1);
}
