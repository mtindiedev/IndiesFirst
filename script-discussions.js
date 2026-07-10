const discussionEmailInput = document.getElementById('discussion-email-input');
const discussionSendCodeBtn = document.getElementById('discussion-send-code-btn');
const discussionCodeStep = document.getElementById('discussion-code-step');
const discussionOtpInput = document.getElementById('discussion-otp-input');
const discussionVerifyCodeBtn = document.getElementById('discussion-verify-code-btn');
const discussionAuthStatus = document.getElementById('discussion-auth-status');

const discussionSearchInput = document.getElementById('discussion-search');
const discussionSortSelect = document.getElementById('discussion-sort');
const discussionsListEl = document.getElementById('discussions-list');
const commentsListEl = document.getElementById('comments-list');

const discussionWriteArea = document.getElementById('discussion-write-area');

const newDiscussionForm = document.getElementById('new-discussion-form');
const discussionTitleInput = document.getElementById('discussion-title');
const discussionBodyInput = document.getElementById('discussion-body');
const discussionScopeTypeInput = document.getElementById('discussion-scope-type');
const discussionScopeIdInput = document.getElementById('discussion-scope-id');

const backToSearchBtn = document.getElementById('back-to-search-btn');

const commentForm = document.getElementById('comment-form');
const commentBodyInput = document.getElementById('comment-body');
const selectedDiscussionEl = document.getElementById('selected-discussion');

const profileNameCache = new Map();

let discussionCurrentUser = null;
let currentDiscussionId = null;

document.addEventListener('DOMContentLoaded', initDiscussions);

function goBackToMainPage() {
  const authBox = document.getElementById('auth-box');
  const discussionPanel = document.querySelector('.discussion-panel');
  const bookSearch = document.getElementById('book-search');
  const searchSection = document.getElementById('search-section');
  const mainPage = document.getElementById('main-page');

  if (authBox) authBox.classList.add('hidden');
  if (discussionPanel) discussionPanel.classList.add('hidden');

  if (bookSearch) bookSearch.classList.remove('hidden');
  if (searchSection) searchSection.classList.remove('hidden');
  if (mainPage) mainPage.classList.remove('hidden');
}

async function updateDiscussionWriteAreaVisibility(user) {
  if (!discussionWriteArea) return;
  
  const verified = await isDiscussionUserVerified(user);
  discussionWriteArea.classList.toggle('hidden', !verified);
}

async function initDiscussions() {
  if (!requireSupabase()) return;
  wireDiscussionAuthState();
  await refreshDiscussionUser();
  wireDiscussionEvents();
  await loadDiscussions();
}

function wireDiscussionAuthState() {
  sbClient.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
      discussionCurrentUser = session?.user || null;
updateDiscussionWriteAreaVisibility(discussionCurrentUser);
    }

    if (event === 'SIGNED_OUT') {
      discussionCurrentUser = null;
updateDiscussionWriteAreaVisibility(null);
      setDiscussionAuthStatus('Signed out.');
    }
  });
}

async function refreshDiscussionUser() {
  const { data: { user }, error } = await sbClient.auth.getUser();

  if (error || !user) {
    discussionCurrentUser = null;
    updateDiscussionWriteAreaVisibility(null);
    return null
  }

  discussionCurrentUser = user;
  updateDiscussionWriteAreaVisibility(user);
  return user;
}

function setDiscussionAuthStatus(message) {
  if (discussionAuthStatus) discussionAuthStatus.textContent = message;
}

async function getDiscussionUser() {
  const { data: { user }, error } = await sbClient.auth.getUser();
  if (error || !user) return null;
  discussionCurrentUser = user;
  updateDiscussionWriteAreaVisibility(user);
  return user;
}

async function sendDiscussionLoginCode() {
  const email = discussionEmailInput?.value.trim();
  if (!email) {
    setDiscussionAuthStatus('Enter a valid email.');
    return;
  }

  const { error } = await sbClient.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true }
  });

  if (error) {
    setDiscussionAuthStatus(error.message);
    return;
  }

  setDiscussionAuthStatus('Code sent. Check your email.');
  discussionCodeStep?.classList.remove('hidden');
}

async function verifyDiscussionLoginCode() {
  const email = discussionEmailInput?.value.trim();
  const token = discussionOtpInput?.value.trim();

  if (!email || !token) {
    setDiscussionAuthStatus('Enter email and code.');
    return;
  }

  const { data, error } = await sbClient.auth.verifyOtp({
    email,
    token,
    type: 'email'
  });

  if (error) {
    setDiscussionAuthStatus(error.message);
    return;
  }

  discussionCurrentUser = data.user || null;
  await ensureDiscussionProfile(discussionCurrentUser);
 
  
  const { error: verifyProfileError } = await sbClient
  .from('profiles')
  .update({ email_verified: true })
  .eq('id', discussionCurrentUser.id);

if (verifyProfileError) {
  console.error(verifyProfileError);
}

  await refreshDiscussionUser();
  discussionCodeStep?.classList.add('hidden');
discussionOtpInput.value = '';
  setDiscussionAuthStatus(`Signed in as ${discussionCurrentUser.email}`);
}

