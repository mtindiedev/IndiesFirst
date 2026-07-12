const SUPABASE_URL = 'https://lytdiftjumipdqoolyen.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7MiQ2ZRsAbPLQjKtvWafiw_aKO1RKe9';


let pendingCoverImage = null;
let coverFile = null;
let coverDropzone = null;
let coverPreview = null;
let editingBookCover = null;

document.addEventListener('DOMContentLoaded', async () => {
  console.log('SCRIPT LOADED');

window.sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  

  const searchButton = document.getElementById('search-button');
  const authorsButton = document.getElementById('authors-button');
  const findButton = document.getElementById('find-button');
  const bookClubButton = document.getElementById('book-club-button');
  coverFile = document.getElementById('cover-file');
  coverDropzone = document.getElementById('cover-dropzone');
  coverPreview = document.getElementById('cover-preview');

  if (searchButton) {
    searchButton.addEventListener('click', () => {
      const resultsEl = document.getElementById('results');
      if (resultsEl) resultsEl.innerHTML = 'Searching...';
      searchBooks();
    });
  }

  if (authorsButton) {
    authorsButton.addEventListener('click', () => {
      const authorsMenu = document.getElementById('authors-menu');
      if (authorsMenu) authorsMenu.classList.toggle('hidden');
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
  if (!sbClient) {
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
      normalizeText(book.author),
      normalizeText(book.source)
    ].join('|');

    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function shuffleArray(array) {
  const arr = (array || []).slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function renderResults(rows) {
  const resultsEl = document.getElementById('results');
  if (!resultsEl) return;

  if (!rows || rows.length === 0) {
    resultsEl.innerHTML = '<p>No books found.</p>';
    return;
  }

  resultsEl.innerHTML = rows.map(book => {
    const cover = book.cover || book.cover_url || book.image || book.front_cover || book.thumbnail;
    const blurb = book.description || book.blurb;
    const reviews = book.reviews_count ?? 0;
    const tier = getTier(reviews);
    const sourceUrl = book.source_url || book.url;

    return `
      <article class="book-card ${tier}">
        ${cover ? `<img src="${cover}" alt="${book.title || 'Book cover'}">` : ''}
        <h3>${book.title || 'Untitled'}</h3>
        <p><strong>Author:</strong> ${book.author || 'Unknown'}</p>
        <p><strong>ISBN:</strong> ${book.isbn || 'N/A'}</p>
        <p><strong>Reviews:</strong> ${reviews}</p>
        <p>${blurb || 'No summary available'}</p>
        ${sourceUrl ? `<p><strong>Source:</strong> ${book.source || 'Verified Catalog'}</p>` : ''}
        ${sourceUrl ? `<p><a href="${sourceUrl}" target="_blank" rel="noopener noreferrer">Open source</a></p>` : ''}
      </article>
    `;
  }).join('');
}

async function searchBooks() {
  if (!requireSupabase()) return;

  const resultsEl = document.getElementById('results');
  if (resultsEl) resultsEl.innerHTML = 'Searching...';

  try {
    const input = document.getElementById('search-input')?.value.trim() || '';
    if (!input) {
      if (resultsEl) resultsEl.innerHTML = '<p>Enter a title, author, or ISBN.</p>';
      return;
    }

    const cleaned = normalizeIsbn(input);
    const isIsbn = cleaned.length === 10 || cleaned.length === 13;

    let dbResponse;
    if (isIsbn) {
      dbResponse = await sbClient
        .from('my_books')
        .select('*')
        .eq('isbn', cleaned);
    } else {
      dbResponse = await sbClient
        .from('my_books')
        .select('*')
        .or(`title.ilike.%${input}%,author.ilike.%${input}%,genre.ilike.%${input}%,keywords.ilike.%${input}%`);
    }

    const externalResponse = await sbClient.functions.invoke('book-search', {
      body: isIsbn
        ? { isbn: cleaned, query: input, mode: 'isbn' }
        : { title: input, author: input, query: input, mode: 'text' }
    });

    const results = [];
    if (!dbResponse.error) results.push(...(dbResponse.data || []));
    if (!externalResponse.error && externalResponse.data?.results) {
      results.push(...externalResponse.data.results);
    }

    const finalResults = dedupeBooks(results);
    renderResults(finalResults);
  } catch (err) {
    console.error('searchBooks failed', err);
    if (resultsEl) resultsEl.innerHTML = '<p>No books found.</p>';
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

async function loadInitialBooks() {
  if (!requireSupabase()) return;

  try {
    const { data: dbRows } = await window.sbClient
      .from('my_books')
      .select('*')
      .order('added_at', { ascending: false })
      .limit(6);

    const externalResponse = await window.sbClient.functions.invoke('book-search', {
      body: { query: 'popular books', mode: 'text' }
    });

    const apiRows = externalResponse.error ? [] : (externalResponse.data?.results || []).slice(0, 6);
    const shuffledDb = shuffleArray(dedupeBooks(dbRows || []));
    const shuffledApi = shuffleArray(dedupeBooks(apiRows));

    renderResults([...shuffledDb, ...shuffledApi].slice(0, 12));
  } catch (err) {
    console.error('loadInitialBooks failed', err);
  }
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
      ${cover ? `<img id="edit-cover-preview" src="${cover}" alt="${book.title || 'Cover'}" class="book-cover front-cover">` : ''}

      <div id="book-edit-area">
        <input id="edit-title" type="text" value="${book.title || ''}" placeholder="Title">
        <input id="edit-author" type="text" value="${book.author || ''}" placeholder="Author">
        <input id="edit-isbn" type="text" value="${book.isbn || ''}" placeholder="ISBN">
        <input id="edit-cover" type="text" value="${cover}" placeholder="Cover URL">
        <textarea id="edit-description" placeholder="Description">${book.description || book.blurb || ''}</textarea>
        <input id="edit-source-url" type="text" value="${book.source_url || book.url || book.link || ''}" placeholder="Source URL">
        <input id="edit-genre" type="text" value="${book.genre || ''}" placeholder="Genre">
        <input id="edit-keywords" type="text" value="${book.keywords || ''}" placeholder="Keywords">
        <button id="add-book-btn" type="button">Save Book</button>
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