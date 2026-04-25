// ========== STATE ==========
let dailyEntries = [];
let expenseEntries = [];
let _entryIdCounter = 0;
function nextEntryId() { return ++_entryIdCounter; }

// ========== THEME ==========
function initTheme() {
    const savedTheme = localStorage.getItem('invoice-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = savedTheme || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('invoice-theme', next);
    showToast(`Switched to ${next} mode`);
}

// Initialize theme immediately to prevent flash
initTheme();

// ========== INITIALIZATION ==========
document.addEventListener('DOMContentLoaded', function() {
    const debouncedLiveTotals = debounce(updateLiveTotals, 150);

    document.getElementById('invoiceDate').valueAsDate = new Date();
    if (dailyEntries.length === 0) addDailyEntry();
    updatePreview();

    // Primary UI actions
    document.getElementById('themeToggleBtn')?.addEventListener('click', toggleTheme);
    document.getElementById('updatePreviewBtn')?.addEventListener('click', updatePreview);
    document.getElementById('printBtn')?.addEventListener('click', printInvoice);
    document.getElementById('saveBtn')?.addEventListener('click', saveToFile);
    document.getElementById('loadBtn')?.addEventListener('click', loadFromFile);
    document.getElementById('exportCsvBtn')?.addEventListener('click', exportCSV);
    document.getElementById('clearBtn')?.addEventListener('click', clearForm);
    document.getElementById('fileInput')?.addEventListener('change', handleFileLoad);
    document.getElementById('payType')?.addEventListener('change', togglePayTypeFields);
    document.getElementById('enableOvertime')?.addEventListener('change', toggleOTFields);
    document.getElementById('otPreset')?.addEventListener('change', () => applyOTPreset(true));
    document.getElementById('generateDateRangeBtn')?.addEventListener('click', generateDateRange);
    document.getElementById('addDailyEntryBtn')?.addEventListener('click', addDailyEntry);
    document.getElementById('sortEntriesBtn')?.addEventListener('click', sortEntriesByDate);
    document.getElementById('addExpenseBtn')?.addEventListener('click', addExpenseEntry);
    document.getElementById('exportPdfBtn')?.addEventListener('click', exportPDF);
    document.getElementById('historyBtn')?.addEventListener('click', showHistoryModal);
    document.getElementById('numberLogBtn')?.addEventListener('click', showInvoiceNumberLog);

    // Profile management
    document.getElementById('saveProfileBtn')?.addEventListener('click', saveProfile);
    document.getElementById('deleteProfileBtn')?.addEventListener('click', deleteProfile);
    document.getElementById('profileSelector')?.addEventListener('change', (e) => loadProfile(e.target.value));
    refreshProfileDropdown();

    // Suggest next invoice number if field is empty
    if (!document.getElementById('invoiceNumber').value) {
        suggestNextInvoiceNumber();
    }

    // Generic section collapse toggle
    document.querySelectorAll('.section-header-collapsible[data-section]').forEach(header => {
        header.addEventListener('click', () => toggleSection(header.dataset.section));
    });

    // Mobile preview toggle
    document.getElementById('mobilePreviewBtn')?.addEventListener('click', showMobilePreview);
    document.getElementById('mobileBackBtn')?.addEventListener('click', hideMobilePreview);

    // Tab click handling
    document.querySelectorAll('.tab[role="tab"]').forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab, tab));
    });

    // Live totals + auto-preview for all fields
    const handleFieldUpdate = (e) => {
        if (e.target.matches('input, textarea, select')) {
            debouncedLiveTotals();
            debouncedPreview();
            // Check for duplicate dates when a date field changes
            if (e.target.classList.contains('daily-date')) {
                saveDailyEntriesFromDOM();
                highlightDuplicateDates();
            }
        }
    };
    document.addEventListener('input', handleFieldUpdate);
    document.addEventListener('change', handleFieldUpdate);

    // Dynamic row actions (remove buttons and collapse toggle)
    document.getElementById('dailyEntries')?.addEventListener('click', (e) => {
        const removeBtn = e.target.closest('[data-action="remove-daily"]');
        if (removeBtn) {
            removeDailyEntry(Number(removeBtn.dataset.id));
            return;
        }
        const collapseBtn = e.target.closest('[data-action="toggle-collapse"]');
        if (collapseBtn) {
            toggleEntryCollapse(Number(collapseBtn.dataset.id));
        }
    });

    // Listen for system theme changes
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        if (!localStorage.getItem('invoice-theme')) {
            document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');
        }
    });

    // Keyboard navigation for tabs (Arrow keys, Home/End)
    const tabs = Array.from(document.querySelectorAll('.tab[role="tab"]'));
    tabs.forEach((tab, index) => {
        tab.addEventListener('keydown', (e) => {
            let nextIndex = index;
            if (e.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
            if (e.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
            if (e.key === 'Home') nextIndex = 0;
            if (e.key === 'End') nextIndex = tabs.length - 1;
            if (nextIndex !== index) {
                e.preventDefault();
                tabs[nextIndex].click();
                tabs[nextIndex].focus();
            }
        });
    });
});

// ========== UTILITIES ==========
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeAttr(value) {
    return escapeHtml(value);
}

function setMultilineText(element, value) {
    element.textContent = '';
    const lines = String(value ?? '').split('\n');
    lines.forEach((line, idx) => {
        if (idx > 0) element.appendChild(document.createElement('br'));
        element.appendChild(document.createTextNode(line));
    });
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function formatCurrency(amount) {
    return amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('width', '20');
    icon.setAttribute('height', '20');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('viewBox', '0 0 24 24');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('d', type === 'success' ? 'M5 13l4 4L19 7' : 'M6 18L18 6M6 6l12 12');
    icon.appendChild(path);

    const text = document.createElement('span');
    text.textContent = String(message);

    toast.append(icon, text);
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('hiding');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ========== CUSTOM MODAL DIALOGS ==========
function showConfirm(message, onConfirm) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-body">${escapeHtml(message)}</div>
        <div class="modal-actions">
            <button class="btn btn-secondary modal-cancel">Cancel</button>
            <button class="btn btn-primary modal-ok">Confirm</button>
        </div>
    `;
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    const cancel = () => { overlay.remove(); };
    const ok = () => { overlay.remove(); onConfirm(); };
    modal.querySelector('.modal-cancel').addEventListener('click', cancel);
    modal.querySelector('.modal-ok').addEventListener('click', ok);
    overlay.addEventListener('click', e => { if (e.target === overlay) cancel(); });
    modal.querySelector('.modal-ok').focus();
}

function showPrompt(message, defaultValue, onSubmit) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-body">${escapeHtml(message)}</div>
        <input class="modal-input" type="text" value="${escapeAttr(defaultValue || '')}">
        <div class="modal-actions">
            <button class="btn btn-secondary modal-cancel">Cancel</button>
            <button class="btn btn-primary modal-ok">Save</button>
        </div>
    `;
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    const input = modal.querySelector('.modal-input');
    input.focus();
    input.select();
    const cancel = () => { overlay.remove(); };
    const ok = () => { const val = input.value; overlay.remove(); if (val && val.trim()) onSubmit(val.trim()); };
    modal.querySelector('.modal-cancel').addEventListener('click', cancel);
    modal.querySelector('.modal-ok').addEventListener('click', ok);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') cancel(); });
    overlay.addEventListener('click', e => { if (e.target === overlay) cancel(); });
}

// ========== PAY TYPE & RATES ==========
function getPayType() {
    return document.getElementById('payType')?.value || 'daily';
}

function getRates() {
    const payType = getPayType();
    let dayRate = 0, hourlyRate = 0, fixedAmount = 0, fixedDescription = '', perDiemRate = 0;

    let stdHoursPerDay = 10;
    if (payType === 'daily') {
        dayRate = parseFloat(document.getElementById('dayRate')?.value) || 300;
        stdHoursPerDay = parseFloat(document.getElementById('stdHoursPerDay')?.value) || 10;
        perDiemRate = parseFloat(document.getElementById('perDiemRate')?.value) || 75;
    } else if (payType === 'hourly') {
        hourlyRate = parseFloat(document.getElementById('hourlyRate')?.value) || 50;
        perDiemRate = parseFloat(document.getElementById('perDiemRateHourly')?.value) || 75;
    } else if (payType === 'fixed') {
        fixedAmount = parseFloat(document.getElementById('fixedAmount')?.value) || 0;
        fixedDescription = document.getElementById('fixedDescription')?.value || 'Project Fee';
        perDiemRate = parseFloat(document.getElementById('perDiemRateFixed')?.value) || 75;
    }

    const enableOT = document.getElementById('enableOvertime')?.checked || false;
    const otPreset = document.getElementById('otPreset')?.value || 'california';
    const otThreshold1 = parseFloat(document.getElementById('otThreshold1')?.value) || 8;
    const otMultiplier1 = parseFloat(document.getElementById('otMultiplier1')?.value) || 1.5;
    const otThreshold2 = parseFloat(document.getElementById('otThreshold2')?.value) || 12;
    const otMultiplier2 = parseFloat(document.getElementById('otMultiplier2')?.value) || 2;
    const otWeeklyThreshold = parseFloat(document.getElementById('otWeeklyThreshold')?.value) || 40;
    const otWeeklyMultiplier = parseFloat(document.getElementById('otWeeklyMultiplier')?.value) || 1.5;

    // Determine which OT modes are active based on preset
    const dailyOT = enableOT && (otPreset === 'california' || otPreset === 'custom');
    const weeklyOT = enableOT && (otPreset === 'california' || otPreset === 'federal' || otPreset === 'custom');

    return { payType, dayRate, stdHoursPerDay, hourlyRate, fixedAmount, fixedDescription, perDiemRate,
        enableOT, otPreset, dailyOT, weeklyOT,
        otThreshold1, otMultiplier1, otThreshold2, otMultiplier2,
        otWeeklyThreshold, otWeeklyMultiplier };
}

function toggleOTFields() {
    const enabled = document.getElementById('enableOvertime')?.checked || false;
    const fields = document.getElementById('otFields');
    if (fields) fields.style.display = enabled ? 'block' : 'none';
    applyOTPreset();
    updateLiveTotals();
}

function applyOTPreset(setDefaults) {
    const preset = document.getElementById('otPreset')?.value || 'california';
    const dailyFields = document.getElementById('otDailyFields');
    const weeklyFields = document.getElementById('otWeeklyFields');
    if (!dailyFields || !weeklyFields) return;

    if (preset === 'california') {
        dailyFields.style.display = 'block';
        weeklyFields.style.display = 'block';
        if (setDefaults) {
            document.getElementById('otThreshold1').value = '8';
            document.getElementById('otMultiplier1').value = '1.5';
            document.getElementById('otThreshold2').value = '12';
            document.getElementById('otMultiplier2').value = '2';
            document.getElementById('otWeeklyThreshold').value = '40';
            document.getElementById('otWeeklyMultiplier').value = '1.5';
        }
    } else if (preset === 'federal') {
        dailyFields.style.display = 'none';
        weeklyFields.style.display = 'block';
        if (setDefaults) {
            document.getElementById('otWeeklyThreshold').value = '40';
            document.getElementById('otWeeklyMultiplier').value = '1.5';
        }
    } else {
        // Custom — show everything, never overwrite values
        dailyFields.style.display = 'block';
        weeklyFields.style.display = 'block';
    }
    updateLiveTotals();
}

function togglePayTypeFields() {
    const payType = getPayType();
    const dailyFields = document.getElementById('dailyRateFields');
    const hourlyFields = document.getElementById('hourlyRateFields');
    const fixedFields = document.getElementById('fixedRateFields');

    dailyFields.style.display = payType === 'daily' ? 'block' : 'none';
    hourlyFields.style.display = payType === 'hourly' ? 'block' : 'none';
    fixedFields.style.display = payType === 'fixed' ? 'block' : 'none';

    updateLiveTotals();
}

// ========== TAB MANAGEMENT ==========
function switchTab(tabName, tabButton) {
    document.querySelectorAll('.tab').forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
        t.setAttribute('tabindex', '-1');
    });

    document.querySelectorAll('.tab-content').forEach(t => {
        t.classList.remove('active');
        t.hidden = true;
    });

    const activeButton = tabButton || document.querySelector(`.tab[aria-controls="tab-${tabName}"]`);
    if (activeButton) {
        activeButton.classList.add('active');
        activeButton.setAttribute('aria-selected', 'true');
        activeButton.setAttribute('tabindex', '0');
    }

    const activePanel = document.getElementById('tab-' + tabName);
    if (activePanel) {
        activePanel.classList.add('active');
        activePanel.hidden = false;
    }
}

