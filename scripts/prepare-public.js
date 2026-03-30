import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { minify } from 'terser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FILES = [
  {
    src: path.join(__dirname, '..', 'src', 'framework', 'lucid-loader.js'),
    dest: path.join(__dirname, '..', 'public', 'lucid-loader.js')
  },
  {
    src: path.join(__dirname, '..', 'src', 'framework', 'lucid-core.js'),
    dest: path.join(__dirname, '..', 'public', 'lucid-core.js')
  }
];

async function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
}

async function minifyAndWrite(file) {
  const source = await fs.readFile(file.src, 'utf8');
  const result = await minify(source, {
    compress: { passes: 2 },
    mangle: false,
    format: { comments: false }
  });

  if (!result.code) {
    throw new Error(`Terser did not produce output for ${file.src}`);
  }

  await ensureDir(file.dest);
  await fs.writeFile(file.dest, result.code, 'utf8');
  const { size } = await fs.stat(file.dest);
  console.log(`Minified ${path.relative(process.cwd(), file.src)} -> ${path.relative(process.cwd(), file.dest)} (${size} bytes)`);
}

async function run() {
  for (const file of FILES) {
    await minifyAndWrite(file);
  }
}

run().catch((error) => {
  console.error('Failed to prepare public scripts:', error);
  process.exit(1);
});
