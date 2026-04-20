// ============================================================================
// タブ重複ブロッカー - 設定画面のスクリプト
// ============================================================================

const STORAGE_KEY = 'blockedDomains';
const LANG_KEY = 'uiLang';
// 過度な数を防ぐための安全上の上限 (UI 上は自由に追加可能)
const MAX_DOMAINS = 50;

// ---------------------------------------------------------------------------
// i18n
// ---------------------------------------------------------------------------

const I18N = {
  ja: {
    title: 'タブ重複ブロッカー',
    subtitle: '同時に複数タブで開きたくないドメインを登録します',
    descriptionHtml:
      '登録したドメイン同士は <strong>相互排他</strong> になります。' +
      '登録ドメイン A のタブを開いている状態で、別の登録ドメイン B を別タブで開こうとすると、' +
      '警告ページにリダイレクトされ、A のタブを閉じるまで B は開けません。<br>' +
      '同じ登録ドメインどうし (例: <code>localhost</code> ＆ <code>localhost</code>) は何枚でも OK です。<br>' +
      'サブドメインも同じドメイン扱いです (例: <code>example.com</code> を登録すると ' +
      '<code>www.example.com</code> / <code>sub.example.com</code> も同じ登録ドメインとみなします)。<br>' +
      '<code>localhost</code> や IP アドレス (<code>127.0.0.1</code> など) も登録できます。',
    addRow: '＋ ドメインを追加',
    hintHtml: 'URL 全体 (<code>https://...</code> やパス) を入れても、自動でドメイン部分だけを保存します。',
    save: '保存',
    clearAll: 'すべてクリア',
    currentList: '現在の登録内容',
    placeholder: '例: example.com / localhost / 127.0.0.1',
    removeTitle: 'この行を削除',
    emptyList: '（登録されているドメインはありません）',
    statusSaved: '保存しました',
    statusCleared: 'クリアしました',
    statusInvalid: '無効なドメイン形式です: ',
    statusMaxDomains: '登録できるドメインは最大 ' + MAX_DOMAINS + ' 件までです',
    confirmClear: '登録されているドメインをすべて削除します。よろしいですか？',
    pageTitle: 'タブ重複ブロッカー - 設定',
    langToggle: 'EN',
  },
  en: {
    title: 'Tab Duplicate Blocker',
    subtitle: 'Register domains you do not want open in multiple tabs simultaneously',
    descriptionHtml:
      'Registered domains are <strong>mutually exclusive</strong>. ' +
      'If tab A (a registered domain) is open and you try to open registered domain B in another tab, ' +
      'you will be redirected to a warning page and cannot open B until you close tab A.<br>' +
      'Multiple tabs of the <em>same</em> registered domain (e.g. <code>localhost</code> &amp; <code>localhost</code>) are fine.<br>' +
      'Subdomains are treated as the same domain (e.g. registering <code>example.com</code> also covers ' +
      '<code>www.example.com</code> / <code>sub.example.com</code>).<br>' +
      '<code>localhost</code> and IP addresses (e.g. <code>127.0.0.1</code>) can also be registered.',
    addRow: '+ Add domain',
    hintHtml: 'You can paste a full URL (<code>https://...</code> with path) — only the domain part will be saved.',
    save: 'Save',
    clearAll: 'Clear all',
    currentList: 'Currently registered',
    placeholder: 'e.g. example.com / localhost / 127.0.0.1',
    removeTitle: 'Remove this row',
    emptyList: '(No domains registered)',
    statusSaved: 'Saved',
    statusCleared: 'Cleared',
    statusInvalid: 'Invalid domain format: ',
    statusMaxDomains: 'You can register up to ' + MAX_DOMAINS + ' domains',
    confirmClear: 'This will delete all registered domains. Are you sure?',
    pageTitle: 'Tab Duplicate Blocker - Settings',
    langToggle: 'JA',
  },
};

let currentLang = 'ja';

function t(key) {
  return I18N[currentLang][key] || I18N['ja'][key] || key;
}

function applyLang() {
  document.documentElement.lang = currentLang;
  document.title = t('pageTitle');

  // Simple text nodes via data-i18n
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });

  // HTML blocks
  const desc = document.getElementById('description-block');
  if (desc) desc.innerHTML = t('descriptionHtml');

  const hint = document.getElementById('hint-block');
  if (hint) hint.innerHTML = t('hintHtml');

  // Lang toggle button label
  const btn = document.getElementById('lang-toggle');
  if (btn) btn.textContent = t('langToggle');

  // Update existing input placeholders and remove button titles
  document.querySelectorAll('.domain-input').forEach((el) => {
    el.placeholder = t('placeholder');
  });
  document.querySelectorAll('.btn-remove').forEach((el) => {
    el.title = t('removeTitle');
  });

  // Re-render empty list message if visible
  const ul = document.getElementById('list');
  if (ul) {
    const empty = ul.querySelector('.empty');
    if (empty) empty.textContent = t('emptyList');
  }
}

