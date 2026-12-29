import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const STATE_FILE = path.join(DATA_DIR, 'planner.json');

for (const dir of [PUBLIC_DIR, DATA_DIR, UPLOADS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function readState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('Error reading state:', err);
  }
  return null;
}

function writeState(data) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function collectBody(req, limitBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isoDate(d = new Date()) {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

function runChiefOfStaff(state, mode = 'weekday') {
  if (!state) return state;
  const today = isoDate();
  const tasks = Array.isArray(state.tasks) ? state.tasks : [];
  const events = Array.isArray(state.events) ? state.events : [];
  const needsYou = Array.isArray(state.needsYou) ? state.needsYou : [];

  if (mode === 'weekday') {
    const dueToday = tasks.filter((t) => !t.done && t.dueDate <= today);
    const eventsToday = events.filter((e) => e.date === today);
    const load = dueToday.length + eventsToday.length;

    if (load >= 5) {
      const candidates = dueToday
        .filter((t) => t.priority !== 'Alta')
        .sort((a, b) => (a.priority === 'Baja' ? -1 : 1));

      for (const task of candidates.slice(0, 2)) {
        const alreadyQueued = needsYou.some(
          (n) => n.type === 'reschedule' && n.taskId === task.id && n.status === 'pending'
        );
        if (alreadyQueued) continue;

        let bestDay = addDays(today, 1);
        for (let offset = 1; offset <= 7; offset++) {
          const candDay = addDays(today, offset);
          const dayLoad =
            tasks.filter((t) => !t.done && t.dueDate === candDay).length +
            events.filter((e) => e.date === candDay).length;
          if (dayLoad <= 2) {
            bestDay = candDay;
            break;
          }
        }

        needsYou.push({
          id: 'ny_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          type: 'reschedule',
          taskId: task.id,
          taskTitle: task.title,
          suggestedDate: bestDay,
          reason: `Tienes ${dueToday.length} tareas y ${eventsToday.length} eventos hoy. "${task.title}" (${task.priority}) puede esperar al ${bestDay}.`,
          status: 'pending',
          createdAt: new Date().toISOString(),
        });
      }
    }
    state.needsYou = needsYou;
    state.lastWeekdayReview = today;
  } else if (mode === 'sunday') {
    const nextWeekDates = new Set();
    for (let i = 1; i <= 7; i++) nextWeekDates.add(addDays(today, i));
    const upcoming = tasks
      .filter((t) => !t.done && nextWeekDates.has(t.dueDate))
      .sort((a, b) => {
        const pOrder = { Alta: 0, Media: 1, Baja: 2 };
        return (pOrder[a.priority] ?? 1) - (pOrder[b.priority] ?? 1);
      })
      .slice(0, 3);

    if (upcoming.length) {
      state.weeklyTop3 = upcoming.map((t) => ({
        id: 'top_' + t.id,
        taskId: t.id,
        title: t.title,
        dueDate: t.dueDate,
        done: false,
      }));
    }
    state.lastSundayReview = today;
  }

  return state;
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const pathname = decodeURIComponent(parsedUrl.pathname);

  if (pathname === '/api/state' && req.method === 'GET') {
    return sendJson(res, 200, { state: readState() });
  }

  if (pathname === '/api/state' && req.method === 'POST') {
    try {
      const body = JSON.parse(await collectBody(req));
      if (!body || typeof body !== 'object') {
        return sendJson(res, 400, { error: 'Invalid state object' });
      }
      writeState(body);
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname === '/api/upload' && req.method === 'POST') {
    try {
      const { filename, dataUrl } = JSON.parse(await collectBody(req));
      const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl || '');
      if (!match) return sendJson(res, 400, { error: 'Invalid image data' });
      const ext = match[1].split('/')[1].replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '');
      const safeName = `${Date.now()}_${(filename || 'vision').replace(/[^a-zA-Z0-9_-]/g, '')}.${ext}`;
      const outPath = path.join(UPLOADS_DIR, safeName);
      fs.writeFileSync(outPath, Buffer.from(match[2], 'base64'));
      return sendJson(res, 200, { url: `/uploads/${safeName}` });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname === '/api/chief-of-staff' && req.method === 'POST') {
    try {
      const { mode } = JSON.parse(await collectBody(req) || '{}');
      const state = readState();
      if (!state) return sendJson(res, 404, { error: 'No planner state found yet' });
      const updated = runChiefOfStaff(state, mode || 'weekday');
      writeState(updated);
      return sendJson(res, 200, { ok: true, state: updated });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  if (pathname.startsWith('/uploads/')) {
    const filePath = path.join(UPLOADS_DIR, path.basename(pathname));
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      return fs.createReadStream(filePath).pipe(res);
    }
  }

  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const targetPath = path.join(PUBLIC_DIR, relPath);
  if (targetPath.startsWith(PUBLIC_DIR) && fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
    const ext = path.extname(targetPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    return fs.createReadStream(targetPath).pipe(res);
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

const PORT = process.env.PORT || 3027;
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mi Planner 2027 running at http://127.0.0.1:${PORT}`);
});
