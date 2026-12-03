const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const calendar = require('./calendar');
const store = require('./store');

// Set Application User Model ID for Windows toast notifications
if (process.platform === 'win32') {
    app.setAppUserModelId('ir.worklog.desktop');
}

let mainWindow = null;
let tray = null;
let isQuitting = false;

// Initialize data storage
store.initStore(app.getPath('userData'));

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1180,
        height: 780,
        minWidth: 980,
        minHeight: 650,
        title: 'سررسید کاری روزانه',
        icon: path.join(__dirname, '../assets/icon.png'),
        backgroundColor: '#ede8df',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    // Disable system default modal dialog prompts that cause Wayland compositor deadlocks
    mainWindow.webContents.on('will-prevent-unload', (event) => {
        event.preventDefault();
    });

    mainWindow.loadFile(path.join(__dirname, 'index.html'));

    // Prevent quit on close, minimize to tray instead
    mainWindow.on('close', (event) => {
        if (!isQuitting) {
            event.preventDefault();
            mainWindow.hide();
        }
    });
}

function createTray() {
    const iconPath = path.join(__dirname, '../assets/icon.png');
    tray = new Tray(iconPath);

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'نمایش سررسید',
            click: () => {
                if (mainWindow) {
                    if (mainWindow.isMinimized()) mainWindow.restore();
                    mainWindow.show();
                    mainWindow.focus();
                }
            }
        },
        { type: 'separator' },
        {
            label: 'خروج کامل',
            click: () => {
                isQuitting = true;
                app.quit();
            }
        }
    ]);

    tray.setToolTip('سررسید کاری روزانه (Worklog)');
    tray.setContextMenu(contextMenu);

    tray.on('click', () => {
        if (mainWindow) {
            if (mainWindow.isVisible()) {
                mainWindow.hide();
            } else {
                mainWindow.show();
                mainWindow.focus();
            }
        }
    });
}

/**
 * Check alarms in background and trigger notification if matching.
 * Runs every 10 seconds from main process setInterval.
 */
function checkAlarms(forceCheck = false) {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const currentTimeStr = `${hours}:${minutes}`;

    const todayStr = calendar.getTodayGregorian();
    const dayOfWeek = calendar.getJalaliDayOfWeek(now);

    // Re-read alarms from disk every time (in case they were updated from renderer)
    const alarms = store.getAlarms();

    console.log(`[Alarm Check] time=${currentTimeStr} dayOfWeek=${dayOfWeek} alarms=${alarms.length} forceCheck=${forceCheck}`);

    for (const alarm of alarms) {
        if (!alarm.is_active) continue;

        // Time match: exact HH:MM match or force check
        if (alarm.time !== currentTimeStr && !forceCheck) continue;

        // Check recurrence (which days of the week)
        let shouldTrigger = false;
        switch (alarm.recurrence) {
            case 'all':
                shouldTrigger = true;
                break;
            case 'even': // روزهای زوج: شنبه (0)، دوشنبه (2)، چهارشنبه (4)
                shouldTrigger = [0, 2, 4].includes(dayOfWeek);
                break;
            case 'odd': // روزهای فرد: یکشنبه (1)، سه‌شنبه (3)، پنج‌شنبه (5)
                shouldTrigger = [1, 3, 5].includes(dayOfWeek);
                break;
            case 'weekdays': // شنبه تا چهارشنبه (0 تا 4)
                shouldTrigger = [0, 1, 2, 3, 4].includes(dayOfWeek);
                break;
            case 'custom':
                shouldTrigger = Array.isArray(alarm.custom_days) && alarm.custom_days.includes(dayOfWeek);
                break;
            default:
                shouldTrigger = true;
        }

        if (!shouldTrigger) continue;

        // Don't re-trigger if already fired today (unless force)
        if (!forceCheck && alarm.last_triggered_date === todayStr) {
            continue;
        }

        console.log(`[Alarm FIRING] id=${alarm.id} time=${alarm.time} message="${alarm.message}"`);

        // Fire OS notification
        showDesktopNotification(alarm.message);

        // Mark as triggered today
        store.updateAlarmTriggered(alarm.id, todayStr);
    }
}

