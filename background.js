const DEFAULT_BLOCKED = [
  "reddit.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "news.ycombinator.com",
  "facebook.com",
  "instagram.com",
  "tiktok.com"
];

const BYPASS_DURATION_MINUTES = 15;

async function getBlockedSites() {
  const { blockedSites } = await chrome.storage.local.get("blockedSites");
  return blockedSites || DEFAULT_BLOCKED;
}

async function getBypassEnd() {
  const { bypassEnd } = await chrome.storage.local.get("bypassEnd");
  return bypassEnd || 0;
}

function buildRules(sites) {
  return sites.map((domain, i) => ({
    id: i + 1,
    priority: 1,
    action: {
      type: "redirect",
      redirect: { extensionPath: "/blocked.html?site=" + encodeURIComponent(domain) }
    },
    condition: {
      urlFilter: `||${domain}`,
      resourceTypes: ["main_frame"]
    }
  }));
}

async function applyRules() {
  const bypassEnd = await getBypassEnd();
  const now = Date.now();

  // Remove all existing dynamic rules first
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeIds = existing.map(r => r.id);

  if (bypassEnd > now) {
    // Bypass is active — remove all blocking rules
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: removeIds,
      addRules: []
    });
    return;
  }

  const sites = await getBlockedSites();
  const rules = buildRules(sites);

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: removeIds,
    addRules: rules
  });
}

// Re-apply rules on startup
chrome.runtime.onInstalled.addListener(applyRules);
chrome.runtime.onStartup.addListener(applyRules);

// Listen for alarm that ends bypass
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "bypassEnd") {
    await chrome.storage.local.set({ bypassEnd: 0 });
    await applyRules();
  }
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "activateBypass") {
    const end = Date.now() + BYPASS_DURATION_MINUTES * 60 * 1000;
    chrome.storage.local.set({ bypassEnd: end }).then(() => {
      chrome.alarms.create("bypassEnd", { delayInMinutes: BYPASS_DURATION_MINUTES });
      applyRules().then(() => sendResponse({ ok: true, bypassEnd: end }));
    });
    return true; // async response
  }

  if (msg.type === "cancelBypass") {
    chrome.storage.local.set({ bypassEnd: 0 }).then(() => {
      chrome.alarms.clear("bypassEnd");
      applyRules().then(() => sendResponse({ ok: true }));
    });
    return true;
  }

  if (msg.type === "updateSites") {
    chrome.storage.local.set({ blockedSites: msg.sites }).then(() => {
      applyRules().then(() => sendResponse({ ok: true }));
    });
    return true;
  }

  if (msg.type === "getSites") {
    getBlockedSites().then(sites => sendResponse({ sites }));
    return true;
  }

  if (msg.type === "getBypassEnd") {
    getBypassEnd().then(bypassEnd => sendResponse({ bypassEnd }));
    return true;
  }

  if (msg.type === "refreshRules") {
    applyRules().then(() => sendResponse({ ok: true }));
    return true;
  }
});
