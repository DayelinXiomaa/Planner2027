import { PlannerStore, isoDate, uid } from './store.js';
import { answerWithPlannerContext, applyProposedAction } from './ai.js';

const store = new PlannerStore();
let currentPage = 'home';
let calView = 'week';
let calOffset = 0;
let selectedGoalMonth = new Date().getMonth();
let taskFilter = 'open';
let noteView = 'active';
let noteProjectFilter = 'all';
let noteTagFilter = '';
let noteSort = 'newest';
let noteSearch = '';
let composerColor = '#f4e0e0';
let moneyFilter = 'month';
let pendingDeleteEventId = null;

const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const NOTE_PALETTE = [
  '#f4e0e0', // blush pink
  '#f7efd1', // warm cream yellow
  '#e0eee1', // soft sage mint
  '#dde9f3', // powder blue
  '#eae2f4', // soft lavender
  '#f2ebe4', // warm linen
];

const NAV_GROUPS = [
  {
    label: 'Productividad',
    items: [
      { id: 'home', label: 'Inicio', icon: '⌂', mobile: true },
      { id: 'calendar', label: 'Calendario', shortLabel: 'Cal.', icon: '◷', mobile: true },
      { id: 'tasks', label: 'Tareas', icon: '✓', mobile: true },
      { id: 'goals', label: 'Objetivos Mensuales', shortLabel: 'Metas', icon: '⚑', mobile: true },
      { id: 'notes', label: 'Notas', icon: '▤', mobile: true },
    ],
  },
  {
    label: 'Visión',
    items: [
      { id: 'annual', label: 'Objetivos Anuales', shortLabel: 'Anual', icon: '◎', mobile: true },
    ],
  },
  {
    label: 'Estilo de vida',
    items: [
      { id: 'health', label: 'Salud', icon: '♡', mobile: true },
      { id: 'money', label: 'Dinero', icon: '◈', mobile: true },
    ],
  },
  {
    label: 'Ajustes',
    items: [
      { id: 'settings', label: 'Fuentes y Ajustes', icon: '⚙' },
    ],
  },
];

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function showToast(message, canUndo = false) {
  const stack = document.getElementById('toastStack');
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.innerHTML = `<span>${esc(message)}</span>${
    canUndo && store.undoStack.length
      ? '<button class="btn-soft" style="padding:3px 10px;font-size:0.75rem" data-toast-undo>Deshacer</button>'
      : ''
  }`;
  stack.appendChild(el);
  const undoBtn = el.querySelector('[data-toast-undo]');
  if (undoBtn) {
    undoBtn.onclick = () => {
      const label = store.undo();
      el.remove();
      if (label) showToast(`Deshecho: ${label}`);
    };
  }
  setTimeout(() => el.remove(), 6000);
}

function openModal(html) {
  document.getElementById('modalCard').innerHTML = html;
  document.getElementById('modalBackdrop').hidden = false;
  pendingDeleteEventId = null;
}

function closeModal() {
  document.getElementById('modalBackdrop').hidden = true;
  pendingDeleteEventId = null;
}

document.getElementById('modalBackdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modalBackdrop') closeModal();
});

function dailyVisionPhoto() {
  const pics = store.state.visionBoard || [];
  if (!pics.length) return null;
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start) / 86400000);
  return pics[dayOfYear % pics.length];
}

function renderNav() {
  const hidden = new Set(store.state.settings.hiddenPages || []);
  const sidebarHtml = `
    <div class="brand"><h2>Mi Planner 2027</h2></div>
    ${NAV_GROUPS.map((grp) => {
      const items = grp.items.filter((it) => !hidden.has(it.id));
      if (!items.length) return '';
      return `
        <div class="nav-section-label">${grp.label}</div>
        ${items
          .map(
            (it) => `
          <button class="nav-btn" data-nav="${it.id}" ${currentPage === it.id ? 'aria-current="page"' : ''}>
            <span class="nav-icon">${it.icon}</span>
            <span>${it.label}</span>
          </button>`
          )
          .join('')}
      `;
    }).join('')}
  `;
  document.getElementById('sidebar').innerHTML = sidebarHtml;

  const mobileItems = NAV_GROUPS.flatMap((g) => g.items).filter((it) => it.mobile && !hidden.has(it.id));
  document.getElementById('mobileNav').innerHTML = mobileItems
    .map(
      (it) => `
      <button class="mobile-nav-btn" data-nav="${it.id}" ${currentPage === it.id ? 'aria-current="page"' : ''}>
        <span style="font-size:1rem">${it.icon}</span>
        <span>${it.shortLabel || it.label}</span>
      </button>`
    )
    .join('');
}

function renderProgressRing(pct, color, label, sub) {
  const r = 19;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;
  return `
    <div class="ring-item">
      <svg class="ring-svg" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="${r}" fill="none" stroke="rgba(116,52,68,0.14)" stroke-width="4.5"></circle>
        <circle cx="24" cy="24" r="${r}" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 24 24)"></circle>
        <text x="24" y="28" text-anchor="middle" class="ring-pct">${pct}%</text>
      </svg>
      <div>
        <div style="font-weight:600;font-size:0.84rem">${esc(label)}</div>
        <div class="muted" style="font-size:0.74rem">${esc(sub)}</div>
      </div>
    </div>
  `;
}