// ========== DAILY ENTRIES ==========
function saveDailyEntriesFromDOM() {
    document.querySelectorAll('#dailyEntries .entry-card').forEach(row => {
        const id = parseInt(row.dataset.id, 10);
        const entry = dailyEntries.find(e => e.id === id);
        if (entry) {
            entry.date = row.querySelector('.daily-date')?.value || '';
            entry.type = row.querySelector('.daily-type')?.value || 'Work';
            entry.perDiem = row.querySelector('.daily-perdiem')?.value || 'Y';
            entry.clockIn = row.querySelector('.daily-clockin')?.value || '';
            entry.clockOut = row.querySelector('.daily-clockout')?.value || '';
            entry.miles = row.querySelector('.daily-miles')?.value || '';
            entry.hotel = row.querySelector('.daily-hotel')?.value || '';
            entry.notes = row.querySelector('.daily-notes')?.value || '';
        }
    });
}

function calculateHoursFromClock(clockIn, clockOut) {
    if (!clockIn || !clockOut) return 0;
    const [inH, inM] = clockIn.split(':').map(Number);
    const [outH, outM] = clockOut.split(':').map(Number);
    let hours = (outH + outM / 60) - (inH + inM / 60);
    // Handle overnight shifts
    if (hours < 0) hours += 24;
    return Math.round(hours * 100) / 100;
}

function addDailyEntry() {
    saveDailyEntriesFromDOM();
    const id = nextEntryId();
    dailyEntries.push({ id, date: '', type: 'Work', perDiem: 'Y', clockIn: '', clockOut: '', miles: '', hotel: '', notes: '' });
    renderDailyEntries();
}

function generateDateRange() {
    const startDate = document.getElementById('rangeStartDate').value;
    const endDate = document.getElementById('rangeEndDate').value;
    const dayType = document.getElementById('rangeDayType').value;
    const includeWeekends = document.getElementById('rangeWeekends').value === 'yes';

    if (!startDate || !endDate) {
        showToast('Please select start and end dates', 'error');
        return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start > end) {
        showToast('Start date must be before end date', 'error');
        return;
    }

    // Save current entries before modifying
    saveDailyEntriesFromDOM();

    // Generate array of dates
    const dates = [];
    const current = new Date(start);
    while (current <= end) {
        const dayOfWeek = current.getDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

        if (includeWeekends || !isWeekend) {
            dates.push(new Date(current));
        }
        current.setDate(current.getDate() + 1);
    }

    if (dates.length === 0) {
        showToast('No valid days in range', 'error');
        return;
    }

    // Determine day types
    const newEntries = dates.map((date, idx) => {
        let type = dayType;
        let notes = '';

        // Mixed mode: first day = Travel, last day = Travel, middle = Work
        if (dayType === 'Mixed') {
            if (idx === 0) {
                type = 'Travel';
                notes = 'Travel to job site';
            } else if (idx === dates.length - 1) {
                type = 'Travel';
                notes = 'Return travel';
            } else {
                type = 'Work';
            }
        }

        return {
            id: nextEntryId(),
            date: date.toISOString().split('T')[0],
            type: type,
            perDiem: 'Y',
            clockIn: '',
            clockOut: '',
            miles: '',
            hotel: '',
            notes: notes
        };
    });

    // Add to existing entries
    dailyEntries = [...dailyEntries, ...newEntries];
    renderDailyEntries();
    updateLiveTotals();

    showToast(`Added ${newEntries.length} days`);

    // Clear the range inputs
    document.getElementById('rangeStartDate').value = '';
    document.getElementById('rangeEndDate').value = '';
}

function removeDailyEntry(id) {
    const card = document.querySelector(`.entry-card[data-id="${id}"]`);
    if (card) {
        card.classList.add('removing');
        setTimeout(() => {
            saveDailyEntriesFromDOM();
            dailyEntries = dailyEntries.filter(e => e.id !== id);
            renderDailyEntries();
            updateLiveTotals();
        }, 150);
    } else {
        saveDailyEntriesFromDOM();
        dailyEntries = dailyEntries.filter(e => e.id !== id);
        renderDailyEntries();
        updateLiveTotals();
    }
}

function toggleEntryCollapse(id) {
    saveDailyEntriesFromDOM();
    const entry = dailyEntries.find(e => e.id === id);
    if (entry) {
        entry.collapsed = !entry.collapsed;
        const card = document.querySelector(`.entry-card[data-id="${id}"]`);
        if (card) {
            card.classList.toggle('collapsed', entry.collapsed);
            // Update summary when collapsing
            const summaryEl = card.querySelector('.entry-summary');
            if (summaryEl) {
                summaryEl.textContent = formatEntrySummary(entry);
            }
        }
    }
}

function trashIconSvg() {
    return '<svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>';
}

function chevronSvg() {
    return '<svg class="collapse-chevron" width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>';
}

function renderEntryHeader(title, index, action, id, summary = '') {
    return `
        <div class="entry-card-header">
            <button type="button" class="entry-collapse-toggle" data-action="toggle-collapse" data-id="${id}" title="Collapse/Expand">
                ${chevronSvg()}
                <span class="entry-badge">${index + 1}</span>
                <span class="entry-title">${title}</span>
                <span class="entry-summary">${summary}</span>
            </button>
            <button class="btn btn-ghost btn-icon" type="button" data-action="${action}" data-id="${id}" title="Remove">
                ${trashIconSvg()}
            </button>
        </div>
    `;
}

