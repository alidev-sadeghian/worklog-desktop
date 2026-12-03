const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

let dataFilePath = null;
let jalaliDateCache = new Map();
let memoryData = {
    itemsByDate: {}, // { "2026-11-23": [ { id, content, created_at } ] }
    alarms: [],      // [ { id, time, recurrence, custom_days, message, is_active, last_triggered_date } ]
    todos: [],       // [ { id, title, completed, created_at } ]
    notes: []        // [ { id, title, contentHtml, previewText, created_at, updated_at } ]
};

function generateUniqueId() {
    return `${Date.now()}-${randomUUID().slice(0, 8)}`;
}

function sanitizeData() {
    let modified = false;
    const seenIds = new Set();

    for (const [date, list] of Object.entries(memoryData.itemsByDate)) {
        if (Array.isArray(list)) {
            list.forEach((item) => {
                const idStr = String(item.id || '');
                if (!idStr || seenIds.has(idStr)) {
                    item.id = generateUniqueId();
                    modified = true;
                }
                seenIds.add(String(item.id));
            });
        }
    }

    if (Array.isArray(memoryData.alarms)) {
        memoryData.alarms.forEach((alarm) => {
            const idStr = String(alarm.id || '');
            if (!idStr || seenIds.has(idStr)) {
                alarm.id = generateUniqueId();
                modified = true;
            }
            seenIds.add(String(alarm.id));
        });
    }

    if (Array.isArray(memoryData.todos)) {
        memoryData.todos.forEach((todo) => {
            const idStr = String(todo.id || '');
            if (!idStr || seenIds.has(idStr)) {
                todo.id = generateUniqueId();
                modified = true;
            }
            seenIds.add(String(todo.id));
        });
    }

    if (Array.isArray(memoryData.notes)) {
        memoryData.notes.forEach((note) => {
            const idStr = String(note.id || '');
            if (!idStr || seenIds.has(idStr)) {
                note.id = generateUniqueId();
                modified = true;
            }
            seenIds.add(String(note.id));
        });
    }

    if (modified) {
        saveStore();
    }
}

function initStore(userDataPath) {
    if (!fs.existsSync(userDataPath)) {
        fs.mkdirSync(userDataPath, { recursive: true });
    }
    dataFilePath = path.join(userDataPath, 'worklog-data.json');

    if (fs.existsSync(dataFilePath)) {
        try {
            const raw = fs.readFileSync(dataFilePath, 'utf8');
            const parsed = JSON.parse(raw);
            memoryData.itemsByDate = parsed.itemsByDate || {};
            memoryData.alarms = parsed.alarms || [];
            memoryData.todos = parsed.todos || [];
            memoryData.notes = parsed.notes || [];
            sanitizeData();
        } catch (e) {
            console.error('Failed to parse existing data file:', e);
        }
    } else {
        saveStore();
    }
}

function saveStore() {
    if (!dataFilePath) return;
    try {
        // Compact JSON (no pretty-print whitespace) for ~2x faster serialization & smaller disk writes
        fs.writeFileSync(dataFilePath, JSON.stringify(memoryData), 'utf8');
    } catch (e) {
        console.error('Failed to save data file:', e);
    }
}

// ------------------- Diary Worklog Items -------------------
function getItems(dateStr) {
    return memoryData.itemsByDate[dateStr] || [];
}

function addItem(dateStr, content) {
    if (!memoryData.itemsByDate[dateStr]) {
        memoryData.itemsByDate[dateStr] = [];
    }

    const newItem = {
        id: generateUniqueId(),
        content: content.trim(),
        completed: false,
        created_at: new Date().toISOString()
    };

    memoryData.itemsByDate[dateStr].push(newItem);
    saveStore();
    return newItem;
}

function deleteItem(id, dateStr) {
    if (!memoryData.itemsByDate[dateStr]) {
        return 0;
    }

    memoryData.itemsByDate[dateStr] = memoryData.itemsByDate[dateStr].filter(item => String(item.id) !== String(id));
    if (memoryData.itemsByDate[dateStr].length === 0) {
        delete memoryData.itemsByDate[dateStr];
    }
    saveStore();
    return memoryData.itemsByDate[dateStr] ? memoryData.itemsByDate[dateStr].length : 0;
}

function updateItem(id, dateStr, content) {
    const list = memoryData.itemsByDate[dateStr];
    if (!list) return null;

    const item = list.find(it => String(it.id) === String(id));
    if (!item) return null;

    const trimmed = String(content || '').trim();
    if (!trimmed) return null;

    item.content = trimmed;
    item.updated_at = new Date().toISOString();
    saveStore();
    return item;
}

function toggleItem(id, dateStr) {
    const list = memoryData.itemsByDate[dateStr];
    if (!list) return null;

    const item = list.find(it => String(it.id) === String(id));
    if (!item) return null;

    item.completed = !item.completed;
    saveStore();
    return item;
}

