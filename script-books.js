const SUPABASE_URL = 'https://lytdiftjumipdqoolyen.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7MiQ2ZRsAbPLQjKtvWafiw_aKO1RKe9';

let sbClient = null;
let pendingCoverImage = null;
let coverFile = null;
let coverDropzone = null;
let coverPreview = null;
let editingBookCover = null;

document.addEventListener('DOMContentLoaded', async () => {
  console.log('SCRIPT LOADED');

  if (window.supabase && typeof window.supabase.createClient === 'function') {
    sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } else {
    console.error('Supabase library not loaded');
    return;
  }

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
      alert('Coming Later');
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
    coverDropzone.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) handleCoverFile(file);
          break;
        }
      }
    });

    coverDropzone.addEventListener('dragover', (e) => e.preventDefault());

    coverDropzone.addEventListener('drop', (e) => {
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

  if (authBox) authBox.classList.add('hidden');
  if (discussionPanel) discussionPanel.classList.add('hidden');

  const mainPage = document.getElementById('main-page');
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

function normalizeText(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[\u2019']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeIsbn(value = '') {
  return String(value || '').replace(/[^0-9Xx]/g, '').toUpperCase();
}

function getTier(reviews) {
  if (reviews < 100) return 'tier-0';
  if (reviews < 1000) return 'tier-100';
  return 'tier-1000';
}

function dedupeBooks(rows) {
  const seen = new Set();
  return (rows || []).filter((book) => {
    const key = [
      normalizeIsbn(book.isbn || ''),
      normalizeText(book.title || ''),
      normalizeText(book.author || ''),
      book.source || ''
    ].join('|');

    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function shuffleArray(array) {
  const arr = array.slice();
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
    resultsEl.innerHTML = 'No books found.';
    return;
  }

  resultsEl.innerHTML = rows.map((book) => {
    const cover = book.cover || book.cover_url || book.image || book.front_cover || book.thumbnail || '';
    const backCover = book.back_cover || book.back_cover_url || '';
    const blurb = book.description || book.blurb || '';
    const reviews = book.reviews_count ?? 0;
    const tier = getTier(reviews);
    const sourceUrl = book.source_url || book.url || '';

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

async function searchBooks(query = '') {
  if (!requireSupabase()) return;

  const resultsEl = document.getElementById('results');
  if (resultsEl) resultsEl.innerHTML = 'Searching...';

  try {
    const input = query || document.getElementById('search-input')?.value.trim() || '';
    if (!input) {
      if (resultsEl) resultsEl.innerHTML = 'Enter a title, author, or ISBN.';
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

    if (!dbResponse.error && dbResponse.data) {
      results.push(...dbResponse.data);
    }

    if (!externalResponse.error && externalResponse.data?.results) {
      results.push(...externalResponse.data.results);
    }

    const finalResults = dedupeBooks(results);
    renderResults(finalResults);
  } catch (err) {
    console.error('searchBooks failed', err);
    if (resultsEl) resultsEl.innerHTML = 'No books found.';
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
      .insert([payload]);

    if (error) throw error;

    alert(`"${payload.title || 'Book'}" saved to your database!`);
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
  const authorsMenu = document.getElementById('authors-menu');
  const authorsResultsEl = document.getElementById('authors-results');

  if (!textQuery && !urlQuery) {
    alert('Enter ISBN, title, author, or a book URL.');
    return;
  }

  if (authorsMenu) authorsMenu.classList.remove('hidden');
  if (authorsResultsEl) authorsResultsEl.innerHTML = 'Searching...';

  try {
    const cleanQuery = textQuery.trim();
    const cleanedIsbn = normalizeIsbn(cleanQuery);
    const isIsbn = cleanedIsbn.length === 10 || cleanedIsbn.length === 13;

    let dbMatches = [];

    if (cleanQuery) {
      let dbQuery = sbClient.from('my_books').select('*');

      if (isIsbn) {
        dbQuery = dbQuery.eq('isbn', cleanedIsbn);
      } else {
        dbQuery = dbQuery.or(`title.ilike.%${cleanQuery}%,author.ilike.%${cleanQuery}%`);
      }

      const { data, error } = await dbQuery.limit(10);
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
          body: { query: textQuery, mode: 'text' }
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
      if (Array.isArray(res.data?.results)) merged.push(...res.data.results);
      else if (res.data) merged.push(res.data);
    }

    renderAuthorsMenu(dedupeBooks(merged));
  } catch (err) {
    console.error('findAuthorTools failed', err);
    if (authorsResultsEl) authorsResultsEl.innerHTML = 'No books found.';
  }
}

function renderAuthorsMenu(rows) {
  const authorsResultsEl = document.getElementById('authors-results');
  if (!authorsResultsEl) return;

  if (!rows || rows.length === 0) {
    authorsResultsEl.innerHTML = 'No books found.';
    return;
  }

  authorsResultsEl.innerHTML = rows.map((book) => {
    const cover = book.cover || book.cover_url || book.image || book.front_cover || book.thumbnail || '';
    const blurb = book.description || book.blurb || '';
    const reviews = book.reviews_count ?? 0;
    const tier = getTier(reviews);
    const sourceUrl = book.source_url || book.url || book.link || '';

    return `
      <article class="book-card ${tier}">
        ${cover ? `<img src="${cover}" alt="${book.title || 'Book cover'}">` : ''}
        <h3>${book.title || 'Untitled'}</h3>
        <p><strong>Author:</strong> ${book.author || 'Unknown'}</p>
        <p><strong>ISBN:</strong> ${book.isbn || 'N/A'}</p>
        <p><strong>Reviews:</strong> ${reviews}</p>
        <p>${blurb || 'No summary available'}</p>
        ${sourceUrl ? `<p><a href="${sourceUrl}" target="_blank" rel="noopener noreferrer">Open source</a></p>` : ''}
      </article>
    `;
  }).join('');
}

async function loadInitialBooks() {
  if (!requireSupabase()) return;

  try {
    const { data: dbRows } = await sbClient
      .from('my_books')
      .select('*')
      .order('added_at', { ascending: false })
      .limit(6);

    const externalResponse = await sbClient.functions.invoke('book-search', {
      body: { query: 'popular books', mode: 'text' }
    });

    const apiRows = externalResponse.error ? [] : (externalResponse.data?.results || []).slice(0, 6);

    const shuffledDb = shuffleArray(dedupeBooks(dbRows || []));
    const shuffledApi = shuffleArray(dedupeBooks(apiRows || []));

    renderResults([...shuffledDb, ...shuffledApi].slice(0, 12));
  } catch (err) {
    console.error('loadInitialBooks failed', err);
  }
}