async function toggleLang() {
  currentLang = currentLang === 'ja' ? 'en' : 'ja';
  await chrome.storage.sync.set({ [LANG_KEY]: currentLang });
  applyLang();
}

// ---------------------------------------------------------------------------
// ドメイン正規化・バリデーション
// ---------------------------------------------------------------------------

function normalizeDomain(input) {
  let s = (input || '').trim();
  if (!s) return '';
  s = s.replace(/^https?:\/\//i, '');
  s = s.split('/')[0];
  s = s.split('?')[0];
  s = s.split('#')[0];
  s = s.replace(/:\d+$/, '');
  s = s.toLowerCase();
  s = s.replace(/^www\./, '');
  return s;
}

function isValidDomain(d) {
  if (!d) return false;
  if (d.length > 253) return false;
  if (d === 'localhost') return true;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(d)) {
    return d.split('.').every((p) => {
      const n = parseInt(p, 10);
      return n >= 0 && n <= 255;
    });
  }
  if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(d)) {
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------

function showStatus(message, type) {
  const s = document.getElementById('status');
  s.textContent = message;
  s.className = 'status show ' + type;
  clearTimeout(showStatus._t);
  showStatus._t = setTimeout(() => { s.className = 'status ' + type; }, 2500);
}

function renderCurrentList(list) {
  const ul = document.getElementById('list');
  ul.innerHTML = '';
  if (!list || list.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = t('emptyList');
    ul.appendChild(li);
    return;
  }
  list.forEach((d) => {
    const li = document.createElement('li');
    li.textContent = d;
    ul.appendChild(li);
  });
}

function createRow(value) {
  const row = document.createElement('div');
  row.className = 'domain-row';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'domain-input';
  input.placeholder = t('placeholder');
  input.autocomplete = 'off';
  input.value = value || '';
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveSettings();
    }
  });

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'btn-remove';
  removeBtn.title = t('removeTitle');
  removeBtn.textContent = '×';
  removeBtn.addEventListener('click', () => {
    row.remove();
    ensureAtLeastOneRow();
  });

  row.appendChild(input);
  row.appendChild(removeBtn);
  return row;
}

function ensureAtLeastOneRow() {
  const container = document.getElementById('domain-list');
  if (container.children.length === 0) {
    container.appendChild(createRow(''));
  }
}

function setRows(list) {
  const container = document.getElementById('domain-list');
  container.innerHTML = '';
  if (!list || list.length === 0) {
    container.appendChild(createRow(''));
  } else {
    list.forEach((v) => container.appendChild(createRow(v)));
  }
}

function getCurrentInputs() {
  return Array.from(document.querySelectorAll('.domain-input')).map((el) => el.value);
}

function addRow() {
  const container = document.getElementById('domain-list');
  if (container.children.length >= MAX_DOMAINS) {
    showStatus(t('statusMaxDomains'), 'error');
    return;
  }
  const row = createRow('');
  container.appendChild(row);
  row.querySelector('.domain-input').focus();
}

// ---------------------------------------------------------------------------
// 保存・読み込み・クリア
// ---------------------------------------------------------------------------

async function loadSettings() {
  const data = await chrome.storage.sync.get([STORAGE_KEY, LANG_KEY]);
  currentLang = data[LANG_KEY] || 'ja';
  applyLang();

  const list = data[STORAGE_KEY] || [];
  setRows(list);
  renderCurrentList(list);
}

async function saveSettings() {
  const raw = getCurrentInputs();

  const normalized = [];
  for (const r of raw) {
    const n = normalizeDomain(r);
    if (!n) continue;
    if (!isValidDomain(n)) {
      showStatus(t('statusInvalid') + r, 'error');
      return;
    }
    if (normalized.includes(n)) continue;
    normalized.push(n);
  }

  if (normalized.length > MAX_DOMAINS) {
    showStatus(t('statusMaxDomains'), 'error');
    return;
  }

  await chrome.storage.sync.set({ [STORAGE_KEY]: normalized });

  setRows(normalized);
  renderCurrentList(normalized);
  showStatus(t('statusSaved'), 'success');
}

async function clearSettings() {
  if (!confirm(t('confirmClear'))) return;
  await chrome.storage.sync.set({ [STORAGE_KEY]: [] });
  setRows([]);
  renderCurrentList([]);
  showStatus(t('statusCleared'), 'success');
}

// ---------------------------------------------------------------------------
// 初期化
// ---------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  document.getElementById('save').addEventListener('click', saveSettings);
  document.getElementById('clear').addEventListener('click', clearSettings);
  document.getElementById('add-row').addEventListener('click', addRow);
  document.getElementById('lang-toggle').addEventListener('click', toggleLang);
});