function renderHome() {
  const s = store.state;
  const today = isoDate();
  const now = new Date();
  const hr = now.getHours();
  const greeting = hr < 12 ? 'Buenos días' : hr < 19 ? 'Buenas tardes' : 'Buenas noches';
  const dateLabel = now.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const pic = dailyVisionPhoto();
  const pendingNeeds = (s.needsYou || []).filter((n) => n.status === 'pending');

  const prioRank = { Alta: 0, Media: 1, Baja: 2 };
  const todayTasks = s.tasks
    .filter((t) => !t.done && t.dueDate <= today)
    .sort((a, b) => (prioRank[a.priority] ?? 1) - (prioRank[b.priority] ?? 1));

  const visibleCalIds = new Set(s.calendars.filter((c) => c.visible).map((c) => c.id));
  const todayEvents = s.events
    .filter((e) => e.date === today && visibleCalIds.has(e.calendarId))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const curMonth = now.getMonth();
  const daysInMonth = new Date(now.getFullYear(), curMonth + 1, 0).getDate();
  const daysLeft = daysInMonth - now.getDate();
  const monthGoals = s.monthlyGoals.filter((g) => g.month === curMonth);
  const doneGoals = monthGoals.filter((g) => g.status === 'done').length;

  return `
    <header class="home-hero">
      <div class="greeting-script">${greeting}</div>
      <div class="home-hero-right">
        <span class="hero-date-label">${esc(dateLabel)}</span>
        <div class="taped-polaroid" data-nav="vision" title="Toca para abrir tu Vision Board 2027">
          ${
            pic && !pic.url.startsWith('data:image/svg')
              ? `<img src="${esc(pic.url)}" alt="Vision Board 2027">`
              : `<div class="taped-polaroid-quote">Todo está saliendo bien</div>`
          }
        </div>
      </div>
    </header>

    <div class="home-stack">
      ${
        pendingNeeds.length
          ? `<section class="blush-card">
              <div class="card-head">
                <span class="card-title">Te necesita</span>
                <span class="muted">${pendingNeeds.length}</span>
              </div>
              ${pendingNeeds
                .map(
                  (n) => `
                <div class="ny-row">
                  <div>
                    <div class="ny-title">${esc(n.type === 'reschedule' ? 'Hoy se ve cargado' : 'Revisión de fin de mes')}</div>
                    <div class="muted">${esc(n.reason)}</div>
                  </div>
                  <div class="ny-actions">
                    ${
                      n.type === 'reschedule'
                        ? `<button class="btn-primary" data-ny-act="yes" data-id="${n.id}">Sí</button>
                           <button class="btn-soft" data-ny-act="no" data-id="${n.id}">No</button>
                           <button class="btn-soft" data-ny-act="later" data-id="${n.id}">Más tarde</button>`
                        : `<button class="btn-primary" data-nav="goals">Abrir Objetivos</button>
                           <button class="btn-soft" data-ny-act="no" data-id="${n.id}">Después</button>`
                    }
                  </div>
                </div>`
                )
                .join('')}
            </section>`
          : ''
      }

      <section class="blush-card">
        <div class="card-head">
          <span class="card-title">Los tres mejores de esta semana</span>
          <button class="card-link" data-add-top3>Editar</button>
        </div>
        <div class="top3-grid">
          ${
            s.weeklyTop3.length
              ? s.weeklyTop3
                  .slice(0, 3)
                  .map(
                    (it) => `
                <label class="top3-item ${it.done ? 'is-done' : ''}" style="cursor:pointer">
                  <input type="checkbox" class="wine-check" data-toggle-top3="${it.id}" ${it.done ? 'checked' : ''}>
                  <span>${esc(it.title)}</span>
                </label>`
                  )
                  .join('')
              : '<span class="muted">Sin prioridades semanales todavía.</span>'
          }
        </div>
      </section>

      <div class="home-bento">
        <!-- Left Tall Column: Today's Tasks -->
        <section class="blush-card" style="display:flex;flex-direction:column">
          <div class="card-head">
            <span class="card-title">Tareas de hoy</span>
            <span class="muted">${todayTasks.length} por hacer</span>
          </div>
          <form class="inline-add-bar" id="homeTaskForm">
            <input type="text" name="title" placeholder="+ Nueva tarea..." required>
            <input type="date" name="dueDate" value="${today}" title="Fecha límite" style="width:128px">
            <select name="priority" style="width:82px">
              <option value="Alta">Alta</option>
              <option value="Media" selected>Media</option>
              <option value="Baja">Baja</option>
            </select>
            <button type="submit" class="btn-primary">+</button>
          </form>
          <div>
            ${
              todayTasks.length
                ? todayTasks
                    .map((t) => {
                      const late = t.dueDate < today;
                      return `
                      <div class="task-line">
                        <input type="checkbox" class="wine-check" data-toggle-task="${t.id}">
                        <span class="task-text">${esc(t.title)}</span>
                        ${late ? `<span class="task-due-tag">${esc(t.dueDate)}</span>` : ''}
                        <input type="date" class="task-move-input" value="${t.dueDate}" data-move-task="${t.id}" title="Mover a otro día">
                      </div>`;
                    })
                    .join('')
                : '<p class="muted" style="padding:12px 0">Todo completado por hoy ✨</p>'
            }
          </div>
        </section>

        <!-- Middle Stacked Column: Schedule + Space/Summary -->
        <div class="bento-col">
          <section class="blush-card">
            <div class="card-head">
              <span class="card-title">Horario</span>
              <button class="card-link" data-nav="calendar">Abrir</button>
            </div>
            ${
              todayEvents.length
                ? todayEvents
                    .map((ev) => {
                      const cal = s.calendars.find((c) => c.id === ev.calendarId);
                      return `
                      <div class="sched-row">
                        <span class="sched-time">${esc(ev.startTime)}</span>
                        <div>
                          <div class="sched-title">${esc(ev.title)}</div>
                          <div class="sched-sub">${esc(ev.startTime)}–${esc(ev.endTime)} · ${esc(cal?.name || 'Calendario')}</div>
                        </div>
                      </div>`;
                    })
                    .join('')
                : '<p class="muted">Sin eventos para hoy.</p>'
            }
          </section>

          <section class="blush-card" style="flex:1">
            <div class="card-head">
              <span class="card-title">Dinero y Ahorro</span>
              <button class="card-link" data-nav="money">Abrir</button>
            </div>
            ${(() => {
              const f = ensureFinance();
              const cur = f.currency || 'S/';
              const curMo = isoDate().slice(0, 7);
              const txs = f.transactions || [];
              const inc = txs.filter((t) => t.type === 'income' && (t.date || '').startsWith(curMo)).reduce((a, b) => a + (Number(b.amount) || 0), 0);
              const exp = txs.filter((t) => t.type === 'expense' && (t.date || '').startsWith(curMo)).reduce((a, b) => a + (Number(b.amount) || 0), 0);
              const bal = inc - exp;
              const goal = Math.max(1, Number(f.weeklySavingsGoal) || 150);
              const saved = Math.max(0, Number(f.weeklySavingsAmount) || 0);
              const pct = Math.min(100, Math.round((saved / goal) * 100));
              return `
                <div class="metric-green">${bal >= 0 ? '+' : '-'} ${cur} ${Math.abs(bal).toFixed(0)}</div>
                <div class="muted">Balance de ${MONTHS_ES[curMonth]}</div>
                <div class="metric-big">${pct}%</div>
                <div class="muted">Chanchito semanal (${cur} ${saved.toFixed(0)} / ${cur} ${goal.toFixed(0)})</div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%;background:linear-gradient(90deg,#e093aa,#9e4a66)"></div>
                </div>`;
            })()}
          </section>
        </div>

        <!-- Right Stacked Column: Month Goals + Vision quick link -->
        <div class="bento-col">
          <section class="blush-card" style="flex:1">
            <div class="card-head">
              <span class="card-title">Objetivos de ${MONTHS_ES[curMonth]}</span>
              <span class="muted">${daysLeft} días restantes</span>
            </div>
            <div>
              ${
                monthGoals
                  .map((g) => {
                    const cat = s.goalCategories.find((c) => c.id === g.categoryId);
                    return `
                    <div class="home-goal-row" data-open-goal="${g.id}">
                      <div class="home-goal-left">
                        <span class="cat-dot" style="background:${cat?.color || '#7a1c33'}"></span>
                        <span style="${g.status === 'done' ? 'text-decoration:line-through;opacity:0.6' : ''}">${esc(g.title)}</span>
                      </div>
                      ${g.status === 'done' ? `<span class="goal-done-word">Hecho</span>` : ''}
                    </div>`;
                  })
                  .join('') || '<p class="muted">Aún no hay objetivos este mes.</p>'
              }
            </div>
            <div style="margin-top:12px">
              <button class="card-link" data-nav="goals">Abrir objetivos de ${MONTHS_ES[curMonth]}</button>
            </div>
          </section>

          <section class="blush-card">
            <div class="card-head" style="margin-bottom:4px">
              <span class="card-title">Vision Board 2027</span>
              <button class="card-link" data-nav="vision">Abrir</button>
            </div>
            <div class="muted">${(s.visionBoard || []).length} imágenes guardadas</div>
          </section>
        </div>
      </div>

      <!-- Bottom Full-Width: 2027 Yearly Goals Rings -->
      <section class="blush-card">
        <div class="card-head">
          <span class="card-title">Objetivos Anuales 2027</span>
          <span class="muted">Progreso por categoría</span>
        </div>
        <div class="rings-grid">
          ${s.goalCategories
            .map((cat) => {
              const allCatGoals = s.monthlyGoals.filter((g) => g.categoryId === cat.id);
              const done = allCatGoals.filter((g) => g.status === 'done').length;
              const pct = allCatGoals.length ? Math.round((done / allCatGoals.length) * 100) : 0;
              return renderProgressRing(pct, cat.color, cat.name, `${allCatGoals.length} objetivo(s)`);
            })
            .join('')}
        </div>
      </section>
    </div>
  `;
}

function renderGoals() {
  const s = store.state;
  const monthGoals = s.monthlyGoals.filter((g) => g.month === selectedGoalMonth);

  return `
    <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:10px">
      <h1 class="page-title-light">Objetivos de ${MONTHS_ES[selectedGoalMonth]}</h1>
      <span class="muted-light">${monthGoals.length} objetivo(s)</span>
    </div>

    <div class="month-bar">
      ${MONTHS_SHORT.map(
        (m, idx) =>
          `<button class="month-tab ${idx === selectedGoalMonth ? 'active' : ''}" data-goal-month="${idx}">${m}</button>`
      ).join('')}
    </div>

    <div class="goals-grid">
      ${s.goalCategories
        .map((cat) => {
          const catGoals = monthGoals.filter((g) => g.categoryId === cat.id);
          const doneCount = catGoals.filter((g) => g.status === 'done').length;
          const pct = catGoals.length ? Math.round((doneCount / catGoals.length) * 100) : 0;
          return `
            <section class="blush-card">
              <div class="card-head">
                <div style="display:flex;align-items:center;gap:9px">
                  <span class="goal-cat-icon" style="background:${cat.color}">${cat.icon}</span>
                  <span class="card-title">${esc(cat.name)}</span>
                </div>
                <button class="icon-btn" data-add-goal="${cat.id}" title="Añadir objetivo">+</button>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${cat.color}"></div></div>
              <div style="margin-top:8px">
                ${
                  catGoals
                    .map((g) => {
                      const annual = s.annualGoals.find((a) => a.id === g.annualGoalId);
                      const statusText = {
                        open: '',
                        done: 'Hecho',
                        carried: 'Trasladado',
                        failed: 'Fallido',
                      }[g.status];
                      return `
                      <div class="goal-row-card" data-open-goal="${g.id}">
                        <div>
                          <div style="font-weight:500;font-size:0.86rem">${esc(g.title)}</div>
                          ${annual ? `<div class="muted" style="font-size:0.74rem">Vinculado a: ${esc(annual.title)}</div>` : ''}
                        </div>
                        ${statusText ? `<span class="goal-done-word">${statusText}</span>` : ''}
                      </div>`;
                    })
                    .join('') || '<p class="muted" style="padding-top:6px">Sin objetivos aún.</p>'
                }
              </div>
            </section>`;
        })
        .join('')}
    </div>
  `;
}

function openGoalModal(goal) {
  const s = store.state;
  let draftTitle = goal.title;
  let draftStatus = goal.status;
  let draftCat = goal.categoryId;
  let draftAnnual = goal.annualGoalId || '';

  const draw = () => {
    openModal(`
      <h2 class="card-title-serif" style="margin-bottom:14px">Objetivo de ${MONTHS_ES[goal.month]}</h2>
      <label class="pill-group-label" style="margin-top:0">Objetivo</label>
      <input type="text" id="goalTitleInp" class="modal-underline-input" value="${esc(draftTitle)}">

      <span class="pill-group-label">¿Cómo fue?</span>
      <div class="pill-group">
        ${[
          ['open', 'Abierto'],
          ['done', 'Hecho'],
          ['carried', 'Trasladado'],
          ['failed', 'Fallido'],
        ]
          .map(
            ([k, lbl]) =>
              `<button type="button" class="choice-pill ${draftStatus === k ? 'selected' : ''}" data-pick-status="${k}">${lbl}</button>`
          )
          .join('')}
      </div>

      <span class="pill-group-label">Categoría</span>
      <div class="pill-group">
        ${s.goalCategories
          .map(
            (c) =>
              `<button type="button" class="choice-pill ${draftCat === c.id ? 'selected' : ''}" data-pick-cat="${c.id}">${esc(c.name)}</button>`
          )
          .join('')}
      </div>

      <span class="pill-group-label">Vincular a un objetivo anual</span>
      <div class="pill-group">
        ${s.annualGoals
          .map(
            (a) =>
              `<button type="button" class="choice-pill ${draftAnnual === a.id ? 'selected' : ''}" data-pick-annual="${a.id}">${esc(a.title)}</button>`
          )
          .join('')}
        <button type="button" class="choice-pill ${!draftAnnual ? 'selected' : ''}" data-pick-annual="">Sin vincular</button>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:22px">
        <div style="display:flex;gap:14px;align-items:center">
          <button type="button" class="btn-primary" id="goalSaveBtn">Guardar</button>
          <button type="button" class="btn-danger-text" id="goalDelBtn">Eliminar</button>
        </div>
        <button type="button" class="card-link" id="goalCloseBtn">Cerrar</button>
      </div>
    `);

    document.getElementById('goalTitleInp').oninput = (e) => (draftTitle = e.target.value);
    document.querySelectorAll('[data-pick-status]').forEach((b) => {
      b.onclick = () => {
        draftStatus = b.dataset.pickStatus;
        draw();
      };
    });
    document.querySelectorAll('[data-pick-cat]').forEach((b) => {
      b.onclick = () => {
        draftCat = b.dataset.pickCat;
        draw();
      };
    });
    document.querySelectorAll('[data-pick-annual]').forEach((b) => {
      b.onclick = () => {
        draftAnnual = b.dataset.pickAnnual;
        draw();
      };
    });
    document.getElementById('goalCloseBtn').onclick = closeModal;
    document.getElementById('goalDelBtn').onclick = () => {
      s.monthlyGoals = s.monthlyGoals.filter((x) => x.id !== goal.id);
      store.save();
      closeModal();
      renderApp();
    };
    document.getElementById('goalSaveBtn').onclick = () => {
      const wasCarried = goal.status === 'carried';
      goal.title = draftTitle.trim() || goal.title;
      goal.status = draftStatus;
      goal.categoryId = draftCat;
      goal.annualGoalId = draftAnnual;
      if (draftStatus === 'carried' && !wasCarried) {
        const nextMonth = (goal.month + 1) % 12;
        s.monthlyGoals.push({
          id: uid('mg'),
          month: nextMonth,
          year: goal.month === 11 ? goal.year + 1 : goal.year,
          categoryId: draftCat,
          title: goal.title,
          status: 'open',
          annualGoalId: draftAnnual,
        });
        showToast(`Copiado a ${MONTHS_ES[nextMonth]}`);
      }
      store.save();
      closeModal();
      renderApp();
    };
  };
  draw();
}

function renderNotes() {
  const s = store.state;
  const activeNotes = s.notes.filter((n) => !n.deletedAt);
  const projects = [...new Set(activeNotes.map((n) => n.project).filter(Boolean))];
  const tags = [...new Set(activeNotes.flatMap((n) => n.tags || []).filter(Boolean))];
  const q = noteSearch.toLowerCase();

  let list = s.notes
    .filter((n) => (noteView === 'trash' ? !!n.deletedAt : !n.deletedAt))
    .filter((n) => noteView === 'trash' || noteProjectFilter === 'all' || n.project === noteProjectFilter)
    .filter((n) => noteView === 'trash' || !noteTagFilter || (n.tags || []).includes(noteTagFilter))
    .filter((n) => {
      if (!q) return true;
      return [n.title, n.body, n.project, ...(n.tags || []), ...(n.items || []).map((i) => i.text)]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

  if (noteSort === 'newest') {
    list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  const pinned = noteView === 'active' ? list.filter((n) => n.pinned) : [];
  const rest = noteView === 'active' ? list.filter((n) => !n.pinned) : list;

  const drawCard = (n) => {
    const doneCount = (n.items || []).filter((i) => i.done).length;
    const totalCount = (n.items || []).length;
    const shortDate = n.updatedAt
      ? new Date(n.updatedAt).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })
      : '';
    const cardBg = n.color && !n.color.startsWith('rgba(') ? n.color : '#f4e0e0';
    return `
      <article class="note-card" style="background:${cardBg}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
          <input type="text" class="note-card-title" value="${esc(n.title)}" data-note-edit="${n.id}" data-field="title" placeholder="Sin título">
          ${
            noteView === 'active'
              ? `<button class="icon-btn" data-note-pin="${n.id}" title="Fijar">${n.pinned ? '📌' : '○'}</button>`
              : `<button class="btn-soft" style="padding:3px 9px;font-size:0.74rem" data-note-restore="${n.id}">Recuperar</button>`
          }
        </div>
        ${
          n.isChecklist
            ? `<div>
                ${(n.items || [])
                  .map(
                    (it) => `
                  <label style="display:flex;align-items:center;gap:8px;margin-bottom:5px;cursor:pointer">
                    <input type="checkbox" class="wine-check" data-note-chk="${n.id}" data-item-id="${it.id}" ${it.done ? 'checked' : ''}>
                    <span style="font-size:0.84rem;${it.done ? 'text-decoration:line-through;opacity:0.55' : ''}">${esc(it.text)}</span>
                  </label>`
                  )
                  .join('')}
                ${noteView === 'active' ? `<input type="text" placeholder="+ Añadir elemento" data-note-add-item="${n.id}" style="width:100%;margin-top:4px;font-size:0.8rem">` : ''}
              </div>`
            : `<textarea class="note-card-body" data-note-edit="${n.id}" data-field="body">${esc(n.body)}</textarea>`
        }
        <div class="note-footer">
          ${n.isChecklist ? `<span>${doneCount} de ${totalCount} hechas</span>` : ''}
          ${n.project ? `<span>${esc(n.project)}</span>` : ''}
          ${(n.tags || []).map((t) => `<span>#${esc(t)}</span>`).join('')}
          <span>${shortDate}</span>
          ${
            noteView === 'active'
              ? `<button class="btn-danger-text" style="margin-left:auto;font-size:0.74rem" data-note-del="${n.id}">Borrar</button>`
              : `<button class="btn-danger-text" style="margin-left:auto;font-size:0.74rem" data-note-purge="${n.id}">Eliminar</button>`
          }
        </div>
      </article>
    `;
  };

  return `
    <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:10px">
      <h1 class="page-title-light">Notas</h1>
      <span class="muted-light">Listas, ideas y todo lo que quieras guardar</span>
    </div>

    <form class="blush-card notes-composer" id="quickNoteForm">
      <input type="text" name="title" class="notes-composer-title" placeholder="Título">
      <textarea name="body" class="notes-composer-body" placeholder="Escribe lo que quieras..."></textarea>
      <div class="notes-composer-toolbar">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn-soft" id="saveAsChecklistBtn">Crear lista</button>
          <select name="project" style="border-radius:99px;padding:5px 11px">
            <option value="">Sin proyecto</option>
            ${[...new Set([...projects, 'Personal', 'Rutinas'])].map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}
          </select>
          <div class="swatch-row">
            ${NOTE_PALETTE.map(
              (hex) =>
                `<button type="button" class="color-swatch ${composerColor === hex ? 'selected' : ''}" data-pick-note-color="${hex}" style="background:${hex}"></button>`
            ).join('')}
          </div>
        </div>
        <button type="submit" class="btn-primary">Guardar nota</button>
      </div>
    </form>

    <div class="notes-filter-row">
      <div class="notes-project-bar">
        <button class="proj-tab ${noteView === 'active' && noteProjectFilter === 'all' ? 'active' : ''}" data-proj-filter="all">Todas ${activeNotes.length}</button>
        ${projects
          .map(
            (p) =>
              `<button class="proj-tab ${noteProjectFilter === p ? 'active' : ''}" data-proj-filter="${esc(p)}">${esc(p)} ${activeNotes.filter((n) => n.project === p).length}</button>`
          )
          .join('')}
        <button class="proj-tab" id="newNoteProjectBtn">+ Nuevo proyecto</button>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <input type="search" id="noteSearchInput" value="${esc(noteSearch)}" placeholder="Buscar notas" style="border-radius:99px;background:#f9efef">
        <button class="btn-soft" id="noteSortBtn">${noteSort === 'newest' ? 'Más recientes' : 'Manual'}</button>
      </div>
    </div>

    <div class="notes-tags-row">
      ${tags
        .map(
          (t) =>
            `<button class="tag-link ${noteTagFilter === t ? 'active' : ''}" data-tag-filter="${esc(t)}">#${esc(t)}</button>`
        )
        .join('')}
      <button class="tag-link ${noteView === 'trash' ? 'active' : ''}" data-note-view="${noteView === 'trash' ? 'active' : 'trash'}">Eliminadas recientemente</button>
    </div>

    ${
      noteView === 'trash'
        ? `<div class="notes-section-title">Eliminadas recientemente</div>
           <div class="notes-grid">${rest.map(drawCard).join('') || '<p class="muted-light">Papelera vacía.</p>'}</div>`
        : `${
            pinned.length
              ? `<div class="notes-section-title">Fijadas</div><div class="notes-grid">${pinned.map(drawCard).join('')}</div>`
              : ''
          }
          <div class="notes-section-title">Todo lo demás</div>
          <div class="notes-grid">${rest.map(drawCard).join('') || '<p class="muted-light">Aún no hay notas aquí.</p>'}</div>`
    }
  `;
}

function getWeekDates(offset = 0) {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon + offset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return isoDate(d);
  });
}

function renderCalendar() {
  const s = store.state;
  const today = isoDate();
  const visibleCals = new Set(s.calendars.filter((c) => c.visible).map((c) => c.id));
  const hours = Array.from({ length: 16 }, (_, i) => i + 7);

  let gridHtml = '';
  if (calView === 'week') {
    const weekDates = getWeekDates(calOffset);
    gridHtml = `
      <div class="week-grid-wrap">
        <div class="week-grid">
          <div class="wg-head">Hora</div>
          ${weekDates
            .map((d) => {
              const label = new Date(d + 'T12:00:00').toLocaleDateString('es-PE', {
                weekday: 'short',
                day: 'numeric',
              });
              return `<div class="wg-head ${d === today ? 'is-today' : ''}">${esc(label)}</div>`;
            })
            .join('')}
          ${hours
            .map((h) => {
              const hh = String(h).padStart(2, '0');
              return `
                <div class="wg-time">${hh}:00</div>
                ${weekDates
                  .map((d) => {
                    const slotEvents = s.events.filter(
                      (e) =>
                        e.date === d &&
                        visibleCals.has(e.calendarId) &&
                        parseInt(e.startTime.slice(0, 2), 10) === h
                    );
                    return `
                      <div class="wg-slot" data-drop-date="${d}" data-drop-hour="${hh}">
                        ${slotEvents
                          .map((ev) => {
                            const cal = s.calendars.find((c) => c.id === ev.calendarId);
                            return `<div class="cal-event-chip" draggable="true" data-drag-ev="${ev.id}" data-open-ev="${ev.id}" style="background:${cal?.color || '#f7b8c8'}">${esc(ev.startTime)} ${esc(ev.title)}</div>`;
                          })
                          .join('')}
                      </div>`;
                  })
                  .join('')}`;
            })
            .join('')}
        </div>
      </div>`;
  } else {
    const base = new Date();
    base.setDate(1);
    base.setMonth(base.getMonth() + calOffset);
    const year = base.getFullYear();
    const month = base.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const startOffset = firstDay === 0 ? 6 : firstDay - 1;
    const startDate = new Date(year, month, 1 - startOffset);

    const cells = Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + idx);
      const dIso = isoDate(d);
      const dayEvs = s.events.filter((e) => e.date === dIso && visibleCals.has(e.calendarId));
      return `
        <div class="month-cell ${dIso === today ? 'is-today' : ''} ${d.getMonth() !== month ? 'is-other-month' : ''}">
          <div style="font-size:0.78rem;font-weight:600">${d.getDate()}</div>
          ${dayEvs
            .slice(0, 3)
            .map((ev) => {
              const cal = s.calendars.find((c) => c.id === ev.calendarId);
              return `<div class="cal-event-chip" data-open-ev="${ev.id}" style="background:${cal?.color || '#f7b8c8'}">${esc(ev.startTime)} ${esc(ev.title)}</div>`;
            })
            .join('')}
        </div>`;
    }).join('');

    gridHtml = `<h3 class="card-title-serif" style="margin-bottom:10px">${MONTHS_ES[month]} ${year}</h3><div class="month-grid">${cells}</div>`;
  }

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
      <h1 class="page-title-light">Calendario</h1>
      <div style="display:flex;gap:7px;flex-wrap:wrap">
        <button class="btn-soft" id="calUndoBtn" ${store.undoStack.length ? '' : 'disabled'}>Deshacer</button>
        <button class="btn-soft" id="calToggleView">${calView === 'week' ? 'Vista Mensual' : 'Vista Semanal'}</button>
        <button class="btn-soft" id="calPrev">◀</button>
        <button class="btn-soft" id="calToday">Hoy</button>
        <button class="btn-soft" id="calNext">▶</button>
        <button class="btn-soft" id="gcalSyncBtn">${store.googleToken ? '↻ Sincronizar' : 'Google Calendar'}</button>
        <button class="btn-primary" id="calNewEvBtn">+ Evento</button>
      </div>
    </div>
    <section class="blush-card">
      <div class="cal-filters">
        ${s.calendars
          .map(
            (c) => `
          <button class="cal-pill ${c.visible ? '' : 'is-hidden'}" data-toggle-cal="${c.id}">
            <span class="cal-dot" style="background:${c.color}"></span>
            <span>${esc(c.name)}</span>
          </button>`
          )
          .join('')}
      </div>
      ${gridHtml}
    </section>
  `;
}

function renderTasks() {
  const s = store.state;
  const today = isoDate();
  const filtered = s.tasks
    .filter((t) => {
      if (taskFilter === 'open') return !t.done;
      if (taskFilter === 'overdue') return !t.done && t.dueDate < today;
      if (taskFilter === 'done') return t.done;
      return true;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <h1 class="page-title-light">Tareas</h1>
      <button class="btn-soft" id="taskUndoBtn" ${store.undoStack.length ? '' : 'disabled'}>Deshacer</button>
    </div>
    <section class="blush-card">
      <form class="inline-add-bar" id="mainTaskForm">
        <input type="text" name="title" placeholder="Nombre de la tarea..." required>
        <input type="date" name="dueDate" title="Fecha límite">
        <select name="priority">
          <option value="Alta">Alta</option>
          <option value="Media" selected>Media</option>
          <option value="Baja">Baja</option>
        </select>
        <select name="recurrence">
          <option value="none">Una vez</option>
          <option value="daily">Diaria</option>
          <option value="weekly_mon">Cada lunes</option>
          <option value="monthly_1">1.º de cada mes</option>
        </select>
        <button class="btn-primary" type="submit">Agregar</button>
      </form>
      <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">
        ${[
          ['open', 'Pendientes'],
          ['overdue', 'Atrasadas'],
          ['done', 'Completadas'],
          ['all', 'Todas'],
        ]
          .map(
            ([k, lbl]) =>
              `<button class="${taskFilter === k ? 'btn-primary' : 'btn-soft'}" data-task-filter="${k}">${lbl}</button>`
          )
          .join('')}
      </div>
      ${
        filtered.length
          ? filtered
              .map(
                (t) => `
            <div class="task-line ${t.done ? 'is-done' : ''}">
              <input type="checkbox" class="wine-check" data-toggle-task="${t.id}" ${t.done ? 'checked' : ''}>
              <span class="task-text">${esc(t.title)}</span>
              <span class="task-due-tag">${esc(t.priority)} · ${esc(t.dueDate)}</span>
              <button class="btn-danger-text" data-del-task="${t.id}">✕</button>
            </div>`
              )
              .join('')
          : '<p class="muted">No hay tareas aquí.</p>'
      }
    </section>
  `;
}

function renderVisionBoard() {
  const pics = store.state.visionBoard || [];
  return `
    <div class="vision-header">
      <button class="btn-soft" data-nav="home">← Volver a Inicio</button>
      <label class="btn-primary" style="cursor:pointer">+ Añadir fotos<input type="file" id="visionUpload" accept="image/*" multiple hidden></label>
    </div>
    <div class="vision-stage">
      <div class="vision-year-badge">[2027]</div>
      <div class="vision-collage">
        ${pics
          .map(
            (p) => `
          <div class="vision-tile ${p.fit === 'contain' ? 'fit-contain' : ''}">
            <img src="${esc(p.url)}" alt="${esc(p.title || '2027')}">
            <div class="vision-tile-controls">
              <button class="icon-btn" data-vis-fit="${p.id}" title="Ajustar">⛶</button>
              <button class="icon-btn" data-vis-del="${p.id}" title="Quitar">✕</button>
            </div>
          </div>`
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderSettings() {
  const s = store.state;
  return `
    <h1 class="page-title-light" style="margin-bottom:14px">Fuentes y Ajustes</h1>
    <section class="blush-card" style="display:grid;gap:14px">
      <label>Tu nombre<br><input id="setUserName" type="text" value="${esc(s.userName || '')}" style="width:100%"></label>
      <label>Google OAuth Client ID<br><input id="setGoogleClient" type="text" value="${esc(s.settings.googleClientId || '')}" placeholder="123456-xxx.apps.googleusercontent.com" style="width:100%"></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn-soft" id="runWeekdayReviewBtn">Simular revisión L-V 7:00 AM</button>
        <button class="btn-soft" id="runSundayReviewBtn">Simular revisión Domingo 5:00 PM</button>
      </div>
    </section>
  `;
}

function renderComingSoon(title) {
  return `
    <section class="blush-card" style="text-align:center;padding:56px 24px">
      <h2 class="card-title-serif">${esc(title)}</h2>
      <p class="muted" style="margin-top:8px">Próximamente</p>
      <button class="btn-primary" style="margin-top:16px" data-nav="home">Volver a Inicio</button>
    </section>
  `;
}

function ensureHealth() {
  if (!store.state.health) {
    store.state.health = {
      mealTimes: { breakfast: '08:00', lunch: '13:00', dinner: '19:30' },
      mealsLog: {},
      waterTargetWeekly: 56,
      waterGlassesWeek: 12,
      waterLog: {},
      workoutTargetWeekly: 3,
      workoutsWeek: [
        { id: 'wk_1', label: 'Sesión 1', day: 'Lun', type: 'Fuerza / Pilates', done: true },
        { id: 'wk_2', label: 'Sesión 2', day: 'Mié', type: 'Cardio / Caminata', done: false },
        { id: 'wk_3', label: 'Sesión 3', day: 'Vie', type: 'Movilidad / Yoga', done: false },
      ],
    };
  }
  return store.state.health;
}

function renderHealth() {
  const h = ensureHealth();
  const weekDates = getWeekDates(0);
  const dayLetters = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const meals = [
    ['breakfast', 'Desayuno'],
    ['lunch', 'Almuerzo'],
    ['dinner', 'Cena'],
  ];

  let mealsDone = 0;
  const mealsTotal = weekDates.length * meals.length;
  weekDates.forEach((d) => {
    const log = h.mealsLog[d] || {};
    meals.forEach(([key]) => {
      if (log[key]) mealsDone++;
    });
  });
  const mealsPct = Math.round((mealsDone / mealsTotal) * 100);

  const waterTarget = Math.max(1, h.waterTargetWeekly || 56);
  const waterCount = Math.max(0, h.waterGlassesWeek || 0);
  const waterPct = Math.min(100, Math.round((waterCount / waterTarget) * 100));
  // SVG glass inner water area goes from y=34 (full) to y=170 (empty)
  const translateY = Math.round(136 * (1 - waterPct / 100));

  const wkDone = (h.workoutsWeek || []).filter((w) => w.done).length;
  const wkTarget = h.workoutTargetWeekly || 3;
  const wkPct = Math.min(100, Math.round((wkDone / wkTarget) * 100));
  const r = 46;
  const circ = 2 * Math.PI * r;
  const wkOffset = circ - (wkPct / 100) * circ;

  return `
    <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:10px;margin-bottom:14px">
      <h1 class="page-title-light">Salud y Bienestar</h1>
      <span class="muted-light">Comidas a la hora, hidratación semanal y ejercicio 3×/semana</span>
    </div>

    <div class="health-grid">
      <!-- Daily Meals Tracker -->
      <section class="blush-card">
        <div class="card-head">
          <div>
            <span class="card-title">Comidas diarias (3 al día)</span>
            <div class="muted">Toca cada puntito cuando comas a tu hora</div>
          </div>
          <span class="muted" style="font-weight:600">${mealsDone}/${mealsTotal} (${mealsPct}%)</span>
        </div>
        <div class="progress-track" style="margin-bottom:12px">
          <div class="progress-fill" style="width:${mealsPct}%;background:linear-gradient(90deg,#c26d8a,#9e4a66)"></div>
        </div>
        <div class="meal-matrix">
          <div class="meal-row" style="border-bottom:1px solid var(--hairline);padding-bottom:6px">
            <span class="muted" style="font-weight:600">Comida / Hora</span>
            ${dayLetters.map((dl) => `<span class="meal-row-head">${dl}</span>`).join('')}
          </div>
          ${meals
            .map(
              ([key, label]) => `
            <div class="meal-row">
              <div>
                <div class="meal-name">${label}</div>
                <input type="time" class="meal-time-inp" data-meal-time="${key}" value="${esc(h.mealTimes[key] || '08:00')}">
              </div>
              ${weekDates
                .map((d) => {
                  const on = !!(h.mealsLog[d] && h.mealsLog[d][key]);
                  return `<button type="button" class="meal-dot ${on ? 'is-on' : ''}" data-meal-dot="${d}" data-meal-key="${key}" title="${label} ${d}">${on ? '✓' : ''}</button>`;
                })
                .join('')}
            </div>`
            )
            .join('')}
        </div>
      </section>

      <!-- Interactive Water Glass -->
      <section class="blush-card">
        <div class="card-head">
          <div>
            <span class="card-title">Vaso de agua semanal</span>
            <div class="muted">Toca el vaso cada vez que tomes un vaso</div>
          </div>
          <button class="card-link" id="waterResetBtn">Reiniciar</button>
        </div>

        <div class="water-layout">
          <button type="button" class="water-glass-btn" id="waterGlassBtn" title="¡Toca para servir +1 vaso de agua!">
            <svg class="water-glass-svg" viewBox="0 0 156 224" aria-hidden="true">
              <defs>
                <!-- Crystal tumbler inner cavity -->
                <clipPath id="glassInnerClip">
                  <path d="M27,48 L129,48 L116,184 C115,193 107,199 98,199 L58,199 C49,199 41,193 40,184 Z"/>
                </clipPath>
                <!-- Deep realistic aqua-glass gradient -->
                <linearGradient id="waterBodyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#aee2fa" stop-opacity="0.88"/>
                  <stop offset="28%" stop-color="#69b8e6" stop-opacity="0.9"/>
                  <stop offset="72%" stop-color="#3a8fc4" stop-opacity="0.93"/>
                  <stop offset="100%" stop-color="#226697" stop-opacity="0.96"/>
                </linearGradient>
                <linearGradient id="waterBackGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#d2f0ff" stop-opacity="0.72"/>
                  <stop offset="100%" stop-color="#4e9ecf" stop-opacity="0.78"/>
                </linearGradient>
                <!-- Glass specular walls -->
                <linearGradient id="glassWallGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stop-color="rgba(255,255,255,0.78)"/>
                  <stop offset="12%" stop-color="rgba(255,255,255,0.22)"/>
                  <stop offset="42%" stop-color="rgba(255,255,255,0.03)"/>
                  <stop offset="76%" stop-color="rgba(255,255,255,0.08)"/>
                  <stop offset="90%" stop-color="rgba(255,255,255,0.44)"/>
                  <stop offset="100%" stop-color="rgba(180,210,230,0.52)"/>
                </linearGradient>
                <linearGradient id="heavyBaseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="rgba(220,242,255,0.55)"/>
                  <stop offset="55%" stop-color="rgba(155,198,224,0.42)"/>
                  <stop offset="100%" stop-color="rgba(255,255,255,0.85)"/>
                </linearGradient>
                <linearGradient id="streamGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stop-color="rgba(180,228,252,0.75)"/>
                  <stop offset="50%" stop-color="rgba(255,255,255,0.92)"/>
                  <stop offset="100%" stop-color="rgba(96,178,224,0.85)"/>
                </linearGradient>
                <radialGradient id="causticGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stop-color="rgba(220,248,255,0.75)"/>
                  <stop offset="100%" stop-color="rgba(100,185,230,0)"/>
                </radialGradient>
              </defs>

              <!-- Table reflection shadow -->
              <ellipse cx="78" cy="210" rx="44" ry="7" fill="rgba(48, 86, 114, 0.18)"/>

              <!-- Glass back wall -->
              <path d="M22,42 L134,42 L120,192 C119,202 109,209 98,209 L58,209 C47,209 37,202 36,192 Z"
                fill="rgba(255,255,255,0.28)" stroke="rgba(145,178,202,0.48)" stroke-width="1.5"/>

              <!-- Clipped realistic liquid -->
              <g clip-path="url(#glassInnerClip)">
                <g class="water-level-group" style="transform:translateY(${translateY}px)">
                  <g class="water-slosh-group">
                    <!-- Back wave -->
                    <path class="water-wave-path back" d="M-84,56 Q-63,48 -42,56 T0,56 T42,56 T84,56 T126,56 T168,56 T210,56 L210,250 L-84,250 Z" fill="url(#waterBackGrad)"/>
                    <!-- Front wave -->
                    <path class="water-wave-path" d="M-84,58 Q-63,65 -42,58 T0,58 T42,58 T84,58 T126,58 T168,58 T210,58 L210,250 L-84,250 Z" fill="url(#waterBodyGrad)"/>
                    <!-- Luminous surface meniscus sheen -->
                    <ellipse cx="78" cy="58" rx="52" ry="4.2" fill="rgba(232,248,255,0.52)"/>
                    <!-- Micro bubbles -->
                    <circle class="water-bubble" cx="48" cy="175" r="2.8" fill="rgba(255,255,255,0.75)"/>
                    <circle class="water-bubble b2" cx="72" cy="186" r="2.1" fill="rgba(255,255,255,0.85)"/>
                    <circle class="water-bubble b3" cx="96" cy="170" r="3.1" fill="rgba(255,255,255,0.68)"/>
                    <circle class="water-bubble b4" cx="108" cy="184" r="1.9" fill="rgba(255,255,255,0.8)"/>
                  </g>
                </g>
                <!-- Caustic light glow at bottom of liquid -->
                <ellipse class="water-caustic" cx="78" cy="194" rx="34" ry="8" fill="url(#causticGrad)" style="transform-origin:78px 194px"/>
              </g>

              <!-- Heavy crystal glass base -->
              <path d="M36,184 L120,184 L119,193 C118,202 109,209 98,209 L58,209 C47,209 38,202 37,193 Z" fill="url(#heavyBaseGrad)"/>
              <ellipse cx="78" cy="197" rx="36" ry="5.5" fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1.4"/>

              <!-- Outer crystal glass reflection overlay -->
              <path d="M22,42 L134,42 L120,192 C119,202 109,209 98,209 L58,209 C47,209 37,202 36,192 Z"
                fill="url(#glassWallGrad)" stroke="rgba(128,162,188,0.52)" stroke-width="1.8"/>

              <!-- Left crisp vertical highlight -->
              <path d="M33,52 L44,183" stroke="rgba(255,255,255,0.82)" stroke-width="4" stroke-linecap="round"/>
              <path d="M40,56 L49,176" stroke="rgba(255,255,255,0.34)" stroke-width="1.6" stroke-linecap="round"/>
              <!-- Right subtle rim highlight -->
              <path d="M123,54 L112,180" stroke="rgba(255,255,255,0.48)" stroke-width="2.2" stroke-linecap="round"/>

              <!-- Top 3D oval glass rim -->
              <ellipse cx="78" cy="42" rx="56" ry="9" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.85)" stroke-width="2"/>
              <ellipse cx="78" cy="42" rx="54" ry="7.6" fill="none" stroke="rgba(128,162,188,0.42)" stroke-width="1"/>
            </svg>
          </button>

          <div class="water-stats">
            <div class="water-pct">${waterPct}%</div>
            <div class="water-count">${waterCount} / ${waterTarget} vasos</div>
            <div class="progress-track" style="height:10px;margin-bottom:10px">
              <div class="progress-fill" style="width:${waterPct}%;background:linear-gradient(90deg,#7ec4e8,#3c7da6)"></div>
            </div>
            <p class="muted" style="margin-bottom:12px">
              ${waterPct >= 100 ? '¡Meta semanal cumplida! Hidratación al 100%.' : `Te faltan ${Math.max(0, waterTarget - waterCount)} vasos para llenar tu vaso esta semana.`}
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn-primary" id="waterAddBtn">+ 1 vaso</button>
              <button type="button" class="btn-soft" id="waterSubBtn">- 1</button>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Weekly Exercise Control (3x/week) -->
    <section class="blush-card">
      <div class="card-head">
        <div>
          <span class="card-title">Control de ejercicios (3 veces por semana)</span>
          <div class="muted">Marca tus 3 sesiones semanales para completar tu meta</div>
        </div>
        <span class="muted" style="font-weight:600">${wkDone >= wkTarget ? '¡Meta cumplida! ✨' : `${wkDone} de ${wkTarget} sesiones`}</span>
      </div>
      <div class="workout-layout">
        <div class="workout-ring-wrap">
          <svg viewBox="0 0 112 112">
            <circle cx="56" cy="56" r="${r}" fill="none" stroke="rgba(158,74,102,0.14)" stroke-width="9"></circle>
            <circle class="workout-ring-arc" cx="56" cy="56" r="${r}" fill="none" stroke="${wkPct >= 100 ? '#3e8a64' : '#9e4a66'}" stroke-width="9" stroke-linecap="round"
              stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${wkOffset.toFixed(1)}" transform="rotate(-90 56 56)"></circle>
          </svg>
          <div class="workout-ring-center">
            <span>${wkPct}%</span>
            <span class="muted" style="font-family:var(--sans);font-size:0.7rem">${wkDone}/${wkTarget}</span>
          </div>
        </div>
        <div class="workout-cards">
          ${(h.workoutsWeek || [])
            .map(
              (w) => `
            <div class="workout-card ${w.done ? 'is-done' : ''}" data-toggle-workout="${w.id}">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong style="font-size:0.88rem">${esc(w.label)}</strong>
                <input type="checkbox" class="wine-check" ${w.done ? 'checked' : ''} style="pointer-events:none">
              </div>
              <input type="text" value="${esc(w.type || '')}" data-workout-type="${w.id}" placeholder="Tipo de ejercicio" onclick="event.stopPropagation()" style="padding:5px 8px;font-size:0.8rem">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                <span class="muted" style="font-size:0.74rem">Día:</span>
                <select data-workout-day="${w.id}" onclick="event.stopPropagation()" style="padding:3px 7px;font-size:0.76rem">
                  ${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<option value="${d}" ${w.day === d ? 'selected' : ''}>${d}</option>`).join('')}
                </select>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>
    </section>
  `;
}

function ensureFinance() {
  if (!store.state.finance) {
    const today = isoDate();
    store.state.finance = {
      currency: 'S/',
      weeklySavingsGoal: 150,
      weeklySavingsAmount: 60,
      coinStep: 10,
      transactions: [
        { id: 'tx_1', type: 'income', title: 'Sueldo / Trabajo', amount: 1800, category: 'Trabajo', date: today },
        { id: 'tx_2', type: 'expense', title: 'Supermercado semanal', amount: 145, category: 'Alimentación', date: today },
        { id: 'tx_3', type: 'expense', title: 'Transporte y café', amount: 42, category: 'Movilidad', date: today },
      ],
    };
  }
  return store.state.finance;
}

function renderMoney() {
  const f = ensureFinance();
  const cur = f.currency || 'S/';
  const today = isoDate();
  const curMonthPrefix = today.slice(0, 7);
  const weekSet = new Set(getWeekDates(0));
  const txs = Array.isArray(f.transactions) ? f.transactions : [];

  const sumBy = (arr, type) => arr.filter((t) => t.type === type).reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  const weekExpenses = sumBy(txs.filter((t) => weekSet.has(t.date)), 'expense');
  const monthExpenses = sumBy(txs.filter((t) => (t.date || '').startsWith(curMonthPrefix)), 'expense');
  const monthIncome = sumBy(txs.filter((t) => (t.date || '').startsWith(curMonthPrefix)), 'income');
  const balance = monthIncome - monthExpenses;

  const goal = Math.max(1, Number(f.weeklySavingsGoal) || 150);
  const saved = Math.max(0, Number(f.weeklySavingsAmount) || 0);
  const coinStep = Math.max(1, Number(f.coinStep) || 10);
  const savPct = Math.min(100, Math.round((saved / goal) * 100));

  const filtered = txs
    .filter((t) => {
      if (moneyFilter === 'week') return weekSet.has(t.date);
      if (moneyFilter === 'month') return (t.date || '').startsWith(curMonthPrefix);
      return true;
    })
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const fmt = (n) => `${cur} ${Number(n || 0).toFixed(2)}`;

  return `
    <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:10px;margin-bottom:14px">
      <h1 class="page-title-light">Dinero y Ahorros</h1>
      <span class="muted-light">Gastos semanales, mensuales, ganancias de trabajo y chanchito</span>
    </div>

    <div class="money-kpi-grid">
      <div class="blush-card money-kpi" data-edit-kpi="income" title="Toca para cambiar ganancias del mes">
        <div class="money-kpi-head">
          <div class="muted">Ganancias del mes</div>
          <span class="money-kpi-edit">Editar</span>
        </div>
        <div class="money-kpi-val is-income">+ ${fmt(monthIncome)}</div>
      </div>
      <div class="blush-card money-kpi" data-edit-kpi="weekExp" title="Toca para cambiar gastos semanales">
        <div class="money-kpi-head">
          <div class="muted">Gastos semanales</div>
          <span class="money-kpi-edit">Editar</span>
        </div>
        <div class="money-kpi-val is-expense">- ${fmt(weekExpenses)}</div>
      </div>
      <div class="blush-card money-kpi" data-edit-kpi="monthExp" title="Toca para cambiar gastos del mes">
        <div class="money-kpi-head">
          <div class="muted">Gastos del mes</div>
          <span class="money-kpi-edit">Editar</span>
        </div>
        <div class="money-kpi-val is-expense">- ${fmt(monthExpenses)}</div>
      </div>
      <div class="blush-card money-kpi" data-edit-kpi="balance" title="Toca para ajustar el balance mensual">
        <div class="money-kpi-head">
          <div class="muted">Balance mensual</div>
          <span class="money-kpi-edit">Editar</span>
        </div>
        <div class="money-kpi-val ${balance >= 0 ? 'is-income' : 'is-expense'}">${balance >= 0 ? '+' : '-'} ${fmt(Math.abs(balance))}</div>
      </div>
    </div>

    <div class="money-main-grid">
      <!-- Animated Piggy Bank Card -->
      <section class="blush-card piggy-stage">
        <div class="card-head" style="width:100%;margin-bottom:2px">
          <div style="text-align:left">
            <span class="card-title">Chanchito de ahorros</span>
            <div class="muted">Toca el chanchito para meter una moneda</div>
          </div>
          <button type="button" class="card-link" id="piggyResetBtn">Reiniciar</button>
        </div>

        <button type="button" class="piggy-btn" id="piggyBankBtn" title="¡Toca para ahorrar +${cur} ${coinStep}!">
          <svg class="piggy-svg" viewBox="0 0 200 186" aria-hidden="true">
            <defs>
              <radialGradient id="pigBodyGrad" cx="38%" cy="32%" r="68%">
                <stop offset="0%" stop-color="#fde3ea"/>
                <stop offset="48%" stop-color="#e9a9ba"/>
                <stop offset="100%" stop-color="#b85d79"/>
              </radialGradient>
              <linearGradient id="pigSnoutGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#f7cad6"/>
                <stop offset="100%" stop-color="#c9748f"/>
              </linearGradient>
              <linearGradient id="goldCoinGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fff2b2"/>
                <stop offset="45%" stop-color="#f4c44e"/>
                <stop offset="100%" stop-color="#c28b1f"/>
              </linearGradient>
            </defs>

            <!-- Soft ground shadow -->
            <ellipse cx="100" cy="171" rx="58" ry="8" fill="rgba(122,42,68,0.18)"/>

            <!-- Animated falling golden coin -->
            <g class="piggy-coin-group" style="transform-origin:100px 44px">
              <circle cx="100" cy="44" r="15" fill="url(#goldCoinGrad)" stroke="#9e6d12" stroke-width="2"/>
              <circle cx="100" cy="44" r="10.5" fill="none" stroke="rgba(255,248,214,0.75)" stroke-width="1.3"/>
              <text x="100" y="49" text-anchor="middle" fill="#825609" font-family="Georgia,serif" font-size="12" font-weight="700">$</text>
            </g>

            <!-- Sparkles around slot on coin drop -->
            <path class="piggy-sparkle s1" d="M68,62 L71,54 L74,62 L82,65 L74,68 L71,76 L68,68 L60,65 Z" fill="#f7c95c"/>
            <path class="piggy-sparkle s2" d="M132,58 L134,52 L136,58 L142,60 L136,62 L134,68 L132,62 L126,60 Z" fill="#f7c95c"/>
            <path class="piggy-sparkle s3" d="M100,46 L102,40 L104,46 L110,48 L104,50 L102,56 L100,50 L94,48 Z" fill="#fff0b3"/>

            <!-- Piggy Body Group -->
            <g class="piggy-body-group">
              <!-- Curly tail -->
              <path d="M158,118 C172,114 176,102 167,98 C160,95 159,106 168,108 C175,110 180,104 178,96" fill="none" stroke="#c8708b" stroke-width="4.5" stroke-linecap="round"/>

              <!-- Back legs -->
              <rect x="66" y="148" width="18" height="22" rx="7" fill="#b45a76"/>
              <rect x="116" y="148" width="18" height="22" rx="7" fill="#b45a76"/>

              <!-- Far ear -->
              <path d="M68,78 L58,56 L84,72 Z" fill="#d3829b"/>

              <!-- Main ceramic round body -->
              <ellipse cx="102" cy="122" rx="59" ry="44" fill="url(#pigBodyGrad)"/>

              <!-- Ceramic glossy highlight -->
              <ellipse cx="86" cy="98" rx="24" ry="9" transform="rotate(-12 86 98)" fill="rgba(255,255,255,0.44)"/>

              <!-- Front ear -->
              <path d="M78,84 L74,56 L102,75 Z" fill="#e69db2" stroke="#c5708a" stroke-width="1"/>
              <path d="M80,78 L78,63 L94,74 Z" fill="#f7cbd7"/>

              <!-- Front legs -->
              <rect x="74" y="150" width="18" height="21" rx="7" fill="url(#pigBodyGrad)"/>
              <rect x="122" y="150" width="18" height="21" rx="7" fill="url(#pigBodyGrad)"/>

              <!-- Coin slot on top -->
              <rect x="86" y="80" width="28" height="6" rx="3" fill="#5e1f35" stroke="rgba(255,235,240,0.45)" stroke-width="1"/>

              <!-- Snout -->
              <ellipse cx="42" cy="124" rx="14" ry="18" fill="url(#pigSnoutGrad)"/>
              <ellipse cx="38" cy="121" rx="2.7" ry="4.4" fill="#6b273d"/>
              <ellipse cx="45" cy="121" rx="2.7" ry="4.4" fill="#6b273d"/>

              <!-- Cheek blush & eye -->
              <ellipse cx="64" cy="126" rx="8" ry="5" fill="rgba(224,96,130,0.34)"/>
              <circle cx="62" cy="108" r="4.2" fill="#411626"/>
              <circle cx="63.3" cy="106.7" r="1.4" fill="#fff"/>
            </g>
          </svg>
        </button>

        <div class="piggy-pct" id="piggyPctLabel">${savPct}%</div>
        <div class="muted" id="piggyCountLabel" style="font-size:0.9rem;font-weight:600;color:var(--ink-dark)">
          ${fmt(saved)} / ${fmt(goal)} ahorrados esta semana
        </div>
        <div class="progress-track" style="width:100%;height:10px;margin:8px 0">
          <div class="progress-fill" id="piggyBarFill" style="width:${savPct}%;background:linear-gradient(90deg,#e093aa,#9e4a66)"></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px">
          <button type="button" class="btn-primary" id="piggyAddBtn">+ ${cur} ${coinStep} moneda</button>
          <button type="button" class="btn-soft" id="piggySubBtn">- ${cur} ${coinStep}</button>
        </div>

        <div class="piggy-settings-row">
          <label>Meta sem. <input type="number" id="piggyGoalInput" min="1" step="10" value="${goal}"></label>
          <label>Por clic <input type="number" id="piggyStepInput" min="1" step="5" value="${coinStep}"></label>
        </div>
      </section>

      <!-- Income & Expense Ledger Card -->
      <section class="blush-card">
        <div class="card-head">
          <div>
            <span class="card-title">Movimientos de dinero</span>
            <div class="muted">Registra tus gastos y ganancias de trabajo</div>
          </div>
          <div style="display:flex;gap:4px">
            ${[
              ['week', 'Semana'],
              ['month', 'Mes'],
              ['all', 'Todo'],
            ]
              .map(
                ([k, lbl]) =>
                  `<button type="button" class="${moneyFilter === k ? 'btn-primary' : 'btn-soft'}" style="padding:4px 11px;font-size:0.76rem" data-money-filter="${k}">${lbl}</button>`
              )
              .join('')}
          </div>
        </div>

        <form id="moneyForm">
          <div class="money-form">
            <select name="type">
              <option value="expense">Gasto</option>
              <option value="income">Ganancia</option>
            </select>
            <input type="text" name="title" placeholder="Descripción (ej: Trabajo, café...)" required>
            <input type="number" name="amount" min="0.01" step="0.01" placeholder="Monto" required>
          </div>
          <div class="money-form-row2">
            <select name="category" required>
              <option value="" disabled selected>Seleccionar categoría...</option>
              ${[...new Set([
                'Trabajo',
                'Alimentación',
                'Movilidad',
                'Hogar',
                'Salud',
                'Compras',
                'Servicios',
                'Suscripciones',
                'Ocio',
                'Ahorros',
                'Otros',
                ...txs.map((t) => t.category).filter(Boolean),
              ])]
                .map((cat) => `<option value="${esc(cat)}">${esc(cat)}</option>`)
                .join('')}
            </select>
            <input type="date" name="date" value="${today}" required>
            <button type="submit" class="btn-primary">Agregar</button>
          </div>
        </form>

        <div>
          ${
            filtered.length
              ? filtered
                  .map(
                    (t) => `
                <div class="tx-row">
                  <div style="display:flex;align-items:center;gap:10px;min-width:0">
                    <span class="tx-dot ${t.type}"></span>
                    <div style="min-width:0">
                      <div style="font-weight:500;font-size:0.86rem;word-break:break-word">${esc(t.title)}</div>
                      <div class="muted" style="font-size:0.73rem">${esc(t.category || (t.type === 'income' ? 'Trabajo' : 'General'))} · ${esc(t.date)}</div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;flex:none">
                    <span class="tx-amount ${t.type}">${t.type === 'income' ? '+' : '-'} ${fmt(t.amount)}</span>
                    <button type="button" class="icon-btn" style="width:24px;height:24px;font-size:0.75rem" data-edit-tx="${t.id}" title="Editar monto">✎</button>
                    <button type="button" class="btn-danger-text" data-del-tx="${t.id}" title="Eliminar">✕</button>
                  </div>
                </div>`
                  )
                  .join('')
              : '<p class="muted" style="padding:12px 0">No hay movimientos en este periodo.</p>'
          }
        </div>
      </section>
    </div>
  `;
}

function ensureAnnualGoals() {
  const s = store.state;
  const defaults = [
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
  ];
  if (!Array.isArray(s.annualGoals) || !s.annualGoals.length) {
    s.annualGoals = defaults;
    return s.annualGoals;
  }
  // Enrich older minimal annual goals with category/why/progress examples
  s.annualGoals.forEach((ag, idx) => {
    const fb = defaults[idx % defaults.length];
    if (!ag.categoryId) ag.categoryId = fb.categoryId;
    if (ag.why === undefined) ag.why = fb.why;
    if (ag.target === undefined) ag.target = fb.target;
    if (typeof ag.progress !== 'number') ag.progress = fb.progress;
  });
  return s.annualGoals;
}

function renderAnnualGoals() {
  const s = store.state;
  const goals = ensureAnnualGoals();
  const total = goals.length;
  const completed = goals.filter((g) => (g.progress || 0) >= 100).length;
  const avgPct = total ? Math.round(goals.reduce((a, g) => a + Math.min(100, Math.max(0, Number(g.progress) || 0)), 0) / total) : 0;

  return `
    <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:10px;margin-bottom:14px">
      <div>
        <h1 class="page-title-light">Objetivos Anuales 2027</h1>
        <span class="muted-light">Tu visión grande dividida en metas con propósito y avance real</span>
      </div>
      <button type="button" class="btn-primary" id="newAnnualGoalBtn">+ Nuevo objetivo anual</button>
    </div>

    <section class="blush-card annual-overview">
      <div class="annual-stats-row">
        <div class="annual-stat-box">
          <div class="muted">Metas 2027</div>
          <div class="annual-stat-num">${total}</div>
        </div>
        <div class="annual-stat-box">
          <div class="muted">Progreso global</div>
          <div class="annual-stat-num" style="color:#3e8a64">${avgPct}%</div>
        </div>
        <div class="annual-stat-box">
          <div class="muted">Cumplidas</div>
          <div class="annual-stat-num">${completed}</div>
        </div>
      </div>
      <div class="progress-track" style="height:9px;margin-bottom:14px">
        <div class="progress-fill" style="width:${avgPct}%;background:linear-gradient(90deg,#e093aa,#9e4a66)"></div>
      </div>
      <div class="rings-grid">
        ${s.goalCategories
          .map((cat) => {
            const catGoals = goals.filter((g) => g.categoryId === cat.id);
            const pct = catGoals.length
              ? Math.round(catGoals.reduce((a, g) => a + (Number(g.progress) || 0), 0) / catGoals.length)
              : 0;
            return renderProgressRing(pct, cat.color, cat.name, `${catGoals.length} meta(s)`);
          })
          .join('')}
      </div>
    </section>

    <div class="annual-grid">
      ${goals
        .map((g) => {
          const cat = s.goalCategories.find((c) => c.id === g.categoryId) || s.goalCategories[0];
          const linked = s.monthlyGoals.filter((m) => m.annualGoalId === g.id);
          const pct = Math.min(100, Math.max(0, Number(g.progress) || 0));
          return `
            <article class="blush-card annual-card" style="--ag-color:${cat?.color || '#9e4a66'}">
              <div class="annual-card-top">
                <span class="annual-cat-pill">
                  <span style="width:8px;height:8px;border-radius:50%;background:${cat?.color || '#9e4a66'}"></span>
                  ${esc(cat?.icon || '✦')} ${esc(cat?.name || 'General')}
                </span>
                <button type="button" class="icon-btn" style="width:26px;height:26px;font-size:0.78rem" data-edit-annual="${g.id}" title="Editar objetivo">✎</button>
              </div>
              <h3 class="card-title-serif" style="font-size:1.35rem">${esc(g.title)}</h3>
              ${g.why ? `<p class="annual-why">“${esc(g.why)}”</p>` : ''}
              ${g.target ? `<div class="muted">Meta: ${esc(g.target)}</div>` : ''}

              <div style="margin-top:4px">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;margin-bottom:4px">
                  <span class="muted">Avance</span>
                  <strong style="color:var(--wine-900)" id="agPct_${g.id}">${pct}%</strong>
                </div>
                <input type="range" class="annual-slider" min="0" max="100" step="5" value="${pct}" data-annual-slider="${g.id}">
              </div>

              ${
                linked.length
                  ? `<div class="annual-linked-chips">
                      ${linked.slice(0, 3).map((m) => `<span class="annual-linked-chip">${MONTHS_SHORT[m.month]}: ${esc(m.title)}</span>`).join('')}
                    </div>`
                  : `<span class="muted" style="font-size:0.74rem">Sin objetivos mensuales vinculados aún</span>`
              }
            </article>`;
        })
        .join('')}
    </div>
  `;
}

function openAnnualGoalModal(goal = null) {
  const s = store.state;
  const isNew = !goal;
  const data = goal || {
    title: '',
    categoryId: s.goalCategories[0]?.id || 'gcat_personal',
    why: '',
    target: '',
    progress: 0,
  };
  let draftCat = data.categoryId;

  const draw = () => {
    openModal(`
      <h2 class="card-title-serif" style="margin-bottom:12px">${isNew ? 'Nuevo objetivo anual 2027' : 'Editar objetivo anual'}</h2>
      <label class="pill-group-label" style="margin-top:0">Objetivo</label>
      <input type="text" id="agTitleInp" class="modal-underline-input" value="${esc(data.title)}" placeholder="Ej: Ahorrar para mi viaje...">

      <span class="pill-group-label">Categoría</span>
      <div class="pill-group" style="margin-bottom:12px">
        ${s.goalCategories
          .map(
            (c) =>
              `<button type="button" class="choice-pill ${draftCat === c.id ? 'selected' : ''}" data-ag-cat="${c.id}">${esc(c.name)}</button>`
          )
          .join('')}
      </div>

      <label class="pill-group-label">¿Por qué es importante para ti?</label>
      <input type="text" id="agWhyInp" style="width:100%;margin-bottom:10px" value="${esc(data.why || '')}" placeholder="Ej: Sentirme con paz y libertad...">

      <label class="pill-group-label">Meta concreta</label>
      <input type="text" id="agTargetInp" style="width:100%;margin-bottom:14px" value="${esc(data.target || '')}" placeholder="Ej: Leer 12 libros este año">

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">
        <div style="display:flex;gap:12px;align-items:center">
          <button type="button" class="btn-primary" id="agSaveBtn">Guardar</button>
          ${!isNew ? `<button type="button" class="btn-danger-text" id="agDelBtn">Eliminar</button>` : ''}
        </div>
        <button type="button" class="card-link" id="agCancelBtn">Cerrar</button>
      </div>
    `);
    document.getElementById('agTitleInp').oninput = (e) => (data.title = e.target.value);
    document.getElementById('agWhyInp').oninput = (e) => (data.why = e.target.value);
    document.getElementById('agTargetInp').oninput = (e) => (data.target = e.target.value);
    document.querySelectorAll('[data-ag-cat]').forEach((b) => {
      b.onclick = () => {
        draftCat = b.dataset.agCat;
        draw();
      };
    });
    document.getElementById('agCancelBtn').onclick = closeModal;
    if (document.getElementById('agDelBtn')) {
      document.getElementById('agDelBtn').onclick = () => {
        s.annualGoals = s.annualGoals.filter((x) => x.id !== goal.id);
        store.save();
        closeModal();
        renderApp();
        showToast('Objetivo anual eliminado');
      };
    }
    document.getElementById('agSaveBtn').onclick = () => {
      if (!data.title?.trim()) return;
      if (isNew) {
        ensureAnnualGoals().push({
          id: uid('ag'),
          title: data.title.trim(),
          categoryId: draftCat,
          why: data.why?.trim() || '',
          target: data.target?.trim() || '',
          progress: 0,
        });
      } else {
        goal.title = data.title.trim();
        goal.categoryId = draftCat;
        goal.why = data.why?.trim() || '';
        goal.target = data.target?.trim() || '';
      }
      store.save();
      closeModal();
      renderApp();
      showToast(isNew ? 'Objetivo anual creado' : 'Objetivo anual actualizado');
    };
  };
  draw();
}

function renderApp() {
  renderNav();
  const main = document.getElementById('main');
  if (currentPage === 'home') main.innerHTML = renderHome();
  else if (currentPage === 'calendar') main.innerHTML = renderCalendar();
  else if (currentPage === 'tasks') main.innerHTML = renderTasks();
  else if (currentPage === 'goals') main.innerHTML = renderGoals();
  else if (currentPage === 'notes') main.innerHTML = renderNotes();
  else if (currentPage === 'vision') main.innerHTML = renderVisionBoard();
  else if (currentPage === 'health') main.innerHTML = renderHealth();
  else if (currentPage === 'money') main.innerHTML = renderMoney();
  else if (currentPage === 'settings') main.innerHTML = renderSettings();
  else if (currentPage === 'annual') main.innerHTML = renderAnnualGoals();
  wireEvents();
}

function openEventModal(ev = null) {
  const s = store.state;
  const isNew = !ev;
  const data = ev || {
    calendarId: s.calendars[0]?.id || 'cal_personal',
    title: '',
    date: isoDate(),
    startTime: '09:00',
    endTime: '10:00',
    notes: '',
  };
  openModal(`
    <h2 class="card-title-serif" style="margin-bottom:14px">${isNew ? 'Nuevo evento' : 'Detalles del evento'}</h2>
    <form id="evModalForm" style="display:grid;gap:10px">
      <input type="text" name="title" value="${esc(data.title)}" placeholder="Título" required>
      <select name="calendarId">
        ${s.calendars.map((c) => `<option value="${c.id}" ${c.id === data.calendarId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
      <input type="date" name="date" value="${esc(data.date)}" required>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <input type="time" name="startTime" value="${esc(data.startTime)}" required>
        <input type="time" name="endTime" value="${esc(data.endTime)}" required>
      </div>
      <textarea name="notes" rows="2" placeholder="Notas...">${esc(data.notes)}</textarea>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
        ${!isNew ? `<button type="button" class="btn-danger-text" id="evDeleteBtn">Eliminar</button>` : '<span></span>'}
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-soft" id="modalCancelBtn">Cancelar</button>
          <button type="submit" class="btn-primary">Guardar</button>
        </div>
      </div>
    </form>
  `);
  document.getElementById('modalCancelBtn').onclick = closeModal;
  const delBtn = document.getElementById('evDeleteBtn');
  if (delBtn) {
    delBtn.onclick = async () => {
      if (pendingDeleteEventId !== data.id) {
        pendingDeleteEventId = data.id;
        delBtn.textContent = '¿Seguro? Toca otra vez';
        return;
      }
      store.snapshotForUndo(`Eliminar "${data.title}"`);
      store.state.events = store.state.events.filter((x) => x.id !== data.id);
      store.save();
      await store.pushEventToGoogle(data, 'DELETE');
      closeModal();
      renderApp();
      showToast('Evento eliminado', true);
    };
  }
  document.getElementById('evModalForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    if (isNew) {
      const created = { id: uid('ev'), ...fd, googleEventId: '' };
      store.snapshotForUndo(`Crear "${created.title}"`);
      store.state.events.push(created);
      store.save();
      await store.pushEventToGoogle(created, 'POST');
    } else {
      store.snapshotForUndo(`Editar "${data.title}"`);
      Object.assign(ev, fd);
      store.save();
      await store.pushEventToGoogle(ev, 'PATCH');
    }
    closeModal();
    renderApp();
    showToast('Evento guardado', true);
  };
}

function wireEvents() {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.onclick = () => {
      currentPage = el.dataset.nav;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      renderApp();
    };
  });

  document.querySelectorAll('[data-ny-act]').forEach((btn) => {
    btn.onclick = () => {
      const item = store.state.needsYou.find((n) => n.id === btn.dataset.id);
      if (!item) return;
      if (btn.dataset.nyAct === 'yes' && item.type === 'reschedule') {
        const task = store.state.tasks.find((t) => t.id === item.taskId);
        if (task) {
          store.snapshotForUndo(`Mover "${task.title}"`);
          task.dueDate = item.suggestedDate;
        }
        item.status = 'accepted';
        showToast('Tarea movida', true);
      } else {
        item.status = btn.dataset.nyAct === 'later' ? 'snoozed' : 'dismissed';
      }
      store.save();
      renderApp();
    };
  });

  document.querySelectorAll('[data-toggle-top3]').forEach((chk) => {
    chk.onchange = () => {
      const it = store.state.weeklyTop3.find((x) => x.id === chk.dataset.toggleTop3);
      if (it) {
        it.done = chk.checked;
        store.save();
        renderApp();
      }
    };
  });

  const addTop3 = document.querySelector('[data-add-top3]');
  if (addTop3) {
    addTop3.onclick = () => {
      const title = prompt('Nuevo favorito para esta semana:');
      if (!title?.trim()) return;
      store.state.weeklyTop3.push({ id: uid('top'), title: title.trim(), done: false });
      store.save();
      renderApp();
    };
  }

  const handleTaskForm = (form) => {
    form.onsubmit = (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(form));
      if (!fd.dueDate) {
        const asked = prompt('Indica la fecha límite (AAAA-MM-DD):', isoDate());
        if (!asked) return;
        fd.dueDate = asked;
      }
      store.snapshotForUndo(`Añadir "${fd.title}"`);
      store.state.tasks.push({
        id: uid('tsk'),
        title: fd.title.trim(),
        dueDate: fd.dueDate,
        priority: fd.priority || 'Media',
        recurrence: fd.recurrence || 'none',
        done: false,
      });
      store.save();
      renderApp();
      showToast('Tarea añadida', true);
    };
  };
  if (document.getElementById('homeTaskForm')) handleTaskForm(document.getElementById('homeTaskForm'));
  if (document.getElementById('mainTaskForm')) handleTaskForm(document.getElementById('mainTaskForm'));

  document.querySelectorAll('[data-toggle-task]').forEach((chk) => {
    chk.onchange = () => {
      store.toggleTask(chk.dataset.toggleTask);
      showToast('Tarea actualizada', true);
    };
  });
  document.querySelectorAll('[data-move-task]').forEach((inp) => {
    inp.onchange = () => {
      const t = store.state.tasks.find((x) => x.id === inp.dataset.moveTask);
      if (t && inp.value) {
        store.snapshotForUndo(`Mover "${t.title}"`);
        t.dueDate = inp.value;
        store.save();
        renderApp();
        showToast(`Movida al ${inp.value}`, true);
      }
    };
  });
  document.querySelectorAll('[data-del-task]').forEach((btn) => {
    btn.onclick = () => {
      const t = store.state.tasks.find((x) => x.id === btn.dataset.delTask);
      store.snapshotForUndo(`Eliminar "${t?.title}"`);
      store.state.tasks = store.state.tasks.filter((x) => x.id !== btn.dataset.delTask);
      store.save();
      renderApp();
      showToast('Tarea eliminada', true);
    };
  });
  document.querySelectorAll('[data-task-filter]').forEach((b) => {
    b.onclick = () => {
      taskFilter = b.dataset.taskFilter;
      renderApp();
    };
  });

  // Goals
  document.querySelectorAll('[data-goal-month]').forEach((b) => {
    b.onclick = () => {
      selectedGoalMonth = Number(b.dataset.goalMonth);
      renderApp();
    };
  });
  document.querySelectorAll('[data-add-goal]').forEach((b) => {
    b.onclick = () => {
      const title = prompt(`Nuevo objetivo para ${MONTHS_ES[selectedGoalMonth]}:`);
      if (!title?.trim()) return;
      store.state.monthlyGoals.push({
        id: uid('mg'),
        month: selectedGoalMonth,
        year: 2027,
        categoryId: b.dataset.addGoal,
        title: title.trim(),
        status: 'open',
        annualGoalId: '',
      });
      store.save();
      renderApp();
    };
  });
  document.querySelectorAll('[data-open-goal]').forEach((el) => {
    el.onclick = () => {
      const g = store.state.monthlyGoals.find((x) => x.id === el.dataset.openGoal);
      if (g) openGoalModal(g);
    };
  });

  // Notes
  document.querySelectorAll('[data-pick-note-color]').forEach((b) => {
    b.onclick = () => {
      composerColor = b.dataset.pickNoteColor;
      document.querySelectorAll('[data-pick-note-color]').forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
    };
  });
  const createNote = (asChecklist) => {
    const form = document.getElementById('quickNoteForm');
    if (!form) return;
    const fd = Object.fromEntries(new FormData(form));
    if (!fd.title.trim() && !fd.body.trim()) return;
    const lines = fd.body.split('\n').map((l) => l.trim()).filter(Boolean);
    store.state.notes.unshift({
      id: uid('note'),
      title: fd.title.trim() || 'Nota',
      body: asChecklist ? '' : fd.body,
      isChecklist: asChecklist,
      items: asChecklist ? lines.map((text) => ({ id: uid('ni'), text, done: false })) : [],
      color: composerColor,
      pinned: false,
      project: fd.project || '',
      tags: [],
      deletedAt: null,
      updatedAt: new Date().toISOString(),
    });
    store.save();
    renderApp();
  };
  const qnForm = document.getElementById('quickNoteForm');
  if (qnForm) {
    qnForm.onsubmit = (e) => {
      e.preventDefault();
      createNote(false);
    };
    document.getElementById('saveAsChecklistBtn').onclick = () => createNote(true);
  }
  document.querySelectorAll('[data-proj-filter]').forEach((b) => {
    b.onclick = () => {
      noteView = 'active';
      noteProjectFilter = b.dataset.projFilter;
      renderApp();
    };
  });
  document.querySelectorAll('[data-tag-filter]').forEach((b) => {
    b.onclick = () => {
      noteTagFilter = noteTagFilter === b.dataset.tagFilter ? '' : b.dataset.tagFilter;
      renderApp();
    };
  });
  document.querySelectorAll('[data-note-view]').forEach((b) => {
    b.onclick = () => {
      noteView = b.dataset.noteView;
      renderApp();
    };
  });
  const nSearch = document.getElementById('noteSearchInput');
  if (nSearch) {
    nSearch.oninput = () => {
      noteSearch = nSearch.value;
      renderApp();
      const el = document.getElementById('noteSearchInput');
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    };
  }
  const nSort = document.getElementById('noteSortBtn');
  if (nSort) {
    nSort.onclick = () => {
      noteSort = noteSort === 'newest' ? 'manual' : 'newest';
      renderApp();
    };
  }
  document.querySelectorAll('[data-note-edit]').forEach((el) => {
    el.oninput = () => {
      const n = store.state.notes.find((x) => x.id === el.dataset.noteEdit);
      if (n) {
        n[el.dataset.field] = el.value;
        n.updatedAt = new Date().toISOString();
        store.save();
      }
    };
  });
  document.querySelectorAll('[data-note-chk]').forEach((chk) => {
    chk.onchange = () => {
      const n = store.state.notes.find((x) => x.id === chk.dataset.noteChk);
      const it = n?.items?.find((x) => x.id === chk.dataset.itemId);
      if (it) {
        it.done = chk.checked;
        store.save();
        renderApp();
      }
    };
  });
  document.querySelectorAll('[data-note-add-item]').forEach((inp) => {
    inp.onkeydown = (e) => {
      if (e.key === 'Enter' && inp.value.trim()) {
        e.preventDefault();
        const n = store.state.notes.find((x) => x.id === inp.dataset.noteAddItem);
        if (n) {
          n.items.push({ id: uid('ni'), text: inp.value.trim(), done: false });
          store.save();
          renderApp();
        }
      }
    };
  });
  document.querySelectorAll('[data-note-pin]').forEach((b) => {
    b.onclick = () => {
      const n = store.state.notes.find((x) => x.id === b.dataset.notePin);
      if (n) {
        n.pinned = !n.pinned;
        store.save();
        renderApp();
      }
    };
  });
  document.querySelectorAll('[data-note-del]').forEach((b) => {
    b.onclick = () => {
      const n = store.state.notes.find((x) => x.id === b.dataset.noteDel);
      if (n) {
        n.deletedAt = new Date().toISOString();
        store.save();
        renderApp();
        showToast('Movida a Eliminadas recientemente');
      }
    };
  });
  document.querySelectorAll('[data-note-restore]').forEach((b) => {
    b.onclick = () => {
      const n = store.state.notes.find((x) => x.id === b.dataset.noteRestore);
      if (n) {
        n.deletedAt = null;
        store.save();
        renderApp();
      }
    };
  });
  document.querySelectorAll('[data-note-purge]').forEach((b) => {
    b.onclick = () => {
      store.state.notes = store.state.notes.filter((x) => x.id !== b.dataset.notePurge);
      store.save();
      renderApp();
    };
  });

  // Calendar
  if (document.getElementById('calToggleView')) {
    document.getElementById('calToggleView').onclick = () => {
      calView = calView === 'week' ? 'month' : 'week';
      calOffset = 0;
      renderApp();
    };
    document.getElementById('calPrev').onclick = () => { calOffset--; renderApp(); };
    document.getElementById('calToday').onclick = () => { calOffset = 0; renderApp(); };
    document.getElementById('calNext').onclick = () => { calOffset++; renderApp(); };
    document.getElementById('calNewEvBtn').onclick = () => openEventModal();
    document.getElementById('calUndoBtn').onclick = () => {
      const lbl = store.undo();
      if (lbl) showToast(`Deshecho: ${lbl}`);
    };
    document.getElementById('gcalSyncBtn').onclick = async () => {
      try {
        await store.connectGoogleCalendar();
        showToast('Google Calendar sincronizado');
      } catch (err) {
        showToast(err.message);
      }
    };
  }
  document.querySelectorAll('[data-toggle-cal]').forEach((b) => {
    b.onclick = () => {
      const c = store.state.calendars.find((x) => x.id === b.dataset.toggleCal);
      if (c) { c.visible = !c.visible; store.save(); renderApp(); }
    };
  });
  document.querySelectorAll('[data-open-ev]').forEach((el) => {
    el.onclick = () => {
      const ev = store.state.events.find((x) => x.id === el.dataset.openEv);
      if (ev) openEventModal(ev);
    };
  });
  document.querySelectorAll('[data-drag-ev]').forEach((el) => {
    el.ondragstart = (e) => e.dataTransfer.setData('text/plain', el.dataset.dragEv);
  });
  document.querySelectorAll('.wg-slot').forEach((slot) => {
    slot.ondragover = (e) => { e.preventDefault(); slot.classList.add('drag-over'); };
    slot.ondragleave = () => slot.classList.remove('drag-over');
    slot.ondrop = async (e) => {
      e.preventDefault();
      slot.classList.remove('drag-over');
      const ev = store.state.events.find((x) => x.id === e.dataTransfer.getData('text/plain'));
      if (!ev) return;
      store.snapshotForUndo(`Mover "${ev.title}"`);
      const dur = Math.max(1, parseInt(ev.endTime.slice(0, 2), 10) - parseInt(ev.startTime.slice(0, 2), 10));
      const newH = parseInt(slot.dataset.dropHour, 10);
      ev.date = slot.dataset.dropDate;
      ev.startTime = `${String(newH).padStart(2, '0')}:00`;
      ev.endTime = `${String(Math.min(23, newH + dur)).padStart(2, '0')}:00`;
      store.save();
      await store.pushEventToGoogle(ev, 'PATCH');
      renderApp();
      showToast(`Movido a ${ev.date} ${ev.startTime}`, true);
    };
  });

  // Vision
  const vu = document.getElementById('visionUpload');
  if (vu) {
    vu.onchange = async () => {
      for (const file of vu.files) {
        const reader = new FileReader();
        reader.onload = async () => {
          let url = reader.result;
          try {
            const res = await fetch('/api/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ filename: file.name, dataUrl: reader.result }),
            });
            if (res.ok) url = (await res.json()).url;
          } catch {}
          store.state.visionBoard.push({ id: uid('vis'), title: file.name, url, fit: 'cover' });
          store.save();
          renderApp();
        };
        reader.readAsDataURL(file);
      }
    };
  }
  document.querySelectorAll('[data-vis-fit]').forEach((b) => {
    b.onclick = () => {
      const p = store.state.visionBoard.find((x) => x.id === b.dataset.visFit);
      if (p) { p.fit = p.fit === 'contain' ? 'cover' : 'contain'; store.save(); renderApp(); }
    };
  });
  document.querySelectorAll('[data-vis-del]').forEach((b) => {
    b.onclick = () => {
      store.state.visionBoard = store.state.visionBoard.filter((x) => x.id !== b.dataset.visDel);
      store.save();
      renderApp();
    };
  });

  // Settings
  if (document.getElementById('setUserName')) {
    document.getElementById('setUserName').oninput = (e) => { store.state.userName = e.target.value; store.save(); };
    document.getElementById('setGoogleClient').oninput = (e) => { store.state.settings.googleClientId = e.target.value; store.save(); };
    document.getElementById('runWeekdayReviewBtn').onclick = async () => {
      await store.persistNow();
      const res = await fetch('/api/chief-of-staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'weekday' }) });
      if (res.ok) { store.state = (await res.json()).state; renderApp(); showToast('Revisión L-V ejecutada'); }
    };
    document.getElementById('runSundayReviewBtn').onclick = async () => {
      await store.persistNow();
      const res = await fetch('/api/chief-of-staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'sunday' }) });
      if (res.ok) { store.state = (await res.json()).state; renderApp(); showToast('Revisión dominical ejecutada'); }
    };
  }
  if (document.getElementById('taskUndoBtn')) {
    document.getElementById('taskUndoBtn').onclick = () => {
      const lbl = store.undo();
      if (lbl) showToast(`Deshecho: ${lbl}`);
    };
  }

  // Salud: meals, animated water glass, workouts
  document.querySelectorAll('[data-meal-dot]').forEach((btn) => {
    btn.onclick = () => {
      const h = ensureHealth();
      const d = btn.dataset.mealDot;
      const k = btn.dataset.mealKey;
      h.mealsLog[d] = h.mealsLog[d] || {};
      h.mealsLog[d][k] = !h.mealsLog[d][k];
      store.save();
      renderApp();
    };
  });
  document.querySelectorAll('[data-meal-time]').forEach((inp) => {
    inp.onchange = () => {
      const h = ensureHealth();
      h.mealTimes[inp.dataset.mealTime] = inp.value;
      store.save();
    };
  });

  const addWater = (delta) => {
    const h = ensureHealth();
    const prev = h.waterGlassesWeek || 0;
    h.waterGlassesWeek = Math.max(0, Math.min(h.waterTargetWeekly || 56, prev + delta));
    store.save();

    const btn = document.getElementById('waterGlassBtn');
    const levelGroup = btn?.querySelector('.water-level-group');
    const target = Math.max(1, h.waterTargetWeekly || 56);
    const pct = Math.min(100, Math.round((h.waterGlassesWeek / target) * 100));
    const newTranslateY = Math.round(136 * (1 - pct / 100));

    // Animate in-place without tearing down SVG DOM so pouring, splash & slosh play smoothly
    if (levelGroup) levelGroup.style.transform = `translateY(${newTranslateY}px)`;
    const pctEl = document.querySelector('.water-pct');
    const cntEl = document.querySelector('.water-count');
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (cntEl) cntEl.textContent = `${h.waterGlassesWeek} / ${target} vasos`;

    if (btn && delta > 0) {
      btn.classList.remove('is-pouring');
      void btn.offsetWidth;
      btn.classList.add('is-pouring');
    }
    if (h.waterGlassesWeek >= target && prev < target) {
      showToast('¡Felicidades! Llenaste tu vaso semanal al 100%');
    }
    setTimeout(() => renderApp(), delta > 0 ? 720 : 180);
  };
  if (document.getElementById('waterGlassBtn')) {
    document.getElementById('waterGlassBtn').onclick = () => addWater(1);
    document.getElementById('waterAddBtn').onclick = () => addWater(1);
    document.getElementById('waterSubBtn').onclick = () => addWater(-1);
    document.getElementById('waterResetBtn').onclick = () => {
      const h = ensureHealth();
      h.waterGlassesWeek = 0;
      store.save();
      renderApp();
      showToast('Vaso semanal reiniciado');
    };
  }

  document.querySelectorAll('[data-toggle-workout]').forEach((card) => {
    card.onclick = () => {
      const h = ensureHealth();
      const wk = h.workoutsWeek.find((w) => w.id === card.dataset.toggleWorkout);
      if (wk) {
        wk.done = !wk.done;
        store.save();
        renderApp();
        if (h.workoutsWeek.filter((w) => w.done).length >= (h.workoutTargetWeekly || 3)) {
          showToast('¡Completaste tus 3 sesiones de ejercicio esta semana!');
        }
      }
    };
  });
  document.querySelectorAll('[data-workout-type]').forEach((inp) => {
    inp.oninput = () => {
      const h = ensureHealth();
      const wk = h.workoutsWeek.find((w) => w.id === inp.dataset.workoutType);
      if (wk) { wk.type = inp.value; store.save(); }
    };
  });
  document.querySelectorAll('[data-workout-day]').forEach((sel) => {
    sel.onchange = () => {
      const h = ensureHealth();
      const wk = h.workoutsWeek.find((w) => w.id === sel.dataset.workoutDay);
      if (wk) { wk.day = sel.value; store.save(); }
    };
  });

  // Dinero: piggy bank coin drop + income/expense ledger
  const dropCoin = (delta) => {
    const f = ensureFinance();
    const cur = f.currency || 'S/';
    const goal = Math.max(1, Number(f.weeklySavingsGoal) || 150);
    const prev = Math.max(0, Number(f.weeklySavingsAmount) || 0);
    f.weeklySavingsAmount = Math.max(0, prev + delta);
    store.save();

    const pct = Math.min(100, Math.round((f.weeklySavingsAmount / goal) * 100));
    const pctEl = document.getElementById('piggyPctLabel');
    const cntEl = document.getElementById('piggyCountLabel');
    const barEl = document.getElementById('piggyBarFill');
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (cntEl) cntEl.textContent = `${cur} ${f.weeklySavingsAmount.toFixed(2)} / ${cur} ${goal.toFixed(2)} ahorrados esta semana`;
    if (barEl) barEl.style.width = `${pct}%`;

    const btn = document.getElementById('piggyBankBtn');
    if (btn && delta > 0) {
      btn.classList.remove('is-saving');
      void btn.offsetWidth;
      btn.classList.add('is-saving');
    }
    if (f.weeklySavingsAmount >= goal && prev < goal) {
      showToast('¡Meta de ahorro semanal cumplida! 🎉');
    }
    setTimeout(() => renderApp(), delta > 0 ? 780 : 120);
  };

  if (document.getElementById('piggyBankBtn')) {
    const f = ensureFinance();
    const step = () => Math.max(1, Number(f.coinStep) || 10);
    document.getElementById('piggyBankBtn').onclick = () => dropCoin(step());
    document.getElementById('piggyAddBtn').onclick = () => dropCoin(step());
    document.getElementById('piggySubBtn').onclick = () => dropCoin(-step());
    document.getElementById('piggyResetBtn').onclick = () => {
      f.weeklySavingsAmount = 0;
      store.save();
      renderApp();
      showToast('Chanchito semanal reiniciado');
    };
    document.getElementById('piggyGoalInput').onchange = (e) => {
      f.weeklySavingsGoal = Math.max(1, Number(e.target.value) || 150);
      store.save();
      renderApp();
    };
    document.getElementById('piggyStepInput').onchange = (e) => {
      f.coinStep = Math.max(1, Number(e.target.value) || 10);
      store.save();
      renderApp();
    };
  }

  document.querySelectorAll('[data-money-filter]').forEach((b) => {
    b.onclick = () => {
      moneyFilter = b.dataset.moneyFilter;
      renderApp();
    };
  });

  const moneyForm = document.getElementById('moneyForm');
  if (moneyForm) {
    moneyForm.onsubmit = (e) => {
      e.preventDefault();
      const f = ensureFinance();
      const fd = Object.fromEntries(new FormData(moneyForm));
      const amount = Number(fd.amount);
      if (!fd.title?.trim() || !(amount > 0)) return;
      f.transactions.unshift({
        id: uid('tx'),
        type: fd.type === 'income' ? 'income' : 'expense',
        title: fd.title.trim(),
        amount,
        category: fd.category?.trim() || (fd.type === 'income' ? 'Trabajo' : 'General'),
        date: fd.date || isoDate(),
      });
      store.save();
      renderApp();
      showToast(fd.type === 'income' ? 'Ganancia registrada' : 'Gasto registrado');
    };
  }

  document.querySelectorAll('[data-edit-tx]').forEach((b) => {
    b.onclick = () => {
      const f = ensureFinance();
      const tx = f.transactions.find((x) => x.id === b.dataset.editTx);
      if (!tx) return;
      openModal(`
        <h2 class="card-title-serif" style="margin-bottom:12px">Editar movimiento</h2>
        <form id="editTxForm" style="display:grid;gap:10px">
          <label class="pill-group-label" style="margin:0">Descripción</label>
          <input type="text" name="title" value="${esc(tx.title)}" required>
          <label class="pill-group-label" style="margin:0">Monto (${esc(f.currency || 'S/')})</label>
          <input type="number" name="amount" min="0.01" step="0.01" value="${tx.amount}" required>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px">
            <button type="button" class="btn-soft" id="editTxCancel">Cancelar</button>
            <button type="submit" class="btn-primary">Guardar</button>
          </div>
        </form>
      `);
      document.getElementById('editTxCancel').onclick = closeModal;
      document.getElementById('editTxForm').onsubmit = (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target));
        const val = Number(fd.amount);
        if (!(val > 0)) return;
        tx.title = fd.title.trim() || tx.title;
        tx.amount = val;
        store.save();
        closeModal();
        renderApp();
        showToast('Movimiento actualizado');
      };
    };
  });

  document.querySelectorAll('[data-edit-kpi]').forEach((card) => {
    card.onclick = () => {
      const f = ensureFinance();
      const kind = card.dataset.editKpi;
      const cur = f.currency || 'S/';
      const today = isoDate();
      const curMonthPrefix = today.slice(0, 7);
      const weekSet = new Set(getWeekDates(0));
      const txs = f.transactions || [];
      const sumBy = (arr, type) => arr.filter((t) => t.type === type).reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
      const weekExpenses = sumBy(txs.filter((t) => weekSet.has(t.date)), 'expense');
      const monthExpenses = sumBy(txs.filter((t) => (t.date || '').startsWith(curMonthPrefix)), 'expense');
      const monthIncome = sumBy(txs.filter((t) => (t.date || '').startsWith(curMonthPrefix)), 'income');
      const balance = monthIncome - monthExpenses;

      const meta = {
        income: { title: 'Ganancias del mes', val: monthIncome, min: 0 },
        weekExp: { title: 'Gastos semanales', val: weekExpenses, min: 0 },
        monthExp: { title: 'Gastos del mes', val: monthExpenses, min: 0 },
        balance: { title: 'Balance mensual', val: balance, min: -999999 },
      }[kind];

      openModal(`
        <h2 class="card-title-serif" style="margin-bottom:8px">Cambiar ${esc(meta.title)}</h2>
        <p class="muted" style="margin-bottom:12px">Escribe el nuevo monto exacto (${esc(cur)}). Se ajustará automáticamente en tus movimientos y balance.</p>
        <form id="editKpiForm" style="display:grid;gap:10px">
          <input type="number" name="value" min="${meta.min}" step="0.01" value="${meta.val.toFixed(2)}" required style="font-size:1.15rem;font-weight:600">
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px">
            <button type="button" class="btn-soft" id="editKpiCancel">Cancelar</button>
            <button type="submit" class="btn-primary">Guardar monto</button>
          </div>
        </form>
      `);
      document.getElementById('editKpiCancel').onclick = closeModal;
      document.getElementById('editKpiForm').onsubmit = (e) => {
        e.preventDefault();
        const target = Number(new FormData(e.target).get('value'));
        if (Number.isNaN(target)) return;

        if (kind === 'income') {
          f.transactions = txs.filter((t) => !(t.type === 'income' && (t.date || '').startsWith(curMonthPrefix)));
          if (target > 0) {
            f.transactions.unshift({ id: uid('tx'), type: 'income', title: 'Ganancias del mes', amount: target, category: 'Trabajo', date: today });
          }
        } else if (kind === 'weekExp') {
          f.transactions = txs.filter((t) => !(t.type === 'expense' && weekSet.has(t.date)));
          if (target > 0) {
            f.transactions.unshift({ id: uid('tx'), type: 'expense', title: 'Gastos semanales', amount: target, category: 'Otros', date: today });
          }
        } else if (kind === 'monthExp') {
          f.transactions = txs.filter((t) => !(t.type === 'expense' && (t.date || '').startsWith(curMonthPrefix)));
          if (target > 0) {
            f.transactions.unshift({ id: uid('tx'), type: 'expense', title: 'Gastos del mes', amount: target, category: 'Otros', date: today });
          }
        } else if (kind === 'balance') {
          const desiredIncome = Math.max(0, target + monthExpenses);
          f.transactions = txs.filter((t) => !(t.type === 'income' && (t.date || '').startsWith(curMonthPrefix)));
          if (desiredIncome > 0) {
            f.transactions.unshift({ id: uid('tx'), type: 'income', title: 'Ganancias del mes (ajustado)', amount: desiredIncome, category: 'Trabajo', date: today });
          }
        }

        store.save();
        closeModal();
        renderApp();
        showToast(`${meta.title} actualizado`);
      };
    };
  });

  document.querySelectorAll('[data-del-tx]').forEach((b) => {
    b.onclick = () => {
      const f = ensureFinance();
      f.transactions = f.transactions.filter((x) => x.id !== b.dataset.delTx);
      store.save();
      renderApp();
      showToast('Movimiento eliminado');
    };
  });

  // Objetivos Anuales 2027
  if (document.getElementById('newAnnualGoalBtn')) {
    document.getElementById('newAnnualGoalBtn').onclick = () => openAnnualGoalModal(null);
  }
  document.querySelectorAll('[data-edit-annual]').forEach((b) => {
    b.onclick = () => {
      const g = ensureAnnualGoals().find((x) => x.id === b.dataset.editAnnual);
      if (g) openAnnualGoalModal(g);
    };
  });
  document.querySelectorAll('[data-annual-slider]').forEach((sl) => {
    sl.oninput = () => {
      const g = ensureAnnualGoals().find((x) => x.id === sl.dataset.annualSlider);
      if (!g) return;
      g.progress = Number(sl.value);
      const lbl = document.getElementById(`agPct_${g.id}`);
      if (lbl) lbl.textContent = `${g.progress}%`;
      store.save();
    };
    sl.onchange = () => renderApp();
  });
}

// Chat Drawer
const chatDrawer = document.getElementById('chatDrawer');
const chatMessages = document.getElementById('chatMessages');
function appendMsg(role, text, proposal = null) {
  const m = document.createElement('div');
  m.className = `chat-msg ${role}`;
  m.innerHTML = `<div style="white-space:pre-line">${esc(text)}</div>`;
  if (proposal) {
    const p = document.createElement('div');
    p.className = 'chat-proposal';
    const b = document.createElement('button');
    b.className = 'btn-primary';
    b.textContent = `Confirmar: ${proposal.label}`;
    b.onclick = () => {
      applyProposedAction(store, proposal.action);
      b.disabled = true;
      b.textContent = '✓ Aplicado';
      renderApp();
    };
    p.appendChild(b);
    m.appendChild(p);
  }
  chatMessages.appendChild(m);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}
document.getElementById('chatFab').onclick = () => {
  chatDrawer.hidden = !chatDrawer.hidden;
  if (!chatDrawer.hidden && !chatMessages.children.length) {
    appendMsg('bot', 'Hola, soy Sasha IA. Leo tus tareas, calendario, objetivos y notas antes de responder. Nunca cambiaré nada sin tu confirmación.');
  }
};
document.getElementById('chatClose').onclick = () => { chatDrawer.hidden = true; };
document.querySelectorAll('#chatChips .chip-btn').forEach((c) => {
  c.onclick = () => {
    appendMsg('user', c.dataset.prompt);
    const r = answerWithPlannerContext(store.state, c.dataset.prompt);
    appendMsg('bot', r.text, r.proposal);
  };
});
document.getElementById('chatForm').onsubmit = (e) => {
  e.preventDefault();
  const inp = document.getElementById('chatInput');
  const text = inp.value.trim();
  if (!text) return;
  inp.value = '';
  appendMsg('user', text);
  const r = answerWithPlannerContext(store.state, text);
  appendMsg('bot', r.text, r.proposal);
};

store.subscribe(() => renderApp());
store.load();
