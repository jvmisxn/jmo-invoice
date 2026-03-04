// ========== STATE ==========
let dailyEntries = [];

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
    document.getElementById('generateDateRangeBtn')?.addEventListener('click', generateDateRange);
    document.getElementById('addDailyEntryBtn')?.addEventListener('click', addDailyEntry);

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

    // Live totals for all fields (including dynamically rendered rows)
    document.addEventListener('change', (e) => {
        if (e.target.matches('input, textarea, select')) {
            updateLiveTotals();
        }
    });
    document.addEventListener('input', (e) => {
        if (e.target.matches('input, textarea, select')) {
            debouncedLiveTotals();
        }
    });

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

// ========== PAY TYPE & RATES ==========
function getPayType() {
    return document.getElementById('payType')?.value || 'daily';
}

function getRates() {
    const payType = getPayType();
    let dayRate = 0, hourlyRate = 0, fixedAmount = 0, fixedDescription = '', perDiemRate = 0;

    if (payType === 'daily') {
        dayRate = parseFloat(document.getElementById('dayRate')?.value) || 300;
        perDiemRate = parseFloat(document.getElementById('perDiemRate')?.value) || 75;
    } else if (payType === 'hourly') {
        hourlyRate = parseFloat(document.getElementById('hourlyRate')?.value) || 50;
        perDiemRate = parseFloat(document.getElementById('perDiemRateHourly')?.value) || 75;
    } else if (payType === 'fixed') {
        fixedAmount = parseFloat(document.getElementById('fixedAmount')?.value) || 0;
        fixedDescription = document.getElementById('fixedDescription')?.value || 'Project Fee';
        perDiemRate = parseFloat(document.getElementById('perDiemRateFixed')?.value) || 75;
    }

    return { payType, dayRate, hourlyRate, fixedAmount, fixedDescription, perDiemRate };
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
    const id = Date.now();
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
            id: Date.now() + idx,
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
    saveDailyEntriesFromDOM();
    dailyEntries = dailyEntries.filter(e => e.id !== id);
    renderDailyEntries();
    updateLiveTotals();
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

// ========== CALCULATIONS ==========
function calculateTotals() {
    const rates = getRates();
    const dailyRows = document.querySelectorAll('#dailyEntries .entry-card');
    let workDays = 0;
    let perDiemDays = 0;
    let totalHours = 0;
    let totalMiles = 0;
    let hotelTotal = 0;

    dailyRows.forEach(row => {
        const type = row.querySelector('.daily-type')?.value;
        const perDiem = row.querySelector('.daily-perdiem')?.value;
        const clockIn = row.querySelector('.daily-clockin')?.value || '';
        const clockOut = row.querySelector('.daily-clockout')?.value || '';
        const hours = calculateHoursFromClock(clockIn, clockOut);
        const miles = parseFloat(row.querySelector('.daily-miles')?.value) || 0;
        const hotel = parseFloat(row.querySelector('.daily-hotel')?.value) || 0;

        if (type === 'Work') {
            workDays++;
            totalHours += hours;
        }
        if (perDiem === 'Y') perDiemDays++;
        totalMiles += miles;
        hotelTotal += hotel;
    });

    const mileageRate = parseFloat(document.getElementById('mileageRate').value) || 0;

    // Calculate labor total based on pay type
    let laborTotal = 0;
    if (rates.payType === 'daily') {
        laborTotal = workDays * rates.dayRate;
    } else if (rates.payType === 'hourly') {
        laborTotal = totalHours * rates.hourlyRate;
    } else if (rates.payType === 'fixed') {
        laborTotal = rates.fixedAmount;
    }

    const perDiemTotal = perDiemDays * rates.perDiemRate;
    const mileageTotal = totalMiles * mileageRate;
    const grandTotal = laborTotal + perDiemTotal + mileageTotal + hotelTotal;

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
        perDiemTotal,
        mileageTotal,
        hotelTotal,
        grandTotal
    };
}

