// ========================================
// JINVANI EBOOK READER - SIMPLE LIBRARY UI
// ========================================
// Large, single-column book/folder list.
// Minimal reader controls: Home and Close in the top corners.
// Swipe or tap the page sides to turn pages.

const STATE = {
    libraryData: null,
    currentNode: null,
    stack: [],
    query: '',
    allPdfs: [],
    totalFolders: 0
};

// Media files are hosted on Hugging Face dataset; local paths are prefixed.
const MEDIA_BASE_URL = 'https://huggingface.co/datasets/dhanyakumarjain/ebook-jinwani/resolve/main/';
function resolveMediaUrl(path) {
    const raw = String(path || '');
    if (/^https?:\/\//i.test(raw)) return raw;
    return MEDIA_BASE_URL + raw.split('/').map((s) => encodeURIComponent(s)).join('/');
}

let DOM = {};

// ========================================
// INITIALIZATION
// ========================================

document.addEventListener('DOMContentLoaded', () => {
    initializeDOM();
    initializeTheme();
    initializeEventListeners();
    loadLibraryData();
});

function initializeDOM() {
    DOM = {
        searchBar: document.getElementById('searchBar'),
        searchToggle: document.getElementById('searchToggle'),
        searchInput: document.getElementById('searchInput'),
        searchClear: document.getElementById('searchClear'),
        bookList: document.getElementById('bookList'),
        breadcrumb: document.getElementById('breadcrumb'),
        emptyState: document.getElementById('emptyState'),
        errorState: document.getElementById('errorState'),
        errorMessage: document.getElementById('errorMessage'),
        homeBtn: document.getElementById('homeBtn'),
        closeAppBtn: document.getElementById('closeAppBtn'),
        retryBtn: document.getElementById('retryBtn'),
        pdfModal: document.getElementById('pdfModal')
    };
}

function initializeTheme() {
    // Keep the library calm and high-contrast for easy reading.
    document.documentElement.setAttribute('data-theme', 'light');
}

function initializeEventListeners() {
    if (DOM.searchInput) {
        DOM.searchInput.addEventListener('input', handleSearch);
    }

    if (DOM.searchToggle) {
        DOM.searchToggle.addEventListener('click', toggleSearchPanel);
    }

    if (DOM.searchClear) {
        DOM.searchClear.addEventListener('click', clearSearch);
    }

    if (DOM.homeBtn) {
        DOM.homeBtn.addEventListener('click', returnToHome);
    }

    if (DOM.closeAppBtn) {
        DOM.closeAppBtn.addEventListener('click', closeApp);
    }

    if (DOM.retryBtn) {
        DOM.retryBtn.addEventListener('click', loadLibraryData);
    }

    // Escape closes the reader first, then the search panel.
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;

        if (DOM.pdfModal && DOM.pdfModal.classList.contains('active')) {
            closeReader();
            return;
        }

        if (DOM.searchBar && DOM.searchBar.classList.contains('open')) {
            closeSearchPanel();
        }
    });
}

// ========================================
// DATA LOADING
// ========================================

async function loadLibraryData() {
    showLoadingState();

    try {
        const response = await fetch('data.json', { cache: 'no-store' });

        if (!response.ok) {
            throw new Error('data.json नहीं मिला। / data.json not found.');
        }

        const data = await response.json();

        STATE.libraryData = data;
        STATE.currentNode = data;
        STATE.stack = [data];
        STATE.query = '';
        STATE.allPdfs = [];
        STATE.totalFolders = 0;

        extractAllPdfs(data);

        if (DOM.searchInput) DOM.searchInput.value = '';
        if (DOM.searchClear) DOM.searchClear.classList.remove('visible');

        renderCurrentView();
    } catch (error) {
        console.error('Error loading library:', error);
        showErrorState(error.message);
    }
}

function extractAllPdfs(node) {
    if (!node) return;

    if (node.type === 'file') {
        STATE.allPdfs.push({
            name: node.name,
            path: node.path,
            type: 'file'
        });
        return;
    }

    if (node.type === 'folder') {
        STATE.totalFolders++;
        toArray(node.children).forEach(child => extractAllPdfs(child));
    }
}

function toArray(value) {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
}

// ========================================
// LIBRARY LIST
// ========================================

function renderCurrentView() {
    if (!DOM.bookList) return;

    hideEmptyAndError();

    if (STATE.query) {
        renderSearchResults();
        return;
    }

    renderBreadcrumb();
    DOM.bookList.innerHTML = '';

    const children = toArray(STATE.currentNode && STATE.currentNode.children);
    const folders = children.filter(child => child.type === 'folder');
    const books = children.filter(child => child.type === 'file');

    if (folders.length === 0 && books.length === 0) {
        showEmptyState();
        return;
    }

    folders.forEach(folder => {
        DOM.bookList.appendChild(createFolderRow(folder));
    });

    books.forEach(book => {
        DOM.bookList.appendChild(createBookRow(book));
    });
}

