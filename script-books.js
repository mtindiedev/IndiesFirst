const SUPABASE_URL = 'https://lytdiftjumipdqoolyen.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7MiQ2ZRsAbPLQjKtvWafiw_aKO1RKe9';


let pendingCoverImage = null;
let coverFile = null;
let coverDropzone = null;
let coverPreview = null;
let editingBookCover = null;


const BOOKS_PER_PAGE = 10;
let allSavedBooks = [];
let currentPage = 1;

async function loadInitialBooks() {
  if (!requireSupabase()) return;

  const resultsEl = document.getElementById('results');
  if (resultsEl) resultsEl.innerHTML = '<p>Loading books...</p>';

  try {
    const [booksResponse, authorLinksResponse] = await Promise.all([
      window.sbClient
        .from('my_books')
        .select('*'),

      window.sbClient
        .from('author_books')
        .select(`
          book_id,
          authors:author_id (
            id,
            display_name
          )
        `)
    ]);

    if (booksResponse.error) throw booksResponse.error;
    if (authorLinksResponse.error) throw authorLinksResponse.error;

    const authorLinksByBookId = new Map();

    (authorLinksResponse.data || []).forEach(link => {
      if (link.book_id && link.authors) {
        authorLinksByBookId.set(link.book_id, link.authors);
      }
    });

    window.authorLinksByBookId = authorLinksByBookId;

  allSavedBooks = sortBooksByTitle(
  dedupeBooks(booksResponse.data || [])
);
    currentPage = 1;

    if (allSavedBooks.length === 0) {
      if (resultsEl) {
        resultsEl.innerHTML = '<p>No books have been added yet.</p>';
      }
      return;
    }

    renderSavedBooksPage();

    const backButton = document.getElementById('back-to-books-button');
    if (backButton) backButton.classList.add('hidden');
  } catch (err) {
    console.error('loadInitialBooks failed', err);

    if (resultsEl) {
      resultsEl.innerHTML = '<p>Unable to load books.</p>';
    }
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  console.log('SCRIPT LOADED');

window.sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  document.getElementById('results')?.addEventListener('click', event => {
  const button = event.target.closest('.view-author-from-book-btn');

  if (!button) return;

  const authorId = button.dataset.authorId;

  if (authorId) {
    window.location.href = `authors.html?author=${encodeURIComponent(authorId)}`;
  }
});

  const searchButton = document.getElementById('search-button');
  const authorsButton = document.getElementById('authors-button');
  const findButton = document.getElementById('find-button');
  const bookClubButton = document.getElementById('book-club-button');
  coverFile = document.getElementById('cover-file');
  coverDropzone = document.getElementById('cover-dropzone');
  coverPreview = document.getElementById('cover-preview');
  
  const backButton = document.getElementById('back-to-books-button');

if (backButton) {
  backButton.addEventListener('click', () => {
    backButton.classList.add('hidden');
    loadInitialBooks();
  });
}

  if (searchButton) {
    searchButton.addEventListener('click', () => {
      const resultsEl = document.getElementById('results');
      if (resultsEl) resultsEl.innerHTML = 'Searching...';
      searchBooks();
    });
  }

  if (authorsButton) {
  authorsButton.addEventListener('click', () => {
    window.location.href = 'authors.html';
  });
}

  if (findButton) {
    findButton.addEventListener('click', () => {
      const authorsResults = document.getElementById('authors-results');
      if (authorsResults) authorsResults.innerHTML = 'Searching...';
      findAuthorTools();
    });
  }

  if (bookClubButton) {
    bookClubButton.addEventListener('click', () => {
      window.location.href = 'book-club.html';
    });
  }

  if (coverFile) {
    coverFile.addEventListener('change', () => {
      if (coverFile.files?.[0]) handleCoverFile(coverFile.files[0]);
    });
  }

  if (coverDropzone) {
    coverDropzone.addEventListener('paste', e => {
      const items = e.clipboardData?.items;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) handleCoverFile(file);
          break;
        }
      }
    });

    coverDropzone.addEventListener('dragover', e => e.preventDefault());
    coverDropzone.addEventListener('drop', e => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file) handleCoverFile(file);
    });
  }

  await loadInitialBooks();
});

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showMainPage() {
  const authBox = document.getElementById('auth-box');
  const discussionPanel = document.querySelector('.discussion-panel');
  const mainPage = document.getElementById('main-page');

  if (authBox) authBox.classList.add('hidden');
  if (discussionPanel) discussionPanel.classList.add('hidden');
  if (mainPage) mainPage.classList.remove('hidden');
}

function handleCoverFile(file) {
  if (!file || !file.type.startsWith('image/')) return;

  const reader = new FileReader();
  reader.onload = () => {
    pendingCoverImage = reader.result;
    if (coverPreview) {
      coverPreview.src = reader.result;
      coverPreview.style.display = 'block';
    }
  };
  reader.readAsDataURL(file);
}

