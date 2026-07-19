import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const PORT = Number(process.env.PORT) || 3100;
const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500 MB

fs.mkdirSync(DATA_DIR, { recursive: true });
try {
  fs.accessSync(DATA_DIR, fs.constants.W_OK);
} catch {
  console.error(
    `WARNING: ${DATA_DIR} is not writable by uid ${process.getuid?.()} — uploads will fail with EACCES.\n` +
    'If this is a bind mount created by Docker, fix the owner on the host: sudo chown -R 1000:1000 <host data dir>'
  );
}

// Tags and memos live in a dotfile inside DATA_DIR so they persist in the
// same volume as the files themselves (dotfiles are excluded from listings).
const META_FILE = path.join(DATA_DIR, '.meta.json');
let meta = {};
try {
  meta = JSON.parse(fs.readFileSync(META_FILE, 'utf8'));
} catch {
  meta = {};
}
async function saveMeta() {
  const tmp = META_FILE + '.tmp';
  await fs.promises.writeFile(tmp, JSON.stringify(meta, null, 2));
  await fs.promises.rename(tmp, META_FILE);
}
function metaOf(name) {
  const m = meta[name];
  return { tags: m?.tags ?? [], memo: m?.memo ?? '' };
}

const app = express();
app.use(express.json());

// Multer decodes originalname as latin1; re-decode so Japanese names survive.
function decodeOriginalName(name) {
  return Buffer.from(name, 'latin1').toString('utf8');
}

// Strip any path components and control characters from a client-supplied name.
function sanitizeName(name) {
  const base = path.basename(name.replace(/[\\/]/g, '_'));
  const cleaned = base.replace(/[\x00-\x1f\x7f]/g, "").trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return null;
  return cleaned;
}

// Resolve a stored file, refusing anything that escapes DATA_DIR.
function resolveStored(name) {
  const safe = sanitizeName(name);
  if (!safe) return null;
  const p = path.resolve(DATA_DIR, safe);
  if (!p.startsWith(DATA_DIR + path.sep)) return null;
  return p;
}

const storage = multer.diskStorage({
  destination: DATA_DIR,
  filename(req, file, cb) {
    const safe = sanitizeName(decodeOriginalName(file.originalname));
    if (!safe) return cb(new Error('invalid filename'));
    // Avoid overwriting: append " (n)" like a file manager does.
    const { name: stem, ext } = path.parse(safe);
    let candidate = safe;
    for (let i = 1; fs.existsSync(path.join(DATA_DIR, candidate)); i++) {
      candidate = `${stem} (${i})${ext}`;
    }
    cb(null, candidate);
  },
});
const upload = multer({ storage, limits: { fileSize: MAX_FILE_SIZE } });

app.post('/api/upload', upload.array('files'), (req, res) => {
  const uploaded = (req.files ?? []).map((f) => f.filename);
  res.json({ uploaded });
});

app.get('/api/files', async (req, res) => {
  const entries = await fs.promises.readdir(DATA_DIR, { withFileTypes: true });
  const files = await Promise.all(
    entries
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map(async (e) => {
        const st = await fs.promises.stat(path.join(DATA_DIR, e.name));
        return { name: e.name, size: st.size, mtime: st.mtimeMs, ...metaOf(e.name) };
      })
  );
  files.sort((a, b) => b.mtime - a.mtime);
  res.json({ files });
});

app.get('/files/:name', (req, res) => {
  const p = resolveStored(req.params.name);
  if (!p || !fs.existsSync(p)) return res.status(404).json({ error: 'not found' });
  const download = 'download' in req.query;
  res.sendFile(p, {
    headers: {
      'Content-Disposition':
        `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(path.basename(p))}`,
    },
  });
});

app.put('/api/files/:name/meta', async (req, res) => {
  const p = resolveStored(req.params.name);
  if (!p || !fs.existsSync(p)) return res.status(404).json({ error: 'not found' });
  const name = path.basename(p);
  const body = req.body ?? {};
  const tags = Array.isArray(body.tags)
    ? [...new Set(body.tags
        .filter((t) => typeof t === 'string')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 50))]
    : metaOf(name).tags;
  const memo = typeof body.memo === 'string' ? body.memo.slice(0, 10000) : metaOf(name).memo;
  if (tags.length === 0 && memo === '') {
    delete meta[name];
  } else {
    meta[name] = { tags, memo };
  }
  await saveMeta();
  res.json({ name, tags, memo });
});

app.delete('/api/files/:name', async (req, res) => {
  const p = resolveStored(req.params.name);
  if (!p || !fs.existsSync(p)) return res.status(404).json({ error: 'not found' });
  await fs.promises.unlink(p);
  const name = path.basename(p);
  if (meta[name]) {
    delete meta[name];
    await saveMeta();
  }
  res.json({ deleted: name });
});

// Always answer API errors with JSON so the frontend can show the cause
// (the Express default handler returns HTML, which the client can't parse).
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.code });
  }
  console.error(err);
  res.status(500).json({ error: err.message || 'internal error' });
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`filebox listening on http://localhost:${PORT} (data: ${DATA_DIR})`);
});
