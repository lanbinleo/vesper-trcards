// ========================
// API CLIENT
// ========================
const API_BASE = '';  // 使用相对路径，同源
let lastSyncTime = 0;

async function apiGet(url) {
  const res = await fetch(API_BASE + url);
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

async function apiPost(url, data) {
  const res = await fetch(API_BASE + url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

async function apiPut(url, data) {
  const res = await fetch(API_BASE + url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

async function apiDelete(url) {
  const res = await fetch(API_BASE + url, { method: 'DELETE' });
  if (!res.ok) throw new Error(res.statusText);
}

// Sync functions
async function syncPush() {
  if (!navigator.onLine) return;
  try {
    const res = await apiPost('/api/v1/sync/push', { cards, piles });
    lastSyncTime = res.serverTs;
  } catch(e) {
    console.warn('Sync push failed:', e);
  }
}

async function syncPull() {
  try {
    const res = await apiPost('/api/v1/sync/pull', {});
    cards = res.cards || [];
    piles = res.piles || [];
    lastSyncTime = res.serverTs;
    saveToLocalStorage();
    renderAllCards(); renderAllPiles(); updateStats();
  } catch(e) {
    console.warn('Sync pull failed:', e);
  }
}

async function uploadImageToServer(base64) {
  try {
    const blob = await fetch(base64).then(r => r.blob());
    const formData = new FormData();
    formData.append('image', blob, 'image.png');

    const res = await fetch(API_BASE + '/api/v1/images', {
      method: 'POST',
      body: formData
    });
    if (!res.ok) throw new Error('Upload failed');
    return await res.json();
  } catch(e) {
    console.warn('Image upload failed:', e);
    return null;
  }
}

// ========================
// STATE
// ========================
let cards = [];
let piles = [];
let imageStore = {}; // id -> base64
let activeCardId = null;
let activePileId = null;
let currentMode = 'edit';
let zCounter = 20;
function nextZ() { return ++zCounter; }

// ========================
// IMAGE DB (IndexedDB)
// ========================
let imgDB = null;
function openImageDB() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('TradingCardImages', 1);
      req.onupgradeneeded = (e) => { e.target.result.createObjectStore('images'); };
      req.onsuccess = (e) => { imgDB = e.target.result; resolve(); };
      req.onerror = () => resolve();
    } catch(e) { resolve(); }
  });
}
function saveImage(id, base64) {
  imageStore[id] = base64;
  if (!imgDB) return;
  try { imgDB.transaction('images','readwrite').objectStore('images').put(base64, id); } catch(e) {}
}
function loadAllImages() {
  return new Promise((resolve) => {
    if (!imgDB) { resolve(); return; }
    try {
      const tx = imgDB.transaction('images','readonly');
      const store = tx.objectStore('images');
      const req = store.openCursor();
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) { imageStore[cursor.key] = cursor.value; cursor.continue(); }
        else resolve();
      };
      req.onerror = () => resolve();
    } catch(e) { resolve(); }
  });
}
function resolveImages(html) {
  return html.replace(/src="img:\/\/([^"]+)"/g, (_, id) => {
    // 尝试使用后端图片URL
    return `src="/api/v1/images/${id}"`;
  });
}

// ========================
// LOCAL STORAGE (fallback)
// ========================
function saveToLocalStorage() {
  try {
    window.storage.set('trading-cards-v1', JSON.stringify(cards)).catch(()=>{});
    window.storage.set('trading-piles-v1', JSON.stringify(piles)).catch(()=>{});
  } catch(e) {
    localStorage.setItem('trading-cards-v1', JSON.stringify(cards));
    localStorage.setItem('trading-piles-v1', JSON.stringify(piles));
  }
}

// ========================
// STORAGE - with server sync
// ========================
function saveToStorage() {
  // 保存到本地
  saveToLocalStorage();

  // 尝试同步到服务器
  if (navigator.onLine) {
    syncPush();
  }
}
async function loadFromStorage() {
  // 首先尝试从服务器拉取
  if (navigator.onLine) {
    try {
      await syncPull();
      return;
    } catch(e) {
      console.warn('Server sync failed, using local storage');
    }
  }

  // 回退到本地存储
  try {
    const res = await window.storage.get('trading-cards-v1');
    const pilesRes = await window.storage.get('trading-piles-v1');
    if (res && res.value) cards = JSON.parse(res.value);
    if (pilesRes && pilesRes.value) piles = JSON.parse(pilesRes.value);
  } catch(e) {
    try {
      const local = localStorage.getItem('trading-cards-v1');
      const pilesLocal = localStorage.getItem('trading-piles-v1');
      if (local) cards = JSON.parse(local);
      if (pilesLocal) piles = JSON.parse(pilesLocal);
    } catch(e2) {}
  }
  renderAllCards(); renderAllPiles(); updateStats();
}