function renderSearchResults() {
    const query = STATE.query.toLocaleLowerCase();
    const results = STATE.allPdfs.filter(pdf => {
        return pdf.name.toLocaleLowerCase().includes(query) ||
               pdf.path.toLocaleLowerCase().includes(query);
    });

    DOM.breadcrumb.innerHTML = '';

    if (results.length === 0) {
        DOM.bookList.innerHTML = '';
        showEmptyState();
        return;
    }

    const heading = document.createElement('div');
    heading.className = 'search-heading';
    heading.textContent = `खोज / Search: “${STATE.query}” — ${results.length}`;
    DOM.breadcrumb.appendChild(heading);

    DOM.bookList.innerHTML = '';
    results.forEach(book => {
        DOM.bookList.appendChild(createBookRow(book));
    });
}

function renderBreadcrumb() {
    DOM.breadcrumb.innerHTML = '';

    // Root view: the top bar already identifies the app.
    if (STATE.stack.length <= 1) {
        return;
    }

    const backButton = document.createElement('button');
    backButton.type = 'button';
    backButton.className = 'back-btn';
    backButton.innerHTML = '<i class="fas fa-arrow-left"></i><span>वापस / Back</span>';
    backButton.addEventListener('click', goBack);
    DOM.breadcrumb.appendChild(backButton);

    const current = document.createElement('div');
    current.className = 'current-folder';
    current.textContent = STATE.currentNode ? STATE.currentNode.name : '';
    DOM.breadcrumb.appendChild(current);
}

function createFolderRow(folder) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'list-row folder-row';

    const count = countPdfsInFolder(folder);
    const countLabel = count === 1
        ? '1 फ़ाइल / 1 file'
        : `${count} फ़ाइलें / ${count} files`;

    button.innerHTML = `
        <span class="row-icon folder-icon" aria-hidden="true">
            <i class="fas fa-folder"></i>
        </span>
        <span class="row-content">
            <span class="row-title">${escapeHtml(folder.name)}</span>
            <span class="row-subtitle">${countLabel}</span>
        </span>
        <span class="row-chevron" aria-hidden="true">
            <i class="fas fa-chevron-right"></i>
        </span>
    `;

    button.addEventListener('click', () => openFolder(folder));
    return button;
}

function createBookRow(book) {
    const row = document.createElement('div');
    row.className = 'list-row book-row';

    const displayName = book.name.replace(/\.pdf$/i, '');
    const folderLabel = getFolderLabel(book.path);
    const subtitle = folderLabel
        ? `<span class="row-subtitle">${escapeHtml(folderLabel)}</span>`
        : '';

    row.innerHTML = `
        <button type="button" class="book-open-btn">
            <span class="row-icon pdf-icon" aria-hidden="true">
                <i class="fas fa-file-pdf"></i>
            </span>
            <span class="row-content">
                <span class="row-title">${escapeHtml(displayName)}</span>
                ${subtitle}
            </span>
        </button>
        <button type="button" class="download-btn" aria-label="डाउनलोड / Download ${escapeHtml(displayName)}">
            <i class="fas fa-download" aria-hidden="true"></i>
            <span>
                <strong>डाउनलोड</strong>
                <small>Download</small>
            </span>
        </button>
    `;

    const openButton = row.querySelector('.book-open-btn');
    const downloadButton = row.querySelector('.download-btn');

    openButton.addEventListener('click', () => openBook(book));

    downloadButton.addEventListener('click', (event) => {
        event.stopPropagation();
        downloadBook(book);
    });

    return row;
}

function getFolderLabel(path) {
    const parts = String(path || '').split('/');
    if (parts.length <= 2) {
        return '';
    }
    return parts.slice(1, -1).join(' / ');
}

function countPdfsInFolder(folder) {
    let count = 0;

    toArray(folder && folder.children).forEach(child => {
        if (child.type === 'file') {
            count++;
        } else if (child.type === 'folder') {
            count += countPdfsInFolder(child);
        }
    });

    return count;
}

// ========================================
// NAVIGATION
// ========================================

function openFolder(folder) {
    STATE.currentNode = folder;
    STATE.stack.push(folder);

    if (STATE.query) {
        STATE.query = '';
        if (DOM.searchInput) DOM.searchInput.value = '';
        if (DOM.searchClear) DOM.searchClear.classList.remove('visible');
    }

    closeSearchPanel(false);
    renderCurrentView();
    scrollToTop();
}

function goBack() {
    if (STATE.stack.length <= 1) {
        returnToHome();
        return;
    }

    STATE.stack.pop();
    STATE.currentNode = STATE.stack[STATE.stack.length - 1];
    closeSearchPanel(false);
    renderCurrentView();
    scrollToTop();
}

