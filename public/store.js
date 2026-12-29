const STORAGE_KEY = 'mi_planner_2027_v2';

export function isoDate(d = new Date()) {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

const DEFAULT_VISION_SVGS = [
  {
    id: 'vis_1',
    title: 'Calma & Enfoque',
    caption: '2027: Serenidad y propósito',
    fit: 'contain',
    span: 'tall',
    url: 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5c1630"/><stop offset="100%" stop-color="#9e3b5c"/></linearGradient></defs><rect width="400" height="520" fill="url(#g1)"/><circle cx="200" cy="210" r="95" fill="rgba(255,220,232,0.18)"/><text x="200" y="215" text-anchor="middle" fill="#fff5f8" font-family="Georgia,serif" font-size="30" font-style="italic">Estoy creando</text><text x="200" y="255" text-anchor="middle" fill="#ffd4e0" font-family="Georgia,serif" font-size="30" font-style="italic">la vida que amo</text></svg>`),
  },
  {
    id: 'vis_2',
    title: 'Bienestar diario',
    caption: 'Rituales de mañana',
    fit: 'cover',
    span: 'normal',
    url: 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 320"><defs><linearGradient id="g2" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#3c0c1d"/><stop offset="100%" stop-color="#c46b84"/></linearGradient></defs><rect width="400" height="320" fill="url(#g2)"/><text x="200" y="168" text-anchor="middle" fill="#fff6f8" font-family="Georgia,serif" font-size="28">Salud · Paz · Claridad</text></svg>`),
  },
  {
    id: 'vis_3',
    title: 'Metas 2027',
    caption: 'Paso a paso',
    fit: 'contain',
    span: 'wide',
    url: 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><defs><linearGradient id="g3" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#7a213f"/><stop offset="100%" stop-color="#481024"/></linearGradient></defs><rect width="600" height="300" fill="url(#g3)"/><text x="300" y="158" text-anchor="middle" fill="#ffeaf0" font-family="Georgia,serif" font-size="34" font-style="italic">Disciplina suave, resultados reales</text></svg>`),
  },
];