// ========================
// CARD DATA
// ========================
function createCardData() {
  const now = new Date();
  return {
    id: 'card_' + Date.now() + '_' + Math.random().toString(36).substr(2,5),
    ticker: '', date: now.toISOString().split('T')[0],
    pnl: '', type: 'long', content: '',
    x: randomWorkX(), y: randomWorkY(),
    rotation: (Math.random()-0.5) * 8,
    zIndex: nextZ(), archived: false, inPile: null
  };
}
function randomWorkX() { return 120 + Math.random() * (window.innerWidth - 560); }
function randomWorkY() { return 100 + Math.random() * (window.innerHeight - 340); }

// ========================
// CARD RENDERING
// ========================
function renderCard(card) {
  let el = document.getElementById(card.id);
  if (!el) {
    el = document.createElement('div');
    el.id = card.id;
    el.className = 'table-card new-appear';
    el.style.setProperty('--end-rot', card.rotation + 'deg');
    document.getElementById('table').appendChild(el);
    initCardDrag(el, card);
    initCardClick(el, card);
  }
  el.style.left = card.x + 'px';
  el.style.top = card.y + 'px';
  el.style.transform = `rotate(${card.rotation}deg)`;
  el.style.zIndex = card.zIndex;

  const preview = card.content
    ? marked.parse(card.content.substring(0, 200)).replace(/<[^>]+>/g, ' ').substring(0, 120)
    : '双击编辑...';
  const pnlClass = card.pnl && card.pnl.startsWith('-') ? 'neg' : 'pos';
  el.innerHTML = `
    <div class="card-type-bar ${card.type}"></div>
    <div class="card-header">
      <div class="card-ticker">${card.ticker || '—'}</div>
      <div class="card-date">${card.date || ''}</div>
    </div>
    <div class="card-body">${preview}</div>
    <div class="card-footer">
      <span class="card-pnl ${pnlClass}">${card.pnl || ''}</span>
    </div>
  `;
}
function renderAllCards() {
  cards.filter(c => !c.archived && !c.inPile).forEach(c => renderCard(c));
}
function updateStats() {
  const totalOnTable = cards.filter(c => !c.archived).length;
  const archived = cards.filter(c => c.archived).length;
  document.getElementById('card-count').textContent = totalOnTable;
  document.getElementById('total-saved').textContent = cards.length + ' 已保存';
  document.getElementById('archive-count').textContent = archived;
  const hint = document.getElementById('empty-hint');
  if (hint) hint.style.opacity = (totalOnTable === 0) ? '1' : '0';
}

// ========================
// CARD CLICK — single=preview, double=edit
// ========================
function initCardClick(el, cardData) {
  let clickTimer = null;
  el.addEventListener('click', (e) => {
    if (e.target.classList.contains('card-expand-btn')) return;
    if (el._wasDragged) { el._wasDragged = false; return; }
    if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; openModal(cardData.id); return; }
    clickTimer = setTimeout(() => {
      clickTimer = null;
      const card = cards.find(c => c.id === cardData.id);
      if (card && card.content && card.content.trim()) {
        openPreview(cardData.id);
      } else {
        openModal(cardData.id);
      }
    }, 250);
  });
}

// ========================
// CARD PREVIEW — read-only enlarged view
// ========================
function openPreview(cardId) {
  const card = cards.find(c => c.id === cardId);
  if (!card) return;
  const overlay = document.getElementById('preview-overlay');
  const content = document.getElementById('preview-content');
  const typeBar = document.getElementById('preview-type-bar');
  typeBar.className = card.type;

  document.getElementById('preview-ticker').textContent = card.ticker || '—';
  document.getElementById('preview-date').textContent = card.date || '';
  const pnlEl = document.getElementById('preview-pnl');
  pnlEl.textContent = card.pnl || '';
  pnlEl.className = 'card-pnl ' + (card.pnl && card.pnl.startsWith('-') ? 'neg' : 'pos');

  let html = marked.parse(card.content || '');
  html = resolveImages(html);
  content.innerHTML = html;
  overlay.dataset.cardId = cardId;
  overlay.classList.add('open');
}
function closePreview() {
  document.getElementById('preview-overlay').classList.remove('open');
}
document.getElementById('preview-overlay').addEventListener('click', function(e) {
  if (e.target === this) closePreview();
});

// ========================
// NEW CARD
// ========================
function newCard() {
  const card = createCardData();
  cards.push(card);
  renderCard(card);
  updateStats();
  openModal(card.id);
  showToast('新卡片已创建');
  saveToStorage();
}