function formatEntrySummary(entry) {
    const parts = [];
    if (entry.date) {
        const d = new Date(entry.date + 'T00:00:00');
        parts.push(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    }
    if (entry.type) parts.push(entry.type);
    if (entry.clockIn && entry.clockOut) {
        const hours = calculateHoursFromClock(entry.clockIn, entry.clockOut);
        if (hours > 0) parts.push(`${hours.toFixed(1)}h`);
    }
    if (entry.miles) parts.push(`${entry.miles}mi`);
    if (entry.hotel) parts.push(`$${entry.hotel}`);
    return parts.length > 0 ? parts.join(' · ') : '';
}

function renderDailyEntryCard(entry, idx) {
    const summary = formatEntrySummary(entry);
    const isCollapsed = entry.collapsed ? 'collapsed' : '';
    return `
        <div class="entry-card ${isCollapsed}" data-id="${entry.id}">
            ${renderEntryHeader('Day Entry', idx, 'remove-daily', entry.id, summary)}
            <div class="entry-card-body">
                <div class="form-row" style="grid-template-columns: 1fr 1fr 1fr;">
                    <div class="form-group">
                        <label>Date</label>
                        <input type="date" class="daily-date" value="${escapeAttr(entry.date || '')}">
                    </div>
                    <div class="form-group">
                        <label>Type</label>
                        <select class="daily-type">
                            <option value="Work" ${entry.type === 'Work' ? 'selected' : ''}>Work</option>
                            <option value="Travel" ${entry.type === 'Travel' ? 'selected' : ''}>Travel</option>
                            <option value="Off" ${entry.type === 'Off' ? 'selected' : ''}>Off</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Per Diem</label>
                        <select class="daily-perdiem">
                            <option value="Y" ${entry.perDiem === 'Y' ? 'selected' : ''}>Yes</option>
                            <option value="N" ${entry.perDiem === 'N' ? 'selected' : ''}>No</option>
                        </select>
                    </div>
                </div>
                <div class="form-row" style="grid-template-columns: 1fr 1fr; margin-top: 8px;">
                    <div class="form-group">
                        <label>Clock In</label>
                        <input type="time" class="daily-clockin" value="${escapeAttr(entry.clockIn || '')}">
                    </div>
                    <div class="form-group">
                        <label>Clock Out</label>
                        <input type="time" class="daily-clockout" value="${escapeAttr(entry.clockOut || '')}">
                    </div>
                </div>
                <div class="form-row" style="grid-template-columns: 1fr 1fr; margin-top: 8px;">
                    <div class="form-group">
                        <label>Miles</label>
                        <input type="number" class="daily-miles" step="0.1" min="0" value="${escapeAttr(entry.miles || '')}" placeholder="0">
                    </div>
                    <div class="form-group">
                        <label>Hotel ($)</label>
                        <input type="number" class="daily-hotel" step="0.01" min="0" value="${escapeAttr(entry.hotel || '')}" placeholder="0">
                    </div>
                </div>
                <div class="form-group" style="margin-top: 8px;">
                    <label>Notes</label>
                    <input type="text" class="daily-notes" value="${escapeAttr(entry.notes || '')}" placeholder="Route, purpose, or other notes">
                </div>
            </div>
        </div>
    `;
}

function renderDailyEntries() {
    const container = document.getElementById('dailyEntries');
    container.innerHTML = dailyEntries.map((entry, idx) => renderDailyEntryCard(entry, idx)).join('');
    highlightDuplicateDates();
}

// ========== SECTION COLLAPSE ==========
function toggleSection(sectionName) {
    const header = document.querySelector(`.section-header-collapsible[data-section="${sectionName}"]`);
    const content = document.querySelector(`.section-content[data-section="${sectionName}"]`);

    if (header && content) {
        header.classList.toggle('collapsed');
        content.classList.toggle('collapsed');
    }
}

// ========== MOBILE PREVIEW ==========
function showMobilePreview() {
    updatePreview();
    document.getElementById('previewArea')?.classList.add('mobile-visible');
    document.getElementById('mobilePreviewBtn')?.style.setProperty('display', 'none');
}

function hideMobilePreview() {
    document.getElementById('previewArea')?.classList.remove('mobile-visible');
    document.getElementById('mobilePreviewBtn')?.style.setProperty('display', '');
}

// ========== EXPENSE ENTRIES ==========
function addExpenseEntry() {
    saveExpenseEntriesFromDOM();
    const id = nextEntryId();
    expenseEntries.push({ id, description: '', amount: '' });
    renderExpenseEntries();
}

function removeExpenseEntry(id) {
    const card = document.querySelector(`.expense-card[data-id="${id}"]`);
    if (card) {
        card.classList.add('removing');
        setTimeout(() => {
            saveExpenseEntriesFromDOM();
            expenseEntries = expenseEntries.filter(e => e.id !== id);
            renderExpenseEntries();
            updateLiveTotals();
        }, 150);
    } else {
        saveExpenseEntriesFromDOM();
        expenseEntries = expenseEntries.filter(e => e.id !== id);
        renderExpenseEntries();
        updateLiveTotals();
    }
}

function saveExpenseEntriesFromDOM() {
    const cards = document.querySelectorAll('#expenseEntries .expense-card');
    expenseEntries = Array.from(cards).map(card => ({
        id: parseInt(card.dataset.id) || nextEntryId(),
        description: card.querySelector('.expense-desc')?.value || '',
        amount: card.querySelector('.expense-amount')?.value || ''
    }));
}

function renderExpenseEntries() {
    const container = document.getElementById('expenseEntries');
    if (!container) return;
    container.innerHTML = expenseEntries.map(entry => createExpenseCardHTML(entry)).join('');

    // Wire up remove buttons and change listeners
    container.querySelectorAll('.remove-expense-btn').forEach(btn => {
        btn.addEventListener('click', () => removeExpenseEntry(parseInt(btn.dataset.id)));
    });
    container.querySelectorAll('input').forEach(input => {
        input.addEventListener('input', () => {
            saveExpenseEntriesFromDOM();
            updateLiveTotals();
            if (typeof debouncedPreview === 'function') debouncedPreview();
        });
    });
}

function createExpenseCardHTML(entry) {
    return `
        <div class="expense-card entry-card" data-id="${entry.id}">
            <div class="entry-header">
                <span class="entry-label">Expense</span>
                <button type="button" class="btn-remove remove-expense-btn" data-id="${entry.id}" title="Remove expense">&times;</button>
            </div>
            <div class="form-row">
                <div class="form-group" style="flex: 2;">
                    <label>Description</label>
                    <input type="text" class="expense-desc" value="${escapeAttr(entry.description || '')}" placeholder="e.g. Materials, Equipment rental">
                </div>
                <div class="form-group" style="flex: 1;">
                    <label>Amount ($)</label>
                    <input type="number" class="expense-amount" step="0.01" min="0" value="${escapeAttr(entry.amount || '')}" placeholder="0.00">
                </div>
            </div>
        </div>
    `;
}

function getExpenseTotal() {
    return expenseEntries.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
}

// ========== CALCULATIONS ==========
// Helper: get ISO week key (Mon-Sun) for a date string
function getWeekKey(dateStr) {
    if (!dateStr) return 'unknown';
    try {
        const d = new Date(dateStr + 'T12:00:00'); // noon to avoid timezone shift
        if (isNaN(d.getTime())) return 'unknown';
        // Get Monday of the week
        const day = d.getDay(); // 0=Sun..6=Sat
        const diff = day === 0 ? -6 : 1 - day; // offset to Monday
        const monday = new Date(d);
        monday.setDate(d.getDate() + diff);
        return monday.toISOString().slice(0, 10);
    } catch { return 'unknown'; }
}

function calculateTotals() {
    const rates = getRates();
    const dailyRows = document.querySelectorAll('#dailyEntries .entry-card');
    let workDays = 0;
    let perDiemDays = 0;
    let totalHours = 0;
    let totalMiles = 0;
    let hotelTotal = 0;

    // Overtime accumulators
    let regHours = 0;     // Hours at 1x (hourly)
    let otHours = 0;      // Hours at daily OT multiplier (hourly)
    let dtHours = 0;      // Hours at daily DT multiplier (hourly)
    let weeklyOTHours = 0; // Hours at weekly OT multiplier (hourly)
    let regDays = 0;      // Days at 1x (daily)

    // Collect per-entry data for weekly calculation
    const entryData = [];

    dailyRows.forEach(row => {
        const type = row.querySelector('.daily-type')?.value;
        const perDiem = row.querySelector('.daily-perdiem')?.value;
        const date = row.querySelector('.daily-date')?.value || '';
        const clockIn = row.querySelector('.daily-clockin')?.value || '';
        const clockOut = row.querySelector('.daily-clockout')?.value || '';
        const hours = calculateHoursFromClock(clockIn, clockOut);
        const miles = parseFloat(row.querySelector('.daily-miles')?.value) || 0;
        const hotel = parseFloat(row.querySelector('.daily-hotel')?.value) || 0;

        if (type === 'Work') {
            workDays++;
            totalHours += hours;
            entryData.push({ date, hours, type });

            // Apply daily OT rules (per-entry)
            if (rates.dailyOT && rates.payType === 'hourly' && hours > 0) {
                if (hours <= rates.otThreshold1) {
                    regHours += hours;
                } else if (hours <= rates.otThreshold2) {
                    regHours += rates.otThreshold1;
                    otHours += hours - rates.otThreshold1;
                } else {
                    regHours += rates.otThreshold1;
                    otHours += rates.otThreshold2 - rates.otThreshold1;
                    dtHours += hours - rates.otThreshold2;
                }
            } else if (rates.dailyOT && rates.payType === 'daily') {
                if (hours > rates.otThreshold2) {
                    // counted as OT day (handled in labor calc below)
                } else if (hours > rates.otThreshold1) {
                    // counted as OT day
                } else {
                    regDays++;
                }
            } else if (!rates.dailyOT && rates.enableOT) {
                // No daily rules — all hours start as regular (weekly will reclassify)
                regHours += hours;
            }
        }
        if (perDiem === 'Y') perDiemDays++;
        totalMiles += miles;
        hotelTotal += hotel;
    });

    // Weekly OT calculation (works for both hourly and daily pay types)
    if (rates.weeklyOT && totalHours > 0) {
        // Group work entries by week (Mon-Sun)
        const weekMap = {};
        entryData.forEach(e => {
            if (e.type !== 'Work' || e.hours <= 0) return;
            const wk = getWeekKey(e.date);
            if (!weekMap[wk]) weekMap[wk] = { totalHours: 0, dailyRegHours: 0, entries: [] };
            weekMap[wk].totalHours += e.hours;
            weekMap[wk].entries.push(e);

            // Track how many hours were classified as regular by daily rules
            if (rates.dailyOT) {
                const h = e.hours;
                const dayReg = Math.min(h, rates.otThreshold1);
                weekMap[wk].dailyRegHours += dayReg;
            } else {
                weekMap[wk].dailyRegHours += e.hours;
            }
        });

        // For each week, check if regular hours exceed weekly threshold
        Object.values(weekMap).forEach(week => {
            const weekRegHours = week.dailyRegHours;
            if (weekRegHours > rates.otWeeklyThreshold) {
                const excess = weekRegHours - rates.otWeeklyThreshold;
                weeklyOTHours += excess;
                // Move excess from regHours to weeklyOTHours (for hourly pay type)
                if (rates.payType === 'hourly') {
                    regHours -= excess;
                }
            }
        });
    }

    const mileageRate = parseFloat(document.getElementById('mileageRate').value) || 0;

    // Calculate labor total based on pay type
    let laborTotal = 0;
    let overtimeTotal = 0;
    // Implied hourly rate for daily pay OT calculations (day rate / standard 8-hour day)
    const impliedHourly = rates.dayRate / rates.stdHoursPerDay;

    if (rates.payType === 'daily') {
        // Base labor is always workDays * dayRate
        laborTotal = workDays * rates.dayRate;
        regDays = workDays;

        if (rates.enableOT) {
            // Daily OT: classify days by hours worked
            if (rates.dailyOT) {
                let otDays1x = 0, otDays15x = 0, otDays2x = 0;
                dailyRows.forEach(row => {
                    const type = row.querySelector('.daily-type')?.value;
                    if (type !== 'Work') return;
                    const clockIn = row.querySelector('.daily-clockin')?.value || '';
                    const clockOut = row.querySelector('.daily-clockout')?.value || '';
                    const hours = calculateHoursFromClock(clockIn, clockOut);
                    if (hours > rates.otThreshold2) {
                        otDays2x++;
                    } else if (hours > rates.otThreshold1) {
                        otDays15x++;
                    } else {
                        otDays1x++;
                    }
                });
                laborTotal = otDays1x * rates.dayRate;
                const ot15 = otDays15x * rates.dayRate * rates.otMultiplier1;
                const ot2 = otDays2x * rates.dayRate * rates.otMultiplier2;
                overtimeTotal = (ot15 - otDays15x * rates.dayRate) + (ot2 - otDays2x * rates.dayRate);
                laborTotal += otDays15x * rates.dayRate + otDays2x * rates.dayRate;
                regDays = otDays1x;
            }

            // Weekly OT for daily rate: premium on excess hours using implied hourly rate
            if (weeklyOTHours > 0) {
                const weeklyPremium = weeklyOTHours * impliedHourly * (rates.otWeeklyMultiplier - 1);
                overtimeTotal += weeklyPremium;
            }
        }
    } else if (rates.payType === 'hourly') {
        if (rates.enableOT) {
            const regTotal = regHours * rates.hourlyRate;
            const dailyOTTotal = otHours * rates.hourlyRate * rates.otMultiplier1;
            const dailyDTTotal = dtHours * rates.hourlyRate * rates.otMultiplier2;
            const weeklyOTTotal = weeklyOTHours * rates.hourlyRate * rates.otWeeklyMultiplier;
            laborTotal = regTotal;
            overtimeTotal = (dailyOTTotal - otHours * rates.hourlyRate)
                          + (dailyDTTotal - dtHours * rates.hourlyRate)
                          + (weeklyOTTotal - weeklyOTHours * rates.hourlyRate);
            laborTotal += otHours * rates.hourlyRate + dtHours * rates.hourlyRate + weeklyOTHours * rates.hourlyRate;
        } else {
            laborTotal = totalHours * rates.hourlyRate;
        }
    } else if (rates.payType === 'fixed') {
        laborTotal = rates.fixedAmount;
    }

    const perDiemTotal = perDiemDays * rates.perDiemRate;
    const mileageTotal = totalMiles * mileageRate;
    saveExpenseEntriesFromDOM();
    const expensesTotal = getExpenseTotal();
    const grandTotal = laborTotal + overtimeTotal + perDiemTotal + mileageTotal + hotelTotal + expensesTotal;

    return {
        payType: rates.payType,
        workDays,
        totalHours,
        perDiemDays,
        totalMiles,
        mileageRate,
        dayRate: rates.dayRate,
        hourlyRate: rates.hourlyRate,
        fixedAmount: rates.fixedAmount,
        fixedDescription: rates.fixedDescription,
        perDiemRate: rates.perDiemRate,
        laborTotal,
        overtimeTotal,
        enableOT: rates.enableOT,
        otPreset: rates.otPreset,
        dailyOT: rates.dailyOT,
        weeklyOT: rates.weeklyOT,
        otThreshold1: rates.otThreshold1,
        otMultiplier1: rates.otMultiplier1,
        otThreshold2: rates.otThreshold2,
        otMultiplier2: rates.otMultiplier2,
        otWeeklyThreshold: rates.otWeeklyThreshold,
        otWeeklyMultiplier: rates.otWeeklyMultiplier,
        regHours,
        otHours,
        dtHours,
        weeklyOTHours,
        impliedHourly,
        regDays,
        perDiemTotal,
        mileageTotal,
        hotelTotal,
        expensesTotal,
        expenseItems: expenseEntries.filter(e => e.description && parseFloat(e.amount) > 0),
        grandTotal
    };
}

function updateLiveTotalsFromTotals(totals) {
    let laborLabel = 'Labor';
    if (totals.payType === 'daily') {
        if (totals.enableOT) {
            laborLabel = `Labor (${totals.regDays} reg days x $${formatCurrency(totals.dayRate)})`;
        } else {
            laborLabel = `Labor (${totals.workDays} days x $${formatCurrency(totals.dayRate)})`;
        }
    } else if (totals.payType === 'hourly') {
        if (totals.enableOT) {
            laborLabel = `Labor (${totals.regHours.toFixed(1)} reg hrs x $${formatCurrency(totals.hourlyRate)})`;
        } else {
            laborLabel = `Labor (${totals.totalHours.toFixed(1)} hrs x $${formatCurrency(totals.hourlyRate)})`;
        }
    } else if (totals.payType === 'fixed') {
        laborLabel = `Fixed Fee`;
    }
    document.getElementById('liveLaborLabel').textContent = laborLabel;
    document.getElementById('liveLaborTotal').textContent = formatCurrency(totals.laborTotal);

    // OT row
    const otRow = document.getElementById('liveOTRow');
    if (totals.enableOT && totals.overtimeTotal > 0) {
        otRow.classList.remove('is-hidden');
        let otLabel = 'Overtime';
        if (totals.payType === 'hourly') {
            const parts = [];
            if (totals.otHours > 0) parts.push(`${totals.otHours.toFixed(1)}h daily @ ${totals.otMultiplier1}x`);
            if (totals.dtHours > 0) parts.push(`${totals.dtHours.toFixed(1)}h daily @ ${totals.otMultiplier2}x`);
            if (totals.weeklyOTHours > 0) parts.push(`${totals.weeklyOTHours.toFixed(1)}h weekly @ ${totals.otWeeklyMultiplier}x`);
            otLabel = `OT (${parts.join(' + ')})`;
        } else if (totals.payType === 'daily') {
            const parts = [];
            const otDays = totals.workDays - totals.regDays;
            if (otDays > 0) parts.push(`${otDays} OT days`);
            if (totals.weeklyOTHours > 0) parts.push(`${totals.weeklyOTHours.toFixed(1)}h weekly`);
            otLabel = `OT (${parts.join(' + ')})`;
        }
        document.getElementById('liveOTLabel').textContent = otLabel;
        document.getElementById('liveOTTotal').textContent = formatCurrency(totals.overtimeTotal);
    } else {
        otRow.classList.add('is-hidden');
    }

    document.getElementById('livePerDiemLabel').textContent =
        `Per Diem (${totals.perDiemDays} days x $${formatCurrency(totals.perDiemRate)})`;
    document.getElementById('livePerDiemTotal').textContent = formatCurrency(totals.perDiemTotal);

    document.getElementById('liveMiles').textContent = totals.totalMiles.toFixed(1);
    document.getElementById('liveMileageTotal').textContent = formatCurrency(totals.mileageTotal);
    document.getElementById('liveHotelTotal').textContent = formatCurrency(totals.hotelTotal);

    // Expenses row
    const expRow = document.getElementById('liveExpensesRow');
    if (totals.expensesTotal > 0) {
        expRow.classList.remove('is-hidden');
        document.getElementById('liveExpensesLabel').textContent = `Expenses (${totals.expenseItems.length} items)`;
        document.getElementById('liveExpensesTotal').textContent = formatCurrency(totals.expensesTotal);
    } else {
        expRow.classList.add('is-hidden');
    }

    document.getElementById('liveGrandTotal').textContent = formatCurrency(totals.grandTotal);
}

function updateLiveTotals() {
    updateLiveTotalsFromTotals(calculateTotals());
}

// ========== PREVIEW UPDATE ==========
function updatePreview() {
    const totals = calculateTotals();

    const contractorName = document.getElementById('contractorName').value || 'Contractor Name';
    const contractorAddress = document.getElementById('contractorAddress').value || 'Address';
    const contractorPhone = document.getElementById('contractorPhone').value || '';
    const contractorEmail = document.getElementById('contractorEmail').value || '';

    document.getElementById('prevContractorName').textContent = contractorName;
    setMultilineText(document.getElementById('prevContractorAddress'), contractorAddress);
    document.getElementById('prevContractorContact').textContent =
        [contractorPhone, contractorEmail].filter(Boolean).join(' • ') || 'Contact Information';

    const invoiceNumber = document.getElementById('invoiceNumber').value || 'INV-0001';
    const invoiceDate = document.getElementById('invoiceDate').value;
    const paymentTerms = document.getElementById('paymentTerms').value;
    const poNumber = document.getElementById('poNumber').value;

    document.getElementById('prevInvoiceNumber').textContent = invoiceNumber;
    document.getElementById('prevInvoiceNumber2').textContent = invoiceNumber;
    document.getElementById('prevInvoiceDate').textContent = invoiceDate ? formatDate(invoiceDate) : '-';
    document.getElementById('prevPaymentTerms').textContent = paymentTerms;

    if (invoiceDate) {
        const dueDate = new Date(invoiceDate + 'T00:00:00');
        const days = paymentTerms === 'Net 30' ? 30 : paymentTerms === 'Net 15' ? 15 : 0;
        dueDate.setDate(dueDate.getDate() + days);
        const y = dueDate.getFullYear();
        const m = String(dueDate.getMonth() + 1).padStart(2, '0');
        const d = String(dueDate.getDate()).padStart(2, '0');
        document.getElementById('prevDueDate').textContent = formatDate(`${y}-${m}-${d}`);
    }

    const clientCompany = document.getElementById('clientCompany').value || 'Client Company';
    const clientAddress = document.getElementById('clientAddress').value;
    const clientAttn = document.getElementById('clientAttn').value;

    document.getElementById('prevClientCompany').textContent = clientCompany;
    const clientAddressEl = document.getElementById('prevClientAddress');
    if (clientAddress) {
        setMultilineText(clientAddressEl, clientAddress);
        clientAddressEl.style.display = '';
    } else {
        clientAddressEl.style.display = 'none';
    }
    document.getElementById('prevClientAttn').textContent = clientAttn ? `Attn: ${clientAttn}` : '';

    const projectName = document.getElementById('projectName').value || 'Project Name';
    const servicePeriod = document.getElementById('servicePeriod').value || '-';

    document.getElementById('prevProjectName').textContent = projectName;
    document.getElementById('prevProjectName2').textContent = projectName;
    document.getElementById('prevServicePeriod').textContent = servicePeriod;
    document.getElementById('prevServicePeriod2').textContent = servicePeriod;
    document.getElementById('prevPONumber').textContent = poNumber ? `PO #: ${poNumber}` : '';

    const lineItemsBody = document.getElementById('lineItemsBody');
    const lineItemRows = [];

    if (totals.payType === 'daily' && totals.workDays > 0) {
        lineItemRows.push(`<tr class="category-row"><td colspan="4">Labor</td></tr>`);
        if (totals.enableOT && totals.overtimeTotal > 0) {
            // Show base day rate line
            if (totals.dailyOT) {
                // Daily OT: show regular days vs OT days
                lineItemRows.push(`
                    <tr class="item-row">
                        <td>Professional Services - Day Rate (Regular)</td>
                        <td>${totals.regDays} days</td>
                        <td class="font-mono">${formatCurrency(totals.dayRate)}</td>
                        <td class="font-mono">${formatCurrency(totals.regDays * totals.dayRate)}</td>
                    </tr>
                `);
                const otDays = totals.workDays - totals.regDays;
                if (otDays > 0) {
                    const dailyOTPremium = totals.overtimeTotal - (totals.weeklyOTHours > 0 ? totals.weeklyOTHours * totals.impliedHourly * (totals.otWeeklyMultiplier - 1) : 0);
                    lineItemRows.push(`
                        <tr class="item-row">
                            <td>Daily Overtime Premium</td>
                            <td>${otDays} days</td>
                            <td class="font-mono">OT premium</td>
                            <td class="font-mono">${formatCurrency(dailyOTPremium)}</td>
                        </tr>
                    `);
                }
            } else {
                // Weekly-only OT: all days at standard rate
                lineItemRows.push(`
                    <tr class="item-row">
                        <td>Professional Services - Day Rate</td>
                        <td>${totals.workDays} days</td>
                        <td class="font-mono">${formatCurrency(totals.dayRate)}</td>
                        <td class="font-mono">${formatCurrency(totals.laborTotal)}</td>
                    </tr>
                `);
            }
            // Weekly OT premium line (for daily rate)
            if (totals.weeklyOTHours > 0) {
                const weeklyPremium = totals.weeklyOTHours * totals.impliedHourly * (totals.otWeeklyMultiplier - 1);
                lineItemRows.push(`
                    <tr class="item-row">
                        <td>Weekly Overtime Premium (${totals.weeklyOTHours.toFixed(1)} hrs over ${totals.otWeeklyThreshold})</td>
                        <td>${totals.weeklyOTHours.toFixed(1)} hrs</td>
                        <td class="font-mono">${formatCurrency(totals.impliedHourly * (totals.otWeeklyMultiplier - 1))}/hr</td>
                        <td class="font-mono">${formatCurrency(weeklyPremium)}</td>
                    </tr>
                `);
            }
        } else {
            lineItemRows.push(`
                <tr class="item-row">
                    <td>Professional Services - Day Rate</td>
                    <td>${totals.workDays} days</td>
                    <td class="font-mono">${formatCurrency(totals.dayRate)}</td>
                    <td class="font-mono">${formatCurrency(totals.laborTotal)}</td>
                </tr>
            `);
        }
    } else if (totals.payType === 'hourly' && totals.totalHours > 0) {
        lineItemRows.push(`<tr class="category-row"><td colspan="4">Labor</td></tr>`);
        if (totals.enableOT && totals.overtimeTotal > 0) {
            lineItemRows.push(`
                <tr class="item-row">
                    <td>Professional Services - Regular Hours</td>
                    <td>${totals.regHours.toFixed(1)} hours</td>
                    <td class="font-mono">${formatCurrency(totals.hourlyRate)}/hr</td>
                    <td class="font-mono">${formatCurrency(totals.regHours * totals.hourlyRate)}</td>
                </tr>
            `);
            if (totals.otHours > 0) {
                lineItemRows.push(`
                    <tr class="item-row">
                        <td>Overtime (${totals.otMultiplier1}x)</td>
                        <td>${totals.otHours.toFixed(1)} hours</td>
                        <td class="font-mono">${formatCurrency(totals.hourlyRate * totals.otMultiplier1)}/hr</td>
                        <td class="font-mono">${formatCurrency(totals.otHours * totals.hourlyRate * totals.otMultiplier1)}</td>
                    </tr>
                `);
            }
            if (totals.dtHours > 0) {
                lineItemRows.push(`
                    <tr class="item-row">
                        <td>Double-time (${totals.otMultiplier2}x)</td>
                        <td>${totals.dtHours.toFixed(1)} hours</td>
                        <td class="font-mono">${formatCurrency(totals.hourlyRate * totals.otMultiplier2)}/hr</td>
                        <td class="font-mono">${formatCurrency(totals.dtHours * totals.hourlyRate * totals.otMultiplier2)}</td>
                    </tr>
                `);
            }
            if (totals.weeklyOTHours > 0) {
                lineItemRows.push(`
                    <tr class="item-row">
                        <td>Weekly Overtime (${totals.otWeeklyMultiplier}x)</td>
                        <td>${totals.weeklyOTHours.toFixed(1)} hours</td>
                        <td class="font-mono">${formatCurrency(totals.hourlyRate * totals.otWeeklyMultiplier)}/hr</td>
                        <td class="font-mono">${formatCurrency(totals.weeklyOTHours * totals.hourlyRate * totals.otWeeklyMultiplier)}</td>
                    </tr>
                `);
            }
        } else {
            lineItemRows.push(`
                <tr class="item-row">
                    <td>Professional Services - Hourly Rate</td>
                    <td>${totals.totalHours.toFixed(1)} hours</td>
                    <td class="font-mono">${formatCurrency(totals.hourlyRate)}/hr</td>
                    <td class="font-mono">${formatCurrency(totals.laborTotal)}</td>
                </tr>
            `);
        }
    } else if (totals.payType === 'fixed' && totals.fixedAmount > 0) {
        lineItemRows.push(`
            <tr class="category-row"><td colspan="4">Labor</td></tr>
            <tr class="item-row">
                <td>${escapeHtml(totals.fixedDescription || 'Project Fee')}</td>
                <td>1</td>
                <td class="font-mono">Flat</td>
                <td class="font-mono">${formatCurrency(totals.laborTotal)}</td>
            </tr>
        `);
    }

    if (totals.perDiemDays > 0) {
        lineItemRows.push(`
            <tr class="category-row"><td colspan="4">Per Diem</td></tr>
            <tr class="item-row">
                <td>Daily Allowance (flat rate; not itemized)</td>
                <td>${totals.perDiemDays} days</td>
                <td class="font-mono">${formatCurrency(totals.perDiemRate)}</td>
                <td class="font-mono">${formatCurrency(totals.perDiemTotal)}</td>
            </tr>
        `);
    }

    const showMileage = document.getElementById('showMileage')?.checked !== false;
    const showHotel = document.getElementById('showHotel')?.checked !== false;

    if (showMileage && totals.totalMiles > 0) {
        lineItemRows.push(`
            <tr class="category-row"><td colspan="4">Mileage Reimbursement</td></tr>
            <tr class="item-row">
                <td>Mileage (see attached log)</td>
                <td>${totals.totalMiles.toFixed(1)} mi</td>
                <td class="font-mono">${totals.mileageRate.toFixed(2)}/mi</td>
                <td class="font-mono">${formatCurrency(totals.mileageTotal)}</td>
            </tr>
        `);
    }

    if (showHotel && totals.hotelTotal > 0) {
        lineItemRows.push(`
            <tr class="category-row"><td colspan="4">Hotel Reimbursement</td></tr>
            <tr class="item-row">
                <td>Hotel (receipts attached)</td>
                <td>-</td>
                <td>Actual</td>
                <td class="font-mono">${formatCurrency(totals.hotelTotal)}</td>
            </tr>
        `);
    }
    // Expense line items
    if (totals.expenseItems && totals.expenseItems.length > 0) {
        lineItemRows.push(`<tr class="category-row"><td colspan="4">Expenses</td></tr>`);
        totals.expenseItems.forEach(exp => {
            lineItemRows.push(`
                <tr class="item-row">
                    <td>${escapeHtml(exp.description)}</td>
                    <td>1</td>
                    <td class="font-mono">Actual</td>
                    <td class="font-mono">${formatCurrency(parseFloat(exp.amount) || 0)}</td>
                </tr>
            `);
        });
    }

    lineItemsBody.innerHTML = lineItemRows.join('');

    const mileageForTotal = showMileage ? totals.mileageTotal : 0;
    const hotelForTotal = showHotel ? totals.hotelTotal : 0;
    const reimbursements = totals.perDiemTotal + mileageForTotal + hotelForTotal + totals.expensesTotal;
    const displayGrandTotal = totals.laborTotal + totals.overtimeTotal + reimbursements;
    document.getElementById('prevLaborSubtotal').textContent = formatCurrency(totals.laborTotal + totals.overtimeTotal);
    document.getElementById('prevReimbursements').textContent = formatCurrency(reimbursements);
    document.getElementById('prevGrandTotal').textContent = formatCurrency(displayGrandTotal);

    updateDetailSheet(totals);
    updateAttachments();
    updateLiveTotalsFromTotals(totals);

    showToast('Preview updated');
}

function updateDetailSheet(totals) {
    const detailHead = document.getElementById('detailSheetHead');
    const detailBody = document.getElementById('detailSheetBody');
    detailBody.innerHTML = '';

    // Collect daily entries from DOM and sort by date
    const dailyRows = document.querySelectorAll('#dailyEntries .entry-card');
    const dailyData = [];

    dailyRows.forEach(row => {
        const date = row.querySelector('.daily-date')?.value || '';
        const type = row.querySelector('.daily-type')?.value || '';
        const clockIn = row.querySelector('.daily-clockin')?.value || '';
        const clockOut = row.querySelector('.daily-clockout')?.value || '';
        const hours = calculateHoursFromClock(clockIn, clockOut);
        const perDiem = row.querySelector('.daily-perdiem')?.value || '';
        const miles = parseFloat(row.querySelector('.daily-miles')?.value) || 0;
        const hotel = parseFloat(row.querySelector('.daily-hotel')?.value) || 0;
        const notes = row.querySelector('.daily-notes')?.value || '';

        if (date || type) {
            dailyData.push({ date, type, clockIn, clockOut, hours, perDiem, miles, hotel, notes });
        }
    });

    // Check if any entry has hours filled in (calculated from clock times)
    const hasHours = dailyData.some(entry => entry.hours > 0);
    const rates = getRates();
    const showOTCols = hasHours && rates.enableOT && rates.dailyOT;

    // Update table header - show Hours column if any entry has hours
    if (hasHours) {
        detailHead.innerHTML = `
            <tr>
                <th>Date</th>
                <th>Type</th>
                <th class="center">Hours</th>
                ${showOTCols ? '<th class="center">Reg</th><th class="center">OT</th><th class="center">DT</th>' : ''}
                <th class="center">Per Diem</th>
                <th class="center">Miles</th>
                <th class="center">Hotel</th>
                <th>Notes</th>
            </tr>
        `;
    } else {
        detailHead.innerHTML = `
            <tr>
                <th>Date</th>
                <th>Type</th>
                <th class="center">Per Diem</th>
                <th class="center">Miles</th>
                <th class="center">Hotel</th>
                <th>Notes</th>
            </tr>
        `;
    }

    // Sort by date (ascending)
    dailyData.sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return new Date(a.date) - new Date(b.date);
    });

    // Render sorted daily entries - Notes at far right
    const detailRows = dailyData.map(entry => {
        const milesDisplay = entry.miles > 0 ? entry.miles.toFixed(1) : '-';
        const hotelDisplay = entry.hotel > 0 ? `$${formatCurrency(entry.hotel)}` : '-';
        const notesDisplay = entry.notes || '-';
        const hoursDisplay = entry.hours > 0 ? entry.hours.toFixed(1) : '-';

        // Calculate per-entry OT breakdown
        let otColsHtml = '';
        if (showOTCols) {
            let reg = 0, ot = 0, dt = 0;
            if (entry.type === 'Work' && entry.hours > 0) {
                if (entry.hours <= rates.otThreshold1) {
                    reg = entry.hours;
                } else if (entry.hours <= rates.otThreshold2) {
                    reg = rates.otThreshold1;
                    ot = entry.hours - rates.otThreshold1;
                } else {
                    reg = rates.otThreshold1;
                    ot = rates.otThreshold2 - rates.otThreshold1;
                    dt = entry.hours - rates.otThreshold2;
                }
            }
            otColsHtml = `<td class="center">${reg > 0 ? reg.toFixed(1) : '-'}</td><td class="center">${ot > 0 ? ot.toFixed(1) : '-'}</td><td class="center">${dt > 0 ? dt.toFixed(1) : '-'}</td>`;
        }

        if (hasHours) {
            return `
                <tr>
                    <td>${entry.date ? formatDate(entry.date) : '-'}</td>
                    <td>${escapeHtml(entry.type)}</td>
                    <td class="center">${escapeHtml(hoursDisplay)}</td>
                    ${otColsHtml}
                    <td class="center">${escapeHtml(entry.perDiem)}</td>
                    <td class="center">${milesDisplay}</td>
                    <td class="center">${hotelDisplay}</td>
                    <td>${escapeHtml(notesDisplay)}</td>
                </tr>
            `;
        }
        return `
            <tr>
                <td>${entry.date ? formatDate(entry.date) : '-'}</td>
                <td>${escapeHtml(entry.type)}</td>
                <td class="center">${escapeHtml(entry.perDiem)}</td>
                <td class="center">${milesDisplay}</td>
                <td class="center">${hotelDisplay}</td>
                <td>${escapeHtml(notesDisplay)}</td>
            </tr>
        `;
    });
    detailBody.innerHTML = detailRows.join('');

    // Update summary section based on pay type
    if (totals.payType === 'daily') {
        if (totals.enableOT && totals.dailyOT) {
            document.getElementById('sumLaborLabel').textContent = 'Regular Work Days';
            document.getElementById('sumLaborValue').textContent =
                `${totals.regDays} x $${formatCurrency(totals.dayRate)} = $${formatCurrency(totals.regDays * totals.dayRate)}`;
        } else {
            document.getElementById('sumLaborLabel').textContent = 'Total Work Days';
            document.getElementById('sumLaborValue').textContent =
                `${totals.workDays} x $${formatCurrency(totals.dayRate)} = $${formatCurrency(totals.laborTotal)}`;
        }
    } else if (totals.payType === 'hourly') {
        if (totals.enableOT) {
            document.getElementById('sumLaborLabel').textContent = 'Regular Hours';
            document.getElementById('sumLaborValue').textContent =
                `${totals.regHours.toFixed(1)} x $${formatCurrency(totals.hourlyRate)}/hr = $${formatCurrency(totals.regHours * totals.hourlyRate)}`;
        } else {
            document.getElementById('sumLaborLabel').textContent = 'Total Hours';
            document.getElementById('sumLaborValue').textContent =
                `${totals.totalHours.toFixed(1)} x $${formatCurrency(totals.hourlyRate)}/hr = $${formatCurrency(totals.laborTotal)}`;
        }
    } else if (totals.payType === 'fixed') {
        document.getElementById('sumLaborLabel').textContent = totals.fixedDescription || 'Fixed Fee';
        document.getElementById('sumLaborValue').textContent = `$${formatCurrency(totals.laborTotal)}`;
    }

    // OT summary row
    const sumOTRow = document.getElementById('sumOTRow');
    if (totals.enableOT && totals.overtimeTotal > 0) {
        sumOTRow.classList.remove('is-hidden');
        let otDesc = '';
        if (totals.payType === 'hourly') {
            const parts = [];
            if (totals.otHours > 0) parts.push(`${totals.otHours.toFixed(1)}h daily x $${formatCurrency(totals.hourlyRate * totals.otMultiplier1)}`);
            if (totals.dtHours > 0) parts.push(`${totals.dtHours.toFixed(1)}h DT x $${formatCurrency(totals.hourlyRate * totals.otMultiplier2)}`);
            if (totals.weeklyOTHours > 0) parts.push(`${totals.weeklyOTHours.toFixed(1)}h weekly x $${formatCurrency(totals.hourlyRate * totals.otWeeklyMultiplier)}`);
            const allOTPay = (totals.otHours * totals.hourlyRate * totals.otMultiplier1)
                           + (totals.dtHours * totals.hourlyRate * totals.otMultiplier2)
                           + (totals.weeklyOTHours * totals.hourlyRate * totals.otWeeklyMultiplier);
            otDesc = parts.join(' + ') + ` = $${formatCurrency(allOTPay)}`;
            document.getElementById('sumOTLabel').textContent = 'OT / DT Hours';
        } else if (totals.payType === 'daily') {
            const parts = [];
            const otDayCount = totals.workDays - totals.regDays;
            if (otDayCount > 0) parts.push(`${otDayCount} OT days premium`);
            if (totals.weeklyOTHours > 0) {
                const weeklyPremRate = totals.impliedHourly * (totals.otWeeklyMultiplier - 1);
                const weeklyPrem = totals.weeklyOTHours * weeklyPremRate;
                parts.push(`${totals.weeklyOTHours.toFixed(1)}h weekly @ ${formatCurrency(weeklyPremRate)}/hr premium = ${formatCurrency(weeklyPrem)}`);
            }
            otDesc = parts.join(' + ') + ` = $${formatCurrency(totals.overtimeTotal)}`;
            document.getElementById('sumOTLabel').textContent = 'Overtime Premium';
        }
        document.getElementById('sumOTValue').textContent = otDesc;
    } else {
        sumOTRow.classList.add('is-hidden');
    }

    document.getElementById('sumPerDiemValue').textContent =
        `${totals.perDiemDays} x $${formatCurrency(totals.perDiemRate)} = $${formatCurrency(totals.perDiemTotal)}`;

    document.getElementById('sumMiles').textContent = totals.totalMiles.toFixed(1);
    document.getElementById('sumMileageRate').textContent = totals.mileageRate.toFixed(2);
    document.getElementById('sumMileageTotal').textContent = formatCurrency(totals.mileageTotal);
    document.getElementById('sumHotelTotal').textContent = formatCurrency(totals.hotelTotal);

    // Expenses summary row
    const sumExpRow = document.getElementById('sumExpensesRow');
    if (totals.expensesTotal > 0) {
        sumExpRow.classList.remove('is-hidden');
        document.getElementById('sumExpensesLabel').textContent = `Expenses (${totals.expenseItems.length} items)`;
        document.getElementById('sumExpensesTotal').textContent = formatCurrency(totals.expensesTotal);
    } else {
        sumExpRow.classList.add('is-hidden');
    }

    document.getElementById('sumGrandTotal').textContent = formatCurrency(totals.grandTotal);
}