function wireDiscussionEvents() {
  discussionSendCodeBtn?.addEventListener('click', sendDiscussionLoginCode);
  discussionVerifyCodeBtn?.addEventListener('click', verifyDiscussionLoginCode);

  discussionSearchInput?.addEventListener('input', () => {
    loadDiscussions(
      discussionSearchInput.value,
      discussionSortSelect?.value || 'newest'
    );
  });

  discussionSortSelect?.addEventListener('change', () => {
    loadDiscussions(
      discussionSearchInput?.value || '',
      discussionSortSelect.value
    );
  });

  newDiscussionForm?.addEventListener('submit', createDiscussion);
  discussionsListEl?.addEventListener('click', handleDiscussionClick);
  
backToSearchBtn?.addEventListener('click', () => {
  window.location.href = 'index.html';
});

}

async function ensureDiscussionProfile(user) {
  if (!user) return;

  const { data: existing, error } = await sbClient
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.error(error);
    return;
  }

  if (!existing) {
    const { error: insertError } = await sbClient.from('profiles').insert({
      id: user.id,
      email: user.email,
      display_name: user.email ? user.email.split('@')[0] : 'reader',
      plan: 'free',
	  email_verified: false
    });

    if (insertError) console.error(insertError);
  }
}

async function isDiscussionUserVerified(user) {
  if (!user) return false;

  const { data, error } = await sbClient
    .from('profiles')
    .select('email_verified')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.error(error);
    return false;
  }

  return !!data?.email_verified;
}

