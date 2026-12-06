const SUPABASE_URL = 'https://lytdiftjumipdqoolyen.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7MiQ2ZRsAbPLQjKtvWafiw_aKO1RKe9';

let currentAuthorId = null;
let currentUser = null;

document.addEventListener('DOMContentLoaded', async () => {
  window.sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const session = await window.sbClient.auth.getSession();
  currentUser = session.data.session?.user || null;

  document.getElementById('home-button')?.addEventListener('click', () => {
    window.location.href = 'index.html';
  });

  document.getElementById('book-club-button')?.addEventListener('click', () => {
    window.location.href = 'book-club.html';
  });

document.getElementById('add-author-button')?.addEventListener('click', handleAddAuthorClick);
document.querySelectorAll('.back-to-authors-button').forEach(button => {
  button.addEventListener('click', showAuthorsDirectory);});
  document.getElementById('author-form')?.addEventListener('submit', saveAuthorProfile);
document.getElementById('author-send-code-button')?.addEventListener('click', sendAuthorLoginCode);
document.getElementById('author-verify-code-button')?.addEventListener('click', verifyAuthorLoginCode);
const authorSearchInput = document.getElementById('author-search-input');

authorSearchInput?.addEventListener('input', () => {
  loadAuthors(authorSearchInput.value);
});
  await loadAuthors();
});

async function handleAddAuthorClick() {
  const session = await window.sbClient.auth.getSession();
  currentUser = session.data.session?.user || null;

  if (currentUser) {
    openAuthorEditor();
    return;
  }

  showAuthorAuthSection();
}

async function sendAuthorLoginCode() {
  const email = document.getElementById('author-email-input')?.value.trim();
  const status = document.getElementById('author-auth-status');

  if (!email) {
    if (status) status.textContent = 'Enter a valid email.';
    return;
  }

  const { error } = await window.sbClient.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true
    }
  });

  if (error) {
    console.error(error);
    if (status) status.textContent = error.message;
    return;
  }

  if (status) status.textContent = 'Verification code sent. Check your email.';
  document.getElementById('author-code-step')?.classList.remove('hidden');
}

async function verifyAuthorLoginCode() {
  const email = document.getElementById('author-email-input')?.value.trim();
  const token = document.getElementById('author-otp-input')?.value.trim();
  const status = document.getElementById('author-auth-status');

  if (!email || !token) {
    if (status) status.textContent = 'Enter your email and verification code.';
    return;
  }

  const { data, error } = await window.sbClient.auth.verifyOtp({
    email,
    token,
    type: 'email'
  });

  if (error) {
    console.error(error);
    if (status) status.textContent = error.message;
    return;
  }

  currentUser = data.user || null;

  document.getElementById('author-auth-section')?.classList.add('hidden');
  document.getElementById('author-code-step')?.classList.add('hidden');

  if (document.getElementById('author-otp-input')) {
    document.getElementById('author-otp-input').value = '';
  }

  openAuthorEditor();
}

function showAuthorAuthSection() {
  document.getElementById('authors-directory')?.classList.add('hidden');
  document.getElementById('author-profile')?.classList.add('hidden');
  document.getElementById('author-editor')?.classList.add('hidden');
  document.getElementById('author-auth-section')?.classList.remove('hidden');
}