function updateAttachments() {
    const attachmentsText = document.getElementById('attachments').value;
    const list = document.getElementById('attachmentsList');

    list.textContent = '';

    const baseItem = document.createElement('li');
    baseItem.textContent = 'Detail Sheet (Page 2)';
    list.appendChild(baseItem);

    attachmentsText
        .split('\n')
        .map(a => a.trim())
        .filter(Boolean)
        .forEach(att => {
            const li = document.createElement('li');
            li.textContent = att;
            list.appendChild(li);
        });
}

// ========== FILE OPERATIONS ==========
function collectFormData() {
    return {
        version: '4.0',
        contractor: {
            name: document.getElementById('contractorName').value,
            address: document.getElementById('contractorAddress').value,
            phone: document.getElementById('contractorPhone').value,
            email: document.getElementById('contractorEmail').value
        },
        invoice: {
            number: document.getElementById('invoiceNumber').value,
            date: document.getElementById('invoiceDate').value,
            paymentTerms: document.getElementById('paymentTerms').value,
            poNumber: document.getElementById('poNumber').value
        },
        client: {
            company: document.getElementById('clientCompany').value,
            address: document.getElementById('clientAddress').value,
            attn: document.getElementById('clientAttn').value
        },
        project: {
            name: document.getElementById('projectName').value,
            servicePeriod: document.getElementById('servicePeriod').value,
            showMileage: document.getElementById('showMileage')?.checked !== false,
            showHotel: document.getElementById('showHotel')?.checked !== false
        },
        rates: {
            payType: document.getElementById('payType').value,
            dayRate: parseFloat(document.getElementById('dayRate').value) || 300,
            stdHoursPerDay: parseFloat(document.getElementById('stdHoursPerDay').value) || 10,
            perDiemRate: parseFloat(document.getElementById('perDiemRate').value) || 75,
            hourlyRate: parseFloat(document.getElementById('hourlyRate').value) || 50,
            perDiemRateHourly: parseFloat(document.getElementById('perDiemRateHourly').value) || 75,
            fixedAmount: parseFloat(document.getElementById('fixedAmount').value) || 0,
            fixedDescription: document.getElementById('fixedDescription').value,
            perDiemRateFixed: parseFloat(document.getElementById('perDiemRateFixed').value) || 75,
            mileage: parseFloat(document.getElementById('mileageRate').value) || 0.70,
            enableOT: document.getElementById('enableOvertime')?.checked || false,
            otPreset: document.getElementById('otPreset')?.value || 'california',
            otThreshold1: parseFloat(document.getElementById('otThreshold1')?.value) || 8,
            otMultiplier1: parseFloat(document.getElementById('otMultiplier1')?.value) || 1.5,
            otThreshold2: parseFloat(document.getElementById('otThreshold2')?.value) || 12,
            otMultiplier2: parseFloat(document.getElementById('otMultiplier2')?.value) || 2,
            otWeeklyThreshold: parseFloat(document.getElementById('otWeeklyThreshold')?.value) || 40,
            otWeeklyMultiplier: parseFloat(document.getElementById('otWeeklyMultiplier')?.value) || 1.5
        },
        dailyEntries: dailyEntries.map(e => ({
            date: e.date,
            type: e.type,
            perDiem: e.perDiem,
            clockIn: e.clockIn,
            clockOut: e.clockOut,
            miles: e.miles,
            hotel: e.hotel,
            notes: e.notes
        })),
        expenseEntries: expenseEntries.filter(e => e.description || e.amount).map(e => ({
            description: e.description,
            amount: e.amount
        })),
        attachments: document.getElementById('attachments').value
    };
}