function reorderItems(dateStr, orderedIds) {
    const list = memoryData.itemsByDate[dateStr];
    if (!list || !Array.isArray(orderedIds)) return list || [];

    const byId = new Map(list.map(it => [String(it.id), it]));
    const reordered = [];
    const seen = new Set();

    for (const id of orderedIds) {
        const key = String(id);
        if (byId.has(key) && !seen.has(key)) {
            reordered.push(byId.get(key));
            seen.add(key);
        }
    }
    for (const it of list) {
        const key = String(it.id);
        if (!seen.has(key)) {
            reordered.push(it);
        }
    }

    memoryData.itemsByDate[dateStr] = reordered;
    saveStore();
    return reordered;
}

function getLogCounts() {
    const counts = {};
    for (const [date, list] of Object.entries(memoryData.itemsByDate)) {
        if (list && list.length > 0) {
            counts[date] = list.length;
        }
    }
    return counts;
}

// ------------------- Alarms & Reminders -------------------
function getAlarms() {
    return memoryData.alarms || [];
}

function saveAlarm(alarmData) {
    if (!memoryData.alarms) memoryData.alarms = [];

    const newAlarm = {
        id: generateUniqueId(),
        time: alarmData.time,
        recurrence: alarmData.recurrence || 'all',
        custom_days: alarmData.custom_days || null,
        message: alarmData.message || 'وقت ثبت کارهای روزانه در سررسید است!',
        is_active: true,
        last_triggered_date: null
    };

    memoryData.alarms.push(newAlarm);
    saveStore();
    return newAlarm;
}

function toggleAlarm(id) {
    const alarm = memoryData.alarms.find(a => String(a.id) === String(id));
    if (alarm) {
        alarm.is_active = !alarm.is_active;
        saveStore();
        return alarm;
    }
    return null;
}

function deleteAlarm(id) {
    memoryData.alarms = memoryData.alarms.filter(a => String(a.id) !== String(id));
    saveStore();
    return true;
}

function updateAlarmTriggered(id, dateStr) {
    const alarm = memoryData.alarms.find(a => String(a.id) === String(id));
    if (alarm) {
        alarm.last_triggered_date = dateStr;
        saveStore();
    }
}

// ------------------- Todo List (Brain Dump) -------------------
function getTodos() {
    return memoryData.todos || [];
}

function addTodo(title) {
    if (!memoryData.todos) memoryData.todos = [];

    const newTodo = {
        id: generateUniqueId(),
        title: title.trim(),
        completed: false,
        created_at: new Date().toISOString()
    };

    memoryData.todos.unshift(newTodo); // newest first
    saveStore();
    return newTodo;
}

function toggleTodo(id) {
    if (!memoryData.todos) return null;
    const todo = memoryData.todos.find(t => String(t.id) === String(id));
    if (todo) {
        todo.completed = !todo.completed;
        saveStore();
        return todo;
    }
    return null;
}

function updateTodo(id, title) {
    if (!memoryData.todos) return null;
    const todo = memoryData.todos.find(t => String(t.id) === String(id));
    if (!todo) return null;

    const trimmed = String(title || '').trim();
    if (!trimmed) return null;

    todo.title = trimmed;
    todo.updated_at = new Date().toISOString();
    saveStore();
    return todo;
}

function reorderTodos(orderedIds) {
    if (!memoryData.todos || !Array.isArray(orderedIds)) return memoryData.todos || [];

    const byId = new Map(memoryData.todos.map(t => [String(t.id), t]));
    const reordered = [];
    const seen = new Set();

    for (const id of orderedIds) {
        const key = String(id);
        if (byId.has(key) && !seen.has(key)) {
            reordered.push(byId.get(key));
            seen.add(key);
        }
    }
    for (const t of memoryData.todos) {
        const key = String(t.id);
        if (!seen.has(key)) {
            reordered.push(t);
        }
    }

    memoryData.todos = reordered;
    saveStore();
    return reordered;
}

function deleteTodo(id) {
    if (!memoryData.todos) return true;
    memoryData.todos = memoryData.todos.filter(t => String(t.id) !== String(id));
    saveStore();
    return true;
}

function clearCompletedTodos() {
    if (!memoryData.todos) return [];
    memoryData.todos = memoryData.todos.filter(t => !t.completed);
    saveStore();
    return memoryData.todos;
}

// ------------------- Notes (Apple Notes style) -------------------
function getNotes() {
    const notes = memoryData.notes || [];
    return [...notes].sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));
}

function createNote() {
    if (!memoryData.notes) memoryData.notes = [];
    const now = new Date().toISOString();
    const newNote = {
        id: generateUniqueId(),
        title: '',
        contentHtml: '',
        previewText: '',
        created_at: now,
        updated_at: now
    };
    memoryData.notes.unshift(newNote);
    saveStore();
    return newNote;
}