// ========================
// DRAG — with pile creation & pile-drop
// ========================
function initCardDrag(el, cardData) {
  let isDragging = false, startX, startY, startLeft, startTop, moved = false;
  el.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const card = cards.find(c => c.id === cardData.id);
    if (!card) return;
    card.zIndex = nextZ(); el.style.zIndex = card.zIndex;
    startX = e.clientX; startY = e.clientY;
    startLeft = card.x; startTop = card.y;
    isDragging = true; moved = false;
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
    if (moved) {
      el.classList.add('dragging');
      const card = cards.find(c => c.id === cardData.id);
      if (card) { card.x = startLeft + dx; card.y = startTop + dy; el.style.left = card.x + 'px'; el.style.top = card.y + 'px'; }
    }
  });
  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false; el.classList.remove('dragging');
    if (!moved) return;
    el._wasDragged = true;
    const draggedCard = cards.find(c => c.id === cardData.id);
    if (!draggedCard || draggedCard.inPile) { saveToStorage(); return; }
    for (const pile of piles) {
      if (checkOverlap(draggedCard.x, draggedCard.y, pile.x, pile.y, 100)) { addCardToPile(draggedCard.id, pile.id); return; }
    }
    const others = cards.filter(c => c.id !== cardData.id && !c.archived && !c.inPile);
    for (const other of others) {
      if (checkOverlap(draggedCard.x, draggedCard.y, other.x, other.y, 80)) { createPile(draggedCard.id, other.id); return; }
    }
    saveToStorage();
  });
}
function checkOverlap(x1, y1, x2, y2, threshold) {
  return Math.abs(x1 - x2) < threshold && Math.abs(y1 - y2) < threshold;
}

// ========================
// PILE FUNCTIONS
// ========================
function createPile(card1Id, card2Id) {
  const c1 = cards.find(c => c.id === card1Id), c2 = cards.find(c => c.id === card2Id);
  if (!c1 || !c2) return;
  const pile = {
    id: 'pile_' + Date.now() + '_' + Math.random().toString(36).substr(2,5),
    name: '', x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2,
    rotation: 0, zIndex: nextZ(), cardIds: [c1.id, c2.id]
  };
  piles.push(pile); c1.inPile = pile.id; c2.inPile = pile.id;
  const el1 = document.getElementById(card1Id), el2 = document.getElementById(card2Id);
  if (el1) el1.remove(); if (el2) el2.remove();
  renderPile(pile); saveToStorage(); updateStats();
  showToast('牌堆已创建');
}
function addCardToPile(cardId, pileId) {
  const card = cards.find(c => c.id === cardId), pile = piles.find(p => p.id === pileId);
  if (!card || !pile) return;
  card.inPile = pileId; pile.cardIds.push(cardId); pile.zIndex = nextZ();
  const el = document.getElementById(cardId); if (el) el.remove();
  renderPile(pile); saveToStorage(); updateStats();
  showToast(`已加入牌堆 (${pile.cardIds.length}张)`);
}
function removeCardFromPile(cardId, pileId) {
  const card = cards.find(c => c.id === cardId), pile = piles.find(p => p.id === pileId);
  if (!card || !pile) return;
  card.inPile = null; pile.cardIds = pile.cardIds.filter(id => id !== cardId);
  if (pile.cardIds.length <= 1) { disbandPile(pileId); }
  else { renderPile(pile); saveToStorage(); }
  card.x = pile.x + 180; card.y = pile.y; card.zIndex = nextZ();
  renderCard(card); updateStats(); showToast('卡片已移出牌堆');
}

