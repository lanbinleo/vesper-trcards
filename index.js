// ========================
// STATE
// ========================
let cards = [];
let piles = [];
let activeCardId = null;
let currentMode = 'edit';
let dragState = null;

// STORAGE
function saveToStorage() {
  try {
    window.storage.set('trading-cards-v1', JSON.stringify(cards)).catch(()=>{});
    window.storage.set('trading-piles-v1', JSON.stringify(piles)).catch(()=>{});
    window.storage.set('trading-cards-count', String(cards.length)).catch(()=>{});
  } catch(e) {
    localStorage.setItem('trading-cards-v1', JSON.stringify(cards));
    localStorage.setItem('trading-piles-v1', JSON.stringify(piles));
  }
}

async function loadFromStorage() {
  try {
    const res = await window.storage.get('trading-cards-v1');
    const pilesRes = await window.storage.get('trading-piles-v1');
    if (res && res.value) {
      cards = JSON.parse(res.value);
      renderAllCards();
      updateStats();
    }
    if (pilesRes && pilesRes.value) {
      piles = JSON.parse(pilesRes.value);
      renderAllPiles();
    }
  } catch(e) {
    try {
      const local = localStorage.getItem('trading-cards-v1');
      const pilesLocal = localStorage.getItem('trading-piles-v1');
      if (local) {
        cards = JSON.parse(local);
        renderAllCards();
        updateStats();
      }
      if (pilesLocal) {
        piles = JSON.parse(pilesLocal);
        renderAllPiles();
      }
    } catch(e2) {}
  }
}

// ========================
// CARD DATA
// ========================
function createCardData() {
  const now = new Date();
  return {
    id: 'card_' + Date.now() + '_' + Math.random().toString(36).substr(2,5),
    ticker: '',
    date: now.toISOString().split('T')[0],
    pnl: '',
    type: 'long',
    content: '',
    x: randomWorkX(),
    y: randomWorkY(),
    rotation: (Math.random()-0.5) * 8,
    zIndex: nextZ(),
    archived: false
  };
}

function randomWorkX() {
  return 120 + Math.random() * (window.innerWidth - 560);
}

function randomWorkY() {
  return 100 + Math.random() * (window.innerHeight - 340);
}