export function createDefaultState() {
  const today = isoDate();
  const tomorrow = addDays(today, 1);
  const currentMonth = new Date().getMonth();

  return {
    userName: 'Xiomi',
    settings: {
      googleClientId: '',
      geminiApiKey: '',
      hiddenPages: [],
      weekdayReviewTime: '07:00',
      sundayReviewTime: '17:00',
    },
    calendars: [
      { id: 'cal_personal', name: 'Personal', color: '#f7b8c8', visible: true, googleId: '' },
      { id: 'cal_trabajo', name: 'Trabajo', color: '#c8b6ff', visible: true, googleId: '' },
      { id: 'cal_salud', name: 'Bienestar', color: '#b5ead7', visible: true, googleId: '' },
      { id: 'cal_estudio', name: 'Proyectos', color: '#ffd6a5', visible: true, googleId: '' },
    ],
    events: [
      {
        id: 'ev_1',
        calendarId: 'cal_personal',
        title: 'Café y revisión del día',
        date: today,
        startTime: '08:30',
        endTime: '09:00',
        notes: 'Revisar prioridades en Inicio',
        googleEventId: '',
      },
      {
        id: 'ev_2',
        calendarId: 'cal_trabajo',
        title: 'Bloque de enfoque profundo',
        date: today,
        startTime: '10:00',
        endTime: '12:00',
        notes: 'Sin notificaciones',
        googleEventId: '',
      },
      {
        id: 'ev_3',
        calendarId: 'cal_salud',
        title: 'Caminata o pilates',
        date: tomorrow,
        startTime: '18:00',
        endTime: '19:00',
        notes: '',
        googleEventId: '',
      },
    ],
    tasks: [
      {
        id: 'tsk_1',
        title: 'Definir mis 3 prioridades de la semana',
        dueDate: today,
        priority: 'Alta',
        recurrence: 'weekly_mon',
        done: false,
      },
      {
        id: 'tsk_2',
        title: 'Subir mis fotos al Vision Board 2027',
        dueDate: today,
        priority: 'Media',
        recurrence: 'none',
        done: false,
      },
      {
        id: 'tsk_3',
        title: 'Revisar presupuesto mensual',
        dueDate: addDays(today, 2),
        priority: 'Baja',
        recurrence: 'monthly_1',
        done: false,
      },
    ],
    weeklyTop3: [
      { id: 'top_1', title: 'Organizar mi calendario semanal', dueDate: today, done: false },
      { id: 'top_2', title: 'Completar mis objetivos clave del mes', dueDate: addDays(today, 3), done: false },
      { id: 'top_3', title: 'Reservar 30 min diarios para mí', dueDate: today, done: false },
    ],
    needsYou: [],
    visionBoard: DEFAULT_VISION_SVGS,
    goalCategories: [
      { id: 'gcat_carrera', name: 'Carrera y Proyectos', icon: '✦', color: '#f7b8c8' },
      { id: 'gcat_salud', name: 'Salud y Bienestar', icon: '✿', color: '#b5ead7' },
      { id: 'gcat_finanzas', name: 'Finanzas', icon: '◈', color: '#ffd6a5' },
      { id: 'gcat_personal', name: 'Personal y Hogar', icon: '⌂', color: '#c8b6ff' },
    ],
    annualGoals: [
      {
        id: 'ag_1',
        title: 'Construir hábitos consistentes todo 2027',
        categoryId: 'gcat_salud',
        why: 'Sentirme con energía, calma y claridad mental cada día.',
        target: 'Rutina de mañana + 3 entrenamientos/semana',
        progress: 35,
      },
      {
        id: 'ag_2',
        title: 'Crecer profesionalmente con calma y foco',
        categoryId: 'gcat_carrera',
        why: 'Avanzar en mis proyectos clave sin agotarme.',
        target: 'Completar 2 certificaciones y portafolio',
        progress: 25,
      },
      {
        id: 'ag_3',
        title: 'Fondo de tranquilidad financiera',
        categoryId: 'gcat_finanzas',
        why: 'Ahorrar cada semana para metas y emergencias.',
        target: 'Meta anual de ahorro constante',
        progress: 40,
      },
      {
        id: 'ag_4',
        title: 'Crear un hogar bonito y en orden',
        categoryId: 'gcat_personal',
        why: 'Tener un espacio que me inspire paz y enfoque.',
        target: 'Renovar y organizar cada rincón',
        progress: 20,
      },
    ],
    monthlyGoals: [
      {
        id: 'mg_1',
        month: currentMonth,
        year: 2027,
        categoryId: 'gcat_carrera',
        title: 'Dejar listo mi sistema de planner y rutinas',
        status: 'open',
        annualGoalId: 'ag_1',
      },
      {
        id: 'mg_2',
        month: currentMonth,
        year: 2027,
        categoryId: 'gcat_salud',
        title: 'Moverme al menos 3 veces por semana',
        status: 'open',
        annualGoalId: 'ag_1',
      },
    ],
    notes: [
      {
        id: 'note_1',
        title: 'Ideas para 2027',
        body: 'Espacios que me den paz, menos ruido y más intención cada mañana.',
        isChecklist: false,
        items: [],
        color: '#f4e0e0',
        pinned: true,
        project: 'Personal',
        tags: ['2027', 'visión'],
        deletedAt: null,
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'note_2',
        title: 'Checklist de inicio de mes',
        body: '',
        isChecklist: true,
        items: [
          { id: 'ni_1', text: 'Revisar calendario del mes', done: true },
          { id: 'ni_2', text: 'Elegir objetivos por categoría', done: false },
        ],
        color: '#eae2f4',
        pinned: false,
        project: 'Rutinas',
        tags: ['mensual'],
        deletedAt: null,
        updatedAt: new Date().toISOString(),
      },
    ],
    lastWeekdayReview: '',
    lastSundayReview: '',
    health: {
      mealTimes: { breakfast: '08:00', lunch: '13:00', dinner: '19:30' },
      mealsLog: {}, // { 'YYYY-MM-DD': { breakfast: bool, lunch: bool, dinner: bool } }
      waterTargetWeekly: 56, // 8 glasses x 7 days
      waterGlassesWeek: 12,
      waterLog: {}, // { 'YYYY-MM-DD': count }
      workoutTargetWeekly: 3,
      workoutsWeek: [
        { id: 'wk_1', label: 'Sesión 1', day: 'Lun', type: 'Fuerza / Pilates', done: true },
        { id: 'wk_2', label: 'Sesión 2', day: 'Mié', type: 'Cardio / Caminata', done: false },
        { id: 'wk_3', label: 'Sesión 3', day: 'Vie', type: 'Movilidad / Yoga', done: false },
      ],
    },
    finance: {
      currency: 'S/',
      weeklySavingsGoal: 150,
      weeklySavingsAmount: 60,
      coinStep: 10,
      transactions: [
        { id: 'tx_1', type: 'income', title: 'Sueldo / Trabajo', amount: 1800, category: 'Trabajo', date: today },
        { id: 'tx_2', type: 'expense', title: 'Supermercado semanal', amount: 145, category: 'Alimentación', date: today },
        { id: 'tx_3', type: 'expense', title: 'Transporte y café', amount: 42, category: 'Movilidad', date: today },
      ],
    },
  };
}