// ========================
// PILE RENDERING — real card count, top card info
// ========================
function renderPile(pile) {
  let el = document.getElementById(pile.id);
  if (!el) {
    el = document.createElement('div'); el.id = pile.id; el.className = 'table-pile';
    document.getElementById('table').appendChild(el);
    initPileDrag(el, pile);
  }
  el.style.left = pile.x + 'px'; el.style.top = pile.y + 'px'; el.style.zIndex = pile.zIndex;
  const pileCards = pile.cardIds.map(id => cards.find(c => c.id === id)).filter(Boolean);
  let stackHTML = '';
  pileCards.forEach((card, i) => {
    const isTop = i === pileCards.length - 1;
    const ox = i * 1.5, oy = -i * 1.5;
    const rot = isTop ? 0 : (Math.sin(i * 2.7) * 2.5);
    stackHTML += `<div class="pile-card-mini ${isTop ? 'top-card' : ''}" style="left:${ox}px;top:${oy}px;transform:rotate(${rot}deg);z-index:${i};">`;
    stackHTML += `<div class="card-type-bar ${card.type}"></div>`;
    if (isTop) {
      const bodyPreview = card.content ? marked.parse(card.content.substring(0,100)).replace(/<[^>]+>/g,' ').substring(0,60) : '';
      stackHTML += `<div class="mini-header"><div class="mini-ticker">${card.ticker||'—'}</div><div class="mini-date">${card.date||''}</div></div>`;
      stackHTML += `<div class="mini-body">${bodyPreview}</div>`;
    }
    stackHTML += `</div>`;
  });
  el.innerHTML = `
    <div class="pile-parking-spot"><span class="parking-label" onclick="event.stopPropagation();openPileRename('${pile.id}')">${pile.name||'···'}</span></div>
    <div class="pile-stack">${stackHTML}</div>
    <div class="pile-info"><span class="pile-count-badge">${pile.cardIds.length}</span></div>
  `;
}
function renderAllPiles() { piles.forEach(p => renderPile(p)); }
function openPileRename(pileId) {
  const pile = piles.find(p => p.id === pileId);
  if (!pile) return;
  const name = prompt('牌堆名称：', pile.name || '');
  if (name !== null) { pile.name = name.trim(); renderPile(pile); saveToStorage(); }
}

// ========================
// PILE VIEWER
// ========================
function openPileViewer(pileId) {
  const pile = piles.find(p => p.id === pileId);
  if (!pile) return;
  activePileId = pileId;
  document.getElementById('pile-viewer-name').value = pile.name || '';
  renderPileViewerCards(pile);
  document.getElementById('pile-viewer-overlay').classList.add('open');
}
function closePileViewer() {
  document.getElementById('pile-viewer-overlay').classList.remove('open');
  if (activePileId) {
    const pile = piles.find(p => p.id === activePileId);
    if (pile) { pile.name = document.getElementById('pile-viewer-name').value.trim(); renderPile(pile); saveToStorage(); }
  }
  activePileId = null;
}
function renderPileViewerCards(pile) {
  const container = document.getElementById('pile-viewer-cards');
  const pileCards = pile.cardIds.map(id => cards.find(c => c.id === id)).filter(Boolean);
  container.innerHTML = pileCards.map(card => {
    const preview = card.content ? marked.parse(card.content.substring(0,150)).replace(/<[^>]+>/g,' ').substring(0,80) : '';
    const pnlClass = card.pnl && card.pnl.startsWith('-') ? 'neg' : 'pos';
    return `<div class="viewer-card" onclick="openModalFromPile('${card.id}')">
      <button class="viewer-card-remove" onclick="event.stopPropagation();removeCardFromViewer('${card.id}','${pile.id}')" title="移出牌堆">✕</button>
      <div class="card-type-bar ${card.type}"></div>
      <div class="card-header"><div class="card-ticker">${card.ticker||'—'}</div><div class="card-date">${card.date||''}</div></div>
      <div class="card-body">${preview||'空白卡片'}</div>
      <div class="card-footer"><span class="card-pnl ${pnlClass}">${card.pnl||''}</span></div>
    </div>`;
  }).join('');
}
function openModalFromPile(cardId) { closePileViewer(); setTimeout(() => openModal(cardId), 100); }
function removeCardFromViewer(cardId, pileId) {
  removeCardFromPile(cardId, pileId);
  const pile = piles.find(p => p.id === pileId);
  if (pile && pile.cardIds.length > 1) renderPileViewerCards(pile); else closePileViewer();
}
function disbandPile(pileId) {
  const pile = piles.find(p => p.id === pileId); if (!pile) return;
  pile.cardIds.map(id => cards.find(c => c.id === id)).filter(Boolean).forEach((card, i) => {
    card.inPile = null; card.x = pile.x + (i - pile.cardIds.length/2) * 180; card.y = pile.y; card.zIndex = nextZ(); renderCard(card);
  });
  const el = document.getElementById(pileId); if (el) el.remove();
  piles = piles.filter(p => p.id !== pileId); saveToStorage(); updateStats();
}
function disbandCurrentPile() {
  if (!activePileId) return;
  const id = activePileId; closePileViewer(); disbandPile(id); showToast('牌堆已解散');
}
document.getElementById('pile-viewer-overlay').addEventListener('click', function(e) { if (e.target === this) closePileViewer(); });