function openAuthorEditor() {
  if (!currentUser) {
    showAuthorAuthSection();
    return;
  }

currentAuthorId = null;

  document.getElementById('authors-directory')?.classList.add('hidden');
  document.getElementById('author-profile')?.classList.add('hidden');
  document.getElementById('author-auth-section')?.classList.add('hidden');
  document.getElementById('author-editor')?.classList.remove('hidden');

  document.getElementById('author-editor-title').textContent = 'Create Author Profile';
  document.getElementById('author-display-name').value = '';
  document.getElementById('author-bio').value = '';
  document.getElementById('author-photo').value = '';
  document.getElementById('author-website').value = '';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showAuthorsDirectory() {
  document.getElementById('authors-directory')?.classList.remove('hidden');
  document.getElementById('author-profile')?.classList.add('hidden');
  document.getElementById('author-editor')?.classList.add('hidden');
  document.getElementById('author-auth-section')?.classList.add('hidden');

  loadAuthors();
}


function getLastName(displayName) {
  const parts = String(displayName || '').trim().split(/\s+/);

  return parts.length > 1 ? parts[parts.length - 1] : parts[0] || '';
}

async function loadAuthors(searchTerm = '') {
  const list = document.getElementById('authors-list');
  if (!list) return;

  list.innerHTML = '<p>Loading authors...</p>';

  const { data, error } = await window.sbClient
    .from('authors')
    .select('id,display_name,bio,photo_url,website_url,user_id');

  if (error) {
    console.error(error);
    list.innerHTML = '<p>Unable to load authors.</p>';
    return;
  }

  const cleanSearch = String(searchTerm || '').trim().toLowerCase();

  const authors = (data || [])
    .filter(author => {
      if (!cleanSearch) return true;

      return String(author.display_name || '')
        .toLowerCase()
        .includes(cleanSearch);
    })
    .sort((a, b) => {
      const aLastName = getLastName(a.display_name);
      const bLastName = getLastName(b.display_name);

      return aLastName.localeCompare(bLastName, undefined, {
        sensitivity: 'base'
      });
    });

  if (!authors.length) {
    list.innerHTML = cleanSearch
      ? '<p>No authors match your search.</p>'
      : '<p>No authors have added themselves yet.</p>';
    return;
  }

  list.innerHTML = authors.map(author => `
    <article class="author-card" data-author-id="${author.id}">
      ${author.photo_url ? `<img src="${escapeHtml(author.photo_url)}" alt="${escapeHtml(author.display_name)}">` : ''}
      <h3>${escapeHtml(author.display_name)}</h3>
      <p>${escapeHtml(author.bio || 'No bio added yet.')}</p>
      <button type="button" class="view-author-btn">See More</button>
    </article>
  `).join('');

  list.querySelectorAll('.view-author-btn').forEach(button => {
    button.addEventListener('click', event => {
      const authorId = event.target.closest('.author-card').dataset.authorId;
      openAuthorProfile(authorId);
    });
  });
}

async function openAuthorProfile(authorId) {
  currentAuthorId = authorId;

  const { data: author, error } = await window.sbClient
    .from('authors')
    .select('*')
    .eq('id', authorId)
    .single();

  if (error || !author) {
    alert('Unable to load this author.');
    return;
  }

  const { data: linkedBooks, error: booksError } = await window.sbClient
    .from('author_books')
    .select('book_id,my_books(*)')
    .eq('author_id', authorId);

  if (booksError) console.error(booksError);

  const books = sortBooksByTitle(
  (linkedBooks || [])
    .map(link => link.my_books)
    .filter(Boolean)
);

  const canEdit = currentUser && currentUser.id === author.user_id;

  document.getElementById('authors-directory')?.classList.add('hidden');
  document.getElementById('author-editor')?.classList.add('hidden');

  const profileSection = document.getElementById('author-profile');
  const content = document.getElementById('author-profile-content');

  content.innerHTML = `
    <div class="author-profile-header">
      ${author.photo_url ? `<img src="${escapeHtml(author.photo_url)}" alt="${escapeHtml(author.display_name)}">` : ''}
      <div>
        <h2>${escapeHtml(author.display_name)}</h2>
        <p>${escapeHtml(author.bio || 'No bio added yet.')}</p>
        ${author.website_url ? `<p><a href="${escapeHtml(author.website_url)}" target="_blank" rel="noopener noreferrer">See My Website</a></p>` : ''}
        ${canEdit ? '<button id="edit-author-button" type="button">Edit My Profile</button>' : ''}
      </div>
    </div>

    <h3>Books by ${escapeHtml(author.display_name)}</h3>
    <div class="author-books">
      ${books.length ? renderResults(books, true) : '<p>No books have been added to this author page yet.</p>'}
    </div>
  `;

  profileSection?.classList.remove('hidden');

  document.getElementById('edit-author-button')?.addEventListener('click', () => {
    editAuthorProfile(author);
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

function editAuthorProfile(author) {
  document.getElementById('author-profile')?.classList.add('hidden');
  document.getElementById('author-editor')?.classList.remove('hidden');

  document.getElementById('author-editor-title').textContent = 'Edit Author Profile';
  document.getElementById('author-display-name').value = author.display_name || '';
  document.getElementById('author-bio').value = author.bio || '';
  document.getElementById('author-photo').value = author.photo_url || '';
  document.getElementById('author-website').value = author.website_url || '';

  currentAuthorId = author.id;
}

async function saveAuthorProfile(event) {
  event.preventDefault();

  if (!currentUser) {
    alert('Please sign in first.');
    return;
  }

  const displayName = document.getElementById('author-display-name')?.value.trim();
  const websiteInput = document.getElementById('author-website')?.value.trim() || '';

  if (!displayName) {
    alert('Please enter your author name.');
    return;
  }

  const websiteUrl = websiteInput
    ? (websiteInput.startsWith('http://') || websiteInput.startsWith('https://')
        ? websiteInput
        : `https://${websiteInput}`)
    : null;

  const payload = {
    user_id: currentUser.id,
    display_name: displayName,
    bio: document.getElementById('author-bio')?.value.trim() || null,
    photo_url: authorPhotoData || document.getElementById('author-photo')?.value.trim() || null,
    website_url: websiteUrl,
    updated_at: new Date().toISOString()
  };

  try {
    let savedAuthor;

    if (currentAuthorId) {
      const { data, error } = await window.sbClient
        .from('authors')
        .update(payload)
        .eq('id', currentAuthorId)
        .eq('user_id', currentUser.id)
        .select()
        .single();

      if (error) throw error;
      savedAuthor = data;
    } else {
      const { data, error } = await window.sbClient
        .from('authors')
        .insert(payload)
        .select()
        .single();

      if (error) throw error;
      savedAuthor = data;
    }

    currentAuthorId = savedAuthor.id;

    if (selectedAuthorBooks.size > 0) {
      const links = [...selectedAuthorBooks].map(bookId => ({
        author_id: currentAuthorId,
        book_id: bookId
      }));

      const { error: linkError } = await window.sbClient
        .from('author_books')
        .upsert(links, { onConflict: 'author_id,book_id' });

      if (linkError) throw linkError;
    }

    alert('Author profile saved.');
    authorPhotoData = null;
    selectedAuthorBooks = new Set();
    showAuthorsDirectory();
  } catch (err) {
    console.error('saveAuthorProfile failed', err);
    alert('Unable to save author profile.');
  }
}

function getTier(reviews) {
  if (reviews >= 1000) return 'tier-1000';
  if (reviews >= 100) return 'tier-100';
  return 'tier-0';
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

let selectedAuthorBooks = new Set();

document.getElementById('find-author-books-button')?.addEventListener('click', findAuthorBooks);
document.getElementById('author-photo-file')?.addEventListener('change', handleAuthorPhotoFile);

async function findAuthorBooks() {
  const authorName = document.getElementById('author-display-name')?.value.trim();
  const resultsEl = document.getElementById('author-book-results');

  if (!authorName) {
    if (resultsEl) resultsEl.innerHTML = '<p>Enter your author name first.</p>';
    return;
  }

  if (resultsEl) resultsEl.innerHTML = '<p>Searching your books...</p>';

  const { data, error } = await window.sbClient
    .from('my_books')
    .select('*')
    .ilike('author', `%${authorName}%`)
    .order('added_at', { ascending: false });

  if (error) {
    console.error(error);
    if (resultsEl) resultsEl.innerHTML = '<p>Unable to search books.</p>';
    return;
  }

  if (!data?.length) {
    if (resultsEl) {
      resultsEl.innerHTML = '<p>No books were found for this author name.</p>';
    }
    return;
  }

  resultsEl.innerHTML = `
    <h3>Select your books</h3>
    <div class="author-book-selection">
      ${data.map(book => `
        <label class="author-book-option">
          <input
            type="checkbox"
            value="${book.id}"
            ${selectedAuthorBooks.has(book.id) ? 'checked' : ''}
          >
          <span>${escapeHtml(book.title || 'Untitled')}</span>
          <small>${escapeHtml(book.author || '')}</small>
        </label>
      `).join('')}
    </div>
  `;

  resultsEl.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
    checkbox.addEventListener('change', event => {
      const bookId = event.target.value;

      if (event.target.checked) {
        selectedAuthorBooks.add(bookId);
      } else {
        selectedAuthorBooks.delete(bookId);
      }
    });
  });
}

let authorPhotoData = null;

function handleAuthorPhotoFile(event) {
  const file = event.target.files?.[0];

  if (!file || !file.type.startsWith('image/')) return;

  const reader = new FileReader();

  reader.onload = () => {
    authorPhotoData = reader.result;

    document.getElementById('author-photo').value = '';
  };

  reader.readAsDataURL(file);
}