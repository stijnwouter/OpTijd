/**
 * Op Tijd - Routine Planner App
 * Modular JavaScript Implementation with Preferences
 * Version: Stats V2 (Smart Migration) - FIXED DEFAULTS
 */

const RoutinePlanner = (function () {
    'use strict';

    // Constants
    // New key to force fresh start with defaults as requested
    const STORAGE_KEY = 'janaAppData_vFinal_PWA_STATS_V3_FIX';
    const OBSOLETE_KEYS = [
        'janaAppData_vFinal_PWA_STATS_V2_FEATURES',
        'janaAppData_vFinal_PWA_v2',
        'janaAppData_vFinal_PWA_STATS_V1'
    ];

    const COLORS = ["#f1c40f", "#3498db", "#2ecc71", "#e74c3c", "#9b59b6", "#1abc9c", "#e67e22", "#ff78cb", "#55efc4", "#8e44ad"];
    const QUOTES = [
        "Geweldig gedaan! 🌟",
        "Je bent echt op dreef! 🚀",
        "Wat een progressie! 💪",
        "Blijf zo doorgaan! ⭐",
        "Je bent fantastisch bezig! ✨",
        "Dit gaat heel goed! 🎯",
        "Top werk! 👏",
        "Je hebt dit helemaal onder controle! 💫",
        "Sterk gedaan! 🔥",
        "Je bent een ster! ⭐",
        "Ongelofelijk goed bezig! 🌈",
        "Dit is echt super! 🎉",
        "Je maakt het waar! 💎",
        "Geweldige focus! 🎯",
        "Je doet het perfect! ✅",
        "Zo moet het! 👌",
        "Fantastisch! 🌟",
        "Je bent unstoppable! 🚀",
        "Blijf deze energie vasthouden! ⚡",
        "Je crusht het! 💪"
    ];

    const OCHTEND_DEFAULTS = [
        { name: "Bed opmaken", duration: 120, timeLeft: 120, done: false },
        { name: "Pilletjes nemen", duration: 180, timeLeft: 180, done: false },
        { name: "Aankleden", duration: 600, timeLeft: 600, done: false },
        { name: "Ontbijten", duration: 900, timeLeft: 900, done: false },
        { name: "Tanden poetsen", duration: 240, timeLeft: 240, done: false },
        { name: "Koffie maken", duration: 240, timeLeft: 240, done: false },
        { name: "Koffie drinken", duration: 480, timeLeft: 480, done: false },
        { name: "Make-up", duration: 420, timeLeft: 420, done: false },
        { name: "Gezicht wassen", duration: 300, timeLeft: 300, done: false },
        { name: "Toilet", duration: 240, timeLeft: 240, done: false }
    ];

    const AVOND_DEFAULTS = [
        { name: "Medicatie nemen", duration: 180, timeLeft: 180, done: false },
        { name: "Pyjama aandoen", duration: 600, timeLeft: 600, done: false },
        { name: "Nog iets eten", duration: 900, timeLeft: 900, done: false },
        { name: "Tanden poetsen", duration: 120, timeLeft: 120, done: false },
        { name: "Toilet", duration: 240, timeLeft: 240, done: false }
    ];

    const DEFAULT_PREFERENCES = {
        checklistMode: false,
        alarmEnabled: true,
        confetti: false,      // Default OFF
        positiveSound: false, // Default OFF
        quotes: false,        // Default OFF
        autoStart: true       // Automatically start next task after completing one
    };

    // State
    let appData = null;
    let currentIdx = 0;
    let timerId = null;
    let isRunning = false;
    let alarmPlaying = false;
    let chartInstance = null;
    let selectedColor = "#f1c40f";
    let editingRoutineId = null;

    // DOM Elements (cached)
    let elements = {};

    // ==================== STORAGE & MIGRATION ====================

    function loadData() {
        try {
            // 1. Try to load from the current, latest key
            let saved = localStorage.getItem(STORAGE_KEY);
            let data = null;

            if (saved) {
                // Happy path: Data exists on the new key
                data = JSON.parse(saved);
                console.log("Loaded existing data from storage");
            } else {
                // 2. Migration Path: Check older keys
                console.log("Checking for data to migrate...");
                for (const oldKey of OBSOLETE_KEYS) {
                    const oldData = localStorage.getItem(oldKey);
                    if (oldData) {
                        try {
                            console.log(`Found data in ${oldKey}, migrating...`);
                            data = JSON.parse(oldData);
                            // If valid data found, stop looking
                            if (data && data.routines) {
                                // MIGRATION ENFORCEMENT:
                                // User requested these to be OFF by default for the new version.
                                // We overwrite them during migration to ensure they start disabled.
                                if (data.preferences) {
                                    data.preferences.confetti = false;
                                    data.preferences.positiveSound = false;
                                    data.preferences.quotes = false;
                                }
                                break;
                            }
                        } catch (e) {
                            console.warn(`Corrupt data in ${oldKey}`, e);
                        }
                    }
                }

                // If we still found no data, create defaults
                if (!data) {
                    console.log("No existing data found, creating defaults");
                    data = createDefaultData();
                } else {
                    console.log("Migration successful");
                }
            }

            // 3. Schema Updates (Apply to BOTH migrated and existing data)

            // Ensure preferences object exists
            if (!data.preferences) {
                data.preferences = { ...DEFAULT_PREFERENCES };
            } else {
                // Ensure all keys from DEFAULT_PREFERENCES exist in data.preferences
                // This handles cases where new preferences (like 'quotes') weren't in the old data
                Object.keys(DEFAULT_PREFERENCES).forEach(key => {
                    if (data.preferences[key] === undefined) {
                        data.preferences[key] = DEFAULT_PREFERENCES[key];
                    }
                });
            }

            // Ensure 'elapsedTime' exists on all tasks (New Feature)
            if (data.routines) {
                data.routines.forEach(r => {
                    r.tasks.forEach(t => {
                        if (typeof t.elapsedTime === 'undefined') {
                            t.elapsedTime = 0;
                        }
                    });
                });
            }

            // Check for daily reset
            const today = new Date().toDateString();
            if (data.lastDate !== today) {
                data.routines.forEach(r => r.tasks.forEach(t => {
                    t.done = false;
                    t.skipped = false; // Reset skipped
                    t.timeLeft = t.duration;
                    t.elapsedTime = 0; // Reset tracked time for new day
                }));
                data.lastDate = today;
            }

            // SAVE MIGRATED DATA IMMEDIATELY
            // This ensures that if the user closes the app right after open, the migration (and pref reset) is remembered.
            // We use a temporary save since 'appData' global is not yet assigned.
            // Be careful not to overwrite if we just read from the SAME key.
            if (!saved) {
                console.log("Saving newly created/migrated data");
                localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            }

            return data;
        } catch (error) {
            console.error('Error loading data:', error);
            const defaultData = createDefaultData();
            // Immediately save the default data
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultData));
                console.log("Saved default data after error");
            } catch (saveError) {
                console.error('Error saving default data:', saveError);
            }
            return defaultData;
        }
    }

    function createDefaultData() {
        console.log("Creating default data with OCHTEND_DEFAULTS:", OCHTEND_DEFAULTS);
        console.log("Creating default data with AVOND_DEFAULTS:", AVOND_DEFAULTS);

        const defaultData = {
            routines: [
                {
                    id: 1,
                    name: "Ochtendroutine",
                    color: "#f1c40f",
                    tasks: JSON.parse(JSON.stringify(OCHTEND_DEFAULTS))
                },
                {
                    id: 2,
                    name: "Avondroutine",
                    color: "#3498db",
                    tasks: JSON.parse(JSON.stringify(AVOND_DEFAULTS))
                }
            ],
            activeId: 1,
            logs: [],
            lastDate: new Date().toDateString(),
            preferences: { ...DEFAULT_PREFERENCES }
        };

        console.log("Created default data:", defaultData);
        return defaultData;
    }

    function save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
            console.log("Data saved successfully");
        } catch (error) {
            console.error('Error saving to localStorage:', error);
            if (error.name === 'QuotaExceededError') {
                alert('Opslag vol! Probeer oude statistieken te verwijderen.');
            }
        }
    }

    // ==================== PREFERENCES ====================

    function updatePref(key, val) {
        appData.preferences[key] = val;
        save();
        init();
    }

    function loadPreferencesUI() {
        const prefCheckboxes = {
            'prefChecklist': 'checklistMode',
            'prefAlarm': 'alarmEnabled',
            'prefConfetti': 'confetti',
            'prefSound': 'positiveSound',
            'prefQuotes': 'quotes',
            'prefAutoStart': 'autoStart'
        };

        Object.keys(prefCheckboxes).forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.checked = appData.preferences[prefCheckboxes[id]];
            }
        });
    }

    // ==================== CORE LOGIC ====================

    function getActiveRoutine() {
        return appData.routines.find(r => r.id === appData.activeId);
    }

    function init() {
        if (!appData) {
            console.error("appData is null in init()");
            return;
        }

        const r = getActiveRoutine();
        if (!r) {
            console.error("No active routine found");
            return;
        }

        console.log("Initializing with routine:", r.name, "Tasks:", r.tasks.length);

        // Update Date
        const opts = { weekday: 'long', day: 'numeric', month: 'long' };
        elements.todayDate.innerText = new Date().toLocaleDateString('nl-NL', opts);

        // Update Routine Header with color
        elements.routineHeader.innerText = r.name;

        // Apply routine color to UI elements
        applyRoutineColor(r.color);

        // Find first incomplete task
        let found = false;
        for (let i = 0; i < r.tasks.length; i++) {
            if (!r.tasks[i].done) {
                currentIdx = i;
                found = true;
                break;
            }
        }

        if (!found) {
            currentIdx = r.tasks.length - 1;
        }

        updateUI();
        renderTaskList();
        renderSidebar();
    }

    function applyRoutineColor(color) {
        // Apply routine color to various UI elements
        const root = document.documentElement;

        // Update CSS custom property for the accent color
        root.style.setProperty('--routine-color', color);

        // Apply to header title gradient
        const headerTitle = document.getElementById('routineHeader');
        if (headerTitle) {
            headerTitle.style.background = `linear-gradient(135deg, ${color} 0%, ${adjustColor(color, -20)} 100%)`;
            headerTitle.style.webkitBackgroundClip = 'text';
            headerTitle.style.webkitTextFillColor = 'transparent';
            headerTitle.style.backgroundClip = 'text';
        }

        // Apply to header wrapper border
        const headerWrapper = document.querySelector('.header-wrapper');
        if (headerWrapper) {
            headerWrapper.style.borderBottom = `1px solid ${adjustColor(color, 80)}`;
        }

        // Apply to timer box border and background
        const timerBox = document.querySelector('.compact-timer-box');
        if (timerBox) {
            timerBox.style.borderColor = color;
            timerBox.style.background = `linear-gradient(135deg, ${adjustColor(color, 95)} 0%, ${adjustColor(color, 90)} 100%)`;
            timerBox.style.boxShadow = `0 4px 12px ${adjustColor(color, 80, 0.1)}`;
        }

        // Apply to timer digits
        const timer = document.getElementById('timer');
        if (timer) {
            timer.style.background = `linear-gradient(135deg, ${adjustColor(color, -20)} 0%, ${color} 100%)`;
            timer.style.webkitBackgroundClip = 'text';
            timer.style.webkitTextFillColor = 'transparent';
            timer.style.backgroundClip = 'text';
        }

        // Apply to progress bars
        const mainProgressBar = document.getElementById('mainProgressBar');
        const fullProgressBar = document.getElementById('fullProgressBar');
        if (mainProgressBar) {
            mainProgressBar.style.background = `linear-gradient(90deg, ${adjustColor(color, -20)} 0%, ${color} 100%)`;
            mainProgressBar.style.boxShadow = `0 2px 6px ${adjustColor(color, 60, 0.3)}`;
        }
        if (fullProgressBar) {
            fullProgressBar.style.background = `linear-gradient(90deg, ${adjustColor(color, -20)} 0%, ${color} 100%)`;
            fullProgressBar.style.boxShadow = `0 2px 8px ${adjustColor(color, 60, 0.3)}`;
        }

        // Apply to check button (if SVG)
        const checkBtn = document.getElementById('stickyCheckBtn');
        if (checkBtn) {
            const gradientStops = checkBtn.querySelectorAll('#goldGrad stop');
            if (gradientStops.length >= 3) {
                gradientStops[0].style.stopColor = adjustColor(color, 40);
                gradientStops[1].style.stopColor = color;
                gradientStops[2].style.stopColor = adjustColor(color, -20);
            }
            checkBtn.style.filter = `drop-shadow(0 4px 8px ${adjustColor(color, 60, 0.3)})`;
        }

        // Apply to icon buttons background
        const iconBtns = document.querySelectorAll('.icon-btn');
        iconBtns.forEach(btn => {
            btn.style.background = `${adjustColor(color, 92, 0.15)}`;
        });

        // Apply to START button
        const startBtn = document.getElementById('startBtn');
        if (startBtn && !startBtn.classList.contains('btn-start')) {
            // Only if not already styled as start button
        }

        // Apply to active task highlighting
        const activeTasks = document.querySelectorAll('.task-item.active');
        activeTasks.forEach(task => {
            task.style.borderLeftColor = color;
            task.style.background = `linear-gradient(135deg, ${adjustColor(color, 95)} 0%, ${adjustColor(color, 92)} 100%)`;
            task.style.boxShadow = `0 2px 8px ${adjustColor(color, 85, 0.15)}`;
        });

        // Apply to sticky footer border
        const stickyFooter = document.querySelector('.sticky-status-bar');
        if (stickyFooter) {
            stickyFooter.style.borderTop = `1px solid ${adjustColor(color, 80)}`;
        }

        // Apply to primary buttons
        const primaryBtns = document.querySelectorAll('.btn-primary');
        primaryBtns.forEach(btn => {
            if (!btn.id || btn.id !== 'resetBtn') { // Don't change reset button
                btn.style.background = `linear-gradient(135deg, ${color} 0%, ${adjustColor(color, -20)} 100%)`;
            }
        });
    }

    function adjustColor(color, percent, alpha = null) {
        // Adjust color brightness by percent
        const num = parseInt(color.replace("#", ""), 16);
        const amt = Math.round(2.55 * percent);
        const R = Math.min(255, Math.max(0, (num >> 16) + amt));
        const G = Math.min(255, Math.max(0, (num >> 8 & 0x00FF) + amt));
        const B = Math.min(255, Math.max(0, (num & 0x0000FF) + amt));

        if (alpha !== null) {
            return `rgba(${R}, ${G}, ${B}, ${alpha})`;
        }
        return "#" + (0x1000000 + (R * 0x10000) + (G * 0x100) + B).toString(16).slice(1);
    }

    function hexToRgb(hex) {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ?
            `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` :
            '241, 196, 15'; // fallback to default gold
    }

    function updateUI() {
        const r = getActiveRoutine();
        const t = r.tasks[currentIdx];

        elements.currentTaskName.innerText = t.name;

        // In checklist mode: hide timer and current task progress
        if (appData.preferences.checklistMode) {
            elements.timer.style.display = 'none';
            elements.mainProgressBar.parentElement.style.display = 'none';
        } else {
            elements.timer.style.display = 'block';
            elements.mainProgressBar.parentElement.style.display = 'block';
            elements.timer.innerText = formatTime(t.timeLeft);

            if (t.timeLeft < 0) {
                elements.timer.classList.add('overtime-timer');
                // Override gradient to show solid red when overtime
                elements.timer.style.background = 'none';
                elements.timer.style.webkitBackgroundClip = 'unset';
                elements.timer.style.webkitTextFillColor = 'var(--danger)';
                elements.timer.style.backgroundClip = 'unset';
            } else {
                elements.timer.classList.remove('overtime-timer');
            }

            const prog = ((t.duration - t.timeLeft) / t.duration) * 100;
            elements.mainProgressBar.style.width = Math.max(0, Math.min(100, prog)) + '%';
        }

        const totalDur = r.tasks.reduce((a, x) => a + x.duration, 0);
        const totalLeft = r.tasks.reduce((a, x) => x.done ? a : a + x.timeLeft, 0);
        const fullProg = ((totalDur - totalLeft) / totalDur) * 100;

        elements.fullProgressBar.style.width = fullProg + '%';
        elements.percLabel.innerText = Math.round(fullProg) + '%';

        // In checklist mode: hide "Nog nodig" time, only show "Klaar om"
        if (appData.preferences.checklistMode) {
            elements.totalTimeLabel.parentElement.style.display = 'none';
        } else {
            elements.totalTimeLabel.parentElement.style.display = 'inline';
            elements.totalTimeLabel.innerText = formatTime(totalLeft);
        }

        const end = new Date(Date.now() + totalLeft * 1000);
        elements.endTimeLabel.innerText = end.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

        elements.stickyCheckBtn.disabled = !isRunning;

        // Hide/show menu icons and control buttons based on timer state
        const burgerIcon = document.getElementById('burgerIcon');
        const gearIcon = document.getElementById('gearIcon');
        const addTimeBtn = document.getElementById('addTimeBtn');
        const subtractTimeBtn = document.getElementById('subtractTimeBtn');
        const resetBtn = document.getElementById('resetBtn');

        if (isRunning) {
            burgerIcon.classList.add('hidden');
            gearIcon.classList.add('hidden');
            if (addTimeBtn) addTimeBtn.style.display = 'none';
            if (subtractTimeBtn) subtractTimeBtn.style.display = 'none';
            if (resetBtn) resetBtn.style.display = 'none';
        } else {
            burgerIcon.classList.remove('hidden');
            gearIcon.classList.remove('hidden');
            if (addTimeBtn) addTimeBtn.style.display = 'block';
            if (subtractTimeBtn) subtractTimeBtn.style.display = 'block';
            if (resetBtn) resetBtn.style.display = 'block';
        }

        // Update start button text
        if (isRunning) {
            elements.startBtn.innerText = "PAUZE";
        } else {
            elements.startBtn.innerText = "START";
        }

        // Reapply routine color to ensure consistency
        const routine = getActiveRoutine();
        if (routine && routine.color) {
            applyRoutineColor(routine.color);
        }
    }

    function renderTaskList() {
        const r = getActiveRoutine();
        let html = '';

        r.tasks.forEach((t, i) => {
            let cls = 'task-item';
            if (t.done && !t.skipped) cls += ' done';
            if (t.skipped) cls += ' skipped';
            if (i === currentIdx && !t.done) cls += ' active';

            const min = Math.floor(t.duration / 60);
            const timeDisplay = appData.preferences.checklistMode ? '' : ` (${min}m)`;

            // Determine icon to show
            let icon = '';
            if (t.skipped) {
                icon = '<span style="color:#999; font-size:1.3rem;" title="Overgeslagen">⏭️</span>';
            } else if (t.done) {
                icon = '<span style="color:var(--success); font-size:1.5rem;">✓</span>';
            }

            html += `
                <div class="${cls}" role="listitem">
                    <span onclick="RoutinePlanner.switchToTask(${i})" style="cursor:pointer; flex:1;">
                        ${escapeHtml(t.name)}${timeDisplay}
                    </span>
                    ${icon}
                    ${!t.done && !isRunning ? `
                        <button onclick="RoutinePlanner.moveTask(${i}, -1); event.stopPropagation();" 
                                class="btn-small" 
                                ${i === 0 ? 'disabled' : ''}
                                aria-label="Verplaats taak omhoog"
                                style="min-width:35px;">↑</button>
                        <button onclick="RoutinePlanner.moveTask(${i}, 1); event.stopPropagation();" 
                                class="btn-small"
                                ${i === r.tasks.length - 1 ? 'disabled' : ''}
                                aria-label="Verplaats taak omlaag"
                                style="min-width:35px;">↓</button>
                    ` : ''}
                </div>
            `;
        });

        elements.taskList.innerHTML = html;
    }

    function renderSidebar() {
        let html = '';

        appData.routines.forEach(r => {
            const done = r.tasks.filter(t => t.done).length;
            const total = r.tasks.length;
            const perc = total > 0 ? (done / total) * 100 : 0;

            const active = r.id === appData.activeId ? 'active' : '';

            html += `
                <div class="routine-link ${active}" 
                     style="border-left-color: ${r.color};"
                     onclick="RoutinePlanner.switchRoutine(${r.id})"
                     oncontextmenu="event.preventDefault(); RoutinePlanner.openRoutineModal(true, ${r.id});"
                     role="button" 
                     tabindex="0"
                     aria-label="Schakel naar ${escapeHtml(r.name)}, ${done} van ${total} taken voltooid">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <b>${escapeHtml(r.name)}</b>
                        <span style="color:#999; font-size:0.9rem;">${done}/${total}</span>
                    </div>
                    <div class="menu-progress-bg">
                        <div class="menu-progress-fill" style="width:${perc}%; background:${r.color};"></div>
                    </div>
                </div>
            `;
        });

        elements.routineList.innerHTML = html;
    }

    function toggleTimer() {
        if (isRunning) {
            clearInterval(timerId);
            isRunning = false;
            elements.startBtn.innerText = "START";
            elements.stickyCheckBtn.disabled = true;
            if (elements.stickySkipBtn) elements.stickySkipBtn.disabled = true;
        } else {
            isRunning = true;
            elements.startBtn.innerText = "PAUZE";
            elements.stickyCheckBtn.disabled = false;
            if (elements.stickySkipBtn) elements.stickySkipBtn.disabled = false;

            timerId = setInterval(() => {
                const r = getActiveRoutine();
                const t = r.tasks[currentIdx];

                t.timeLeft--;
                t.elapsedTime++;

                updateUI();

                if (t.timeLeft === 0 && appData.preferences.alarmEnabled) {
                    playAlarm();
                    // Haptic feedback op mobiel
                    if (navigator.vibrate) {
                        navigator.vibrate([200, 100, 200, 100, 200]);
                    }
                }
            }, 1000);
        }

        save();
        updateUI();
    }

    function completeTask() {
        const r = getActiveRoutine();
        const t = r.tasks[currentIdx];

        t.done = true;

        // Remember if timer was running before we clear it
        const wasRunning = isRunning;

        clearInterval(timerId);
        isRunning = false;
        elements.startBtn.innerText = "START";

        stopAlarm();

        if (appData.preferences.confetti) {
            confetti({
                particleCount: 100,
                spread: 70,
                origin: { y: 0.6 }
            });
        }

        if (appData.preferences.positiveSound && elements.checkSound) {
            elements.checkSound.currentTime = 0;
            elements.checkSound.play().catch(() => { });
        }

        if (appData.preferences.quotes) {
            showQuote();
        }

        const allDone = r.tasks.every(x => x.done);

        if (allDone) {
            logCompletion();
            showSuccessModal();
        } else {
            for (let i = currentIdx + 1; i < r.tasks.length; i++) {
                if (!r.tasks[i].done) {
                    currentIdx = i;
                    break;
                }
            }

            // Auto-start next task if preference is enabled and timer was running
            if (appData.preferences.autoStart && wasRunning) {
                save();
                init();
                // Restart the timer for the next task
                toggleTimer();
                return;
            }
        }

        save();
        init();
    }

    function skipTask() {
        const r = getActiveRoutine();
        const t = r.tasks[currentIdx];

        // Mark task as skipped
        t.skipped = true;
        t.done = true; // Also mark as done so it won't run again

        // Remember if timer was running before we clear it
        const wasRunning = isRunning;

        clearInterval(timerId);
        isRunning = false;
        elements.startBtn.innerText = "START";

        stopAlarm();

        // Check if all tasks are done (including skipped)
        const allDone = r.tasks.every(x => x.done);

        if (allDone) {
            logCompletion();
            showSuccessModal();
        } else {
            // Move to next task
            for (let i = currentIdx + 1; i < r.tasks.length; i++) {
                if (!r.tasks[i].done) {
                    currentIdx = i;
                    break;
                }
            }

            // Auto-start next task if preference is enabled and timer was running
            if (appData.preferences.autoStart && wasRunning) {
                save();
                init();
                // Restart the timer for the next task
                toggleTimer();
                return;
            }
        }

        save();
        init();
    }

    function logCompletion() {
        const r = getActiveRoutine();

        // Calculate ACTUAL time spent (elapsed time) instead of planned duration
        const totalElapsedMin = Math.floor(r.tasks.reduce((a, t) => a + t.elapsedTime, 0) / 60);
        const totalPlannedMin = Math.floor(r.tasks.reduce((a, t) => a + t.duration, 0) / 60);

        // Calculate skipped tasks statistics
        const skippedTasks = r.tasks.filter(t => t.skipped);
        const skippedCount = skippedTasks.length;
        const skippedPlannedMin = Math.floor(skippedTasks.reduce((a, t) => a + t.duration, 0) / 60);

        const dateStr = new Date().toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' });
        const timeOfDay = new Date().getHours(); // For time-of-day analysis

        // Calculate performance metrics
        const tasksCompleted = r.tasks.filter(t => t.done && !t.skipped).length;
        const totalTasks = r.tasks.length;
        const completionRate = (tasksCompleted / totalTasks) * 100;

        // Calculate how much faster/slower than planned
        const timeVariance = totalElapsedMin - totalPlannedMin;
        const timeVariancePercent = totalPlannedMin > 0 ? ((timeVariance / totalPlannedMin) * 100) : 0;

        // Count tasks that went over/under time (excluding skipped)
        let tasksOverTime = 0;
        let tasksUnderTime = 0;
        let tasksOnTime = 0;

        r.tasks.forEach(t => {
            if (t.skipped) return; // Don't count skipped tasks
            const variance = t.elapsedTime - t.duration;
            if (variance > 60) tasksOverTime++; // More than 1 min over
            else if (variance < -60) tasksUnderTime++; // More than 1 min under
            else tasksOnTime++;
        });

        const existingLog = appData.logs.find(l => l.routineId === r.id && l.date === dateStr);

        if (existingLog) {
            existingLog.duration = totalElapsedMin; // Actual time spent
            existingLog.plannedDuration = totalPlannedMin;
            existingLog.skippedCount = skippedCount;
            existingLog.skippedMinutes = skippedPlannedMin;
            existingLog.timestamp = Date.now();
            existingLog.timeOfDay = timeOfDay;
            existingLog.completionRate = completionRate;
            existingLog.timeVariance = timeVariance;
            existingLog.timeVariancePercent = timeVariancePercent;
            existingLog.tasksOverTime = tasksOverTime;
            existingLog.tasksUnderTime = tasksUnderTime;
            existingLog.tasksOnTime = tasksOnTime;
            existingLog.tasks = r.tasks.map(t => ({
                name: t.name,
                planned: t.duration,
                actual: t.elapsedTime,
                skipped: t.skipped || false
            }));
        } else {
            appData.logs.push({
                routineId: r.id,
                routineName: r.name,
                date: dateStr,
                timestamp: Date.now(),
                timeOfDay: timeOfDay,
                duration: totalElapsedMin, // Actual time spent
                plannedDuration: totalPlannedMin,
                skippedCount: skippedCount,
                skippedMinutes: skippedPlannedMin,
                completionRate: completionRate,
                timeVariance: timeVariance,
                timeVariancePercent: timeVariancePercent,
                tasksOverTime: tasksOverTime,
                tasksUnderTime: tasksUnderTime,
                tasksOnTime: tasksOnTime,
                tasks: r.tasks.map(t => ({
                    name: t.name,
                    planned: t.duration,
                    actual: t.elapsedTime,
                    skipped: t.skipped || false
                }))
            });
        }

        if (appData.logs.length > 100) {
            appData.logs.sort((a, b) => b.timestamp - a.timestamp);
            appData.logs = appData.logs.slice(0, 100);
        }

        save();
    }

    function showSuccessModal() {
        const modal = document.getElementById('successModal');
        const quoteEl = document.getElementById('successQuote');
        const statsEl = document.getElementById('successStats');

        const r = getActiveRoutine();
        // Calculate actual elapsed seconds first, then convert to minutes
        const totalSeconds = r.tasks.reduce((a, t) => a + (t.elapsedTime || 0), 0);
        const totalMin = Math.max(1, Math.round(totalSeconds / 60)); // Min 1 minute to avoid "0 minutes"

        quoteEl.innerText = `"${QUOTES[Math.floor(Math.random() * QUOTES.length)]}"`;
        statsEl.innerText = `Je hebt ${r.name} voltooid in ongeveer ${totalMin} minuten!`;

        modal.style.display = 'flex';

        if (appData.preferences.confetti) {
            setTimeout(() => {
                confetti({
                    particleCount: 150,
                    spread: 100,
                    origin: { y: 0.5 }
                });
            }, 300);
        }
    }

    function closeSuccessModal() {
        document.getElementById('successModal').style.display = 'none';
    }

    function playAlarm() {
        if (!alarmPlaying && elements.alarm) {
            elements.alarm.currentTime = 0;
            elements.alarm.play().catch(() => { });
            alarmPlaying = true;
        }
    }

    function stopAlarm() {
        if (elements.alarm) {
            elements.alarm.pause();
            elements.alarm.currentTime = 0;
            alarmPlaying = false;
        }
    }

    function showQuote() {
        const toast = document.getElementById('quoteToast');
        toast.innerText = QUOTES[Math.floor(Math.random() * QUOTES.length)];
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 2000);
    }

    function formatTime(s) {
        const absS = Math.abs(s);
        const m = Math.floor(absS / 60);
        const sec = absS % 60;
        const sign = s < 0 ? '-' : '';
        return sign + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
    }

    function formatDuration(s) {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return sec > 0 ? `${m}m ${sec}s` : `${m}m`;
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // ==================== SIDEBAR & ROUTINES ====================

    function toggleSidebar() {
        // Prevent opening sidebar when timer is running
        if (isRunning && !elements.sidebar.classList.contains('open')) {
            return;
        }

        elements.sidebar.classList.toggle('open');
        const isOpen = elements.sidebar.classList.contains('open');
        elements.sidebarOverlay.style.display = isOpen ? 'block' : 'none';

        const burger = document.getElementById('burgerIcon');
        if (burger) {
            burger.setAttribute('aria-expanded', isOpen);
        }
    }

    function switchRoutine(id) {
        appData.activeId = id;
        currentIdx = 0;
        isRunning = false;
        clearInterval(timerId);

        elements.startBtn.disabled = false;
        elements.startBtn.innerText = "START";

        save();
        toggleSidebar();
        init();
    }

    function openRoutineModal(isEdit, routineId = null) {
        // Prevent opening routine modal when timer is running
        if (isRunning) {
            return;
        }

        const modal = document.getElementById('routineModal');
        const nameInput = document.getElementById('routineNameInput');
        const deleteBtn = document.getElementById('deleteRoutineBtn');
        const title = document.getElementById('routineModalTitle');
        const templateContainer = document.getElementById('templateContainer');

        if (isEdit && routineId) {
            editingRoutineId = routineId;
            const r = appData.routines.find(x => x.id === routineId);
            nameInput.value = r.name;
            selectedColor = r.color;
            title.innerText = "Routine Aanpassen";
            deleteBtn.style.display = 'block';
            templateContainer.style.display = 'none';
        } else {
            editingRoutineId = null;
            nameInput.value = '';
            selectedColor = COLORS[0];
            title.innerText = "Nieuwe Routine";
            deleteBtn.style.display = 'none';
            templateContainer.style.display = 'block';

            const select = document.getElementById('routineTemplateSelect');
            select.innerHTML = '<option value="">-- Geen (lege routine) --</option>';
            appData.routines.forEach(r => {
                select.innerHTML += `<option value="${r.id}">${escapeHtml(r.name)}</option>`;
            });
        }

        renderColorGrid();
        modal.style.display = 'flex';
    }

    function renderColorGrid() {
        const grid = document.getElementById('colorGrid');
        let html = '';

        COLORS.forEach(c => {
            const selected = c === selectedColor ? 'selected' : '';
            html += `
                <div class="color-option ${selected}" 
                     style="background:${c};"
                     onclick="RoutinePlanner.selectColor('${c}')"
                     role="radio"
                     aria-checked="${c === selectedColor}"
                     tabindex="0"></div>
            `;
        });

        grid.innerHTML = html;
    }

    function selectColor(c) {
        selectedColor = c;
        renderColorGrid();
    }

    function saveRoutineAction() {
        const name = document.getElementById('routineNameInput').value.trim();
        if (!name) {
            alert('Vul een naam in');
            return;
        }

        if (editingRoutineId) {
            const r = appData.routines.find(x => x.id === editingRoutineId);
            r.name = name;
            r.color = selectedColor;
        } else {
            const templateId = document.getElementById('routineTemplateSelect').value;
            let tasks = [];

            if (templateId) {
                const template = appData.routines.find(r => r.id === parseInt(templateId));
                if (template) {
                    tasks = JSON.parse(JSON.stringify(template.tasks));
                    tasks.forEach(t => {
                        t.done = false;
                        t.timeLeft = t.duration;
                        t.elapsedTime = 0;
                    });
                }
            }

            const newId = Math.max(...appData.routines.map(r => r.id)) + 1;
            appData.routines.push({
                id: newId,
                name: name,
                color: selectedColor,
                tasks: tasks
            });
        }

        save();
        closeModals();
    }

    function deleteActiveRoutine() {
        // Check VOOR verwijderen of er genoeg routines overblijven
        if (appData.routines.length <= 1) {
            alert('Je moet minimaal 1 routine hebben');
            return;
        }

        if (!confirm('Weet je zeker dat je deze routine wilt verwijderen? Dit kan niet ongedaan worden gemaakt.')) return;

        appData.routines = appData.routines.filter(r => r.id !== editingRoutineId);

        if (appData.activeId === editingRoutineId) {
            appData.activeId = appData.routines[0].id;
        }

        save();
        closeModals();
    }

    // ==================== SETTINGS MODAL ====================

    function openSettings() {
        // Prevent opening settings when timer is running
        if (isRunning) {
            return;
        }

        const modal = document.getElementById('settingsOverlay');
        loadPreferencesUI();
        renderSettingsList();
        modal.style.display = 'flex';
    }

    function renderSettingsList() {
        const r = getActiveRoutine();
        let html = '<div style="text-align:left; margin-top:20px;"><b>Taken:</b></div>';

        r.tasks.forEach((t, i) => {
            const min = Math.floor(t.duration / 60);

            html += `
                <div class="setting-row">
                    <input type="text" value="${escapeHtml(t.name)}" 
                           onchange="RoutinePlanner.updateTaskDetail(${i}, 'name', this.value)"
                           aria-label="Taaknaam">
                    <input type="number" value="${min}" style="width:70px"
                           onchange="RoutinePlanner.updateTaskDetail(${i}, 'duration', this.value * 60)"
                           aria-label="Duur in minuten">
                    <button onclick="RoutinePlanner.deleteTask(${i}); event.stopPropagation();" 
                            style="background:var(--danger); color:white; border:none; padding:10px; border-radius:10px; cursor:pointer;"
                            aria-label="Verwijder taak">🗑</button>
                </div>
            `;
        });

        elements.settingsList.innerHTML = html;
    }

    function updateTaskDetail(idx, field, val) {
        const r = getActiveRoutine();

        if (field === 'name') {
            r.tasks[idx].name = val;
        } else if (field === 'duration') {
            const newDur = parseInt(val);
            if (isNaN(newDur) || newDur < 60) return;
            r.tasks[idx].duration = newDur;
            r.tasks[idx].timeLeft = newDur;
        }

        save();
        renderSettingsList();
        init();
    }

    function addNewTask() {
        const name = document.getElementById('addName').value.trim();
        const min = parseInt(document.getElementById('addMin').value);

        if (!name || isNaN(min) || min < 1) {
            alert('Vul een naam en duur in');
            return;
        }

        const r = getActiveRoutine();
        r.tasks.push({
            name: name,
            duration: min * 60,
            timeLeft: min * 60,
            done: false,
            elapsedTime: 0
        });

        document.getElementById('addName').value = '';
        document.getElementById('addMin').value = '';

        save();
        renderSettingsList();
        init();
    }

    function deleteTask(idx) {
        const r = getActiveRoutine();

        if (r.tasks.length <= 1) {
            alert('Je moet minimaal 1 taak hebben');
            return;
        }

        if (!confirm('Taak verwijderen?')) return;

        r.tasks.splice(idx, 1);

        if (currentIdx >= r.tasks.length) {
            currentIdx = r.tasks.length - 1;
        }

        save();
        renderSettingsList();
        init();
    }

    // ==================== STATS MODAL ====================

    function openStats() {
        // Prevent opening stats when timer is running
        if (isRunning) {
            return;
        }

        const modal = document.getElementById('statsOverlay');
        modal.style.display = 'flex';
        switchStatsTab('overview');
    }

    function switchStatsTab(tab) {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.tab === tab) {
                btn.classList.add('active');
            }
        });

        const container = document.getElementById('statsBody');

        switch (tab) {
            case 'overview':
                renderStatsOverview(container);
                break;
            case 'insights':
                renderInsightsStats(container);
                break;
            case 'details':
                renderStatsDetails(container);
                break;
            case 'trends':
                renderStatsTrends(container);
                break;
        }
    }

    function renderStatsOverview(container) {
        if (appData.logs.length === 0) {
            container.innerHTML = '<p style="text-align:center; color:#999;">Start je eerste routine om statistieken te zien! 🚀</p>';
            return;
        }

        const totalLogs = appData.logs.length;
        const totalMin = appData.logs.reduce((a, l) => a + (l.duration || 0), 0);
        const totalPlannedMin = appData.logs.reduce((a, l) => a + (l.plannedDuration || l.duration || 0), 0);

        const today = new Date().toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' });
        const todayLogs = appData.logs.filter(l => l.date === today);
        const todayMin = todayLogs.reduce((a, l) => a + (l.duration || 0), 0);

        // Performance calculations
        const last7Days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            last7Days.push(d.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' }));
        }

        const last7Logs = appData.logs.filter(l => last7Days.includes(l.date));
        const streak = calculateStreak();
        const avgCompletionRate = appData.logs.reduce((a, l) => a + (l.completionRate || 100), 0) / totalLogs;

        // Time estimation accuracy (how close to planned time)
        const avgTimeVariance = appData.logs
            .filter(l => l.timeVariancePercent !== undefined)
            .reduce((a, l) => a + Math.abs(l.timeVariancePercent), 0) /
            Math.max(1, appData.logs.filter(l => l.timeVariancePercent !== undefined).length);

        // Best time of day (when most productive)
        const timeOfDayStats = {};
        appData.logs.forEach(l => {
            if (l.timeOfDay !== undefined) {
                const period = l.timeOfDay < 12 ? 'Ochtend' : l.timeOfDay < 18 ? 'Middag' : 'Avond';
                if (!timeOfDayStats[period]) timeOfDayStats[period] = { count: 0, totalVariance: 0 };
                timeOfDayStats[period].count++;
                timeOfDayStats[period].totalVariance += Math.abs(l.timeVariancePercent || 0);
            }
        });

        let bestTimeOfDay = 'N/A';
        let lowestVariance = Infinity;
        Object.keys(timeOfDayStats).forEach(period => {
            const avgVar = timeOfDayStats[period].totalVariance / timeOfDayStats[period].count;
            if (avgVar < lowestVariance && timeOfDayStats[period].count >= 2) {
                lowestVariance = avgVar;
                bestTimeOfDay = period;
            }
        });

        let html = `
            <div class="stats-summary">
                <div class="stat-card">
                    <b>${totalLogs}</b>
                    <div>Voltooide routines</div>
                </div>
                <div class="stat-card">
                    <b>${totalMin}</b>
                    <div>Werkelijke minuten</div>
                </div>
                <div class="stat-card">
                    <b>${streak}</b>
                    <div>Dagen streak 🔥</div>
                </div>
                <div class="stat-card">
                    <b>${Math.round(avgCompletionRate)}%</b>
                    <div>Gem. voltooiing</div>
                </div>
            </div>
            
            <div style="background:linear-gradient(135deg, #fff5e6 0%, #ffe6cc 100%); padding:20px; border-radius:15px; margin:20px 0; border-left:4px solid #ff9800;">
                <h4 style="margin-top:0; color:#e65100;">💡 Slimme Insights</h4>
                
                <div style="display:grid; gap:15px;">
                    <div style="background:white; padding:15px; border-radius:10px;">
                        <b style="color:#1976d2;">⏱️ Tijdsinschatting</b><br>
                        <span style="color:#666;">
                            Gemiddeld ${Math.round(avgTimeVariance)}% verschil tussen plan en werkelijkheid
                            ${avgTimeVariance < 15 ? ' - Uitstekend! 🎯' : avgTimeVariance < 30 ? ' - Goed bezig! 👍' : ' - Blijf oefenen! 💪'}
                        </span>
                    </div>
                    
                    <div style="background:white; padding:15px; border-radius:10px;">
                        <b style="color:#7b1fa2;">🌅 Beste tijdstip</b><br>
                        <span style="color:#666;">
                            ${bestTimeOfDay !== 'N/A' ?
                `Je bent het meest consistent in de ${bestTimeOfDay.toLowerCase()} ✨` :
                'Nog niet genoeg data - blijf routines doen! 📊'}
                        </span>
                    </div>
                    
                    <div style="background:white; padding:15px; border-radius:10px;">
                        <b style="color:#388e3c;">🎯 Consistentie</b><br>
                        <span style="color:#666;">
                            ${last7Logs.length} routines afgelopen 7 dagen
                            ${last7Logs.length >= 5 ? ' - Geweldig ritme! 🌟' : last7Logs.length >= 3 ? ' - Lekker bezig! 👏' : ' - Blijf volhouden! 💪'}
                        </span>
                    </div>
                    
                    <div style="background:white; padding:15px; border-radius:10px;">
                        <b style="color:#ff6f00;">⏭️ Flexibiliteit</b><br>
                        <span style="color:#666;">
                            ${(() => {
                const totalSkipped = appData.logs.reduce((a, l) => a + (l.skippedCount || 0), 0);
                const totalSkippedMin = appData.logs.reduce((a, l) => a + (l.skippedMinutes || 0), 0);
                if (totalSkipped === 0) {
                    return 'Geen taken overgeslagen - alles voltooid! ✅';
                }
                return `${totalSkipped} ${totalSkipped === 1 ? 'taak' : 'taken'} overgeslagen (${totalSkippedMin} min bespaard) - slim aangepast! 🎯`;
            })()}
                        </span>
                    </div>
                    
                    <div style="background:white; padding:15px; border-radius:10px;">
                        <b style="color:#d32f2f;">⚡ Efficiëntie</b><br>
                        <span style="color:#666;">
                            ${totalMin < totalPlannedMin ?
                `${totalPlannedMin - totalMin} min sneller dan gepland! 🚀` :
                totalMin === totalPlannedMin ?
                    'Precies op tijd - perfect! 👌' :
                    `${totalMin - totalPlannedMin} min meer tijd genomen 🐢`}
                        </span>
                    </div>
                </div>
            </div>
        `;

        html += '<h4 style="margin-top:25px;">📊 Per Routine</h4>';

        appData.routines.forEach(r => {
            const rLogs = appData.logs.filter(l => l.routineId === r.id);
            const rMin = rLogs.reduce((a, l) => a + (l.duration || 0), 0);
            const rPlannedMin = rLogs.reduce((a, l) => a + (l.plannedDuration || l.duration || 0), 0);
            const rAvgCompletion = rLogs.length > 0 ?
                rLogs.reduce((a, l) => a + (l.completionRate || 100), 0) / rLogs.length : 100;

            html += `
                <div style="padding:15px; border-left:4px solid ${r.color}; background:#f9f9f9; border-radius:10px; margin-bottom:12px;">
                    <b style="font-size:1.1rem;">${escapeHtml(r.name)}</b><br>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:8px; font-size:0.9rem;">
                        <span style="color:#666;">✅ ${rLogs.length}x voltooid</span>
                        <span style="color:#666;">⏱️ ${rMin} min gebruikt</span>
                        <span style="color:#666;">📈 ${Math.round(rAvgCompletion)}% gem. voltooiing</span>
                        <span style="color:#666;">
                            ${rMin < rPlannedMin ? '🚀 Sneller' : rMin === rPlannedMin ? '🎯 Op tijd' : '🐢 Langzamer'}
                        </span>
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
    }

    function calculateStreak() {
        if (appData.logs.length === 0) return 0;

        const sortedLogs = [...appData.logs].sort((a, b) => b.timestamp - a.timestamp);
        const uniqueDates = [...new Set(sortedLogs.map(l => l.date))];

        let streak = 0;
        const today = new Date();

        for (let i = 0; i < uniqueDates.length; i++) {
            const checkDate = new Date(today);
            checkDate.setDate(checkDate.getDate() - i);
            const checkDateStr = checkDate.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' });

            if (uniqueDates.includes(checkDateStr)) {
                streak++;
            } else {
                break;
            }
        }

        return streak;
    }

    function renderStatsDetails(container) {
        if (appData.logs.length === 0) {
            container.innerHTML = '<p style="text-align:center; color:#999;">Nog geen voltooide routines.</p>';
            return;
        }

        const sortedLogs = [...appData.logs].sort((a, b) => b.timestamp - a.timestamp).slice(0, 20);

        let html = '<table class="stats-table"><thead><tr><th>Datum</th><th>Routine</th><th>Duur</th></tr></thead><tbody>';

        sortedLogs.forEach(log => {
            html += `
                <tr>
                    <td>${log.date}</td>
                    <td>${escapeHtml(log.routineName)}</td>
                    <td>${log.duration} min</td>
                </tr>
            `;
        });

        html += '</tbody></table>';

        const recentLog = sortedLogs[0];
        if (recentLog && recentLog.tasks) {
            html += '<h4 style="margin-top:20px;">Laatste routine details</h4>';

            // Show skipped summary if any
            if (recentLog.skippedCount > 0) {
                html += `
                    <div style="background:#fff3e0; padding:12px; border-radius:10px; margin-bottom:15px; border-left:4px solid #ff9800;">
                        <b>⏭️ Overgeslagen:</b> ${recentLog.skippedCount} ${recentLog.skippedCount === 1 ? 'taak' : 'taken'} 
                        (${recentLog.skippedMinutes} min bespaard)
                    </div>
                `;
            }

            html += '<table class="stats-table"><thead><tr><th>Taak</th><th>Gepland</th><th>Werkelijk</th><th></th></tr></thead><tbody>';

            recentLog.tasks.forEach(d => {
                if (d.skipped) {
                    html += `
                        <tr style="opacity:0.6;">
                            <td>${escapeHtml(d.name)}</td>
                            <td>${formatDuration(d.planned)}</td>
                            <td style="color:#999;">⏭️ Overgeslagen</td>
                            <td></td>
                        </tr>
                    `;
                } else {
                    const isFaster = d.actual < d.planned;
                    const icon = isFaster ? '✅' : (d.actual > d.planned + 60 ? '⚠️' : '');

                    html += `
                        <tr>
                            <td>${escapeHtml(d.name)}</td>
                            <td>${formatDuration(d.planned)}</td>
                            <td>${formatDuration(d.actual)}</td>
                            <td>${icon}</td>
                        </tr>
                    `;
                }
            });

            html += '</tbody></table>';
        }

        container.innerHTML = html;
    }

    function renderInsightsStats(container) {
        if (appData.logs.length === 0) {
            container.innerHTML = '<p style="text-align:center; color:#999;">Start routines om inzichten te zien! 💡</p>';
            return;
        }

        // Consistency & Streak Analysis
        const streak = calculateStreak();
        const last30Days = [];
        for (let i = 29; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            last30Days.push(d.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' }));
        }
        const last30Logs = appData.logs.filter(l => last30Days.includes(l.date));
        const consistencyRate = (last30Logs.length / 30 * 100).toFixed(1);

        // Time Blindness - How accurate are time estimates?
        const logsWithVariance = appData.logs.filter(l => l.timeVariancePercent !== undefined);
        const avgVariance = logsWithVariance.length > 0 ?
            logsWithVariance.reduce((a, l) => a + Math.abs(l.timeVariancePercent), 0) / logsWithVariance.length : 0;

        const underestimateCount = logsWithVariance.filter(l => l.timeVariancePercent > 10).length;
        const overestimateCount = logsWithVariance.filter(l => l.timeVariancePercent < -10).length;
        const accurateCount = logsWithVariance.filter(l => Math.abs(l.timeVariancePercent) <= 10).length;

        // Task switching costs
        const logsWithTaskData = appData.logs.filter(l => l.tasksOverTime !== undefined);
        const avgTasksOverTime = logsWithTaskData.length > 0 ?
            logsWithTaskData.reduce((a, l) => a + l.tasksOverTime, 0) / logsWithTaskData.length : 0;

        // Best/Worst times
        const morningLogs = appData.logs.filter(l => l.timeOfDay >= 5 && l.timeOfDay < 12);
        const afternoonLogs = appData.logs.filter(l => l.timeOfDay >= 12 && l.timeOfDay < 18);
        const eveningLogs = appData.logs.filter(l => l.timeOfDay >= 18 || l.timeOfDay < 5);

        const timePerformance = [
            { period: 'Ochtend (5-12u)', logs: morningLogs, icon: '🌅' },
            { period: 'Middag (12-18u)', logs: afternoonLogs, icon: '☀️' },
            { period: 'Avond (18-5u)', logs: eveningLogs, icon: '🌙' }
        ].map(tp => {
            if (tp.logs.length === 0) return { ...tp, avgVar: null, score: 0 };
            const avgVar = tp.logs.reduce((a, l) => a + Math.abs(l.timeVariancePercent || 0), 0) / tp.logs.length;
            const score = 100 - avgVar; // Higher score = better
            return { ...tp, avgVar, score };
        }).sort((a, b) => b.score - a.score);

        let html = `
            <div style="background:linear-gradient(135deg, #e3f2fd 0%, #bbdefb 100%); padding:20px; border-radius:15px; margin-bottom:20px; border-left:4px solid #1976d2;">
                <h4 style="margin-top:0; color:#0d47a1;">💡 Slimme Inzichten</h4>
                <p style="color:#555; font-size:0.95rem; margin-bottom:0;">
                    Deze statistieken helpen je patronen herkennen en je routines optimaliseren.
                </p>
            </div>

            <div style="display:grid; gap:15px;">
                
                <!-- Consistency & Routine Building -->
                <div style="background:white; padding:18px; border-radius:12px; border-left:4px solid #4caf50; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
                    <h4 style="margin:0 0 12px 0; color:#2e7d32;">🔥 Consistentie & Gewoontevorming</h4>
                    <div style="display:grid; gap:8px;">
                        <div><b>Huidige streak:</b> ${streak} ${streak === 1 ? 'dag' : 'dagen'} 
                            ${streak >= 7 ? '🏆' : streak >= 3 ? '⭐' : '💪'}</div>
                        <div><b>Laatste 30 dagen:</b> ${last30Logs.length}/30 routines (${consistencyRate}%)
                            ${parseFloat(consistencyRate) >= 60 ? '🌟 Uitstekend!' :
                parseFloat(consistencyRate) >= 40 ? '👍 Goed bezig!' :
                    '💪 Blijf volhouden!'}</div>
                        <div style="margin-top:8px; padding:10px; background:#f1f8e9; border-radius:8px; font-size:0.9rem;">
                            💡 <b>Tip:</b> Consistentie is belangrijker dan perfectie. Probeer routines op dezelfde tijdstippen te doen!
                        </div>
                    </div>
                </div>

                <!-- Time Blindness -->
                <div style="background:white; padding:18px; border-radius:12px; border-left:4px solid #ff9800; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
                    <h4 style="margin:0 0 12px 0; color:#e65100;">⏱️ Tijdsinschatting</h4>
                    <div style="display:grid; gap:8px;">
                        <div><b>Gemiddelde afwijking:</b> ${avgVariance.toFixed(1)}%
                            ${avgVariance < 15 ? '🎯 Excellent!' : avgVariance < 30 ? '👍 Goed!' : '📈 Aan het leren!'}</div>
                        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; margin-top:8px;">
                            <div style="text-align:center; padding:8px; background:#ffebee; border-radius:6px;">
                                <b style="color:#c62828;">${underestimateCount}</b><br>
                                <small>Te kort ingeschat</small>
                            </div>
                            <div style="text-align:center; padding:8px; background:#e8f5e9; border-radius:6px;">
                                <b style="color:#2e7d32;">${accurateCount}</b><br>
                                <small>Accuraat (±10%)</small>
                            </div>
                            <div style="text-align:center; padding:8px; background:#fff3e0; border-radius:6px;">
                                <b style="color:#e65100;">${overestimateCount}</b><br>
                                <small>Te lang ingeschat</small>
                            </div>
                        </div>
                        <div style="margin-top:8px; padding:10px; background:#fff3e0; border-radius:8px; font-size:0.9rem;">
                            💡 <b>Tip:</b> ${underestimateCount > overestimateCount ?
                'Je schat tijd vaak te kort in. Voeg 25% buffer toe aan je schattingen!' :
                overestimateCount > underestimateCount ?
                    'Je schat tijd vaak te lang in. Dit kan leiden tot uitstelgedrag. Probeer kleinere tijdsblokken!' :
                    'Je tijdsinschattingen worden steeds beter! Blijf bewust bezig met hoelang dingen duren.'}
                        </div>
                    </div>
                </div>

                <!-- Task Switching & Hyperfocus -->
                <div style="background:white; padding:18px; border-radius:12px; border-left:4px solid #9c27b0; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
                    <h4 style="margin:0 0 12px 0; color:#6a1b9a;">🎯 Taak Focus & Switching</h4>
                    <div style="display:grid; gap:8px;">
                        <div><b>Gemiddeld taken over tijd:</b> ${avgTasksOverTime.toFixed(1)} per routine
                            ${avgTasksOverTime < 2 ? '🌟 Geweldig!' : avgTasksOverTime < 4 ? '👍 Goed!' : '⚠️ Let op!'}</div>
                        <div style="margin-top:8px; padding:10px; background:#f3e5f5; border-radius:8px; font-size:0.9rem;">
                            💡 <b>Tip:</b> ${avgTasksOverTime < 3 ?
                'Je blijft goed bij je tijden! Blijf timers gebruiken om hyperfocus te voorkomen.' :
                'Veel taken lopen uit. Probeer alarmen te gebruiken om op tijd te stoppen, ook als je in flow bent!'}
                        </div>
                    </div>
                </div>

                <!-- Optimal Time of Day -->
                <div style="background:white; padding:18px; border-radius:12px; border-left:4px solid #2196f3; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
                    <h4 style="margin:0 0 12px 0; color:#1565c0;">🌅 Beste Tijdstip van de Dag</h4>
                    <div style="display:grid; gap:10px;">
                        ${timePerformance.map((tp, idx) => `
                            <div style="padding:10px; background:${idx === 0 ? '#e3f2fd' : '#f5f5f5'}; border-radius:8px; border-left:3px solid ${idx === 0 ? '#1976d2' : '#bdbdbd'};">
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <span><b>${tp.icon} ${tp.period}</b></span>
                                    ${tp.logs.length > 0 ? `
                                        <span style="color:#666;">
                                            ${tp.logs.length} routines | 
                                            ${tp.avgVar !== null ? `${tp.avgVar.toFixed(0)}% afwijking` : 'N/A'}
                                            ${idx === 0 ? ' 🏆' : ''}
                                        </span>
                                    ` : '<span style="color:#999;">Nog geen data</span>'}
                                </div>
                            </div>
                        `).join('')}
                        <div style="margin-top:8px; padding:10px; background:#e3f2fd; border-radius:8px; font-size:0.9rem;">
                            💡 <b>Tip:</b> ${timePerformance[0].logs.length > 2 ?
                `Jouw beste tijd is ${timePerformance[0].period.toLowerCase()}! Plan belangrijke routines op dit moment.` :
                'Doe meer routines om je optimale tijdstip te ontdekken. Iedereen heeft zijn "golden hour"!'}
                        </div>
                    </div>
                </div>

                <!-- Progress & Motivation -->
                <div style="background:white; padding:18px; border-radius:12px; border-left:4px solid #f44336; box-shadow:0 2px 8px rgba(0,0,0,0.05);">
                    <h4 style="margin:0 0 12px 0; color:#c62828;">📈 Progressie & Motivatie</h4>
                    <div style="display:grid; gap:8px;">
                        <div><b>Totaal voltooide routines:</b> ${appData.logs.length} 
                            ${appData.logs.length >= 50 ? '🏆' : appData.logs.length >= 20 ? '⭐' : appData.logs.length >= 5 ? '👍' : '🌱'}</div>
                        ${appData.logs.length >= 10 ? `
                            <div><b>Trend laatste vs eerste 5:</b> 
                                ${(() => {
                    const first5 = appData.logs.slice(-5);
                    const last5 = appData.logs.slice(0, 5);
                    const first5Avg = first5.reduce((a, l) => a + Math.abs(l.timeVariancePercent || 0), 0) / 5;
                    const last5Avg = last5.reduce((a, l) => a + Math.abs(l.timeVariancePercent || 0), 0) / 5;
                    const improvement = first5Avg - last5Avg;
                    return improvement > 5 ?
                        '📈 Je wordt steeds beter in tijdsinschatting!' :
                        improvement < -5 ?
                            '📉 Meer variatie - misschien te veel op je bord?' :
                            '➡️ Stabiel niveau - goed bezig!';
                })()}
                            </div>
                        ` : ''}
                        <div style="margin-top:8px; padding:10px; background:#ffebee; border-radius:8px; font-size:0.9rem;">
                            💡 <b>Motivatie boost:</b> Je hebt al ${appData.logs.reduce((a, l) => a + (l.duration || 0), 0)} minuten aan routines voltooid! 
                            ${appData.logs.length >= 50 ? 'Je bent een routine meester! 🏆' :
                appData.logs.length >= 20 ? 'Geweldig commitment! 🌟' :
                    appData.logs.length >= 10 ? 'Je bouwt goede gewoontes! 💪' :
                        'Elke routine telt! Blijf doorgaan! 🚀'}
                        </div>
                    </div>
                </div>

            </div>
        `;

        container.innerHTML = html;
    }

    function renderStatsTrends(container) {
        container.innerHTML = `
            <canvas id="statsChart" width="400" height="250"></canvas>
            <p style="text-align:center; font-size:0.8rem; color:#999; margin-top:10px;">Laatste 7 dagen</p>
        `;

        const ctx = document.getElementById('statsChart').getContext('2d');

        const last7Dates = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            last7Dates.push(d.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' }));
        }

        const datasets = appData.routines.map(r => {
            const rLogs = appData.logs.filter(l => l.routineId === r.id);

            const data = last7Dates.map(dateStr => {
                const log = rLogs.find(l => l.date === dateStr);
                return log ? log.duration : null;
            });

            return {
                label: r.name,
                data: data,
                borderColor: r.color,
                tension: 0.3,
                spanGaps: true,
                fill: false
            };
        });

        new Chart(ctx, {
            type: 'line',
            data: { labels: last7Dates, datasets: datasets },
            options: {
                responsive: true,
                scales: {
                    y: { beginAtZero: true, title: { display: true, text: 'Minuten' } }
                }
            }
        });
    }

    // ==================== MISC ====================

    function closeModals() {
        document.querySelectorAll('.modal-overlay').forEach(m => m.style.display = 'none');
        init();
    }

    function switchToTask(idx) {
        const r = getActiveRoutine();
        if (r.tasks[idx].done) return;

        // Stop the current timer if running
        if (isRunning) {
            clearInterval(timerId);
            isRunning = false;
        }

        currentIdx = idx;
        save();
        updateUI();
        renderTaskList();
    }

    function moveTask(idx, dir) {
        const r = getActiveRoutine();
        const n = idx + dir;

        if (n < 0 || n >= r.tasks.length) return;

        [r.tasks[idx], r.tasks[n]] = [r.tasks[n], r.tasks[idx]];

        // Update currentIdx if we're moving the active task
        if (idx === currentIdx) {
            currentIdx = n;
        } else if (dir === -1 && n === currentIdx) {
            currentIdx = idx;
        } else if (dir === 1 && n === currentIdx) {
            currentIdx = idx;
        }

        save();
        updateUI();
        renderTaskList();
    }

    function changeTime(s) {
        const r = getActiveRoutine();
        r.tasks[currentIdx].timeLeft += s;
        r.tasks[currentIdx].duration = Math.max(10, r.tasks[currentIdx].duration + s);
        save();
        updateUI();
    }

    function resetRoutine() {
        if (!confirm("Alle taken terugzetten? Je voortgang voor deze routine gaat verloren.")) return;

        getActiveRoutine().tasks.forEach(t => {
            t.done = false;
            t.skipped = false; // Reset skipped status too
            t.timeLeft = t.duration;
            t.elapsedTime = 0;
        });

        currentIdx = 0;
        isRunning = false;
        clearInterval(timerId);

        elements.startBtn.disabled = false;
        elements.startBtn.innerText = "START";

        save();
        init();
    }

    // ==================== KEYBOARD NAVIGATION ====================

    function setupKeyboardNavigation() {
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeModals();
                if (elements.sidebar.classList.contains('open')) {
                    toggleSidebar();
                }
            }

            if (e.key === ' ' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
                e.preventDefault();
                toggleTimer();
            }

            if (e.key === 'Enter' && isRunning && e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
                e.preventDefault();
                completeTask();
            }
        });
    }

    // ==================== INITIALIZATION ====================

    function cacheElements() {
        elements = {
            stickyCheckBtn: document.getElementById('stickyCheckBtn'),
            stickySkipBtn: document.getElementById('stickySkipBtn'),
            sidebar: document.getElementById('sidebar'),
            sidebarOverlay: document.getElementById('sidebarOverlay'),
            routineList: document.getElementById('routineList'),
            routineHeader: document.getElementById('routineHeader'),
            todayDate: document.getElementById('todayDate'),
            currentTaskName: document.getElementById('currentTaskName'),
            timer: document.getElementById('timer'),
            mainProgressBar: document.getElementById('mainProgressBar'),
            taskList: document.getElementById('taskList'),
            startBtn: document.getElementById('startBtn'),
            fullProgressBar: document.getElementById('fullProgressBar'),
            percLabel: document.getElementById('percLabel'),
            totalTimeLabel: document.getElementById('totalTimeLabel'),
            endTimeLabel: document.getElementById('endTimeLabel'),
            settingsList: document.getElementById('settingsList'),
            alarm: document.getElementById('happyAlarm'),
            checkSound: document.getElementById('checkSound')
        };

        if (elements.alarm) elements.alarm.loop = true;
    }

    function start() {
        console.log("Starting RoutinePlanner app");
        appData = loadData();
        console.log("Loaded appData:", appData);
        cacheElements();
        setupKeyboardNavigation();
        init();
    }

    // ==================== DATA EXPORT/IMPORT ====================

    function exportData() {
        try {
            const dataStr = JSON.stringify(appData, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `optijd_backup_${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            alert('Backup succesvol gedownload!');
        } catch (e) {
            alert('Fout bij exporteren: ' + e.message);
        }
    }

    function importData() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const imported = JSON.parse(ev.target.result);
                    if (!imported.routines || !Array.isArray(imported.routines)) {
                        alert('Ongeldig backup bestand.');
                        return;
                    }
                    if (!confirm('Weet je zeker dat je je data wilt vervangen door deze backup? Je huidige data gaat verloren.')) return;
                    appData = imported;
                    save();
                    init();
                    alert('Data succesvol geïmporteerd!');
                } catch (err) {
                    alert('Fout bij importeren: ' + err.message);
                }
            };
            reader.readAsText(file);
        };
        input.click();
    }

    // Public API
    return {
        start,
        toggleTimer,
        completeTask,
        skipTask,
        changeTime,
        resetRoutine,
        toggleSidebar,
        switchRoutine,
        openStats,
        openSettings,
        openRoutineModal,
        saveRoutineAction,
        deleteActiveRoutine,
        addNewTask,
        deleteTask,
        updateTaskDetail,
        updatePref,
        closeModals,
        closeSuccessModal,
        switchToTask,
        moveTask,
        switchStatsTab,
        selectColor,
        exportData,
        importData
    };

})();

// Start App
document.addEventListener('DOMContentLoaded', RoutinePlanner.start);