// ========================
// PILE DRAG — intent detection (drag vs click)
// ========================
function initPileDrag(el, pileData) {
  let isDragging = false, startX, startY, startLeft, startTop, moved = false;
  el.addEventListener('mousedown', (e) => {
    if (e.target.classList.contains('parking-label')) return;
    if (e.button !== 0) return;
    const pile = piles.find(p => p.id === pileData.id); if (!pile) return;
    pile.zIndex = nextZ(); el.style.zIndex = pile.zIndex;
    startX = e.clientX; startY = e.clientY; startLeft = pile.x; startTop = pile.y;
    isDragging = true; moved = false;
    e.preventDefault(); e.stopPropagation();
  });
  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
    if (moved) {
      el.classList.add('dragging');
      const pile = piles.find(p => p.id === pileData.id);
      if (pile) { pile.x = startLeft + dx; pile.y = startTop + dy; el.style.left = pile.x + 'px'; el.style.top = pile.y + 'px'; }
    }
  });
  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false; el.classList.remove('dragging');
    if (moved) { saveToStorage(); }
    else { openPileViewer(pileData.id); }
  });
}

// ========================
// MODAL — card editor
// ========================
function openModal(cardId) {
  const card = cards.find(c => c.id === cardId); if (!card) return;
  activeCardId = cardId;
  closePreview();
  document.getElementById('modal-ticker-input').value = card.ticker || '';
  document.getElementById('modal-date-input').value = card.date || '';
  document.getElementById('modal-pnl-input').value = card.pnl || '';
  document.getElementById('md-editor').value = card.content || '';
  setType(card.type, false); setMode('edit');
  document.getElementById('modal-overlay').classList.add('open');
  setTimeout(() => document.getElementById('modal-ticker-input').focus(), 100);
}
function closeModal() { document.getElementById('modal-overlay').classList.remove('open'); activeCardId = null; }
document.getElementById('modal-overlay').addEventListener('click', function(e) { if (e.target === this) closeModal(); });

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (document.getElementById('preview-overlay').classList.contains('open')) closePreview();
    else if (document.getElementById('pile-viewer-overlay').classList.contains('open')) closePileViewer();
    else if (document.getElementById('modal-overlay').classList.contains('open')) closeModal();
    else hideContextMenu();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (activeCardId) saveCard(); }
});

// ========================
// SAVE / DELETE
// ========================
function saveCard() {
  if (!activeCardId) return;
  const card = cards.find(c => c.id === activeCardId); if (!card) return;
  card.ticker = document.getElementById('modal-ticker-input').value.trim();
  card.date = document.getElementById('modal-date-input').value;
  card.pnl = document.getElementById('modal-pnl-input').value.trim();
  card.content = document.getElementById('md-editor').value;
  const btn = document.querySelector('.btn-save');
  btn.textContent = '✓ SAVED'; btn.style.background = 'linear-gradient(135deg, #1e5c38, #145228)';
  setTimeout(() => { btn.textContent = 'WRITE'; btn.style.background = ''; }, 1500);
  if (card.inPile) { const pile = piles.find(p => p.id === card.inPile); if (pile) renderPile(pile); }
  else renderCard(card);
  saveToStorage(); updateStats(); showToast(`${card.ticker || '卡片'} 已写入`);
}
function deleteCard() {
  if (!activeCardId) return;
  const card = cards.find(c => c.id === activeCardId); if (!card) return;
  card.archived = true; card.inPile = null;
  piles.forEach(p => { p.cardIds = p.cardIds.filter(id => id !== card.id); });
  piles.filter(p => p.cardIds.length <= 1).forEach(p => disbandPile(p.id));
  const el = document.getElementById(activeCardId);
  if (el) { el.style.transition = 'transform 0.3s, opacity 0.3s'; el.style.transform = 'scale(0.5)'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }
  saveToStorage(); updateStats(); closeModal(); showToast('卡片已移入回收站');
}

// ========================
// TYPE / MODE / EDITOR
// ========================
function setType(type, updateCard = true) {
  document.querySelectorAll('.tag-chip').forEach(c => c.classList.toggle('active', c.classList.contains(type)));
  document.getElementById('modal-type-bar').className = type;
  if (updateCard && activeCardId) { const card = cards.find(c => c.id === activeCardId); if (card) card.type = type; }
}
function setMode(mode) {
  currentMode = mode;
  document.getElementById('mode-edit').classList.toggle('active', mode === 'edit');
  document.getElementById('mode-preview').classList.toggle('active', mode === 'preview');
  const editor = document.getElementById('md-editor'), preview = document.getElementById('md-preview');
  if (mode === 'preview') {
    editor.style.display = 'none'; preview.style.display = 'block';
    let html = marked.parse(editor.value || ''); preview.innerHTML = resolveImages(html);
  } else { editor.style.display = 'block'; preview.style.display = 'none'; editor.focus(); }
}
function wrapText(b, a) { const ta = document.getElementById('md-editor'); const s = ta.selectionStart, e = ta.selectionEnd; ta.setRangeText(b + (ta.value.substring(s,e)||'text') + a, s, e, 'select'); ta.focus(); }
function insertLine(p) { const ta = document.getElementById('md-editor'); ta.setRangeText('\n'+p, ta.selectionStart, ta.selectionStart, 'end'); ta.focus(); }
function insertSnippet(t) { const ta = document.getElementById('md-editor'); ta.setRangeText('\n'+t, ta.selectionStart, ta.selectionStart, 'end'); ta.focus(); }
function insertTable() { const ta = document.getElementById('md-editor'); ta.setRangeText('\n| 方向 | 进场 | 出场 | 盈亏 |\n|------|------|------|------|\n| Long | - | - | - |\n', ta.selectionStart, ta.selectionStart, 'end'); ta.focus(); }

