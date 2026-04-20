// ============================================================================
// タブ重複ブロッカー - 警告ページのスクリプト
// ============================================================================

const LANG_KEY = 'uiLang';

const I18N = {
  ja: {
    heading: '異なる登録ドメインは同時に開けません',
    lead: '登録ドメイン同士は「同時に別のタブで共存させない」設定になっています。\n既存のタブを閉じてから再度このページを開いてください。',
    labelBlockedDomain: '開こうとしていた登録ドメイン',
    labelBlockedUrl: '開こうとしていた URL',
    labelExistingDomain: '既に開かれている登録ドメイン',
    labelExistingUrl: '既に開かれているタブの URL',
    gotoExisting: '既存のタブへ移動',
    closeTab: 'このタブを閉じる',
    footer: 'タブ重複ブロッカー',
    unknown: '(不明)',
    tabNotFound: '既存のタブが見つかりませんでした。このタブを閉じます。',
    pageTitle: 'タブの同時起動がブロックされました',
    langToggle: 'EN',
  },
  en: {
    heading: 'Registered domains cannot be open at the same time',
    lead: 'Registered domains are configured to not coexist in separate tabs simultaneously.\nPlease close the existing tab before opening this page again.',
    labelBlockedDomain: 'Blocked registered domain',
    labelBlockedUrl: 'Blocked URL',
    labelExistingDomain: 'Already open registered domain',
    labelExistingUrl: 'Already open tab URL',
    gotoExisting: 'Go to existing tab',
    closeTab: 'Close this tab',
    footer: 'Tab Duplicate Blocker',
    unknown: '(unknown)',
    tabNotFound: 'Existing tab not found. Closing this tab.',
    pageTitle: 'Tab blocked',
    langToggle: 'JA',
  },
};

let currentLang = 'ja';

function t(key) {
  return I18N[currentLang][key] || I18N['ja'][key] || key;
}

const params = new URLSearchParams(window.location.search);
const blockedUrl = params.get('blocked') || '';
const domain = params.get('domain') || '';
const existingTabId = parseInt(params.get('existingTabId') || '0', 10);
const existingUrl = params.get('existingUrl') || '';
const existingDomain = params.get('existingDomain') || '';

function applyLang() {
  document.documentElement.lang = currentLang;
  document.title = t('pageTitle');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key === 'lead') {
      // Preserve <br> for the lead paragraph
      el.innerHTML = t('lead').replace(/\n/g, '<br>');
    } else {
      el.textContent = t(key);
    }
  });

  const unk = t('unknown');
  document.getElementById('domain').textContent = domain || unk;
  document.getElementById('blocked-url').textContent = blockedUrl || unk;
  document.getElementById('existing-url').textContent = existingUrl || unk;
  const existingDomainEl = document.getElementById('existing-domain');
  if (existingDomainEl) existingDomainEl.textContent = existingDomain || unk;

  const btn = document.getElementById('lang-toggle');
  if (btn) btn.textContent = t('langToggle');
}

async function toggleLang() {
  currentLang = currentLang === 'ja' ? 'en' : 'ja';
  await chrome.storage.sync.set({ [LANG_KEY]: currentLang });
  applyLang();
}

// ---------------------------------------------------------------------------
// 現在のタブを閉じる
// ---------------------------------------------------------------------------

async function closeThisTab() {
  try {
    const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (currentTab && currentTab.id !== undefined) {
      await chrome.tabs.remove(currentTab.id);
    }
  } catch (e) {
    console.error('[TabBlocker] close failed:', e);
    window.close();
  }
}

document.getElementById('goto-existing').addEventListener('click', async () => {
  if (!existingTabId) {
    await closeThisTab();
    return;
  }
  try {
    const tab = await chrome.tabs.get(existingTabId);
    await chrome.tabs.update(existingTabId, { active: true });
    if (tab && tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
  } catch (e) {
    console.warn('[TabBlocker] existing tab not found:', e);
    alert(t('tabNotFound'));
  } finally {
    await closeThisTab();
  }
});

document.getElementById('close-tab').addEventListener('click', async () => {
  await closeThisTab();
});

document.getElementById('lang-toggle').addEventListener('click', toggleLang);

// ---------------------------------------------------------------------------
// 初期化：言語設定を読み込んで適用
// ---------------------------------------------------------------------------

chrome.storage.sync.get(LANG_KEY, (data) => {
  currentLang = data[LANG_KEY] || 'ja';
  applyLang();
});