function updateLiveTotals() {
    const totals = calculateTotals();

    // Update labor label based on pay type
    let laborLabel = 'Labor';
    if (totals.payType === 'daily') {
        laborLabel = `Labor (${totals.workDays} days x $${formatCurrency(totals.dayRate)})`;
    } else if (totals.payType === 'hourly') {
        laborLabel = `Labor (${totals.totalHours.toFixed(1)} hrs x $${formatCurrency(totals.hourlyRate)})`;
    } else if (totals.payType === 'fixed') {
        laborLabel = `Fixed Fee`;
    }
    document.getElementById('liveLaborLabel').textContent = laborLabel;
    document.getElementById('liveLaborTotal').textContent = formatCurrency(totals.laborTotal);

    // Update per diem label with dynamic rate
    document.getElementById('livePerDiemLabel').textContent =
        `Per Diem (${totals.perDiemDays} days x $${formatCurrency(totals.perDiemRate)})`;
    document.getElementById('livePerDiemTotal').textContent = formatCurrency(totals.perDiemTotal);

    document.getElementById('liveMiles').textContent = totals.totalMiles.toFixed(1);
    document.getElementById('liveMileageTotal').textContent = formatCurrency(totals.mileageTotal);
    document.getElementById('liveHotelTotal').textContent = formatCurrency(totals.hotelTotal);
    document.getElementById('liveGrandTotal').textContent = formatCurrency(totals.grandTotal);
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
        const dueDate = new Date(invoiceDate);
        const days = paymentTerms === 'Net 30' ? 30 : paymentTerms === 'Net 15' ? 15 : 0;
        dueDate.setDate(dueDate.getDate() + days);
        document.getElementById('prevDueDate').textContent = formatDate(dueDate.toISOString().split('T')[0]);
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
        lineItemRows.push(`
            <tr class="category-row"><td colspan="4">Labor</td></tr>
            <tr class="item-row">
                <td>Professional Services - Day Rate</td>
                <td>${totals.workDays} days</td>
                <td class="font-mono">${formatCurrency(totals.dayRate)}</td>
                <td class="font-mono">${formatCurrency(totals.laborTotal)}</td>
            </tr>
        `);
    } else if (totals.payType === 'hourly' && totals.totalHours > 0) {
        lineItemRows.push(`
            <tr class="category-row"><td colspan="4">Labor</td></tr>
            <tr class="item-row">
                <td>Professional Services - Hourly Rate</td>
                <td>${totals.totalHours.toFixed(1)} hours</td>
                <td class="font-mono">${formatCurrency(totals.hourlyRate)}/hr</td>
                <td class="font-mono">${formatCurrency(totals.laborTotal)}</td>
            </tr>
        `);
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
    lineItemsBody.innerHTML = lineItemRows.join('');

    const mileageForTotal = showMileage ? totals.mileageTotal : 0;
    const hotelForTotal = showHotel ? totals.hotelTotal : 0;
    const reimbursements = totals.perDiemTotal + mileageForTotal + hotelForTotal;
    const displayGrandTotal = totals.laborTotal + reimbursements;
    document.getElementById('prevLaborSubtotal').textContent = formatCurrency(totals.laborTotal);
    document.getElementById('prevReimbursements').textContent = formatCurrency(reimbursements);
    document.getElementById('prevGrandTotal').textContent = formatCurrency(displayGrandTotal);

    updateDetailSheet(totals);
    updateAttachments();
    updateLiveTotals();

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

    // Update table header - show Hours column if any entry has hours
    if (hasHours) {
        detailHead.innerHTML = `
            <tr>
                <th>Date</th>
                <th>Type</th>
                <th class="center">Hours</th>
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

        if (hasHours) {
            return `
                <tr>
                    <td>${entry.date ? formatDate(entry.date) : '-'}</td>
                    <td>${escapeHtml(entry.type)}</td>
                    <td class="center">${escapeHtml(hoursDisplay)}</td>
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
        document.getElementById('sumLaborLabel').textContent = 'Total Work Days';
        document.getElementById('sumLaborValue').textContent =
            `${totals.workDays} x $${formatCurrency(totals.dayRate)} = $${formatCurrency(totals.laborTotal)}`;
    } else if (totals.payType === 'hourly') {
        document.getElementById('sumLaborLabel').textContent = 'Total Hours';
        document.getElementById('sumLaborValue').textContent =
            `${totals.totalHours.toFixed(1)} x $${formatCurrency(totals.hourlyRate)}/hr = $${formatCurrency(totals.laborTotal)}`;
    } else if (totals.payType === 'fixed') {
        document.getElementById('sumLaborLabel').textContent = totals.fixedDescription || 'Fixed Fee';
        document.getElementById('sumLaborValue').textContent = `$${formatCurrency(totals.laborTotal)}`;
    }

    document.getElementById('sumPerDiemValue').textContent =
        `${totals.perDiemDays} x $${formatCurrency(totals.perDiemRate)} = $${formatCurrency(totals.perDiemTotal)}`;

    document.getElementById('sumMiles').textContent = totals.totalMiles.toFixed(1);
    document.getElementById('sumMileageRate').textContent = totals.mileageRate.toFixed(2);
    document.getElementById('sumMileageTotal').textContent = formatCurrency(totals.mileageTotal);
    document.getElementById('sumHotelTotal').textContent = formatCurrency(totals.hotelTotal);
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
        version: '3.1',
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
            dayRate: document.getElementById('dayRate').value,
            perDiemRate: document.getElementById('perDiemRate').value,
            hourlyRate: document.getElementById('hourlyRate').value,
            perDiemRateHourly: document.getElementById('perDiemRateHourly').value,
            fixedAmount: document.getElementById('fixedAmount').value,
            fixedDescription: document.getElementById('fixedDescription').value,
            perDiemRateFixed: document.getElementById('perDiemRateFixed').value,
            mileage: document.getElementById('mileageRate').value
        },
        hotelEntries: [], // Kept for backward compatibility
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
        mileageEntries: [], // Kept for backward compatibility
        attachments: document.getElementById('attachments').value
    };
}

