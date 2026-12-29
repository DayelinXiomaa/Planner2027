import { isoDate, addDays, uid } from './store.js';

function dayLoad(state, dateStr) {
  const tasks = state.tasks.filter((t) => !t.done && t.dueDate === dateStr).length;
  const events = state.events.filter((e) => e.date === dateStr).length;
  return tasks + events;
}

function findLightestDay(state, startOffset = 1, maxOffset = 7) {
  const today = isoDate();
  let bestDay = addDays(today, startOffset);
  let bestLoad = Infinity;
  for (let i = startOffset; i <= maxOffset; i++) {
    const cand = addDays(today, i);
    const load = dayLoad(state, cand);
    if (load < bestLoad) {
      bestLoad = load;
      bestDay = cand;
    }
  }
  return { date: bestDay, load: bestLoad };
}

function formatShortDate(dateStr) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
}

export function answerWithPlannerContext(state, rawQuery) {
  const q = rawQuery.trim();
  const lower = q.toLowerCase();
  const today = isoDate();
  const currentMonth = new Date().getMonth();

  // Read all 4 sources before answering
  const openTasks = state.tasks.filter((t) => !t.done);
  const dueTodayOrLate = openTasks.filter((t) => t.dueDate <= today);
  const todayEvents = state.events.filter((e) => e.date === today);
  const openGoals = state.monthlyGoals.filter((g) => g.month === currentMonth && g.status === 'open');
  const activeNotes = state.notes.filter((n) => !n.deletedAt);

  // 1. "¿Cómo es mi semana?"
  if (lower.includes('semana')) {
    const lines = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      const tCount = openTasks.filter((t) => t.dueDate === d).length;
      const eCount = state.events.filter((e) => e.date === d).length;
      lines.push(`• ${formatShortDate(d)}: ${eCount} evento(s) y ${tCount} tarea(s)`);
    }
    return {
      text: `Revisé tus ${state.events.length} eventos, ${openTasks.length} tareas abiertas, ${openGoals.length} objetivos del mes y ${activeNotes.length} notas:\n\n${lines.join('\n')}`,
      proposal: null,
    };
  }

  // 2. "¿Qué debería dejar hoy?" / qué mover
  if (lower.includes('dejar hoy') || lower.includes('qué mover') || lower.includes('que mover') || lower.includes('posponer')) {
    const flexible = dueTodayOrLate
      .filter((t) => t.priority !== 'Alta')
      .sort((a, b) => (a.priority === 'Baja' ? -1 : 1));

    if (!flexible.length) {
      return {
        text: `Hoy tienes ${dueTodayOrLate.length} tarea(s) y ${todayEvents.length} evento(s). Todas tus tareas de hoy son de prioridad Alta o no hay pendientes flexibles para mover.`,
        proposal: null,
      };
    }

    const pick = flexible[0];
    const target = findLightestDay(state, 1, 7);
    return {
      text: `De tus ${dueTodayOrLate.length} tareas pendientes para hoy, "${pick.title}" tiene prioridad ${pick.priority} y puede esperar. El día más despejado es el ${formatShortDate(target.date)} (${target.load} elementos).`,
      proposal: {
        label: `Mover "${pick.title}" al ${formatShortDate(target.date)}`,
        action: { type: 'move_task', taskId: pick.id, newDate: target.date },
      },
    };
  }

  // 3. Resumen de objetivos
  if (lower.includes('objetivo')) {
    if (!openGoals.length) {
      return { text: 'No tienes objetivos abiertos este mes.', proposal: null };
    }
    return {
      text: `Tienes ${openGoals.length} objetivo(s) abiertos este mes:\n` + openGoals.map((g) => `• ${g.title}`).join('\n'),
      proposal: null,
    };
  }

  // 4. Proposal: Add task ("añade", "agrega", "crea")
  if (lower.startsWith('añade ') || lower.startsWith('agrega ') || lower.startsWith('crea ')) {
    const title = q.replace(/^(añade|agrega|crea)\s+(la tarea|tarea)?\s*/i, '').trim();
    if (!title) {
      return { text: 'Dime el nombre de la tarea que quieres añadir.', proposal: null };
    }
    const targetDate = lower.includes('mañana') ? addDays(today, 1) : today;
    return {
      text: `Puedo añadir la tarea "${title}" para el ${formatShortDate(targetDate)} con prioridad Media. Confirma si quieres aplicarlo:`,
      proposal: {
        label: `Añadir "${title}" (${formatShortDate(targetDate)})`,
        action: { type: 'add_task', title, dueDate: targetDate, priority: 'Media' },
      },
    };
  }

  // 5. Proposal: Complete task ("termina", "marca", "completa")
  if (lower.startsWith('termina ') || lower.startsWith('completa ') || lower.startsWith('marca ')) {
    const needle = q.replace(/^(termina|completa|marca)\s+(la tarea)?\s*/i, '').replace(/["']/g, '').trim().toLowerCase();
    const match = openTasks.find((t) => t.title.toLowerCase().includes(needle));
    if (!match) {
      return {
        text: `No encontré ninguna tarea abierta que coincida con "${needle}". No haré cambios ni adivinaré.`,
        proposal: null,
      };
    }
    return {
      text: `Encontré "${match.title}". Toca el botón para marcarla como hecha:`,
      proposal: {
        label: `Marcar como hecha: "${match.title}"`,
        action: { type: 'complete_task', taskId: match.id },
      },
    };
  }

  // 6. Proposal: Move specific task ("mueve X a Y")
  if (lower.startsWith('mueve ') || lower.startsWith('mover ')) {
    const needle = q.replace(/^(mueve|mover)\s+/i, '').split(/\s+(?:al|para|a)\s+/i)[0].replace(/["']/g, '').trim().toLowerCase();
    const match = openTasks.find((t) => t.title.toLowerCase().includes(needle));
    if (!match) {
      return {
        text: `No encontré ninguna tarea abierta llamada "${needle}". Verifica el nombre exacto en Tareas.`,
        proposal: null,
      };
    }
    const target = findLightestDay(state, 1, 7);
    return {
      text: `Encontré "${match.title}". Puedo moverla al ${formatShortDate(target.date)} (día con menor carga).`,
      proposal: {
        label: `Mover "${match.title}" al ${formatShortDate(target.date)}`,
        action: { type: 'move_task', taskId: match.id, newDate: target.date },
      },
    };
  }

  // Default contextual summary
  return {
    text: `Contexto actual leído: ${dueTodayOrLate.length} tarea(s) para hoy, ${todayEvents.length} evento(s) hoy, ${openGoals.length} objetivo(s) del mes abiertos y ${activeNotes.length} nota(s).\n\nPuedes pedirme que añada, mueva o complete una tarea, o preguntarme "¿Cómo es mi semana?" o "¿Qué debería dejar hoy?".`,
    proposal: null,
  };
}

export function applyProposedAction(store, action) {
  if (!action) return;
  if (action.type === 'add_task') {
    store.snapshotForUndo(`Añadir "${action.title}"`);
    store.state.tasks.push({
      id: uid('tsk'),
      title: action.title,
      dueDate: action.dueDate,
      priority: action.priority || 'Media',
      recurrence: 'none',
      done: false,
    });
  } else if (action.type === 'complete_task') {
    store.toggleTask(action.taskId);
    return;
  } else if (action.type === 'move_task') {
    const task = store.state.tasks.find((t) => t.id === action.taskId);
    if (!task) return;
    store.snapshotForUndo(`Mover "${task.title}"`);
    task.dueDate = action.newDate;
  }
  store.save();
  store.notify();
}