function returnToHome() {
    if (!STATE.libraryData) {
        return;
    }

    STATE.currentNode = STATE.libraryData;
    STATE.stack = [STATE.libraryData];
    STATE.query = '';

    if (DOM.searchInput) DOM.searchInput.value = '';
    if (DOM.searchClear) DOM.searchClear.classList.remove('visible');

    closeSearchPanel(false);
    renderCurrentView();
    scrollToTop();
}

function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ========================================
// SEARCH
// ========================================

function toggleSearchPanel() {
    if (!DOM.searchBar) return;

    if (DOM.searchBar.classList.contains('open')) {
        closeSearchPanel();
    } else {
        openSearchPanel();
    }
}

function syncSearchControls() {
    const isOpen = Boolean(DOM.searchBar && DOM.searchBar.classList.contains('open'));

    if (DOM.searchToggle) {
        DOM.searchToggle.setAttribute('aria-expanded', String(isOpen));
    }
}

function openSearchPanel() {
    if (!DOM.searchBar) return;

    DOM.searchBar.classList.add('open');
    syncSearchControls();

    if (DOM.searchInput) {
        window.setTimeout(() => DOM.searchInput.focus(), 0);
    }
}

function closeSearchPanel(clearQuery = true) {
    if (!DOM.searchBar) return;

    const wasOpen = DOM.searchBar.classList.contains('open');
    DOM.searchBar.classList.remove('open');
    syncSearchControls();

    if (!wasOpen) return;

    if (clearQuery) {
        STATE.query = '';
        if (DOM.searchInput) DOM.searchInput.value = '';
        if (DOM.searchClear) DOM.searchClear.classList.remove('visible');
        renderCurrentView();
    }
}

function handleSearch(event) {
    STATE.query = event.target.value.trim();

    if (DOM.searchClear) {
        DOM.searchClear.classList.toggle('visible', Boolean(STATE.query));
    }

    renderCurrentView();
}

function clearSearch() {
    STATE.query = '';

    if (DOM.searchInput) {
        DOM.searchInput.value = '';
        DOM.searchInput.focus();
    }
    if (DOM.searchClear) DOM.searchClear.classList.remove('visible');

    renderCurrentView();
}

// ========================================
// BOOK ACTIONS
// ========================================

function openBook(book) {
    if (typeof pdfViewer === 'undefined' || !pdfViewer) {
        alert('रीडर तैयार नहीं है। कृपया पृष्ठ रीफ़्रेश करें। / Reader is not ready. Please refresh the page.');
        return;
    }

    // Always start a newly selected book from page 1.
    pdfViewer.openPdf(book.path, book.name);
}

function downloadBook(book) {
    const link = document.createElement('a');
    link.href = resolveMediaUrl(book.path);
    link.download = book.name;
    link.target = '_blank';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => link.remove(), 2000);
}

function closeReader() {
    if (typeof pdfViewer !== 'undefined' && pdfViewer) {
        pdfViewer.closePdf();
    }
}

function closeApp() {
    // Try the native window close first (works in installed/standalone apps).
    try {
        window.close();
    } catch (error) {
        console.log('Window close was blocked:', error);
    }

    // Browsers often block window.close() for tabs they did not open.
    // Fall back to the previous page, or a blank page if there is no history.
    setTimeout(() => {
        if (window.closed) return;

        if (window.history.length > 1) {
            window.history.back();
        } else {
            window.location.replace('about:blank');
        }
    }, 250);
}

// ========================================
// LOADING / EMPTY / ERROR STATES
// ========================================

function showLoadingState() {
    hideEmptyAndError();

    if (DOM.bookList) {
        DOM.bookList.innerHTML = `
            <div class="loading">
                <i class="fas fa-spinner fa-spin"></i>
                <p>सूची लोड हो रही है… / Loading…</p>
            </div>
        `;
    }

    if (DOM.breadcrumb) DOM.breadcrumb.innerHTML = '';
}

function showEmptyState() {
    if (DOM.emptyState) DOM.emptyState.style.display = 'flex';
    if (DOM.errorState) DOM.errorState.style.display = 'none';
}

function showErrorState(message) {
    if (DOM.errorState) DOM.errorState.style.display = 'flex';
    if (DOM.emptyState) DOM.emptyState.style.display = 'none';
    if (DOM.bookList) DOM.bookList.innerHTML = '';
    if (DOM.breadcrumb) DOM.breadcrumb.innerHTML = '';
    if (DOM.errorMessage) DOM.errorMessage.textContent = message;
}

function hideEmptyAndError() {
    if (DOM.emptyState) DOM.emptyState.style.display = 'none';
    if (DOM.errorState) DOM.errorState.style.display = 'none';
}

// ========================================
// UTILITIES
// ========================================

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
}

// Called by the PDF viewer after the Close or Home button is pressed.
window.returnToHome = returnToHome;
window.showHomeScreen = returnToHome;
window.closeApp = closeApp;