let zCounter = 20;
function nextZ() { return ++zCounter; }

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
    el.addEventListener('dblclick', () => openModal(card.id));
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
      <div class="card-expand-btn" onclick="event.stopPropagation();openModal('${card.id}')">⊞</div>
    </div>
  `;
}

function renderAllCards() {
  cards.filter(c => !c.archived && !c.inPile).forEach(c => renderCard(c));
  updateStats();
}

// ========================
// PILE FUNCTIONS
// ========================
function createPileData(card1, card2) {
  return {
    id: 'pile_' + Date.now() + '_' + Math.random().toString(36).substr(2,5),
    name: '',
    x: (card1.x + card2.x) / 2,
    y: (card1.y + card2.y) / 2,
    rotation: 0,
    zIndex: nextZ(),
    cardIds: [card1.id, card2.id],
    expanded: false
  };
}

function createPile(card1Id, card2Id) {
  const card1 = cards.find(c => c.id === card1Id);
  const card2 = cards.find(c => c.id === card2Id);
  if (!card1 || !card2) return;

  const pile = createPileData(card1, card2);
  piles.push(pile);

  // Mark cards as in pile
  card1.inPile = pile.id;
  card2.inPile = pile.id;

  // Remove card elements
  const el1 = document.getElementById(card1Id);
  const el2 = document.getElementById(card2Id);
  if (el1) el1.remove();
  if (el2) el2.remove();

  renderPile(pile);
  saveToStorage();
  updateStats();
  showToast('牌堆已创建');
}

function renderPile(pile) {
  let el = document.getElementById(pile.id);
  if (!el) {
    el = document.createElement('div');
    el.id = pile.id;
    el.className = 'table-pile';
    document.getElementById('table').appendChild(el);
    initPileDrag(el, pile);
    el.addEventListener('click', () => togglePileExpansion(pile.id));
  }

  el.style.left = pile.x + 'px';
  el.style.top = pile.y + 'px';
  el.style.transform = `rotate(${pile.rotation}deg)`;
  el.style.zIndex = pile.zIndex;

  const pileCards = cards.filter(c => pile.cardIds.includes(c.id));
  const topCard = pileCards[pileCards.length - 1];

  el.innerHTML = `
    <div class="pile-parking-spot">
      <div class="parking-label" contenteditable="true" onblur="updatePileName('${pile.id}', this.textContent)">${pile.name || '点击命名'}</div>
    </div>
    <div class="pile-stack">
      ${pileCards.map((card, i) => `
        <div class="pile-card-mini" style="transform: translate(${-i*2}px, ${-i*2}px) rotate(${(Math.random()-0.5)*3}deg); z-index: ${i};">
          <div class="card-type-bar ${card.type}"></div>
        </div>
      `).join('')}
    </div>
    <div class="pile-info">
      <span class="pile-count-badge">${pile.cardIds.length}</span>
    </div>
  `;
}

function renderAllPiles() {
  piles.forEach(p => renderPile(p));
}

function togglePileExpansion(pileId) {
  const pile = piles.find(p => p.id === pileId);
  if (!pile) return;

  pile.expanded = !pile.expanded;

  if (pile.expanded) {
    expandPile(pile);
  } else {
    collapsePile(pile);
  }
}

function expandPile(pile) {
  const pileCards = cards.filter(c => pile.cardIds.includes(c.id));
  const pileEl = document.getElementById(pile.id);

  pileCards.forEach((card, i) => {
    card.inPile = null;
    card.x = pile.x + (i - pileCards.length/2) * 180;
    card.y = pile.y - 100;
    card.zIndex = nextZ();
    renderCard(card);
  });

  if (pileEl) pileEl.remove();
  piles = piles.filter(p => p.id !== pile.id);

  saveToStorage();
  updateStats();
  showToast('牌堆已展开');
}

function collapsePile(pile) {
  // This will be called when manually collapsing
  renderPile(pile);
}

function updatePileName(pileId, name) {
  const pile = piles.find(p => p.id === pileId);
  if (pile) {
    pile.name = name.trim();
    saveToStorage();
  }
}

function initPileDrag(el, pileData) {
  let isDragging = false;
  let startX, startY, startLeft, startTop;
  let moved = false;

  el.addEventListener('mousedown', (e) => {
    if (e.target.classList.contains('parking-label')) return;
    if (e.button !== 0) return;

    const pile = piles.find(p => p.id === pileData.id);
    if (!pile) return;

    pile.zIndex = nextZ();
    el.style.zIndex = pile.zIndex;

    startX = e.clientX;
    startY = e.clientY;
    startLeft = pile.x;
    startTop = pile.y;
    isDragging = true;
    moved = false;

    e.preventDefault();
    e.stopPropagation();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;

    if (moved) {
      el.classList.add('dragging');
      const pile = piles.find(p => p.id === pileData.id);
      if (pile) {
        pile.x = startLeft + dx;
        pile.y = startTop + dy;
        el.style.left = pile.x + 'px';
        el.style.top = pile.y + 'px';
      }
    }
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    el.classList.remove('dragging');
    if (moved) saveToStorage();
  });
}

function checkCardOverlap(card1, card2) {
  const threshold = 80;
  const dx = Math.abs(card1.x - card2.x);
  const dy = Math.abs(card1.y - card2.y);
  return dx < threshold && dy < threshold;
}

function updateStats() {
  const onTable = cards.filter(c => !c.archived && !c.inPile).length;
  const archived = cards.filter(c => c.archived).length;
  document.getElementById('card-count').textContent = onTable + piles.length;
  document.getElementById('total-saved').textContent = cards.length + ' 已保存';
  document.getElementById('archive-count').textContent = archived;
  const hint = document.getElementById('empty-hint');
  if (hint) hint.style.opacity = (onTable === 0 && piles.length === 0) ? '1' : '0';
}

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
}

// ========================
// DRAG
// ========================
function initCardDrag(el, cardData) {
  let isDragging = false;
  let startX, startY, startLeft, startTop;
  let moved = false;

  el.addEventListener('mousedown', (e) => {
    if (e.target.classList.contains('card-expand-btn')) return;
    if (e.button !== 0) return;

    const card = cards.find(c => c.id === cardData.id);
    if (!card) return;

    card.zIndex = nextZ();
    el.style.zIndex = card.zIndex;

    startX = e.clientX;
    startY = e.clientY;
    startLeft = card.x;
    startTop = card.y;
    isDragging = true;
    moved = false;

    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;

    if (moved) {
      el.classList.add('dragging');
      const card = cards.find(c => c.id === cardData.id);
      if (card) {
        card.x = startLeft + dx;
        card.y = startTop + dy;
        el.style.left = card.x + 'px';
        el.style.top = card.y + 'px';
      }
    }
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    el.classList.remove('dragging');

    if (moved) {
      // Check for overlap with other cards
      const draggedCard = cards.find(c => c.id === cardData.id);
      if (draggedCard && !draggedCard.inPile) {
        const otherCards = cards.filter(c =>
          c.id !== cardData.id &&
          !c.archived &&
          !c.inPile
        );

        for (const other of otherCards) {
          if (checkCardOverlap(draggedCard, other)) {
            createPile(draggedCard.id, other.id);
            return;
          }
        }
      }

      saveToStorage();
    }
  });
}

// ========================
// MODAL
// ========================
function openModal(cardId) {
  const card = cards.find(c => c.id === cardId);
  if (!card) return;
  activeCardId = cardId;

  document.getElementById('modal-ticker-input').value = card.ticker || '';
  document.getElementById('modal-date-input').value = card.date || '';
  document.getElementById('modal-pnl-input').value = card.pnl || '';
  document.getElementById('md-editor').value = card.content || '';

  setType(card.type, false);
  setMode('edit');
  document.getElementById('modal-overlay').classList.add('open');
  setTimeout(() => document.getElementById('modal-ticker-input').focus(), 100);
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  activeCardId = null;
}

// Click outside to close
document.getElementById('modal-overlay').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});

// Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    if (activeCardId) saveCard();
  }
});

// ========================
// SAVE
// ========================
function saveCard() {
  if (!activeCardId) return;
  const card = cards.find(c => c.id === activeCardId);
  if (!card) return;

  card.ticker = document.getElementById('modal-ticker-input').value.trim();
  card.date = document.getElementById('modal-date-input').value;
  card.pnl = document.getElementById('modal-pnl-input').value.trim();
  card.content = document.getElementById('md-editor').value;

  // Animate save button
  const btn = document.querySelector('.btn-save');
  btn.textContent = '✓ SAVED';
  btn.style.background = 'linear-gradient(135deg, #1e5c38, #145228)';
  setTimeout(() => {
    btn.textContent = 'WRITE';
    btn.style.background = '';
  }, 1500);

  renderCard(card);
  saveToStorage();
  updateStats();
  showToast(`${card.ticker || '卡片'} 已写入`);

  // Brief flash on card
  const el = document.getElementById(card.id);
  if (el) {
    el.style.boxShadow = '0 0 0 2px var(--gold), 0 16px 40px rgba(0,0,0,0.6)';
    setTimeout(() => { el.style.boxShadow = ''; }, 600);
  }
}

function deleteCard() {
  if (!activeCardId) return;
  const idx = cards.findIndex(c => c.id === activeCardId);
  if (idx === -1) return;

  const el = document.getElementById(activeCardId);
  if (el) {
    el.style.transition = 'transform 0.3s, opacity 0.3s';
    el.style.transform = `rotate(${cards[idx].rotation + 20}deg) scale(0.5)`;
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }

  cards.splice(idx, 1);
  saveToStorage();
  updateStats();
  closeModal();
  showToast('卡片已删除');
}

// ========================
// TYPE SELECTOR
// ========================
function setType(type, updateCard = true) {
  document.querySelectorAll('.tag-chip').forEach(c => {
    c.classList.toggle('active', c.classList.contains(type));
  });

  const bar = document.getElementById('modal-type-bar');
  bar.className = '';
  bar.classList.add(type);

  if (updateCard && activeCardId) {
    const card = cards.find(c => c.id === activeCardId);
    if (card) card.type = type;
  }
}

// ========================
// EDITOR MODE
// ========================
function setMode(mode) {
  currentMode = mode;
  document.getElementById('mode-edit').classList.toggle('active', mode === 'edit');
  document.getElementById('mode-preview').classList.toggle('active', mode === 'preview');

  const editor = document.getElementById('md-editor');
  const preview = document.getElementById('md-preview');

  if (mode === 'preview') {
    editor.style.display = 'none';
    preview.style.display = 'block';
    preview.innerHTML = marked.parse(editor.value || '');
  } else {
    editor.style.display = 'block';
    preview.style.display = 'none';
    editor.focus();
  }
}

// ========================
// EDITOR TOOLS
// ========================
function wrapText(before, after) {
  const ta = document.getElementById('md-editor');
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const sel = ta.value.substring(start, end);
  const replacement = before + (sel || 'text') + after;
  ta.setRangeText(replacement, start, end, 'select');
  ta.focus();
}

function insertLine(prefix) {
  const ta = document.getElementById('md-editor');
  const start = ta.selectionStart;
  const before = ta.value.lastIndexOf('\n', start - 1);
  const lineStart = before + 1;
  ta.setRangeText('\n' + prefix, start, start, 'end');
  ta.focus();
}

function insertSnippet(text) {
  const ta = document.getElementById('md-editor');
  const start = ta.selectionStart;
  ta.setRangeText('\n' + text, start, start, 'end');
  ta.focus();
}

function insertTable() {
  const tableText = `\n| 方向 | 进场 | 出场 | 盈亏 |\n|------|------|------|------|\n| Long | - | - | - |\n`;
  const ta = document.getElementById('md-editor');
  const start = ta.selectionStart;
  ta.setRangeText(tableText, start, start, 'end');
  ta.focus();
}

// ========================
// CLEAR TABLE
// ========================
function clearTable() {
  if (!confirm('确定要清空桌面吗？卡片将归档保存。')) return;
  cards.forEach(c => { c.archived = true; });
  document.querySelectorAll('.table-card').forEach(el => {
    el.style.transition = 'transform 0.4s, opacity 0.4s';
    el.style.transform = `rotate(${Math.random()*30-15}deg) scale(0.3)`;
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 400);
  });
  saveToStorage();
  updateStats();
  showToast('桌面已清空，卡片归档');
}

function showArchive() {
  const archived = cards.filter(c => c.archived);
  showToast(`归档中有 ${archived.length} 张卡片`);
}

// ========================
// TOAST
// ========================
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ========================
// INIT
// ========================
loadFromStorage().then(() => {
  if (cards.filter(c=>!c.archived).length === 0) {
    // Show hint
    document.getElementById('empty-hint').style.opacity = '1';
  }
});

// PNL input color update
document.getElementById('modal-pnl-input').addEventListener('input', function() {
  this.style.color = this.value.startsWith('-') ? '#c0392b' : '#27ae60';
});