function updateNote(id, data) {
    if (!memoryData.notes) return null;
    const note = memoryData.notes.find(n => String(n.id) === String(id));
    if (!note) return null;

    if (data.title !== undefined) note.title = String(data.title);
    if (data.contentHtml !== undefined) note.contentHtml = String(data.contentHtml);
    if (data.previewText !== undefined) note.previewText = String(data.previewText);
    note.updated_at = new Date().toISOString();
    saveStore();
    return note;
}

function deleteNote(id) {
    if (!memoryData.notes) return true;
    memoryData.notes = memoryData.notes.filter(n => String(n.id) !== String(id));
    saveStore();
    return true;
}

function searchAll(query, calendarHelper, limits = {}) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) {
        return {
            diary: [], diaryTotal: 0,
            todos: [], todosTotal: 0,
            alarms: [], alarmsTotal: 0,
            notes: [], notesTotal: 0
        };
    }

    const isObj = limits && typeof limits === 'object';
    const maxDiary = Math.max(20, Number(isObj ? limits.diary : limits) || 20);
    const maxTodos = Math.max(20, Number(isObj ? limits.todos : limits) || 20);
    const maxAlarms = Math.max(20, Number(isObj ? limits.alarms : limits) || 20);
    const maxNotes = Math.max(20, Number(isObj ? limits.notes : limits) || 20);

    // 1. Diary items across all dates (newest date first, capped for instant UI)
    const diary = [];
    let diaryTotal = 0;
    const dates = Object.keys(memoryData.itemsByDate || {}).sort((a, b) => b.localeCompare(a));
    for (const dateStr of dates) {
        const list = memoryData.itemsByDate[dateStr] || [];
        for (const item of list) {
            if ((item.content || '').toLowerCase().includes(q)) {
                diaryTotal++;
                if (diary.length < maxDiary) {
                    let jalaliFormatted = jalaliDateCache.get(dateStr);
                    if (!jalaliFormatted) {
                        jalaliFormatted = dateStr;
                        if (calendarHelper && typeof calendarHelper.getDayInfo === 'function') {
                            try {
                                jalaliFormatted = calendarHelper.getDayInfo(dateStr).jalali.formatted;
                            } catch (e) {}
                        }
                        jalaliDateCache.set(dateStr, jalaliFormatted);
                    }
                    diary.push({
                        id: item.id,
                        date: dateStr,
                        jalaliFormatted,
                        content: item.content,
                        completed: !!item.completed
                    });
                }
            }
        }
    }

    // 2. Todos (capped for instant UI)
    const todos = [];
    let todosTotal = 0;
    for (const t of (memoryData.todos || [])) {
        if ((t.title || '').toLowerCase().includes(q)) {
            todosTotal++;
            if (todos.length < maxTodos) {
                todos.push({
                    id: t.id,
                    title: t.title,
                    completed: !!t.completed
                });
            }
        }
    }

    // 3. Alarms (capped for instant UI)
    const alarms = [];
    let alarmsTotal = 0;
    for (const a of (memoryData.alarms || [])) {
        if ((a.message || '').toLowerCase().includes(q) || (a.time || '').toLowerCase().includes(q)) {
            alarmsTotal++;
            if (alarms.length < maxAlarms) {
                alarms.push({
                    id: a.id,
                    time: a.time,
                    message: a.message,
                    is_active: !!a.is_active
                });
            }
        }
    }

    // 4. Notes (match title or plain text stripped from contentHtml, capped)
    const notes = [];
    let notesTotal = 0;
    for (const n of getNotes()) {
        const titleMatch = (n.title || '').toLowerCase().includes(q);
        const previewMatch = (n.previewText || '').toLowerCase().includes(q);
        let matched = titleMatch || previewMatch;
        if (!matched && n.contentHtml) {
            const plainBody = n.contentHtml
                .replace(/<[^>]+>/g, ' ')
                .replace(/&nbsp;/g, ' ')
                .toLowerCase();
            matched = plainBody.includes(q);
        }
        if (matched) {
            notesTotal++;
            if (notes.length < maxNotes) {
                notes.push({
                    id: n.id,
                    title: n.title && n.title.trim() ? n.title : 'یادداشت بدون عنوان',
                    previewText: n.previewText || ''
                });
            }
        }
    }

    return { diary, diaryTotal, todos, todosTotal, alarms, alarmsTotal, notes, notesTotal };
}

module.exports = {
    initStore,
    getItems,
    addItem,
    updateItem,
    toggleItem,
    reorderItems,
    deleteItem,
    getLogCounts,
    getAlarms,
    saveAlarm,
    toggleAlarm,
    deleteAlarm,
    updateAlarmTriggered,
    getTodos,
    addTodo,
    updateTodo,
    reorderTodos,
    toggleTodo,
    deleteTodo,
    clearCompletedTodos,
    getNotes,
    createNote,
    updateNote,
    deleteNote,
    searchAll
};