// saveToFile is defined in the enhanced section below

function loadFromFile() {
    document.getElementById('fileInput').click();
}

function handleFileLoad(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            populateFormData(data);
            updatePreview();
            showToast('Invoice loaded successfully');
        } catch (err) {
            showToast('Error loading file: ' + err.message, 'error');
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

function populateFormData(data) {
    const version = parseFloat(data.version) || 0;

    if (data.contractor) {
        document.getElementById('contractorName').value = data.contractor.name || '';
        document.getElementById('contractorAddress').value = data.contractor.address || '';
        document.getElementById('contractorPhone').value = data.contractor.phone || '';
        document.getElementById('contractorEmail').value = data.contractor.email || '';
    }

    if (data.invoice) {
        document.getElementById('invoiceNumber').value = data.invoice.number || '';
        document.getElementById('invoiceDate').value = data.invoice.date || '';
        document.getElementById('paymentTerms').value = data.invoice.paymentTerms || 'Net 15';
        document.getElementById('poNumber').value = data.invoice.poNumber || '';
    }

    if (data.client) {
        document.getElementById('clientCompany').value = data.client.company || '';
        document.getElementById('clientAddress').value = data.client.address || '';
        document.getElementById('clientAttn').value = data.client.attn || '';
    }

    if (data.project) {
        document.getElementById('projectName').value = data.project.name || '';
        document.getElementById('servicePeriod').value = data.project.servicePeriod || '';
        const showMileageEl = document.getElementById('showMileage');
        const showHotelEl = document.getElementById('showHotel');
        if (showMileageEl) showMileageEl.checked = data.project.showMileage !== false;
        if (showHotelEl) showHotelEl.checked = data.project.showHotel !== false;
    }

    if (data.rates) {
        document.getElementById('payType').value = data.rates.payType || 'daily';
        document.getElementById('dayRate').value = data.rates.dayRate || 300;
        document.getElementById('stdHoursPerDay').value = data.rates.stdHoursPerDay || 10;
        document.getElementById('perDiemRate').value = data.rates.perDiemRate || 75;
        document.getElementById('hourlyRate').value = data.rates.hourlyRate || 50;
        document.getElementById('perDiemRateHourly').value = data.rates.perDiemRateHourly || 75;
        document.getElementById('fixedAmount').value = data.rates.fixedAmount || 0;
        document.getElementById('fixedDescription').value = data.rates.fixedDescription || '';
        document.getElementById('perDiemRateFixed').value = data.rates.perDiemRateFixed || 75;
        document.getElementById('mileageRate').value = data.rates.mileage || 0.70;
        // OT settings
        const otCheckbox = document.getElementById('enableOvertime');
        if (otCheckbox) otCheckbox.checked = data.rates.enableOT || false;
        document.getElementById('otPreset').value = data.rates.otPreset || 'california';
        document.getElementById('otThreshold1').value = data.rates.otThreshold1 || 8;
        document.getElementById('otMultiplier1').value = data.rates.otMultiplier1 || 1.5;
        document.getElementById('otThreshold2').value = data.rates.otThreshold2 || 12;
        document.getElementById('otMultiplier2').value = data.rates.otMultiplier2 || 2;
        document.getElementById('otWeeklyThreshold').value = data.rates.otWeeklyThreshold || 40;
        document.getElementById('otWeeklyMultiplier').value = data.rates.otWeeklyMultiplier || 1.5;
        togglePayTypeFields();
        toggleOTFields();
    }

    // ---- Backward-compatible migration (only for pre-4.0 data) ----
    const needsMigration = version < 4;
    let hotelByDate = {};
    if (needsMigration && data.hotelEntries && data.hotelEntries.length > 0) {
        data.hotelEntries.forEach(entry => {
            const price = parseFloat(entry.price) || 0;
            if (entry.checkIn && price > 0) {
                hotelByDate[entry.checkIn] = (hotelByDate[entry.checkIn] || 0) + price;
            }
        });
    }

    if (data.dailyEntries && data.dailyEntries.length > 0) {
        dailyEntries = data.dailyEntries.map((entry) => {
            let notes = entry.notes || '';
            if (needsMigration && entry.route) {
                notes = entry.route + (notes ? ' - ' + notes : '');
            }
            return {
                id: nextEntryId(),
                date: entry.date || '',
                type: entry.type || 'Work',
                perDiem: entry.perDiem || 'Y',
                clockIn: entry.clockIn || '',
                clockOut: entry.clockOut || '',
                miles: entry.miles || '',
                hotel: entry.hotel || '',
                notes: notes
            };
        });

        if (needsMigration) {
            // Merge old mileageEntries into dailyEntries by date
            if (data.mileageEntries && data.mileageEntries.length > 0) {
                const mileageByDate = {};
                data.mileageEntries.forEach(m => {
                    if (m.date) {
                        if (!mileageByDate[m.date]) {
                            mileageByDate[m.date] = { miles: 0, routes: [] };
                        }
                        mileageByDate[m.date].miles += parseFloat(m.miles) || 0;
                        if (m.route) mileageByDate[m.date].routes.push(m.route);
                    }
                });
                dailyEntries.forEach(entry => {
                    const mileage = mileageByDate[entry.date];
                    if (mileage && !entry.miles) {
                        entry.miles = String(mileage.miles);
                        const routeText = mileage.routes.join('; ');
                        if (routeText) {
                            entry.notes = routeText + (entry.notes ? ' - ' + entry.notes : '');
                        }
                    }
                });
            }

            // Merge old hotelEntries into dailyEntries by date
            if (Object.keys(hotelByDate).length > 0) {
                dailyEntries.forEach(entry => {
                    const hotelCost = hotelByDate[entry.date];
                    if (hotelCost && !entry.hotel) {
                        entry.hotel = String(hotelCost);
                    }
                });
            }
        }

        renderDailyEntries();
    }

    // Expense entries
    if (data.expenseEntries && data.expenseEntries.length > 0) {
        expenseEntries = data.expenseEntries.map(e => ({
            id: nextEntryId(),
            description: e.description || '',
            amount: e.amount || ''
        }));
    } else {
        expenseEntries = [];
    }
    renderExpenseEntries();

    if (data.attachments) {
        document.getElementById('attachments').value = data.attachments;
    }
}

// clearForm is defined in the enhanced section below

// ========== FORM VALIDATION ==========
function validateForm() {
    const errors = [];
    const name = document.getElementById('contractorName').value.trim();
    const invNum = document.getElementById('invoiceNumber').value.trim();
    const invDate = document.getElementById('invoiceDate').value;

    if (!name) errors.push('Contractor name is required');
    if (!invNum) errors.push('Invoice number is required');
    if (!invDate) errors.push('Invoice date is required');

    if (errors.length > 0) {
        showToast(errors.join('. '), 'error');
        return false;
    }
    return true;
}

function printInvoice() {
    if (!validateForm()) return;
    updatePreview();
    setTimeout(() => window.print(), 100);
}

// ========== DUPLICATE DATE DETECTION ==========
function highlightDuplicateDates() {
    const dateCount = {};
    dailyEntries.forEach(e => {
        if (e.date) {
            dateCount[e.date] = (dateCount[e.date] || 0) + 1;
        }
    });
    document.querySelectorAll('#dailyEntries .entry-card').forEach(card => {
        const dateInput = card.querySelector('.daily-date');
        const date = dateInput?.value;
        if (date && dateCount[date] > 1) {
            card.classList.add('duplicate-date');
        } else {
            card.classList.remove('duplicate-date');
        }
    });
}

// ========== SORT ENTRIES BY DATE ==========
function sortEntriesByDate() {
    saveDailyEntriesFromDOM();
    dailyEntries.sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return new Date(a.date + 'T00:00:00') - new Date(b.date + 'T00:00:00');
    });
    renderDailyEntries();
    highlightDuplicateDates();
    showToast('Entries sorted by date');
}