function showDesktopNotification(message) {
    let iconPath;
    if (process.platform === 'win32') {
        const unpackedIco = path.join(process.resourcesPath, 'app.asar.unpacked', 'assets', 'icon.ico');
        const localIco = path.join(__dirname, '../assets/icon.ico');
        if (fs.existsSync(unpackedIco)) {
            iconPath = unpackedIco;
        } else if (fs.existsSync(localIco)) {
            iconPath = localIco;
        }
    } else {
        iconPath = path.join(__dirname, '../assets/icon.png');
    }

    // Windows / Electron native toast notification
    if (Notification.isSupported()) {
        try {
            const notifOptions = {
                title: '⏰ سررسید کاری روزانه',
                body: message,
                silent: false
            };
            if (iconPath) {
                notifOptions.icon = iconPath;
            }
            if (process.platform === 'linux') {
                notifOptions.urgency = 'critical';
            }

            const notif = new Notification(notifOptions);

            notif.on('click', () => {
                if (mainWindow) {
                    if (mainWindow.isMinimized()) mainWindow.restore();
                    mainWindow.show();
                    mainWindow.focus();
                }
            });

            notif.show();
        } catch (e) {
            console.error('Electron Notification failed:', e.message);
        }
    }

    // Windows audio & visual alert
    if (process.platform === 'win32') {
        if (mainWindow) {
            mainWindow.flashFrame(true);
        }
        exec('powershell -NoProfile -NonInteractive -Command "[System.Media.SystemSounds]::Exclamation.Play()"', () => {});
    }

    // Linux notify-send & audio
    if (process.platform === 'linux') {
        const linuxIcon = path.join(__dirname, '../assets/icon.png');
        const escapedMsg = message.replace(/"/g, '\\"').replace(/\$/g, '\\$');
        exec(`notify-send -u critical -i "${linuxIcon}" "⏰ سررسید کاری روزانه" "${escapedMsg}"`, (err) => {
            if (err) {
                console.error('notify-send failed:', err.message);
            } else {
                console.log('[Notification] notify-send dispatched successfully');
            }
        });

        const sound = '/usr/share/sounds/freedesktop/stereo/alarm-clock-elapsed.oga';
        if (fs.existsSync(sound)) {
            exec(`pw-play "${sound}" 2>/dev/null || paplay "${sound}" 2>/dev/null || aplay "${sound}" 2>/dev/null || ffplay -nodisp -autoexit "${sound}" 2>/dev/null &`);
        }
    }
}

// Ensure single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
            mainWindow.webContents.reload();
        }
    });

    app.whenReady().then(() => {
        createWindow();
        createTray();

        // Start background alarm timer (checks every 10 seconds for reliable minute coverage)
        setInterval(() => {
            checkAlarms(false);
        }, 10000);

        // Also do an initial check right at startup
        setTimeout(() => {
            checkAlarms(false);
        }, 3000);

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) {
                createWindow();
            }
        });
    });
}

app.on('before-quit', () => {
    isQuitting = true;
});

// IPC Communication Handlers
ipcMain.handle('get-day-data', (event, dateStr) => {
    const targetDate = dateStr || calendar.getTodayGregorian();
    const dayInfo = calendar.getDayInfo(targetDate);
    const items = store.getItems(dayInfo.gregorian_date);
    return { day: dayInfo, items: items };
});

ipcMain.handle('add-item', (event, { date, content }) => {
    return store.addItem(date, content);
});

ipcMain.handle('update-item', (event, { id, date, content }) => {
    return store.updateItem(id, date, content);
});

ipcMain.handle('toggle-item', (event, { id, date }) => {
    return store.toggleItem(id, date);
});

ipcMain.handle('reorder-items', (event, { date, orderedIds }) => {
    return store.reorderItems(date, orderedIds);
});

ipcMain.handle('delete-item', (event, { id, date }) => {
    const remainingCount = store.deleteItem(id, date);
    return { success: true, remainingCount };
});

ipcMain.handle('get-month-calendar', (event, { year, month }) => {
    const logCounts = store.getLogCounts();
    return calendar.getMonthCalendar(year, month, logCounts);
});

// Alarms
ipcMain.handle('get-alarms', () => {
    return store.getAlarms();
});

ipcMain.handle('save-alarm', (event, alarm) => {
    return store.saveAlarm(alarm);
});

ipcMain.handle('toggle-alarm', (event, id) => {
    return store.toggleAlarm(id);
});

ipcMain.handle('delete-alarm', (event, id) => {
    return store.deleteAlarm(id);
});

ipcMain.handle('test-notification', () => {
    showDesktopNotification('این یک نوتیفیکیشن آزمایشی از نرم‌افزار دسکتاپ سررسید است!');
    return { success: true };
});

// Todos
ipcMain.handle('get-todos', () => {
    return store.getTodos();
});

ipcMain.handle('add-todo', (event, title) => {
    return store.addTodo(title);
});

ipcMain.handle('update-todo', (event, { id, title }) => {
    return store.updateTodo(id, title);
});

ipcMain.handle('reorder-todos', (event, orderedIds) => {
    return store.reorderTodos(orderedIds);
});

ipcMain.handle('toggle-todo', (event, id) => {
    return store.toggleTodo(id);
});

ipcMain.handle('delete-todo', (event, id) => {
    return store.deleteTodo(id);
});

ipcMain.handle('clear-completed-todos', () => {
    return store.clearCompletedTodos();
});

// Notes
ipcMain.handle('get-notes', () => {
    return store.getNotes();
});

ipcMain.handle('create-note', () => {
    return store.createNote();
});

ipcMain.handle('update-note', (event, { id, data }) => {
    return store.updateNote(id, data);
});

ipcMain.handle('delete-note', (event, id) => {
    return store.deleteNote(id);
});

ipcMain.handle('open-external', (event, url) => {
    if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
        shell.openExternal(url);
    }
    return true;
});

// Global Search
ipcMain.handle('search-all', (event, payload) => {
    const query = typeof payload === 'string' ? payload : (payload && payload.query);
    const limits = (payload && payload.limits) ? payload.limits : (payload && payload.limit ? payload.limit : {});
    return store.searchAll(query, calendar, limits);
});
