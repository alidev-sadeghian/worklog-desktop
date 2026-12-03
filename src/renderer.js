function desktopWorklogApp() {
    return {
        // Active section: 'diary' | 'todos' | 'alarms' | 'notes'
        currentSection: 'diary',
        theme: ['light', 'dark', 'blue'].includes(localStorage.getItem('worklog_theme')) ? localStorage.getItem('worklog_theme') : 'light',
        themeMenuOpen: false,

        // Delete Confirmation Modal State (replaces blocking native confirm)
        confirmModal: {
            show: false,
            title: '',
            message: '',
            resolve: null
        },

        askConfirm(title, message) {
            return new Promise((resolve) => {
                this.confirmModal.title = title;
                this.confirmModal.message = message;
                this.confirmModal.resolve = resolve;
                this.confirmModal.show = true;
            });
        },

        confirmYes() {
            this.confirmModal.show = false;
            if (this.confirmModal.resolve) {
                this.confirmModal.resolve(true);
                this.confirmModal.resolve = null;
            }
        },

        confirmNo() {
            this.confirmModal.show = false;
            if (this.confirmModal.resolve) {
                this.confirmModal.resolve(false);
                this.confirmModal.resolve = null;
            }
        },

        // ----------------- Diary State -----------------
        currentDay: null,
        monthData: {
            year: 1405,
            month: 9,
            month_name: 'آذر',
            days_in_month: 30,
            first_day_weekday: 0,
            days: []
        },
        items: [],
        newItemText: '',
        todayJalaliText: '',
        editingItemId: null,
        editingItemText: '',

        // ----------------- Todos State -----------------
        todos: [],
        newTodoTitle: '',
        editingTodoId: null,
        editingTodoTitle: '',

        // ----------------- Drag & Drop / Sort State -----------------
        dragType: null,
        draggedId: null,
        dragOverId: null,
        diarySortOpen: false,
        todoSortOpen: false,

        // ----------------- Notes State (Apple Notes style) -----------------
        notes: [],
        activeNoteId: null,
        activeNoteTitle: '',
        noteSaveTimer: null,
        noteSaveStatus: '',

        // ----------------- Global Search State -----------------
        searchQuery: '',
        searchResults: { diary: [], diaryTotal: 0, todos: [], todosTotal: 0, alarms: [], alarmsTotal: 0, notes: [], notesTotal: 0 },
        searchOpen: false,
        searchTimer: null,
        searchSeq: 0,
        searchLimits: { diary: 20, todos: 20, alarms: 20, notes: 20 },
        highlightedType: null,
        highlightedId: null,
        highlightTimer: null,
        todosRenderLimit: 60,

        // ----------------- Alarms State -----------------
        alarms: [],
        newAlarm: {
            time: '17:30',
            recurrence: 'odd',
            custom_days: [0, 2, 4],
            message: 'وقت ثبت کارهای روزانه در سررسید است!'
        },

        async init() {
            this.applyTheme(this.theme);
            // Load initial data
            await this.goToToday();
            await this.loadTodos();
            await this.loadAlarms();
            await this.loadNotes();

            this.$nextTick(() => {
                this.focusInput();
            });
        },

        applyTheme(t) {
            const valid = ['light', 'dark', 'blue'].includes(t) ? t : 'light';
            document.documentElement.classList.toggle('dark', valid === 'dark');
            document.documentElement.classList.toggle('theme-blue', valid === 'blue');
        },

        setTheme(t) {
            const valid = ['light', 'dark', 'blue'].includes(t) ? t : 'light';
            this.theme = valid;
            this.themeMenuOpen = false;
            this.applyTheme(valid);
            localStorage.setItem('worklog_theme', valid);
        },

        // Getters
        get activeAlarmsCount() {
            return this.alarms.filter(a => a.is_active).length;
        },

        get activeTodosCount() {
            return this.todos.filter(t => !t.completed).length;
        },

        get completedTodosCount() {
            return this.todos.filter(t => t.completed).length;
        },

        get activeTodos() {
            return this.todos.filter(t => !t.completed);
        },

        get visibleActiveTodos() {
            return this.activeTodos.slice(0, this.todosRenderLimit);
        },

        get hasMoreActiveTodos() {
            return this.activeTodos.length > this.todosRenderLimit;
        },

        get completedTodos() {
            return this.todos.filter(t => t.completed);
        },

        get visibleCompletedTodos() {
            const remaining = Math.max(20, this.todosRenderLimit - this.activeTodos.length);
            return this.completedTodos.slice(0, remaining);
        },

        get hasMoreCompletedTodos() {
            return this.completedTodos.length > this.visibleCompletedTodos.length;
        },

        showMoreTodos() {
            this.todosRenderLimit += 80;
        },

        setSection(section) {
            if (this.currentSection === 'notes' && this.noteSaveTimer) {
                clearTimeout(this.noteSaveTimer);
                this.noteSaveTimer = null;
                this.saveCurrentNote();
            }
            this.currentSection = section;
            this.$nextTick(() => {
                this.focusInput();
                if (section === 'diary' && this.$refs.itemInput) {
                    this.autoResize(this.$refs.itemInput);
                } else if (section === 'todos' && this.$refs.todoInput) {
                    this.autoResize(this.$refs.todoInput);
                } else if (section === 'notes') {
                    if (!this.activeNoteId && this.notes.length > 0) {
                        this.selectNote(this.notes[0].id);
                    } else if (this.activeNote) {
                        this.syncEditorFromActiveNote();
                    }
                }
            });
        },

        focusInput() {
            if (this.currentSection === 'diary' && this.$refs.itemInput) {
                this.$refs.itemInput.focus();
            } else if (this.currentSection === 'todos' && this.$refs.todoInput) {
                this.$refs.todoInput.focus();
            }
        },

        autoResize(el) {
            if (!el) return;
            el.style.height = 'auto';
            const maxHeight = 120;
            if (el.scrollHeight > maxHeight) {
                el.style.height = maxHeight + 'px';
                el.style.overflowY = 'auto';
            } else {
                el.style.height = el.scrollHeight + 'px';
                el.style.overflowY = 'hidden';
            }
        },

        resetTextarea(el) {
            if (!el) return;
            el.style.height = 'auto';
            el.style.overflowY = 'hidden';
        },

        handleTextareaEnter(event, section) {
            if (event.shiftKey) {
                this.$nextTick(() => this.autoResize(event.target));
                return;
            }
            event.preventDefault();
            if (section === 'diary') {
                this.addItem();
            } else if (section === 'todos') {
                this.addTodo();
            }
        },

        toPersianDigits(str) {
            if (str === null || str === undefined) return '';
            const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
            return str.toString().replace(/[0-9]/g, (w) => persianDigits[+w]);
        },

        getRecurrenceLabel(rec, customDays) {
            const map = {
                'all': 'همه روزها',
                'even': 'روزهای زوج (ش، د، چ)',
                'odd': 'روزهای فرد (ی، س، پ)',
                'weekdays': 'روزهای کاری (ش تا چ)',
                'custom': 'روزهای انتخابی'
            };
            return map[rec] || rec;
        },

        // ================= DIARY ACTIONS =================
        async selectDate(dateStr) {
            try {
                const res = await window.api.getDayData(dateStr);
                this.currentDay = res.day;
                this.items = res.items;

                if (!this.todayJalaliText && this.currentDay.is_today) {
                    this.todayJalaliText = this.currentDay.jalali.formatted;
                }

                const selJYear = this.currentDay.jalali.year;
                const selJMonth = this.currentDay.jalali.month;
                if (selJYear !== this.monthData.year || selJMonth !== this.monthData.month) {
                    await this.fetchMonth(selJYear, selJMonth);
                }
            } catch (e) {
                console.error('Error selecting date:', e);
            } finally {
                this.$nextTick(() => {
                    this.resetTextarea(this.$refs.todoInput);
                    this.focusInput();
                });
            }
        },

        async goToToday() {
            await this.selectDate(null);
            if (this.currentDay) {
                this.todayJalaliText = this.currentDay.jalali.formatted;
                await this.fetchMonth(this.currentDay.jalali.year, this.currentDay.jalali.month);
            }
        },

        async navigateMonth(direction) {
            const target = direction === 'next' ? this.monthData.next_month : this.monthData.prev_month;
            await this.fetchMonth(target.year, target.month);
        },

        async fetchMonth(year, month) {
            try {
                this.monthData = await window.api.getMonthCalendar(year, month);
            } catch (e) {
                console.error('Error fetching month:', e);
            }
        },

        async addItem() {
            const text = this.newItemText.trim();
            if (!text || !this.currentDay) return;

            try {
                const item = await window.api.addItem(this.currentDay.gregorian_date, text);
                this.items.push(item);
                this.newItemText = '';

                const dObj = this.monthData.days.find(d => d.gregorian_date === this.currentDay.gregorian_date);
                if (dObj) {
                    dObj.has_logs = true;
                    dObj.log_count = (dObj.log_count || 0) + 1;
                }
            } catch (e) {
                console.error('Error adding item:', e);
            } finally {
                this.$nextTick(() => {
                    this.resetTextarea(this.$refs.itemInput);
                    this.focusInput();
                    if (this.$refs.itemsList) {
                        this.$refs.itemsList.scrollTop = this.$refs.itemsList.scrollHeight;
                    }
                });
            }
        },

        async deleteItem(id) {
            const ok = await this.askConfirm('حذف کار از سررسید', 'آیا از حذف این مورد از سررسید روزانه اطمینان دارید؟');
            if (!ok) return;

            try {
                const res = await window.api.deleteItem(id, this.currentDay.gregorian_date);
                if (res.success) {
                    this.items = this.items.filter(item => String(item.id) !== String(id));

                    if (res.remainingCount === 0) {
                        const dObj = this.monthData.days.find(d => d.gregorian_date === this.currentDay.gregorian_date);
                        if (dObj) {
                            dObj.has_logs = false;
                            dObj.log_count = 0;
                        }
                    }
                }
            } catch (e) {
                console.error('Error deleting item:', e);
            }
        },

        startEditItem(item) {
            this.editingItemId = item.id;
            this.editingItemText = item.content;
            this.$nextTick(() => {
                const el = document.getElementById('edit-item-' + item.id);
                if (el) {
                    el.focus();
                    el.setSelectionRange(el.value.length, el.value.length);
                    this.autoResize(el);
                }
            });
        },

        cancelEditItem() {
            this.editingItemId = null;
            this.editingItemText = '';
        },

        async saveEditItem() {
            if (this.editingItemId === null) return;
            const id = this.editingItemId;
            const newText = this.editingItemText.trim();
            if (!newText) {
                this.cancelEditItem();
                return;
            }
            const existing = this.items.find(i => String(i.id) === String(id));
            if (existing && existing.content === newText) {
                this.cancelEditItem();
                return;
            }

            this.cancelEditItem();
            try {
                const updated = await window.api.updateItem(id, this.currentDay.gregorian_date, newText);
                if (updated) {
                    const idx = this.items.findIndex(i => String(i.id) === String(id));
                    if (idx !== -1) this.items[idx].content = updated.content;
                }
            } catch (e) {
                console.error('Error updating item:', e);
            }
        },

        async toggleItem(id) {
            if (!this.currentDay) return;
            try {
                const updated = await window.api.toggleItem(id, this.currentDay.gregorian_date);
                if (updated) {
                    const idx = this.items.findIndex(i => String(i.id) === String(id));
                    if (idx !== -1) {
                        this.items[idx].completed = updated.completed;
                    }
                }
            } catch (e) {
                console.error('Error toggling diary item:', e);
            }
        },

        async sortItems(mode) {
            this.diarySortOpen = false;
            if (!this.currentDay || this.items.length < 2) return;
            const sorted = [...this.items];
            if (mode === 'newest') {
                sorted.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
            } else if (mode === 'oldest') {
                sorted.sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
            } else if (mode === 'alpha') {
                sorted.sort((a, b) => (a.content || '').localeCompare(b.content || '', 'fa'));
            }
            this.items = sorted;
            try {
                await window.api.reorderItems(this.currentDay.gregorian_date, sorted.map(i => i.id));
            } catch (e) {
                console.error('Error sorting items:', e);
            }
        },

        // ================= TODOS ACTIONS =================
        async loadTodos() {
            try {
                this.todos = await window.api.getTodos();
            } catch (e) {
                console.error('Error loading todos:', e);
            }
        },

        async addTodo() {
            const title = this.newTodoTitle.trim();
            if (!title) return;

            try {
                const todo = await window.api.addTodo(title);
                this.todos.unshift(todo);
                this.newTodoTitle = '';
            } catch (e) {
                console.error('Error adding todo:', e);
            } finally {
                this.$nextTick(() => {
                    this.resetTextarea(this.$refs.todoInput);
                    this.focusInput();
                });
            }
        },

        async toggleTodo(id) {
            try {
                const updated = await window.api.toggleTodo(id);
                if (updated) {
                    const idx = this.todos.findIndex(t => String(t.id) === String(id));
                    if (idx !== -1) {
                        this.todos[idx].completed = updated.completed;
                    }
                }
            } catch (e) {
                console.error('Error toggling todo:', e);
            }
        },

        async deleteTodo(id) {
            try {
                const success = await window.api.deleteTodo(id);
                if (success) {
                    this.todos = this.todos.filter(t => String(t.id) !== String(id));
                }
            } catch (e) {
                console.error('Error deleting todo:', e);
            }
        },

        async clearCompletedTodos() {
            if (this.completedTodosCount === 0) return;
            const ok = await this.askConfirm('پاکسازی تودولیست', 'آیا از پاکسازی تمام کارهای انجام‌شده اطمینان دارید؟');
            if (!ok) return;

            try {
                this.todos = await window.api.clearCompletedTodos();
            } catch (e) {
                console.error('Error clearing completed todos:', e);
            }
        },

        startEditTodo(todo) {
            this.editingTodoId = todo.id;
            this.editingTodoTitle = todo.title;
            this.$nextTick(() => {
                const el = document.getElementById('edit-todo-' + todo.id);
                if (el) {
                    el.focus();
                    el.setSelectionRange(el.value.length, el.value.length);
                    this.autoResize(el);
                }
            });
        },

        cancelEditTodo() {
            this.editingTodoId = null;
            this.editingTodoTitle = '';
        },

        async saveEditTodo() {
            if (this.editingTodoId === null) return;
            const id = this.editingTodoId;
            const newTitle = this.editingTodoTitle.trim();
            if (!newTitle) {
                this.cancelEditTodo();
                return;
            }
            const existing = this.todos.find(t => String(t.id) === String(id));
            if (existing && existing.title === newTitle) {
                this.cancelEditTodo();
                return;
            }

            this.cancelEditTodo();
            try {
                const updated = await window.api.updateTodo(id, newTitle);
                if (updated) {
                    const idx = this.todos.findIndex(t => String(t.id) === String(id));
                    if (idx !== -1) this.todos[idx].title = updated.title;
                }
            } catch (e) {
                console.error('Error updating todo:', e);
            }
        },

        async sortTodos(mode) {
            this.todoSortOpen = false;
            if (this.todos.length < 2) return;
            const active = this.todos.filter(t => !t.completed);
            const completed = this.todos.filter(t => t.completed);

            if (mode === 'newest') {
                active.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
            } else if (mode === 'oldest') {
                active.sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
            } else if (mode === 'alpha') {
                active.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fa'));
            }

            const combined = [...active, ...completed];
            this.todos = combined;
            try {
                await window.api.reorderTodos(combined.map(t => t.id));
            } catch (e) {
                console.error('Error sorting todos:', e);
            }
        },

        handleEditKeydown(event, type) {
            if (event.key === 'Escape') {
                event.preventDefault();
                if (type === 'diary') this.cancelEditItem();
                else this.cancelEditTodo();
                return;
            }
            if (event.key === 'Enter') {
                if (event.shiftKey) {
                    this.$nextTick(() => this.autoResize(event.target));
                    return;
                }
                event.preventDefault();
                if (type === 'diary') this.saveEditItem();
                else this.saveEditTodo();
            }
        },

        // ----------------- Drag & Drop Reorder -----------------
        onDragStart(type, id, event) {
            this.dragType = type;
            this.draggedId = id;
            if (event && event.dataTransfer) {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', String(id));
            }
        },

        onDragOver(type, id, event) {
            if (this.dragType !== type || String(this.draggedId) === String(id)) return;
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
            this.dragOverId = id;
        },

        async onDrop(type, targetId, event) {
            event.preventDefault();
            if (this.dragType !== type || !this.draggedId || String(this.draggedId) === String(targetId)) {
                this.onDragEnd();
                return;
            }

            const fromId = String(this.draggedId);
            const toId = String(targetId);
            this.onDragEnd();

            if (type === 'diary') {
                const arr = [...this.items];
                const fromIdx = arr.findIndex(i => String(i.id) === fromId);
                const toIdx = arr.findIndex(i => String(i.id) === toId);
                if (fromIdx === -1 || toIdx === -1) return;
                const [moved] = arr.splice(fromIdx, 1);
                arr.splice(toIdx, 0, moved);
                this.items = arr;
                try {
                    await window.api.reorderItems(this.currentDay.gregorian_date, arr.map(i => i.id));
                } catch (e) {
                    console.error('Error reordering items:', e);
                }
            } else if (type === 'todos') {
                const active = this.todos.filter(t => !t.completed);
                const completed = this.todos.filter(t => t.completed);
                const fromIdx = active.findIndex(t => String(t.id) === fromId);
                const toIdx = active.findIndex(t => String(t.id) === toId);
                if (fromIdx === -1 || toIdx === -1) return;
                const [moved] = active.splice(fromIdx, 1);
                active.splice(toIdx, 0, moved);
                const combined = [...active, ...completed];
                this.todos = combined;
                try {
                    await window.api.reorderTodos(combined.map(t => t.id));
                } catch (e) {
                    console.error('Error reordering todos:', e);
                }
            }
        },

        onDragEnd() {
            this.dragType = null;
            this.draggedId = null;
            this.dragOverId = null;
        },

        // ================= ALARMS ACTIONS =================
        async loadAlarms() {
            try {
                this.alarms = await window.api.getAlarms();
            } catch (e) {
                console.error('Error loading alarms:', e);
            }
        },

        async createAlarm() {
            try {
                const cleanCustomDays = Array.isArray(this.newAlarm.custom_days)
                    ? Array.from(this.newAlarm.custom_days).map(Number)
                    : [0, 2, 4];

                const payload = {
                    time: String(this.newAlarm.time || '17:30'),
                    recurrence: String(this.newAlarm.recurrence || 'odd'),
                    custom_days: cleanCustomDays,
                    message: String(this.newAlarm.message || 'وقت ثبت کارهای روزانه در سررسید است!')
                };

                const alarm = await window.api.saveAlarm(payload);
                if (alarm) {
                    this.alarms.push(alarm);
                    this.newAlarm.message = 'وقت ثبت کارهای روزانه در سررسید است!';
                }
            } catch (e) {
                console.error('Error creating alarm:', e);
                alert('خطا در ذخیره آلارم: ' + e.message);
            }
        },

        async toggleAlarm(id) {
            try {
                const updated = await window.api.toggleAlarm(id);
                if (updated) {
                    const idx = this.alarms.findIndex(a => String(a.id) === String(id));
                    if (idx !== -1) {
                        this.alarms[idx] = updated;
                    }
                }
            } catch (e) {
                console.error('Error toggling alarm:', e);
            }
        },

        async deleteAlarm(id) {
            const ok = await this.askConfirm('حذف یادآور', 'آیا از حذف این یادآور اطمینان دارید؟');
            if (!ok) return;
            try {
                const success = await window.api.deleteAlarm(id);
                if (success) {
                    this.alarms = this.alarms.filter(a => String(a.id) !== String(id));
                }
            } catch (e) {
                console.error('Error deleting alarm:', e);
            }
        },

        async testDesktopNotification() {
            try {
                await window.api.testNotification();
            } catch (e) {
                console.error('Error sending test notification:', e);
            }
        },

        // ================= NOTES ACTIONS (Apple Notes style) =================
        get activeNote() {
            if (!this.activeNoteId) return null;
            return this.notes.find(n => String(n.id) === String(this.activeNoteId)) || null;
        },

        async loadNotes() {
            try {
                this.notes = await window.api.getNotes();
                if (this.notes.length > 0 && !this.activeNoteId) {
                    this.activeNoteId = this.notes[0].id;
                    this.activeNoteTitle = this.notes[0].title || '';
                }
            } catch (e) {
                console.error('Error loading notes:', e);
            }
        },

        syncEditorFromActiveNote() {
            const note = this.activeNote;
            if (!note) return;
            this.activeNoteTitle = note.title || '';
            this.$nextTick(() => {
                if (this.$refs.noteEditor) {
                    this.$refs.noteEditor.innerHTML = note.contentHtml || '';
                }
            });
        },

        async selectNote(id) {
            if (String(this.activeNoteId) === String(id)) {
                this.syncEditorFromActiveNote();
                return;
            }
            if (this.noteSaveTimer) {
                clearTimeout(this.noteSaveTimer);
                this.noteSaveTimer = null;
                await this.saveCurrentNote();
            }
            this.activeNoteId = id;
            this.noteSaveStatus = '';
            this.syncEditorFromActiveNote();
        },

        async createNote() {
            if (this.noteSaveTimer) {
                clearTimeout(this.noteSaveTimer);
                this.noteSaveTimer = null;
                await this.saveCurrentNote();
            }
            try {
                const note = await window.api.createNote();
                if (note) {
                    this.notes.unshift(note);
                    this.activeNoteId = note.id;
                    this.activeNoteTitle = '';
                    this.noteSaveStatus = '';
                    this.$nextTick(() => {
                        if (this.$refs.noteEditor) {
                            this.$refs.noteEditor.innerHTML = '';
                        }
                        if (this.$refs.noteTitleInput) {
                            this.$refs.noteTitleInput.focus();
                        }
                    });
                }
            } catch (e) {
                console.error('Error creating note:', e);
            }
        },

        scheduleNoteSave() {
            if (!this.activeNoteId) return;
            this.noteSaveStatus = 'در حال ذخیره...';
            if (this.noteSaveTimer) clearTimeout(this.noteSaveTimer);
            this.noteSaveTimer = setTimeout(() => {
                this.noteSaveTimer = null;
                this.saveCurrentNote();
            }, 250);
        },

        async saveCurrentNote() {
            if (!this.activeNoteId) return;
            const id = this.activeNoteId;
            const title = String(this.activeNoteTitle || '');
            const editor = this.$refs.noteEditor;
            const contentHtml = editor ? editor.innerHTML : (this.activeNote ? this.activeNote.contentHtml : '');
            const rawText = editor ? (editor.innerText || '') : (this.activeNote ? this.activeNote.previewText : '');
            const previewText = rawText.replace(/\s+/g, ' ').trim().slice(0, 120);

            try {
                const updated = await window.api.updateNote(id, { title, contentHtml, previewText });
                if (updated) {
                    const idx = this.notes.findIndex(n => String(n.id) === String(id));
                    if (idx !== -1) {
                        this.notes[idx] = updated;
                        this.notes.sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));
                    }
                    this.noteSaveStatus = 'ذخیره شد';
                }
            } catch (e) {
                console.error('Error saving note:', e);
            }
        },

        async deleteNote(id) {
            const ok = await this.askConfirm('حذف یادداشت', 'آیا از حذف این یادداشت اطمینان دارید؟');
            if (!ok) return;

            if (String(this.activeNoteId) === String(id) && this.noteSaveTimer) {
                clearTimeout(this.noteSaveTimer);
                this.noteSaveTimer = null;
            }

            try {
                const success = await window.api.deleteNote(id);
                if (success) {
                    this.notes = this.notes.filter(n => String(n.id) !== String(id));
                    if (String(this.activeNoteId) === String(id)) {
                        this.activeNoteId = this.notes.length > 0 ? this.notes[0].id : null;
                        this.syncEditorFromActiveNote();
                        if (!this.activeNoteId) this.activeNoteTitle = '';
                    }
                }
            } catch (e) {
                console.error('Error deleting note:', e);
            }
        },

        formatNote(command, value = null) {
            const editor = this.$refs.noteEditor;
            if (!editor) return;
            editor.focus();
            document.execCommand(command, false, value);
            this.scheduleNoteSave();
        },

        insertChecklist() {
            const editor = this.$refs.noteEditor;
            if (!editor) return;
            editor.focus();

            const row = document.createElement('div');
            row.className = 'note-check-row flex items-start gap-2 my-1';
            row.innerHTML = '<input type="checkbox" class="note-checkbox mt-1 w-4 h-4 rounded text-diary-accent cursor-pointer flex-shrink-0" contenteditable="false"><span class="note-check-text flex-1 min-w-[20px]">&#8203;</span>';

            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
                const range = sel.getRangeAt(0);
                range.collapse(false);
                range.insertNode(row);
            } else {
                editor.appendChild(row);
            }

            const textSpan = row.querySelector('.note-check-text');
            if (textSpan && sel) {
                const range = document.createRange();
                range.selectNodeContents(textSpan);
                range.collapse(false);
                sel.removeAllRanges();
                sel.addRange(range);
            }
            this.scheduleNoteSave();
        },

        handleNoteEditorChange(event) {
            const target = event.target;
            if (target && target.classList && target.classList.contains('note-checkbox')) {
                if (target.checked) {
                    target.setAttribute('checked', 'checked');
                } else {
                    target.removeAttribute('checked');
                }
                const row = target.closest('.note-check-row');
                const textSpan = row ? row.querySelector('.note-check-text') : null;
                if (textSpan) {
                    if (target.checked) {
                        textSpan.classList.add('line-through', 'text-stone-400');
                    } else {
                        textSpan.classList.remove('line-through', 'text-stone-400');
                    }
                }
                this.scheduleNoteSave();
            }
        },

        handleNoteEditorKeydown(event) {
            if (event.key !== 'Enter' || event.shiftKey) return;
            const sel = window.getSelection();
            if (!sel || !sel.rangeCount) return;
            let node = sel.anchorNode;
            if (node && node.nodeType === 3) node = node.parentElement;
            const row = node ? node.closest('.note-check-row') : null;
            if (!row) return;

            event.preventDefault();
            const textSpan = row.querySelector('.note-check-text');
            const cleanText = textSpan ? textSpan.textContent.replace(/\u200B/g, '').trim() : '';

            if (!cleanText) {
                // Exit checklist on empty line (like Apple Notes)
                const normalLine = document.createElement('div');
                normalLine.innerHTML = '<br>';
                row.replaceWith(normalLine);
                const range = document.createRange();
                range.selectNodeContents(normalLine);
                range.collapse(true);
                sel.removeAllRanges();
                sel.addRange(range);
            } else {
                // Create next checklist item below
                const nextRow = document.createElement('div');
                nextRow.className = 'note-check-row flex items-start gap-2 my-1';
                nextRow.innerHTML = '<input type="checkbox" class="note-checkbox mt-1 w-4 h-4 rounded text-diary-accent cursor-pointer flex-shrink-0" contenteditable="false"><span class="note-check-text flex-1 min-w-[20px]">&#8203;</span>';
                row.after(nextRow);
                const nextSpan = nextRow.querySelector('.note-check-text');
                if (nextSpan) {
                    const range = document.createRange();
                    range.selectNodeContents(nextSpan);
                    range.collapse(false);
                    sel.removeAllRanges();
                    sel.addRange(range);
                }
            }
            this.scheduleNoteSave();
        },

        handleNoteEditorClick(event) {
            const link = event.target && event.target.closest ? event.target.closest('a') : null;
            if (link && link.href) {
                event.preventDefault();
                window.api.openExternal(link.href);
            }
        },

        formatNoteDate(isoStr) {
            if (!isoStr) return '';
            try {
                const d = new Date(isoStr);
                return new Intl.DateTimeFormat('fa-IR', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                }).format(d);
            } catch (e) {
                return '';
            }
        },

        // ================= GLOBAL SEARCH ACTIONS =================
        get totalSearchResultsCount() {
            const r = this.searchResults;
            return (r.diary?.length || 0) + (r.todos?.length || 0) + (r.alarms?.length || 0) + (r.notes?.length || 0);
        },

        onSearchInput() {
            const q = this.searchQuery.trim();
            if (!q) {
                this.searchResults = { diary: [], diaryTotal: 0, todos: [], todosTotal: 0, alarms: [], alarmsTotal: 0, notes: [], notesTotal: 0 };
                this.searchOpen = false;
                this.searchLimits = { diary: 20, todos: 20, alarms: 20, notes: 20 };
                if (this.searchTimer) clearTimeout(this.searchTimer);
                return;
            }
            this.searchLimits = { diary: 20, todos: 20, alarms: 20, notes: 20 };
            this.searchOpen = true;
            if (this.searchTimer) clearTimeout(this.searchTimer);
            this.searchTimer = setTimeout(() => {
                this.runSearch();
            }, 120);
        },

        async runSearch() {
            const q = this.searchQuery.trim();
            if (!q) return;
            const seq = ++this.searchSeq;
            const limits = {
                diary: this.searchLimits.diary,
                todos: this.searchLimits.todos,
                alarms: this.searchLimits.alarms,
                notes: this.searchLimits.notes
            };
            try {
                const res = await window.api.searchAll(q, limits);
                if (seq === this.searchSeq) {
                    this.searchResults = res;
                }
            } catch (e) {
                console.error('Error searching:', e);
            }
        },

        async loadMoreSearchSection(section) {
            if (!this.searchLimits || !(section in this.searchLimits)) return;
            this.searchLimits[section] += 50;
            await this.runSearch();
        },

        clearSearch() {
            this.searchQuery = '';
            this.searchResults = { diary: [], diaryTotal: 0, todos: [], todosTotal: 0, alarms: [], alarmsTotal: 0, notes: [], notesTotal: 0 };
            this.searchOpen = false;
        },

        async goToSearchResult(type, item) {
            this.searchOpen = false;

            if (type === 'diary') {
                this.setSection('diary');
                if (item.date) {
                    await this.selectDate(item.date);
                }
            } else if (type === 'todos') {
                // Ensure target todo is within render limit
                this.todosRenderLimit = Math.max(this.todosRenderLimit, this.todos.length);
                this.setSection('todos');
            } else if (type === 'alarms') {
                this.setSection('alarms');
            } else if (type === 'notes') {
                this.setSection('notes');
                await this.selectNote(item.id);
            }

            // Highlight target item prominently and scroll into view
            if (this.highlightTimer) clearTimeout(this.highlightTimer);
            this.highlightedType = type;
            this.highlightedId = item.id;

            this.$nextTick(() => {
                setTimeout(() => {
                    const selector = `[data-search-target="${type}-${item.id}"]`;
                    const el = document.querySelector(selector);
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }, 60);
            });

            this.highlightTimer = setTimeout(() => {
                this.highlightedType = null;
                this.highlightedId = null;
            }, 3000);
        },

    };
}