// ========================
// IMAGE PASTE (Ctrl+V) - with server upload
// ========================
document.getElementById('md-editor').addEventListener('paste', function(e) {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (let i = 0; i < items.length; i++) {
    if (items[i].type.indexOf('image') !== -1) {
      e.preventDefault();
      const blob = items[i].getAsFile();
      const reader = new FileReader();
      reader.onload = function(ev) {
        const base64 = ev.target.result;
        const imgId = 'img_' + Date.now() + '_' + Math.random().toString(36).substr(2,5);
        saveImage(imgId, base64);

        // 尝试上传到服务器
        if (navigator.onLine) {
          uploadImageToServer(base64).then(result => {
            if (result) {
              // 服务器返回新ID，使用服务器ID
              const ta = document.getElementById('md-editor');
              const insert = `![image](img://${result.id})`;
              ta.setRangeText(insert, ta.selectionStart, ta.selectionStart, 'end');
              ta.focus();
              showToast('图片已上传');
            } else {
              // 上传失败，使用本地ID
              const ta = document.getElementById('md-editor');
              const insert = `![image](img://${imgId})`;
              ta.setRangeText(insert, ta.selectionStart, ta.selectionStart, 'end');
              ta.focus();
              showToast('图片已粘贴(本地)');
            }
          });
        } else {
          // 离线模式，使用本地ID
          const ta = document.getElementById('md-editor');
          const insert = `![image](img://${imgId})`;
          ta.setRangeText(insert, ta.selectionStart, ta.selectionStart, 'end');
          ta.focus();
          showToast('图片已粘贴(离线)');
        }
      };
      reader.readAsDataURL(blob);
      break;
    }
  }
});

// ========================
// RIGHT-CLICK CONTEXT MENU
// ========================
let contextTarget = null;
function showContextMenu(x, y, items) {
  const menu = document.getElementById('context-menu');
  menu.innerHTML = items.map(item =>
    item === '---' ? '<div class="ctx-sep"></div>'
    : `<div class="ctx-item" onclick="${item.action}">${item.label}</div>`
  ).join('');
  menu.style.left = x + 'px'; menu.style.top = y + 'px';
  menu.classList.add('open');
}
function hideContextMenu() { document.getElementById('context-menu').classList.remove('open'); }
document.addEventListener('click', hideContextMenu);

document.getElementById('table').addEventListener('contextmenu', (e) => {
  e.preventDefault();
  // Find what was right-clicked
  const cardEl = e.target.closest('.table-card');
  const pileEl = e.target.closest('.table-pile');

  if (cardEl) {
    const cardId = cardEl.id;
    showContextMenu(e.clientX, e.clientY, [
      { label: '📖 预览', action: `openPreview('${cardId}')` },
      { label: '✏️ 编辑', action: `openModal('${cardId}')` },
      '---',
      { label: '🗑️ 删除', action: `quickDeleteCard('${cardId}')` },
    ]);
  } else if (pileEl) {
    const pileId = pileEl.id;
    showContextMenu(e.clientX, e.clientY, [
      { label: '📂 查看牌堆', action: `openPileViewer('${pileId}')` },
      { label: '✏️ 重命名', action: `openPileRename('${pileId}')` },
      '---',
      { label: '📤 解散牌堆', action: `disbandPile('${pileId}');showToast('牌堆已解散')` },
    ]);
  } else {
    showContextMenu(e.clientX, e.clientY, [
      { label: '＋ 新卡片', action: 'newCard()' },
      { label: '🔄 整理桌面', action: 'sortTable()' },
      '---',
      { label: '📥 导入数据', action: 'importData()' },
      { label: '📤 导出数据', action: 'exportData()' },
      '---',
      { label: '🧹 清空桌面', action: 'clearTable()' },
    ]);
  }
});

function quickDeleteCard(cardId) {
  const card = cards.find(c => c.id === cardId); if (!card) return;
  card.archived = true; card.inPile = null;
  const el = document.getElementById(cardId);
  if (el) { el.style.transition = 'transform 0.3s, opacity 0.3s'; el.style.transform = 'scale(0.5)'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }
  saveToStorage(); updateStats(); showToast('卡片已移入回收站');
}

