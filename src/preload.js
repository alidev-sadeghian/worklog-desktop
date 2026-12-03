const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    // Diary Worklog
    getDayData: (date) => ipcRenderer.invoke('get-day-data', date),
    addItem: (date, content) => ipcRenderer.invoke('add-item', { date, content }),
    updateItem: (id, date, content) => ipcRenderer.invoke('update-item', { id, date, content }),
    toggleItem: (id, date) => ipcRenderer.invoke('toggle-item', { id, date }),
    reorderItems: (date, orderedIds) => ipcRenderer.invoke('reorder-items', { date, orderedIds }),
    deleteItem: (id, date) => ipcRenderer.invoke('delete-item', { id, date }),
    getMonthCalendar: (year, month) => ipcRenderer.invoke('get-month-calendar', { year, month }),
    
    // Alarms & Reminders
    getAlarms: () => ipcRenderer.invoke('get-alarms'),
    saveAlarm: (alarm) => ipcRenderer.invoke('save-alarm', JSON.parse(JSON.stringify(alarm))),
    toggleAlarm: (id) => ipcRenderer.invoke('toggle-alarm', id),
    deleteAlarm: (id) => ipcRenderer.invoke('delete-alarm', id),
    testNotification: () => ipcRenderer.invoke('test-notification'),

    // Todo List (Brain Dump)
    getTodos: () => ipcRenderer.invoke('get-todos'),
    addTodo: (title) => ipcRenderer.invoke('add-todo', title),
    updateTodo: (id, title) => ipcRenderer.invoke('update-todo', { id, title }),
    reorderTodos: (orderedIds) => ipcRenderer.invoke('reorder-todos', orderedIds),
    toggleTodo: (id) => ipcRenderer.invoke('toggle-todo', id),
    deleteTodo: (id) => ipcRenderer.invoke('delete-todo', id),
    clearCompletedTodos: () => ipcRenderer.invoke('clear-completed-todos'),

    // Notes
    getNotes: () => ipcRenderer.invoke('get-notes'),
    createNote: () => ipcRenderer.invoke('create-note'),
    updateNote: (id, data) => ipcRenderer.invoke('update-note', { id, data }),
    deleteNote: (id) => ipcRenderer.invoke('delete-note', id),
    openExternal: (url) => ipcRenderer.invoke('open-external', url),

    // Global Search
    searchAll: (query, limits) => ipcRenderer.invoke('search-all', { query, limits: limits ? JSON.parse(JSON.stringify(limits)) : {} })
});