// ========== AUTO-UPDATE PREVIEW ==========
const debouncedPreview = debounce(() => {
    updatePreview();
}, 800);

// ========== AUTO-SAVE ==========
let _clearSnapshot = null;

function autoSave() {
    const indicator = document.getElementById('autosaveIndicator');
    if (indicator) {
        indicator.classList.add('saving');
        indicator.textContent = '';
        indicator.innerHTML = '<span class="autosave-dot"></span> Saving...';
    }
    saveDailyEntriesFromDOM();
    saveExpenseEntriesFromDOM();
    localStorage.setItem('invoice-autosave', JSON.stringify(collectFormData()));
    setTimeout(() => {
        if (indicator) {
            indicator.classList.remove('saving');
            indicator.innerHTML = '<span class="autosave-dot"></span> Saved';
        }
    }, 800);
}

function loadAutoSave() {
    const saved = localStorage.getItem('invoice-autosave');
    if (saved) {
        try {
            const data = JSON.parse(saved);
            populateFormData(data);
            return true;
        } catch (e) {
            console.error('Failed to load autosave:', e);
        }
    }
    return false;
}

// Auto-save on changes and before leaving page
document.addEventListener('input', debounce(autoSave, 2000));
window.addEventListener('beforeunload', autoSave);

// Load autosave on startup if exists
if (loadAutoSave()) {
    showToast('Restored previous session');
}