export class PlannerStore {
  constructor() {
    this.state = createDefaultState();
    this.undoStack = [];
    this.listeners = new Set();
    this.googleToken = null;
    this.saveTimer = null;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) fn(this.state);
  }

  async load() {
    let loaded = null;
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.state) loaded = data.state;
      }
    } catch {
      // Fallback to localStorage when opened standalone
    }

    if (!loaded) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch {
        // Ignore parse error
      }
    }

    if (loaded) {
      this.state = { ...createDefaultState(), ...loaded };
    } else {
      this.persistNow();
    }

    this.checkEndOfMonthReminders();
    this.notify();
  }

  snapshotForUndo(label) {
    this.undoStack.push({
      label,
      snapshot: JSON.stringify(this.state),
    });
    if (this.undoStack.length > 25) this.undoStack.shift();
  }

  undo() {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.state = JSON.parse(entry.snapshot);
    this.save();
    this.notify();
    return entry.label;
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota error
    }
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.persistNow(), 180);
  }

  async persistNow() {
    try {
      await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.state),
      });
    } catch {
      // Standalone mode
    }
  }

  checkEndOfMonthReminders() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysLeft = daysInMonth - now.getDate();

    if (daysLeft <= 2) {
      const openGoals = this.state.monthlyGoals.filter(
        (g) => g.month === month && g.status === 'open'
      );
      if (openGoals.length > 0) {
        const exists = this.state.needsYou.some(
          (n) => n.type === 'eom_goals' && n.month === month && n.status === 'pending'
        );
        if (!exists) {
          this.state.needsYou.push({
            id: uid('ny'),
            type: 'eom_goals',
            month,
            reason: `Quedan ${daysLeft + 1} días del mes y tienes ${openGoals.length} objetivo(s) aún abiertos. Revísalos para marcarlos como Hecho, Trasladado o Fallido.`,
            status: 'pending',
            createdAt: new Date().toISOString(),
          });
          this.save();
        }
      }
    }
  }

  nextRecurringDate(dueDate, recurrence) {
    const base = new Date((dueDate || isoDate()) + 'T12:00:00');
    if (recurrence === 'daily') {
      base.setDate(base.getDate() + 1);
      return isoDate(base);
    }
    if (recurrence === 'weekly_mon') {
      base.setDate(base.getDate() + 7);
      return isoDate(base);
    }
    if (recurrence === 'monthly_1') {
      const next = new Date(base.getFullYear(), base.getMonth() + 1, 1, 12, 0, 0);
      return isoDate(next);
    }
    return null;
  }

  toggleTask(taskId) {
    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    this.snapshotForUndo(`Tarea "${task.title}"`);
    task.done = !task.done;
    if (task.done && task.recurrence && task.recurrence !== 'none' && !task._spawnedNext) {
      const nextDate = this.nextRecurringDate(task.dueDate, task.recurrence);
      if (nextDate) {
        task._spawnedNext = true;
        this.state.tasks.push({
          id: uid('tsk'),
          title: task.title,
          dueDate: nextDate,
          priority: task.priority,
          recurrence: task.recurrence,
          done: false,
        });
      }
    }
    this.save();
    this.notify();
  }

  // Google Calendar API v3 integration
  async connectGoogleCalendar() {
    const clientId = this.state.settings.googleClientId?.trim();
    if (!clientId) {
      throw new Error('Configura tu Google OAuth Client ID en Ajustes primero.');
    }
    if (!window.google?.accounts?.oauth2) {
      throw new Error('Google Identity Services aún está cargando. Intenta de nuevo en un segundo.');
    }

    return new Promise((resolve, reject) => {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/calendar',
        callback: async (resp) => {
          if (resp.error) {
            reject(new Error(resp.error));
            return;
          }
          this.googleToken = resp.access_token;
          await this.syncFromGoogleCalendar();
          resolve(true);
        },
      });
      tokenClient.requestAccessToken({ prompt: 'consent' });
    });
  }

  async syncFromGoogleCalendar() {
    if (!this.googleToken) return;
    const headers = { Authorization: `Bearer ${this.googleToken}` };
    const calRes = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', { headers });
    if (!calRes.ok) throw new Error('No se pudo leer tu lista de calendarios de Google.');
    const calData = await calRes.json();

    const softPalette = ['#f7b8c8', '#c8b6ff', '#b5ead7', '#ffd6a5', '#a0c4ff', '#fdffb6'];
    const gCals = (calData.items || []).slice(0, 8);
    gCals.forEach((gc, idx) => {
      const existing = this.state.calendars.find((c) => c.googleId === gc.id);
      if (!existing) {
        this.state.calendars.push({
          id: 'gcal_' + gc.id.slice(0, 10),
          name: gc.summary || 'Google Calendar',
          color: softPalette[idx % softPalette.length],
          visible: true,
          googleId: gc.id,
        });
      }
    });

    const timeMin = new Date(Date.now() - 14 * 86400000).toISOString();
    const timeMax = new Date(Date.now() + 45 * 86400000).toISOString();

    for (const cal of this.state.calendars.filter((c) => c.googleId)) {
      const evUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.googleId)}/events?singleEvents=true&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`;
      const evRes = await fetch(evUrl, { headers });
      if (!evRes.ok) continue;
      const evData = await evRes.json();
      for (const ge of evData.items || []) {
        const startDt = ge.start?.dateTime || (ge.start?.date ? `${ge.start.date}T09:00:00` : null);
        const endDt = ge.end?.dateTime || (ge.end?.date ? `${ge.end.date}T10:00:00` : null);
        if (!startDt) continue;
        const date = startDt.slice(0, 10);
        const startTime = startDt.slice(11, 16) || '09:00';
        const endTime = endDt ? endDt.slice(11, 16) : '10:00';

        const existingEv = this.state.events.find((e) => e.googleEventId === ge.id);
        if (existingEv) {
          existingEv.title = ge.summary || '(Sin título)';
          existingEv.date = date;
          existingEv.startTime = startTime;
          existingEv.endTime = endTime;
          existingEv.notes = ge.description || '';
        } else {
          this.state.events.push({
            id: uid('ev'),
            calendarId: cal.id,
            title: ge.summary || '(Sin título)',
            date,
            startTime,
            endTime,
            notes: ge.description || '',
            googleEventId: ge.id,
          });
        }
      }
    }

    this.save();
    this.notify();
  }

  async pushEventToGoogle(ev, method = 'POST') {
    if (!this.googleToken) return;
    const cal = this.state.calendars.find((c) => c.id === ev.calendarId);
    const gCalId = cal?.googleId || 'primary';
    const headers = {
      Authorization: `Bearer ${this.googleToken}`,
      'Content-Type': 'application/json',
    };
    const body = JSON.stringify({
      summary: ev.title,
      description: ev.notes || '',
      start: { dateTime: `${ev.date}T${ev.startTime}:00` },
      end: { dateTime: `${ev.date}T${ev.endTime}:00` },
    });

    if (method === 'DELETE' && ev.googleEventId) {
      await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(gCalId)}/events/${encodeURIComponent(ev.googleEventId)}`, {
        method: 'DELETE',
        headers,
      });
    } else if (ev.googleEventId) {
      await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(gCalId)}/events/${encodeURIComponent(ev.googleEventId)}`, {
        method: 'PATCH',
        headers,
        body,
      });
    } else {
      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(gCalId)}/events`, {
        method: 'POST',
        headers,
        body,
      });
      if (res.ok) {
        const created = await res.json();
        ev.googleEventId = created.id;
        this.save();
      }
    }
  }
}