// ========================
// SORT TABLE
// ========================
function sortTable() {
  const margin = 30, cardW = 180, cardH = 240, gap = 20;
  const startX = margin + 140, startY = 80;
  const cols = Math.floor((window.innerWidth - startX - margin) / (cardW + gap));

  // Collect all items (loose cards + piles)
  const looseCards = cards.filter(c => !c.archived && !c.inPile);
  const allItems = [
    ...piles.map(p => ({ type: 'pile', data: p, x: p.x, y: p.y })),
    ...looseCards.map(c => ({ type: 'card', data: c, x: c.x, y: c.y })),
  ];

  // Sort: items already in a grid-like position first, then by position
  allItems.sort((a, b) => (a.y - b.y) || (a.x - b.x));

  allItems.forEach((item, idx) => {
    const col = idx % cols, row = Math.floor(idx / cols);
    const newX = startX + col * (cardW + gap);
    const newY = startY + row * (cardH + gap);

    if (item.type === 'pile') {
      item.data.x = newX; item.data.y = newY;
      const el = document.getElementById(item.data.id);
      if (el) { el.style.transition = 'left 0.5s var(--transition), top 0.5s var(--transition)'; el.style.left = newX + 'px'; el.style.top = newY + 'px'; setTimeout(() => el.style.transition = '', 600); }
    } else {
      item.data.x = newX; item.data.y = newY; item.data.rotation = 0;
      const el = document.getElementById(item.data.id);
      if (el) { el.style.transition = 'left 0.5s var(--transition), top 0.5s var(--transition), transform 0.5s'; el.style.left = newX + 'px'; el.style.top = newY + 'px'; el.style.transform = 'rotate(0deg)'; setTimeout(() => el.style.transition = '', 600); }
    }
  });
  saveToStorage();
  showToast('桌面已整理');
}

// ========================
// CLEAR TABLE
// ========================
function clearTable() {
  if (!confirm('确定要清空桌面吗？卡片将移入回收站。')) return;
  cards.forEach(c => { if (!c.archived) { c.archived = true; c.inPile = null; } });
  document.querySelectorAll('.table-card').forEach(el => {
    el.style.transition = 'transform 0.4s, opacity 0.4s'; el.style.transform = 'scale(0.3)'; el.style.opacity = '0'; setTimeout(() => el.remove(), 400);
  });
  document.querySelectorAll('.table-pile').forEach(el => el.remove());
  piles = []; saveToStorage(); updateStats(); showToast('桌面已清空');
}

// ========================
// ARCHIVE PANEL
// ========================
function toggleArchivePanel() {
  const panel = document.getElementById('archive-panel');
  panel.classList.toggle('open');
  if (panel.classList.contains('open')) renderTrashList();
}
function switchArchiveTab(tab) {
  document.querySelectorAll('.archive-tab').forEach(t => t.classList.toggle('active', t.textContent.includes(tab === 'trash' ? '回收站' : '设置')));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === `${tab}-content`));
  if (tab === 'trash') renderTrashList();
}
function renderTrashList() {
  const trashList = document.getElementById('trash-list'), trashEmpty = document.querySelector('.trash-empty');
  const archived = cards.filter(c => c.archived);
  if (archived.length === 0) { trashList.innerHTML = ''; trashEmpty.style.display = 'block'; return; }
  trashEmpty.style.display = 'none';
  trashList.innerHTML = archived.map(card => `<div class="trash-item">
    <div class="trash-item-info"><div class="trash-item-title">${card.ticker||'未命名卡片'}</div><div class="trash-item-date">${card.date||''}</div></div>
    <div class="trash-item-actions">
      <button class="trash-btn restore" onclick="restoreCard('${card.id}')" title="恢复">↺</button>
      <button class="trash-btn delete" onclick="permanentDeleteCard('${card.id}')" title="永久删除">✕</button>
    </div></div>`).join('');
}
function restoreCard(cardId) {
  const card = cards.find(c => c.id === cardId); if (!card) return;
  card.archived = false; card.inPile = null; card.x = randomWorkX(); card.y = randomWorkY(); card.zIndex = nextZ();
  renderCard(card); saveToStorage(); updateStats(); renderTrashList(); showToast('卡片已恢复');
}
function permanentDeleteCard(cardId) {
  if (!confirm('确定要永久删除这张卡片吗？')) return;
  cards = cards.filter(c => c.id !== cardId); saveToStorage(); updateStats(); renderTrashList(); showToast('卡片已永久删除');
}