// ========== KEYBOARD SHORTCUTS ==========
document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveToFile();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        e.preventDefault();
        printInvoice();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
        e.preventDefault();
        loadFromFile();
    }
    // Ctrl/Cmd + Z after clear = undo
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && _clearSnapshot) {
        e.preventDefault();
        populateFormData(_clearSnapshot);
        updatePreview();
        _clearSnapshot = null;
        showToast('Undo: form restored');
    }
});

// ========== EXPORT CSV ==========
function exportCSV() {
    saveDailyEntriesFromDOM();

    const sortedDaily = [...dailyEntries].sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return new Date(a.date) - new Date(b.date);
    });

    const hasHours = sortedDaily.some(entry => entry.clockIn && entry.clockOut);

    const rates = getRates();
    const showOT = rates.enableOT && hasHours;

    let csv = '';
    if (showOT) {
        csv = 'Date,Type,Clock In,Clock Out,Hours,Reg Hrs,Daily OT Hrs,Daily DT Hrs,Per Diem,Miles,Hotel,Notes\n';
    } else if (hasHours) {
        csv = 'Date,Type,Clock In,Clock Out,Hours,Per Diem,Miles,Hotel,Notes\n';
    } else {
        csv = 'Date,Type,Per Diem,Miles,Hotel,Notes\n';
    }

    sortedDaily.forEach(entry => {
        const hours = calculateHoursFromClock(entry.clockIn, entry.clockOut);
        if (showOT) {
            let reg = hours, ot = 0, dt = 0;
            if (entry.type === 'Work' && hours > 0 && rates.dailyOT) {
                if (hours <= rates.otThreshold1) {
                    reg = hours;
                } else if (hours <= rates.otThreshold2) {
                    reg = rates.otThreshold1;
                    ot = hours - rates.otThreshold1;
                } else {
                    reg = rates.otThreshold1;
                    ot = rates.otThreshold2 - rates.otThreshold1;
                    dt = hours - rates.otThreshold2;
                }
            }
            csv += `${entry.date || ''},${entry.type || ''},${entry.clockIn || ''},${entry.clockOut || ''},${hours > 0 ? hours.toFixed(1) : ''},${reg > 0 ? reg.toFixed(1) : ''},${ot > 0 ? ot.toFixed(1) : ''},${dt > 0 ? dt.toFixed(1) : ''},${entry.perDiem || ''},${entry.miles || 0},${entry.hotel || 0},"${(entry.notes || '').replace(/"/g, '""')}"\n`;
        } else if (hasHours) {
            csv += `${entry.date || ''},${entry.type || ''},${entry.clockIn || ''},${entry.clockOut || ''},${hours > 0 ? hours.toFixed(1) : ''},${entry.perDiem || ''},${entry.miles || 0},${entry.hotel || 0},"${(entry.notes || '').replace(/"/g, '""')}"\n`;
        } else {
            csv += `${entry.date || ''},${entry.type || ''},${entry.perDiem || ''},${entry.miles || 0},${entry.hotel || 0},"${(entry.notes || '').replace(/"/g, '""')}"\n`;
        }
    });

    // Append weekly OT summary if applicable
    if (showOT && rates.weeklyOT) {
        csv += `\nWeekly OT Summary (Mon-Sun weeks)\n`;
        csv += `Weekly Threshold,${rates.otWeeklyThreshold} hrs\n`;
        csv += `Weekly OT Multiplier,${rates.otWeeklyMultiplier}x\n`;
    }

    // Append expenses if any
    saveExpenseEntriesFromDOM();
    const expenses = expenseEntries.filter(e => e.description && parseFloat(e.amount) > 0);
    if (expenses.length > 0) {
        csv += `\nExpenses\n`;
        csv += `Description,Amount\n`;
        expenses.forEach(e => {
            csv += `"${(e.description || '').replace(/"/g, '""')}",${parseFloat(e.amount).toFixed(2)}\n`;
        });
    }

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${document.getElementById('invoiceNumber').value || 'detail'}-sheet.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    showToast('CSV exported');
}

// ========== CONTRACTOR/CLIENT PROFILES ==========
function getProfiles() {
    try {
        return JSON.parse(localStorage.getItem('invoice-profiles') || '{}');
    } catch { return {}; }
}

function saveProfiles(profiles) {
    localStorage.setItem('invoice-profiles', JSON.stringify(profiles));
}

function refreshProfileDropdown() {
    const select = document.getElementById('profileSelector');
    if (!select) return;
    const profiles = getProfiles();
    const currentVal = select.value;
    select.innerHTML = '<option value="">None</option>';
    Object.keys(profiles).sort().forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        select.appendChild(opt);
    });
    if (profiles[currentVal]) select.value = currentVal;
}

function saveProfile() {
    const contractorName = document.getElementById('contractorName').value.trim();
    const currentSelection = document.getElementById('profileSelector')?.value || '';
    const defaultName = currentSelection || contractorName || '';
    showPrompt('Profile name:', defaultName, (trimmed) => {
        _saveProfileWithName(trimmed);
    });
}

function _saveProfileWithName(trimmed) {
    const profiles = getProfiles();
    profiles[trimmed] = {
        contractor: {
            name: document.getElementById('contractorName').value,
            address: document.getElementById('contractorAddress').value,
            phone: document.getElementById('contractorPhone').value,
            email: document.getElementById('contractorEmail').value
        },
        rates: {
            payType: document.getElementById('payType').value,
            dayRate: document.getElementById('dayRate').value,
            stdHoursPerDay: document.getElementById('stdHoursPerDay').value,
            perDiemRate: document.getElementById('perDiemRate').value,
            hourlyRate: document.getElementById('hourlyRate').value,
            perDiemRateHourly: document.getElementById('perDiemRateHourly').value,
            fixedAmount: document.getElementById('fixedAmount').value,
            fixedDescription: document.getElementById('fixedDescription').value,
            perDiemRateFixed: document.getElementById('perDiemRateFixed').value,
            mileage: document.getElementById('mileageRate').value,
            enableOT: document.getElementById('enableOvertime')?.checked || false,
            otPreset: document.getElementById('otPreset')?.value || 'california',
            otThreshold1: document.getElementById('otThreshold1')?.value || '8',
            otMultiplier1: document.getElementById('otMultiplier1')?.value || '1.5',
            otThreshold2: document.getElementById('otThreshold2')?.value || '12',
            otMultiplier2: document.getElementById('otMultiplier2')?.value || '2',
            otWeeklyThreshold: document.getElementById('otWeeklyThreshold')?.value || '40',
            otWeeklyMultiplier: document.getElementById('otWeeklyMultiplier')?.value || '1.5'
        }
    };
    saveProfiles(profiles);
    refreshProfileDropdown();
    document.getElementById('profileSelector').value = trimmed;
    showToast(`Profile "${trimmed}" saved`);
}

function loadProfile(name) {
    if (!name) return;
    const profiles = getProfiles();
    const profile = profiles[name];
    if (!profile) return;

    if (profile.contractor) {
        document.getElementById('contractorName').value = profile.contractor.name || '';
        document.getElementById('contractorAddress').value = profile.contractor.address || '';
        document.getElementById('contractorPhone').value = profile.contractor.phone || '';
        document.getElementById('contractorEmail').value = profile.contractor.email || '';
    }
    if (profile.rates) {
        document.getElementById('payType').value = profile.rates.payType || 'daily';
        document.getElementById('dayRate').value = profile.rates.dayRate || 300;
        document.getElementById('stdHoursPerDay').value = profile.rates.stdHoursPerDay || 10;
        document.getElementById('perDiemRate').value = profile.rates.perDiemRate || 75;
        document.getElementById('hourlyRate').value = profile.rates.hourlyRate || 50;
        document.getElementById('perDiemRateHourly').value = profile.rates.perDiemRateHourly || 75;
        document.getElementById('fixedAmount').value = profile.rates.fixedAmount || 0;
        document.getElementById('fixedDescription').value = profile.rates.fixedDescription || '';
        document.getElementById('perDiemRateFixed').value = profile.rates.perDiemRateFixed || 75;
        document.getElementById('mileageRate').value = profile.rates.mileage || 0.70;
        const otCheckbox = document.getElementById('enableOvertime');
        if (otCheckbox) {
            otCheckbox.checked = profile.rates.enableOT || false;
            document.getElementById('otPreset').value = profile.rates.otPreset || 'california';
            document.getElementById('otThreshold1').value = profile.rates.otThreshold1 || '8';
            document.getElementById('otMultiplier1').value = profile.rates.otMultiplier1 || '1.5';
            document.getElementById('otThreshold2').value = profile.rates.otThreshold2 || '12';
            document.getElementById('otMultiplier2').value = profile.rates.otMultiplier2 || '2';
            document.getElementById('otWeeklyThreshold').value = profile.rates.otWeeklyThreshold || '40';
            document.getElementById('otWeeklyMultiplier').value = profile.rates.otWeeklyMultiplier || '1.5';
            toggleOTFields();
        }
        togglePayTypeFields();
    }
    updateLiveTotals();
    showToast(`Loaded profile "${name}"`);
}