async function loadProfileNames(userIds = []) {
  const ids = [...new Set(userIds.filter(Boolean))];
  const missing = ids.filter((id) => !profileNameCache.has(id));
  if (!missing.length) return;

  const { data, error } = await sbClient
    .from('profiles')
    .select('id,display_name')
    .in('id', missing);

  if (error) {
    console.error(error);
    return;
  }

  (data || []).forEach((row) => {
    profileNameCache.set(row.id, row.display_name || 'reader');
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function loadDiscussions(query = '', sort = 'newest') {
  let request = sbClient
    .from('discussions')
    .select('id,title,body,created_at,updated_at,user_id,scope_type,scope_id')
    .is('deleted_at', null);

  if (query.trim()) {
    request = request.textSearch('search_tsv', query.trim(), {
      type: 'websearch',
      config: 'english'
    });
  }

  if (sort === 'newest') {
    request = request.order('created_at', { ascending: false });
  } else if (sort === 'active') {
    request = request.order('updated_at', { ascending: false });
  }

  const { data, error } = await request;

  if (error) {
    console.error(error);
    renderDiscussions([]);
    return [];
  }

  window.currentDiscussions = data || [];
  await loadProfileNames((data || []).map((row) => row.user_id));

  const discussionIds = (data || []).map((row) => row.id);
  const { data: commentRows, error: commentError } = await sbClient
    .from('comments')
    .select('discussion_id')
    .in('discussion_id', discussionIds)
    .is('deleted_at', null);

  const commentCountMap = {};
  if (!commentError) {
    (commentRows || []).forEach((row) => {
      commentCountMap[row.discussion_id] = (commentCountMap[row.discussion_id] || 0) + 1;
    });
  }

  renderDiscussions(data || [], commentCountMap);
  return data || [];
}

function renderDiscussions(items, commentCountMap = {}) {
  if (!discussionsListEl) return;

  if (!items.length) {
    discussionsListEl.innerHTML = '<p>No discussions yet.</p>';
    return;
  }

  discussionsListEl.innerHTML = items.map((item) => {
    const name = profileNameCache.get(item.user_id) || 'reader';
    const count = commentCountMap[item.id] || 0;

    return `
      <article class="discussion-item" data-discussion-id="${escapeHtml(item.id)}">
        <h3>${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.body)}</p>
        <p class="discussion-meta">
          ${escapeHtml(name)} • ${escapeHtml(item.scope_type)}: ${escapeHtml(item.scope_id)} • ${count} comments
        </p>
      </article>
    `;
  }).join('');
}

async function createDiscussion(event) {
  event.preventDefault();

  const user = await getDiscussionUser();
  if (!user) {
    setDiscussionAuthStatus('Please sign in before posting.');
    return;
  }

if (!(await isDiscussionUserVerified(user))){
	setDiscussionAuthStatus('Please Verify Your Email Before Posting.');
	return;
}

  const title = discussionTitleInput?.value.trim();
  const body = discussionBodyInput?.value.trim();
  const scopeType = discussionScopeTypeInput?.value.trim();
  const scopeId = discussionScopeIdInput?.value.trim();

  if (!title) {
    alert('Enter a title.');
    return;
  }

  if (!body) {
    alert('Enter a post.');
    return;
  }

  if (!scopeType) {
    alert('Enter a scope type.');
    return;
  }

  if (!scopeId) {
    alert('Enter a scope id.');
    return;
  }

  const { data: allowed, error: limitError } = await sbClient.rpc('can_post_content', {
    p_user_id: user.id
  });

  if (limitError) {
    console.error(limitError);
    alert('Could not check posting limit.');
    return;
  }

  if (!allowed) {
    alert('You have reached your 10-post limit for the last 30 days.');
    return;
  }

  const { error } = await sbClient
    .from('discussions')
    .insert({
      user_id: user.id,
      title,
      body,
      scope_type: scopeType,
      scope_id: scopeId
    })
    .select()
    .single();

  if (error) {
    console.error(error);
    alert('Could not create discussion.');
    return;
  }

  const { error: activityError } = await sbClient.from('post_activity').insert({
    user_id: user.id,
    action_type: 'discussion'
  });

  if (activityError) console.error(activityError);

  discussionTitleInput.value = '';
  discussionBodyInput.value = '';
  discussionScopeTypeInput.value = '';
  discussionScopeIdInput.value = '';

  await loadDiscussions();
}

async function createComment(event) {
  event.preventDefault();

  const user = await getDiscussionUser();
  if (!user) {
    setDiscussionAuthStatus('Please sign in before commenting.');
    return;
  }
  
  if (!(await isDiscussionUserVerified(user))) {
	  setDiscussionAuthStatus('Please Sign In Before Commenting');
	  return;
  }
  

  if (!currentDiscussionId) {
    alert('Open a discussion first.');
    return;
  }

  const body = document.getElementById('comment-body')?.value.trim();
  if (!body) {
    alert('Enter a comment.');
    return;
  }

  const { error } = await sbClient
    .from('comments')
    .insert({
      discussion_id: currentDiscussionId,
      user_id: user.id,
      body,
      parent_comment_id: null
    });

  if (error) {
    console.error(error);
    alert('Could not create comment.');
    return;
  }

  document.getElementById('comment-body').value = '';
  await loadDiscussionComments(currentDiscussionId);
}


async function loadDiscussionComments(discussionId) {
  if (!commentsListEl) return [];

  const { data, error } = await sbClient
    .from('comments')
    .select('id,discussion_id,user_id,parent_comment_id,body,created_at')
    .eq('discussion_id', discussionId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true });

  if (error) {
    console.error(error);
    renderComments([]);
    return [];
  }

  await loadProfileNames((data || []).map((row) => row.user_id));
  renderComments(data || []);
  return data || [];
}


function renderComments(items) {
  if (!commentsListEl) return;

  if (!items.length) {
    commentsListEl.innerHTML = '<p>No comments yet.</p>';
    return;
  }

 commentsListEl.innerHTML = items.map((item) => {
  const name = profileNameCache.get(item.user_id) || 'reader';
  const indentClass = item.parent_comment_id ? 'comment-reply' : 'comment-root';

  return `
    <article class="comment-item ${indentClass}">
      <p>${escapeHtml(item.body)}</p>
      <p class="comment-meta">Posted by ${escapeHtml(name)}</p>
    </article>
  `;
}).join('');
}


function renderSelectedDiscussion(discussion) {
  if (!selectedDiscussionEl) return;

  selectedDiscussionEl.innerHTML = `
    <div class="selected-discussion-header">
      <button type="button" id="back-to-posts-btn">Back to Posts</button>
      <h3>${escapeHtml(discussion.title || 'Untitled')}</h3>
      <p>${escapeHtml(discussion.body || '')}</p>
      <p class="discussion-meta">Posted by ${escapeHtml(profileNameCache.get(discussion.user_id) || 'reader')}</p>
      <p class="discussion-meta">${escapeHtml(discussion.scope_type || '')}: ${escapeHtml(discussion.scope_id || '')}</p>
    </div>

    <form id="comment-form">
      <label for="comment-body">Comment</label>
      <textarea id="comment-body" rows="3" placeholder="Write a comment"></textarea>
      <button type="submit">Post Comment</button>
    </form>

    <section id="comments-list"></section>
  `;

  
 


  document.getElementById('comment-form')?.addEventListener('submit', createComment);
  document.getElementById('back-to-posts-btn')?.addEventListener('click', showDiscussionListView);
}

function showDiscussionListView() {
  if (selectedDiscussionEl) selectedDiscussionEl.classList.add('hidden');
  if (commentsListEl) commentsListEl.classList.add('hidden');
  if (discussionWriteArea) discussionWriteArea.classList.add('hidden');
  if (discussionsListEl) discussionsListEl.classList.remove('hidden');
}

async function handleDiscussionClick(event) {
  const card = event.target.closest('.discussion-item');
  if (!card) return;

  const discussionId = card.getAttribute('data-discussion-id');
  if (!discussionId) return;

  currentDiscussionId = discussionId;

  const discussion = window.currentDiscussions?.find(
    (d) => String(d.id) === String(discussionId)
  );

  if (discussion) {
    renderSelectedDiscussion(discussion);
  }

  if (discussionsListEl) discussionsListEl.classList.add('hidden');
  if (selectedDiscussionEl) selectedDiscussionEl.classList.remove('hidden');
  if (commentsListEl) commentsListEl.classList.remove('hidden');
  if (discussionWriteArea) discussionWriteArea.classList.remove('hidden');

  await loadDiscussionComments(discussionId);
}