function saveToFile() {
    saveDailyEntriesFromDOM();

    const data = collectFormData();

    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${document.getElementById('invoiceNumber').value || 'draft'}.json`;
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 0);
    showToast('Invoice saved successfully');
}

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
        // Load toggle states
        const showMileageEl = document.getElementById('showMileage');
        const showHotelEl = document.getElementById('showHotel');
        if (showMileageEl) showMileageEl.checked = data.project.showMileage !== false;
        if (showHotelEl) showHotelEl.checked = data.project.showHotel !== false;
    }

    if (data.rates) {
        document.getElementById('payType').value = data.rates.payType || 'daily';
        document.getElementById('dayRate').value = data.rates.dayRate || '300';
        document.getElementById('perDiemRate').value = data.rates.perDiemRate || '75';
        document.getElementById('hourlyRate').value = data.rates.hourlyRate || '50';
        document.getElementById('perDiemRateHourly').value = data.rates.perDiemRateHourly || '75';
        document.getElementById('fixedAmount').value = data.rates.fixedAmount || '0';
        document.getElementById('fixedDescription').value = data.rates.fixedDescription || '';
        document.getElementById('perDiemRateFixed').value = data.rates.perDiemRateFixed || '75';
        document.getElementById('mileageRate').value = data.rates.mileage || '0.67';
        togglePayTypeFields();
    }

    // Build hotel by date map for backward compatibility with old hotelEntries format
    const hotelByDate = {};
    if (data.hotelEntries && data.hotelEntries.length > 0) {
        // Old format: hotelEntries with checkIn date - assign hotel cost to that date
        data.hotelEntries.forEach(entry => {
            const price = parseFloat(entry.price) || 0;
            if (entry.checkIn && price > 0) {
                hotelByDate[entry.checkIn] = (hotelByDate[entry.checkIn] || 0) + price;
            }
        });
    }

    if (data.dailyEntries && data.dailyEntries.length > 0) {
        dailyEntries = data.dailyEntries.map((entry, idx) => {
            // Backward compatibility: merge route into notes if route exists
            let notes = entry.notes || '';
            if (entry.route) {
                notes = entry.route + (notes ? ' - ' + notes : '');
            }
            return {
                id: Date.now() + idx,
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

        // Backward compatibility: merge old mileageEntries into dailyEntries by date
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

            // Merge into daily entries that match by date
            dailyEntries.forEach(entry => {
                const mileage = mileageByDate[entry.date];
                if (mileage && !entry.miles) {
                    entry.miles = String(mileage.miles);
                    // Prepend route to notes
                    const routeText = mileage.routes.join('; ');
                    if (routeText) {
                        entry.notes = routeText + (entry.notes ? ' - ' + entry.notes : '');
                    }
                }
            });
        }

        // Backward compatibility: merge old hotelEntries into dailyEntries by date
        if (Object.keys(hotelByDate).length > 0) {
            dailyEntries.forEach(entry => {
                const hotelCost = hotelByDate[entry.date];
                if (hotelCost && !entry.hotel) {
                    entry.hotel = String(hotelCost);
                }
            });
        }

        renderDailyEntries();
    }

    if (data.attachments) {
        document.getElementById('attachments').value = data.attachments;
    }
}

function clearForm() {
    if (!confirm('Clear all invoice data? This cannot be undone.')) return;

    document.querySelectorAll('input, textarea').forEach(el => {
        if (el.type === 'date') {
            el.valueAsDate = new Date();
        } else if (el.type === 'number' && el.id === 'mileageRate') {
            el.value = '0.67';
        } else if (el.type === 'number' && el.id === 'dayRate') {
            el.value = '300';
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

    dailyEntries = [];
    addDailyEntry();
    // Reset toggles
    const showMileageEl = document.getElementById('showMileage');
    const showHotelEl = document.getElementById('showHotel');
    if (showMileageEl) showMileageEl.checked = true;
    if (showHotelEl) showHotelEl.checked = true;

    updatePreview();
    showToast('Form cleared');
}

function printInvoice() {
    updatePreview();
    setTimeout(() => window.print(), 100);
}

// ========== AUTO-SAVE ==========
function autoSave() {
    saveDailyEntriesFromDOM();
    localStorage.setItem('invoice-autosave', JSON.stringify(collectFormData()));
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
    // Ctrl/Cmd + S = Save
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveToFile();
    }
    // Ctrl/Cmd + P = Print
    if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        e.preventDefault();
        printInvoice();
    }
    // Ctrl/Cmd + O = Open/Load
    if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
        e.preventDefault();
        loadFromFile();
    }
});

// ========== EXPORT CSV ==========
function exportCSV() {
    saveDailyEntriesFromDOM();

    // Sort by date
    const sortedDaily = [...dailyEntries].sort((a, b) => {
        if (!a.date) return 1;
        if (!b.date) return -1;
        return new Date(a.date) - new Date(b.date);
    });

    // Check if any entry has clock times (and thus hours)
    const hasHours = sortedDaily.some(entry => entry.clockIn && entry.clockOut);

    // Include miles, hotel, and notes in daily entries
    let csv = hasHours
        ? 'Date,Type,Clock In,Clock Out,Hours,Per Diem,Miles,Hotel,Notes\n'
        : 'Date,Type,Per Diem,Miles,Hotel,Notes\n';
    sortedDaily.forEach(entry => {
        const hours = calculateHoursFromClock(entry.clockIn, entry.clockOut);
        if (hasHours) {
            csv += `${entry.date || ''},${entry.type || ''},${entry.clockIn || ''},${entry.clockOut || ''},${hours > 0 ? hours.toFixed(1) : ''},${entry.perDiem || ''},${entry.miles || 0},${entry.hotel || 0},"${(entry.notes || '').replace(/"/g, '""')}"\n`;
        } else {
            csv += `${entry.date || ''},${entry.type || ''},${entry.perDiem || ''},${entry.miles || 0},${entry.hotel || 0},"${(entry.notes || '').replace(/"/g, '""')}"\n`;
        }
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${document.getElementById('invoiceNumber').value || 'detail'}-sheet.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    showToast('CSV exported');
}


