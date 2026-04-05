const sitesEl = document.getElementById("sites");
const saveBtn = document.getElementById("saveBtn");
const savedMsg = document.getElementById("savedMsg");
const bypassSection = document.getElementById("bypassSection");
const bypassBtnSection = document.getElementById("bypassBtnSection");
const bypassBtn = document.getElementById("bypassBtn");
const warningOverlay = document.getElementById("warningOverlay");
const nevermindBtn = document.getElementById("nevermindBtn");
const proceedBtn = document.getElementById("proceedBtn");

let countdownInterval = null;

function send(msg) {
  return new Promise(resolve => chrome.runtime.sendMessage(msg, resolve));
}

function formatRemaining(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

async function refreshUI() {
  const { sites } = await send({ type: "getSites" });
  sitesEl.value = sites.join("\n");

  const { bypassEnd } = await send({ type: "getBypassEnd" });
  const now = Date.now();

  clearInterval(countdownInterval);

  if (bypassEnd > now) {
    bypassBtnSection.style.display = "none";
    bypassSection.innerHTML = "";

    const status = document.createElement("div");
    status.className = "bypass-status";
    status.id = "bypassStatus";
    status.textContent = `BYPASS ACTIVE — ${formatRemaining(bypassEnd - now)} remaining`;
    bypassSection.appendChild(status);

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "btn-cancel";
    cancelBtn.textContent = "Cancel Bypass (re-enable blocking)";
    cancelBtn.onclick = async () => {
      await send({ type: "cancelBypass" });
      refreshUI();
    };
    bypassSection.appendChild(cancelBtn);

    countdownInterval = setInterval(() => {
      const remaining = bypassEnd - Date.now();
      if (remaining <= 0) {
        clearInterval(countdownInterval);
        refreshUI();
        return;
      }
      const el = document.getElementById("bypassStatus");
      if (el) el.textContent = `BYPASS ACTIVE — ${formatRemaining(remaining)} remaining`;
    }, 1000);
  } else {
    bypassSection.innerHTML = "";
    bypassBtnSection.style.display = "block";
  }
}

saveBtn.addEventListener("click", async () => {
  const sites = sitesEl.value
    .split("\n")
    .map(s => s.trim())
    .filter(Boolean);
  await send({ type: "updateSites", sites });
  savedMsg.style.display = "block";
  setTimeout(() => savedMsg.style.display = "none", 1500);
});

bypassBtn.addEventListener("click", () => {
  warningOverlay.classList.add("active");
});

nevermindBtn.addEventListener("click", () => {
  warningOverlay.classList.remove("active");
});

proceedBtn.addEventListener("click", async () => {
  warningOverlay.classList.remove("active");
  await send({ type: "activateBypass" });
  refreshUI();
});

refreshUI();