function requireSupabase() {
  if (!window.sbClient) {
    alert('Supabase is not initialized yet.');
    return false;
  }
  return true;
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeIsbn(value) {
  return String(value || '')
    .replace(/[^0-9Xx]/g, '')
    .toUpperCase();
}

function getTier(reviews) {
  if (reviews >= 1000) return 'tier-1000';
  if (reviews >= 100) return 'tier-100';
  return 'tier-0';
}

function dedupeBooks(rows) {
  const seen = new Set();

  return (rows || []).filter(book => {
    const key = [
      normalizeIsbn(book.isbn),
      normalizeText(book.title),
      normalizeText(book.author)
    ].join('|');

    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getSortableTitle(title) {
  return String(title || '')
    .trim()
    .replace(/^(the|a|an)\s+/i, '')
    .toLowerCase();
}

function sortBooksByTitle(books) {
  return (books || []).slice().sort((a, b) => {
    const aTitle = getSortableTitle(a.title);
    const bTitle = getSortableTitle(b.title);

    return aTitle.localeCompare(bTitle, undefined, {
      sensitivity: 'base',
      numeric: true
    });
  });
}

function mergeSearchResults(dbRows = [], externalRows = []) {
  const merged = [...(dbRows || [])];
  const dbByKey = new Map();

  for (const book of dbRows || []) {
    const key = [
      normalizeIsbn(book.isbn),
      normalizeText(book.title),
      normalizeText(book.author)
    ].join('|');

    dbByKey.set(key, book);
  }

  for (const externalBook of externalRows || []) {
    const key = [
      normalizeIsbn(externalBook.isbn),
      normalizeText(externalBook.title),
      normalizeText(externalBook.author)
    ].join('|');

    const savedBook = dbByKey.get(key);

    if (savedBook) {
      // Keep the user's saved cover and description.
      savedBook.cover = savedBook.cover
        || savedBook.cover_url
        || savedBook.image
        || savedBook.front_cover
        || savedBook.thumbnail
        || externalBook.cover
        || externalBook.cover_url
        || externalBook.image
        || externalBook.front_cover
        || externalBook.thumbnail;

      savedBook.description = savedBook.description || savedBook.blurb || externalBook.description || externalBook.blurb;
      continue;
    }

    merged.push(externalBook);
  }

  return merged;
}

function shuffleArray(array) {
  const arr = (array || []).slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getAuthorLinkButton(book) {
  const author = window.authorLinksByBookId?.get(book.id);

  if (!author) return '';

  return `
    <p>
      <button
        type="button"
        class="view-author-from-book-btn"
        data-author-id="${escapeHtml(author.id)}"
      >
        View Author
      </button>
    </p>
  `;
}

function renderResults(rows, returnHtmlOnly = false) {
  if (!rows || rows.length === 0) {
    const emptyMessage = '<p>No books found.</p>';

    if (returnHtmlOnly) {
      return emptyMessage;
    }

    const resultsEl = document.getElementById('results');
    if (resultsEl) resultsEl.innerHTML = emptyMessage;
    return;
  }

  const html = rows.map(book => {
    const cover = book.cover || book.cover_url || book.image || book.front_cover || book.thumbnail;
    const blurb = book.description || book.blurb;
    const reviews = book.reviews_count ?? 0;
    const tier = getTier(reviews);
    const sourceUrl = book.source_url || book.url;

    return `
  <article class="book-card ${tier}">
    <div class="book-cover-wrap">
      ${cover
        ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(book.title || 'Book cover')}">`
        : `<div class="no-cover">No cover</div>`}
    </div>

    <div class="card-body">
      <h3>${escapeHtml(book.title || 'Untitled')}</h3>
      <p class="card-meta"><strong>Author:</strong> ${escapeHtml(book.author || 'Unknown')}</p>
      <p class="card-meta"><strong>ISBN:</strong> ${escapeHtml(book.isbn || 'N/A')}</p>
      <p class="card-meta"><strong>Reviews:</strong> ${escapeHtml(reviews)}</p>
      <p class="card-description">${escapeHtml(blurb || 'No summary available')}</p>

      <div class="card-actions">
        ${getAuthorLinkButton(book)}
        ${sourceUrl ? `<a class="card-link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Where to buy</a>` : ''}
      </div>
    </div>
  </article>
`;
  }).join('');

  if (returnHtmlOnly) {
    return html;
  }

  const resultsEl = document.getElementById('results');
  if (resultsEl) resultsEl.innerHTML = html;
}

async function searchBooks() {
  if (!requireSupabase()) return;

  const resultsEl = document.getElementById('results');
  const backButton = document.getElementById('back-to-books-button');
  
  if (resultsEl) resultsEl.innerHTML = 'Searching...';
  if (backButton) backButton.classList.remove('hidden');

  try {
    const input = document.getElementById('search-input')?.value.trim() || '';

    if (!input) {
      if (resultsEl) {
        resultsEl.innerHTML = '<p>Enter a title, author, ISBN, genre, or keyword.</p>';
      }
      return;
    }

    const cleaned = normalizeIsbn(input);
    const isIsbn = cleaned.length === 10 || cleaned.length === 13;

    let query = window.sbClient
      .from('my_books')
      .select('*');

    if (isIsbn) {
      query = query.eq('isbn', cleaned);
    } else {
      query = query.or(
        `title.ilike.%${input}%,author.ilike.%${input}%,genre.ilike.%${input}%,keywords.ilike.%${input}%`
      );
    }

    const { data, error } = await query;

    if (error) throw error;

    turnPage(() => {
  renderResults(
    sortBooksByTitle(
      dedupeBooks(data || [])
    )
  );
});

  } catch (err) {
    console.error('searchBooks failed', err);

    if (resultsEl) {
      resultsEl.innerHTML = '<p>No books found in the database.</p>';
    }
  }
}

function resetAuthorsMenuForm() {
  const authorSearchInput = document.getElementById('author-search-input');
  const bookUrlInput = document.getElementById('book-url');
  if (authorSearchInput) authorSearchInput.value = '';
  if (bookUrlInput) bookUrlInput.value = '';
}

function clearAuthorsMenuState() {
  const authorSearchInput = document.getElementById('author-search-input');
  const bookUrlInput = document.getElementById('book-url');
  const authorsResultsEl = document.getElementById('authors-results');

  if (authorSearchInput) authorSearchInput.value = '';
  if (bookUrlInput) bookUrlInput.value = '';
  if (authorsResultsEl) authorsResultsEl.innerHTML = '';
}

async function addBookToDatabase(book) {
  if (!requireSupabase()) return;

  try {
    const payload = {
      title: book.title || null,
      author: book.author || null,
      isbn: book.isbn || null,
      cover: pendingCoverImage || editingBookCover || book.cover || book.cover_url || book.image || null,
      description: book.description || book.blurb || null,
      reviews_count: Number(book.reviews_count || 0),
      source: book.source || 'User Edited',
      source_url: book.source_url || book.url || book.link || null,
      added_at: new Date().toISOString(),
      genre: book.genre || null,
      keywords: book.keywords || null
    };

    const { error } = await sbClient
      .from('my_books')
      .insert(payload);

    if (error) throw error;

    alert(`${payload.title || 'Book'} saved to your database!`);
    resetAuthorsMenuForm();
    clearAuthorsMenuState();
    pendingCoverImage = null;
    editingBookCover = null;
    location.reload();
  } catch (err) {
    console.error('addBookToDatabase failed', err);
    alert('Failed to save book. Check console for details.');
  }
}

async function findAuthorTools() {
  if (!requireSupabase()) return;

  const textQuery = document.getElementById('author-search-input')?.value.trim() || '';
  const urlQuery = document.getElementById('book-url')?.value.trim() || '';
  const authorsResultsEl = document.getElementById('authors-results');
  const authorsMenu = document.getElementById('authors-menu');

  if (!textQuery && !urlQuery) {
    if (authorsResultsEl) authorsResultsEl.innerHTML = '<p>Enter ISBN, title, author, or a book URL.</p>';
    return;
  }

  if (authorsMenu) authorsMenu.classList.remove('hidden');
  if (authorsResultsEl) authorsResultsEl.innerHTML = '<p>Searching...</p>';

  try {
    const cleanQuery = textQuery.trim();
    const cleanedIsbn = normalizeIsbn(cleanQuery);
    const isIsbn = cleanedIsbn.length === 10 || cleanedIsbn.length === 13;

    let dbMatches = [];

    if (cleanQuery) {
      let dbQuery = sbClient.from('my_books').select('*').limit(10);

      if (isIsbn) {
        dbQuery = dbQuery.eq('isbn', cleanedIsbn);
      } else {
        dbQuery = dbQuery.or(`title.ilike.%${cleanQuery}%,author.ilike.%${cleanQuery}%,genre.ilike.%${cleanQuery}%,keywords.ilike.%${cleanQuery}%`);
      }

      const { data, error } = await dbQuery;
      if (error) throw error;
      dbMatches = data || [];
    }

    if (dbMatches.length > 0) {
      renderAuthorsMenu(dedupeBooks(dbMatches));
      return;
    }

    const jobs = [];
    if (textQuery) {
      jobs.push(
        sbClient.functions.invoke('book-search', {
          body: isIsbn
            ? { isbn: cleanedIsbn, query: textQuery, mode: 'isbn' }
            : { title: textQuery, author: textQuery, query: textQuery, mode: 'text' }
        })
      );
    }

    if (urlQuery) {
      jobs.push(
        sbClient.functions.invoke('parse-book-url', {
          body: { url: urlQuery }
        })
      );
    }

    const responses = await Promise.all(jobs);
    const merged = [];

    for (const res of responses) {
      if (res.error) throw res.error;
      if (Array.isArray(res.data?.results)) {
        merged.push(...res.data.results);
      } else if (res.data) {
        merged.push(res.data);
      }
    }

    renderAuthorsMenu(dedupeBooks(merged));
  } catch (err) {
    console.error('findAuthorTools failed', err);
    if (authorsResultsEl) authorsResultsEl.innerHTML = '<p>No books found.</p>';
  }
}


function renderSavedBooksPage() {
  const resultsEl = document.getElementById('results');
  if (!resultsEl) return;

  const totalPages = Math.ceil(allSavedBooks.length / BOOKS_PER_PAGE);
  const startIndex = (currentPage - 1) * BOOKS_PER_PAGE;
  const pageBooks = allSavedBooks.slice(startIndex, startIndex + BOOKS_PER_PAGE);

  resultsEl.innerHTML = `
    <div class="pagination-info">
      Page ${currentPage} of ${totalPages} — ${allSavedBooks.length} saved books
    </div>
    <div class="book-page">
      ${renderResults(pageBooks, true)}
    </div>
    <div class="pagination-controls">
      <button type="button" id="prev-page-btn" ${currentPage === 1 ? 'disabled' : ''}>
        Previous
      </button>
      <span>Page ${currentPage} of ${totalPages}</span>
      <button type="button" id="next-page-btn" ${currentPage === totalPages ? 'disabled' : ''}>
        Next
      </button>
    </div>
  `;

  document.getElementById('prev-page-btn')?.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      renderSavedBooksPage();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  document.getElementById('next-page-btn')?.addEventListener('click', () => {
    if (currentPage < totalPages) {
      currentPage++;
      turnPage(() => {
  renderSavedBooksPage();
});
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
}

function renderAuthorsMenu(rows) {
  const authorsResultsEl = document.getElementById('authors-results');
  if (!authorsResultsEl) return;

  if (!rows || rows.length === 0) {
    authorsResultsEl.innerHTML = '<p>No books found.</p>';
    return;
  }

  const book = rows[0];
  const cover = book.cover || book.cover_url || book.image || book.front_cover || book.thumbnail || '';

  authorsResultsEl.innerHTML = `
    <div class="book-card">
      ${
        cover
          ? `<img id="edit-cover-preview" src="${escapeHtml(cover)}" alt="${escapeHtml(book.title || 'Cover')}" class="book-cover front-cover">`
          : ''
      }

      <div id="book-edit-area">
        <input id="edit-title" type="text" value="${escapeHtml(book.title || '')}" placeholder="Title">
        <input id="edit-author" type="text" value="${escapeHtml(book.author || '')}" placeholder="Author">
        <input id="edit-isbn" type="text" value="${escapeHtml(book.isbn || '')}" placeholder="ISBN">
        <input id="edit-cover" type="text" value="${escapeHtml(cover)}" placeholder="Cover URL">
        <textarea id="edit-description" placeholder="Description">${escapeHtml(book.description || book.blurb || '')}</textarea>
        <input id="edit-source-url" type="text" value="${escapeHtml(book.source_url || book.url || book.link || '')}" placeholder="Source URL">
        <input id="edit-genre" type="text" value="${escapeHtml(book.genre || '')}" placeholder="Genre">
        <input id="edit-keywords" type="text" value="${escapeHtml(book.keywords || '')}" placeholder="Keywords">
        <button id="add-book-btn" type="button" class="add-book-btn">Add Book</button>
      </div>
    </div>
  `;

  document.getElementById('add-book-btn')?.addEventListener('click', () => {
    addBookToDatabase({
      title: document.getElementById('edit-title')?.value.trim() || '',
      author: document.getElementById('edit-author')?.value.trim() || '',
      isbn: document.getElementById('edit-isbn')?.value.trim() || '',
      cover: document.getElementById('edit-cover')?.value.trim() || cover || '',
      description: document.getElementById('edit-description')?.value.trim() || '',
      source_url: document.getElementById('edit-source-url')?.value.trim() || '',
      genre: document.getElementById('edit-genre')?.value.trim() || '',
      keywords: document.getElementById('edit-keywords')?.value.trim() || ''
    });
  });
}

function turnPage(callback) {
  const mainArea = document.querySelector('.search-column') || document.body;

  mainArea.classList.add('page-turning');

  setTimeout(() => {
    if (typeof callback === 'function') {
      callback();
    }

    mainArea.classList.remove('page-turning');
  }, 430);
}