function deleteProfile() {
    const select = document.getElementById('profileSelector');
    const name = select?.value;
    if (!name) {
        showToast('Select a profile to delete', 'error');
        return;
    }
    showConfirm(`Delete profile "${name}"?`, () => {
        const profiles = getProfiles();
        delete profiles[name];
        saveProfiles(profiles);
        refreshProfileDropdown();
        showToast(`Profile "${name}" deleted`);
    });
}

// ========== INVOICE NUMBER LOG & AUTO-INCREMENT ==========
function getInvoiceNumberLog() {
    try {
        return JSON.parse(localStorage.getItem('invoice-number-log') || '[]');
    } catch { return []; }
}

function saveInvoiceNumberLog(log) {
    localStorage.setItem('invoice-number-log', JSON.stringify(log));
}

function suggestNextInvoiceNumber() {
    const log = getInvoiceNumberLog();
    const lastNum = log.length > 0 ? log[log.length - 1].number : localStorage.getItem('invoice-last-number');
    if (!lastNum) return;
    const match = lastNum.match(/^(.*?)(\d+)$/);
    if (match) {
        const prefix = match[1];
        const num = parseInt(match[2], 10) + 1;
        const padded = String(num).padStart(match[2].length, '0');
        document.getElementById('invoiceNumber').value = prefix + padded;
    }
}

function trackInvoiceNumber() {
    const num = document.getElementById('invoiceNumber').value.trim();
    if (!num) return;
    localStorage.setItem('invoice-last-number', num);
    const log = getInvoiceNumberLog();
    // Don't add duplicates
    if (log.some(entry => entry.number === num)) return;
    const client = document.getElementById('clientCompany')?.value.trim() || '';
    const date = document.getElementById('invoiceDate')?.value || '';
    log.push({
        number: num,
        client: client,
        date: date,
        savedAt: new Date().toISOString()
    });
    saveInvoiceNumberLog(log);
}

function showInvoiceNumberLog() {
    const log = getInvoiceNumberLog();
    const container = document.getElementById('modalContainer');

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.remove();
    });

    const modal = document.createElement('div');
    modal.className = 'modal';

    let html = '<button class="modal-close" id="closeNumberLogModal">&times;</button>';
    html += '<h3>Invoice Number Log</h3>';

    if (log.length === 0) {
        html += '<div class="history-empty">No invoice numbers logged yet. Numbers are logged when you save or export.</div>';
    } else {
        // Show newest first
        const reversed = [...log].reverse();
        reversed.forEach((entry, idx) => {
            const actualIdx = log.length - 1 - idx;
            const date = entry.date ? formatDate(entry.date) : 'No date';
            const saved = new Date(entry.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            html += `
                <div class="history-item" data-idx="${actualIdx}">
                    <div class="history-item-info">
                        <div class="history-item-title">${escapeHtml(entry.number)}</div>
                        <div class="history-item-meta">${escapeHtml(entry.client || 'No client')} &middot; ${date} &middot; Logged ${saved}</div>
                    </div>
                    <div class="history-actions">
                        <button class="btn btn-sm btn-ghost" data-action="delete-number-log" data-idx="${actualIdx}" title="Remove from log">
                            <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        </button>
                    </div>
                </div>
            `;
        });
    }

    modal.innerHTML = html;
    overlay.appendChild(modal);
    container.appendChild(overlay);

    modal.querySelector('#closeNumberLogModal')?.addEventListener('click', () => overlay.remove());

    modal.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-action="delete-number-log"]');
        if (delBtn) {
            const idx = Number(delBtn.dataset.idx);
            const currentLog = getInvoiceNumberLog();
            currentLog.splice(idx, 1);
            saveInvoiceNumberLog(currentLog);
            const row = delBtn.closest('.history-item');
            if (row) row.remove();
            if (!modal.querySelector('.history-item')) {
                modal.insertAdjacentHTML('beforeend', '<div class="history-empty">No invoice numbers logged.</div>');
            }
            showToast('Number removed from log');
        }
    });
}

// ========== INVOICE HISTORY (IndexedDB) ==========
const DB_NAME = 'InvoiceProDB';
const DB_VERSION = 1;
const STORE_NAME = 'invoices';

function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
                store.createIndex('number', 'number', { unique: false });
                store.createIndex('savedAt', 'savedAt', { unique: false });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function saveToHistory() {
    saveDailyEntriesFromDOM();
    const data = collectFormData();
    const record = {
        number: data.invoice.number || 'Draft',
        date: data.invoice.date || '',
        clientName: data.client.company || '',
        savedAt: new Date().toISOString(),
        data: data
    };
    try {
        const db = await openDB();
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).add(record);
        await new Promise((resolve, reject) => {
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        });
    } catch (e) {
        console.error('Failed to save to history:', e);
    }
}

async function getHistory() {
    try {
        const db = await openDB();
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        return new Promise((resolve, reject) => {
            const req = store.index('savedAt').getAll();
            req.onsuccess = () => resolve(req.result.reverse());
            req.onerror = () => reject(req.error);
        });
    } catch (e) {
        console.error('Failed to load history:', e);
        return [];
    }
}

async function deleteHistoryItem(id) {
    try {
        const db = await openDB();
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        await new Promise((resolve, reject) => {
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
        });
    } catch (e) {
        console.error('Failed to delete history item:', e);
    }
}

async function showHistoryModal() {
    const items = await getHistory();
    const container = document.getElementById('modalContainer');

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.remove();
    });

    const modal = document.createElement('div');
    modal.className = 'modal';

    let html = '<button class="modal-close" id="closeHistoryModal">&times;</button>';
    html += '<h3>Invoice History</h3>';

    if (items.length === 0) {
        html += '<div class="history-empty">No saved invoices yet. Invoices are saved to history automatically when you export.</div>';
    } else {
        items.forEach(item => {
            const date = item.date ? formatDate(item.date) : 'No date';
            const saved = new Date(item.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
            html += `
                <div class="history-item" data-id="${item.id}">
                    <div class="history-item-info">
                        <div class="history-item-title">${escapeHtml(item.number)}</div>
                        <div class="history-item-meta">${escapeHtml(item.clientName || 'No client')} &middot; ${date} &middot; Saved ${saved}</div>
                    </div>
                    <div class="history-actions">
                        <button class="btn btn-sm btn-primary" data-action="load-history" data-id="${item.id}" title="Load this invoice">Load</button>
                        <button class="btn btn-sm btn-ghost" data-action="delete-history" data-id="${item.id}" title="Delete">
                            <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        </button>
                    </div>
                </div>
            `;
        });
    }

    modal.innerHTML = html;
    overlay.appendChild(modal);
    container.appendChild(overlay);

    modal.querySelector('#closeHistoryModal')?.addEventListener('click', () => overlay.remove());

    modal.addEventListener('click', async (e) => {
        const loadBtn = e.target.closest('[data-action="load-history"]');
        if (loadBtn) {
            const id = Number(loadBtn.dataset.id);
            const item = items.find(i => i.id === id);
            if (item) {
                populateFormData(item.data);
                updatePreview();
                overlay.remove();
                showToast(`Loaded invoice ${item.number}`);
            }
            return;
        }
        const delBtn = e.target.closest('[data-action="delete-history"]');
        if (delBtn) {
            const id = Number(delBtn.dataset.id);
            await deleteHistoryItem(id);
            const row = delBtn.closest('.history-item');
            if (row) row.remove();
            if (!modal.querySelector('.history-item')) {
                modal.querySelector('.history-empty') ||
                    modal.insertAdjacentHTML('beforeend', '<div class="history-empty">No saved invoices.</div>');
            }
            showToast('Invoice deleted from history');
        }
    });
}

// ========== DIRECT PDF EXPORT ==========
async function exportPDF() {
    if (!validateForm()) return;
    updatePreview();

    if (typeof window.jspdf === 'undefined' || typeof html2canvas === 'undefined') {
        showToast('PDF libraries still loading, try again in a moment', 'error');
        return;
    }

    showToast('Generating PDF...');

    const invoiceWrapper = document.getElementById('invoicePreview');
    const pages = invoiceWrapper.querySelectorAll('.invoice-page');
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'pt', 'letter');
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < pages.length; i++) {
        if (i > 0) pdf.addPage();
        try {
            const canvas = await html2canvas(pages[i], {
                scale: 2,
                useCORS: true,
                backgroundColor: '#FFFFFF',
                logging: false
            });
            const imgData = canvas.toDataURL('image/jpeg', 0.95);
            const ratio = canvas.width / canvas.height;
            let imgW = pageW - 40;
            let imgH = imgW / ratio;
            if (imgH > pageH - 40) {
                imgH = pageH - 40;
                imgW = imgH * ratio;
            }
            pdf.addImage(imgData, 'JPEG', 20, 20, imgW, imgH);
        } catch (err) {
            console.error('PDF page render error:', err);
        }
    }

    const filename = `invoice-${document.getElementById('invoiceNumber').value || 'draft'}.pdf`;
    pdf.save(filename);

    // Save to history on export
    await saveToHistory();
    trackInvoiceNumber();
    showToast('PDF exported');
}

// ========== CLEAR FORM WITH UNDO ==========
function clearForm() {
    showConfirm('Clear all invoice data? You can press Ctrl+Z to undo.', _doClearForm);
}

function _doClearForm() {
    // Save snapshot for undo
    saveDailyEntriesFromDOM();
    _clearSnapshot = collectFormData();

    document.querySelectorAll('input, textarea').forEach(el => {
        if (el.type === 'date') {
            el.valueAsDate = new Date();
        } else if (el.type === 'number' && el.id === 'mileageRate') {
            el.value = '0.70';
        } else if (el.type === 'number' && el.id === 'dayRate') {
            el.value = '300';
        } else if (el.type === 'number' && el.id === 'stdHoursPerDay') {
            el.value = '10';
        } else if (el.type === 'number' && (el.id === 'perDiemRate' || el.id === 'perDiemRateHourly' || el.id === 'perDiemRateFixed')) {
            el.value = '75';
        } else if (el.type === 'number' && el.id === 'hourlyRate') {
            el.value = '50';
        } else {
            el.value = '';
        }
    });
    document.getElementById('paymentTerms').value = 'Net 15';
    document.getElementById('payType').value = 'daily';
    togglePayTypeFields();

    // Reset OT settings
    const otCheckbox = document.getElementById('enableOvertime');
    if (otCheckbox) otCheckbox.checked = false;
    document.getElementById('otPreset').value = 'california';
    document.getElementById('otThreshold1').value = '8';
    document.getElementById('otMultiplier1').value = '1.5';
    document.getElementById('otThreshold2').value = '12';
    document.getElementById('otMultiplier2').value = '2';
    document.getElementById('otWeeklyThreshold').value = '40';
    document.getElementById('otWeeklyMultiplier').value = '1.5';
    toggleOTFields();

    dailyEntries = [];
    addDailyEntry();
    expenseEntries = [];
    renderExpenseEntries();
    const showMileageEl = document.getElementById('showMileage');
    const showHotelEl = document.getElementById('showHotel');
    if (showMileageEl) showMileageEl.checked = true;
    if (showHotelEl) showHotelEl.checked = true;

    updatePreview();
    showToast('Form cleared (Ctrl+Z to undo)');
}

// ========== SAVE TO FILE ==========
function saveToFile() {
    if (!validateForm()) return;
    saveDailyEntriesFromDOM();
    saveExpenseEntriesFromDOM();

    const data = collectFormData();
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${document.getElementById('invoiceNumber').value || 'draft'}.json`;
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 0);
    trackInvoiceNumber();
    saveToHistory();
    showToast('Invoice saved successfully');
}
// EOF
