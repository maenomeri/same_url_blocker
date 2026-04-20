// ============================================================================
// タブ重複ブロッカー - バックグラウンド Service Worker
// ============================================================================

const STORAGE_KEY = 'blockedDomains';

// URL からドメイン (ホスト名) を抽出し、先頭の "www." を取り除いて返す
function extractDomain(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (!u.hostname) return null;
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch (e) {
    return null;
  }
}

// 指定ドメインがブロックリスト内のどのエントリにマッチするかを返す (マッチしなければ null)
// 「ドメイン一致」方式: 登録値と完全一致、または登録値のサブドメインならマッチ
function matchBlocked(domain, blockedList) {
  if (!domain || !blockedList) return null;
  for (const raw of blockedList) {
    const b = (raw || '').toLowerCase().replace(/^www\./, '').trim();
    if (!b) continue;
    if (domain === b || domain.endsWith('.' + b)) return b;
  }
  return null;
}

// 特殊 URL (chrome://, about:, 拡張機能自身の URL など) は対象外にする
function isIgnoredUrl(url) {
  if (!url) return true;
  if (url.startsWith('chrome://')) return true;
  if (url.startsWith('chrome-extension://')) return true;
  if (url.startsWith('edge://')) return true;
  if (url.startsWith('about:')) return true;
  if (url.startsWith('devtools://')) return true;
  if (url.startsWith('view-source:')) return true;
  const extBase = chrome.runtime.getURL('');
  if (url.startsWith(extBase)) return true;
  return false;
}

// 登録ドメインのうち、自分とは別のものを開いている他タブを検索
//   - 自分と同じ登録ドメインのタブは衝突とみなさない
//   - 未登録ドメインのタブも衝突とみなさない
async function findConflictingTabs(selfMatched, excludeTabId, blockedList) {
  const tabs = await chrome.tabs.query({});
  const results = [];
  for (const t of tabs) {
    if (t.id === excludeTabId) continue;
    const u = t.url || t.pendingUrl;
    if (!u || isIgnoredUrl(u)) continue;
    const d = extractDomain(u);
    if (!d) continue;
    const otherMatched = matchBlocked(d, blockedList);
    if (!otherMatched) continue;              // 未登録ドメインは気にしない
    if (otherMatched === selfMatched) continue; // 同じ登録ドメインは OK
    results.push({ tab: t, matchedDomain: otherMatched });
  }
  return results;
}

// 重複判定 & 必要なら警告ページへリダイレクト
async function checkTabForConflict(tabId, url) {
  if (!tabId || !url || isIgnoredUrl(url)) return;

  const domain = extractDomain(url);
  if (!domain) return;

  const data = await chrome.storage.sync.get(STORAGE_KEY);
  const blockedList = data[STORAGE_KEY] || [];
  const matched = matchBlocked(domain, blockedList);
  if (!matched) return; // 自分が未登録ドメインなら判定不要

  const conflicts = await findConflictingTabs(matched, tabId, blockedList);
  if (conflicts.length === 0) return;

  // 最初の衝突タブへ誘導できるようにする
  const existing = conflicts[0];

  const params = new URLSearchParams({
    blocked: url,
    domain: matched,
    existingTabId: String(existing.tab.id),
    existingUrl: existing.tab.url || '',
    existingDomain: existing.matchedDomain
  });
  const warningUrl = chrome.runtime.getURL('warning.html') + '?' + params.toString();

  try {
    await chrome.tabs.update(tabId, { url: warningUrl });
  } catch (e) {
    // タブが既に閉じられている等のケースは無視
    console.debug('[TabBlocker] update failed:', e);
  }
}

// ----------------------------------------------------------------------------
// イベントリスナー
// ----------------------------------------------------------------------------

// 新しいタブが作成されたとき (URL がセット済みの場合のみここで判定)
chrome.tabs.onCreated.addListener((tab) => {
  const url = tab.url || tab.pendingUrl;
  if (url && !isIgnoredUrl(url)) {
    checkTabForConflict(tab.id, url);
  }
});

// タブの URL が変わったとき (ドメイン変更もここで拾える)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // changeInfo.url は URL が変わったときにのみセットされる
  if (changeInfo.url) {
    checkTabForConflict(tabId, changeInfo.url);
  }
});

// ナビゲーション開始時にも判定 (新規タブ & 既存タブのドメイン変更を早めに捕捉)
chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0) return; // メインフレームのみ
  checkTabForConflict(details.tabId, details.url);
});

// 初回インストール時に設定ページを開く
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.runtime.openOptionsPage();
  }
});

// ツールバーのアイコンをクリックしたら設定ページを開く
chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});