// ========================
// IMPORT / EXPORT - with server support
// ========================
async function exportData() {
  // 尝试使用服务器导出
  if (navigator.onLine) {
    try {
      showToast('正在从服务器导出...');
      const response = await fetch(API_BASE + '/api/v1/export');
      if (response.ok) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `trading-cards-${new Date().toISOString().split('T')[0]}.zip`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('导出完成');
        return;
      }
    } catch(e) {
      console.warn('Server export failed:', e);
    }
  }

  // 回退到本地导出
  showToast('正在导出...');
  const zip = new JSZip();
  zip.file('data.json', JSON.stringify({ cards, piles }, null, 2));
  const imgFolder = zip.folder('images');
  for (const [id, base64] of Object.entries(imageStore)) {
    const match = base64.match(/^data:image\/(\w+);base64,(.+)$/);
    if (match) imgFolder.file(`${id}.${match[1]}`, match[2], { base64: true });
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `trading-cards-${new Date().toISOString().split('T')[0]}.zip`;
  a.click(); URL.revokeObjectURL(url);
  showToast('导出完成');
}
async function importData() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.zip';
  input.onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;

    // 尝试服务器导入
    if (navigator.onLine) {
      const formData = new FormData();
      formData.append('file', file);

      const replace = confirm('替换当前数据？（取消则合并）');
      formData.append('replace', replace.toString());

      try {
        showToast('正在从服务器导入...');
        const response = await fetch(API_BASE + '/api/v1/import', {
          method: 'POST',
          body: formData
        });
        if (response.ok) {
          // 重新拉取数据
          await syncPull();
          showToast('导入完成');
          return;
        }
      } catch(e) {
        console.warn('Server import failed:', e);
      }
    }

    // 回退到本地导入
    showToast('正在导入...');
    try {
      const zip = await JSZip.loadAsync(file);
      const dataFile = zip.file('data.json');
      if (!dataFile) { showToast('无效的导入文件'); return; }
      const data = JSON.parse(await dataFile.async('string'));
      // Merge or replace
      if (confirm('替换当前数据？（取消则合并）')) {
        document.querySelectorAll('.table-card,.table-pile').forEach(el => el.remove());
        cards = data.cards || []; piles = data.piles || [];
      } else {
        cards = cards.concat(data.cards || []); piles = piles.concat(data.piles || []);
      }
      // Load images
      const imgFolder = zip.folder('images');
      if (imgFolder) {
        const imgFiles = [];
        imgFolder.forEach((path, file) => imgFiles.push({ path, file }));
        for (const { path, file } of imgFiles) {
          const base64 = await file.async('base64');
          const ext = path.split('.').pop();
          const id = path.replace(`.${ext}`, '');
          saveImage(id, `data:image/${ext};base64,${base64}`);
        }
      }
      renderAllCards(); renderAllPiles(); saveToStorage(); updateStats();
      showToast('导入完成');
    } catch(err) { showToast('导入失败: ' + err.message); }
  };
  input.click();
}

// ========================
// CORNER HOVER
// ========================
function initCornerHover() {
  const blZone = document.getElementById('corner-bl'), brZone = document.getElementById('corner-br');
  const newDock = document.getElementById('new-card-dock'), archDock = document.getElementById('archive-trigger');
  let blTimer, brTimer;
  blZone.addEventListener('mouseenter', () => { clearTimeout(blTimer); newDock.classList.add('visible'); });
  blZone.addEventListener('mouseleave', () => { blTimer = setTimeout(() => newDock.classList.remove('visible'), 600); });
  newDock.addEventListener('mouseenter', () => clearTimeout(blTimer));
  newDock.addEventListener('mouseleave', () => { blTimer = setTimeout(() => newDock.classList.remove('visible'), 400); });
  brZone.addEventListener('mouseenter', () => { clearTimeout(brTimer); archDock.classList.add('visible'); });
  brZone.addEventListener('mouseleave', () => { brTimer = setTimeout(() => archDock.classList.remove('visible'), 600); });
  archDock.addEventListener('mouseenter', () => clearTimeout(brTimer));
  archDock.addEventListener('mouseleave', () => { brTimer = setTimeout(() => archDock.classList.remove('visible'), 400); });
}

// ========================
// TOAST
// ========================
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._timer); t._timer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ========================
// INIT
// ========================
initCornerHover();
openImageDB().then(() => loadAllImages()).then(() => loadFromStorage()).then(() => {
  if (cards.filter(c => !c.archived).length === 0 && piles.length === 0) {
    document.getElementById('empty-hint').style.opacity = '1';
  }
});
document.getElementById('modal-pnl-input').addEventListener('input', function() {
  this.style.color = this.value.startsWith('-') ? '#c0392b' : '#27ae60';
});
