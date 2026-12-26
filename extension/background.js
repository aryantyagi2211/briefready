// Minimal MV3 service worker: opens BriefReady side panel on toolbar icon click.
// Zero background scraping, zero timers, zero analytics.
chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch(() => {
        // Ignore on browsers that don't support setPanelBehavior
      });
  }
});

if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {
      // Ignore on browsers that don't support setPanelBehavior
    });
}
