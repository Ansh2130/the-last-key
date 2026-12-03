// Local backend while developing, Render backend when deployed
const API_URL =
  location.hostname === "localhost" || location.hostname === "127.0.0.1"
    ? "http://127.0.0.1:8000"
    : "https://the-last-key-8m7w.onrender.com";

// Free Render servers sleep when unused; ping early so it starts waking up
fetch(API_URL + "/").catch(() => {});

let sessionId = null;
let waiting = false;      // true while we wait for Ethan's reply
let prevStats = null;     // last stats, to detect sudden changes
let captionTimer = null;

// ---------- Clue texts for objects in the room ----------
const CLUES = {
  vent: "A rusted vent. Two screws are loose... but you can't open it with your bare hands.",
  tally: "Tally marks scratched into the wall with something sharp. Six of them. Six days.",
  door: "A heavy steel door. Locked. The little red light blinks like it's watching you.",
  stain: "A dark, dried stain on the floor. It leads toward the door. It's old... you think.",
  bed: "Under the bed, a torn scrap of paper: \"...unless they try to leave alone.\"",
  note: "A torn note: \"Only one person can leave this room. Whoever holds the key decides...\" The rest is missing.",
  knife: "A kitchen knife. Ethan's eyes follow your hand every time you get close to it.",
  ethan: "Ethan. He hasn't slept in days. He keeps one hand near his pocket.",
  writing: "Someone wrote on the wall. You only see it when the light dies: ONLY ONE LEAVES.",
};

const ENDING_TITLES = {
  ESCAPE: "THE ESCAPE",
  INTIMIDATION: "THE THREAT",
  STABBED: "THE KNIFE",
  LOST: "SILENCE",
  PRISONER: "THE PRISONER",
};

// ---------- HTML elements ----------
const $ = (id) => document.getElementById(id);
const room = $("room");
const log = $("log");
const input = $("chat-input");
const sendBtn = $("send-btn");
const ethan = $("ethan");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Dialogue ----------

// Adds a line to the log. Ethan's lines are typed letter by letter.
async function addLine(who, text) {
  const line = document.createElement("div");
  line.className = "line " + who;

  if (who !== "system") {
    const label = document.createElement("span");
    label.className = "who";
    label.textContent = who === "ethan" ? "ETHAN" : "YOU";
    line.appendChild(label);
  }
  const body = document.createElement("span");
  body.className = "text";
  line.appendChild(body);
  log.appendChild(line);

  if (who === "ethan") {
    await typeText(body, text);
  } else {
    body.textContent = text;
  }
  log.scrollTop = log.scrollHeight;
  return line;
}

// Types text slowly. "*actions*" are shown in italics.
async function typeText(el, text) {
  const parts = text.split(/(\*[^*]+\*)/).filter(Boolean);
  for (const part of parts) {
    const isAction = part.startsWith("*") && part.endsWith("*");
    const span = document.createElement(isAction ? "em" : "span");
    el.appendChild(span);
    const clean = isAction ? part.slice(1, -1) : part;
    for (const ch of clean) {
      span.textContent += ch; // textContent is safe: no HTML gets executed
      log.scrollTop = log.scrollHeight;
      await sleep(ch === "." ? 120 : 28);
    }
  }
}

function setInputEnabled(enabled) {
  input.disabled = !enabled;
  sendBtn.disabled = !enabled;
  if (enabled) input.focus();
}

function showCaption(text) {
  const cap = $("caption");
  cap.textContent = text;
  cap.classList.add("show");
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => cap.classList.remove("show"), 7000);
}

// ---------- Scary effects ----------
function shakeAndFlash() {
  room.classList.remove("shake");
  $("flash").classList.remove("on");
  void room.offsetWidth; // restart the CSS animations
  room.classList.add("shake");
  $("flash").classList.add("on");
  sting();
}

function flickerOnce() {
  room.classList.add("flicker");
  buzz();
  setTimeout(() => room.classList.remove("flicker"), 80 + Math.random() * 180);
}

// Light flickers at random moments. Fewer turns left = more flickering.
function flickerLoop() {
  const turns = prevStats ? prevStats.turns_left : 15;
  const wait = 2500 + Math.random() * (turns * 500);
  setTimeout(() => {
    flickerOnce();
    if (Math.random() < 0.4) setTimeout(flickerOnce, 200); // sometimes a double flicker
    flickerLoop();
  }, wait);
}

// ---------- Update the screen from the backend response ----------
function updateUI(data) {
  const s = data.stats;

  // Debug panel
  for (const key of ["trust", "fear", "anger"]) {
    $("bar-" + key).style.width = s[key] * 10 + "%";
    $("val-" + key).textContent = s[key];
  }
  $("debug-thought").textContent = data.debug_thought ? "thought: " + data.debug_thought : "";

  // Turns and darkness
  $("turns").textContent = "TURNS LEFT: " + s.turns_left;
  $("dim").style.opacity = ((15 - s.turns_left) / 15) * 0.45;

  // Ethan's body language
  ethan.classList.toggle("has-knife", s.knife_in_hand);
  $("table-knife").classList.toggle("hidden", s.knife_in_hand);
  ethan.classList.toggle("scared", s.fear >= 7);
  ethan.classList.toggle("angry", s.anger >= 6);

  // Sudden danger: anger jumps or he grabs the knife
  if (prevStats) {
    const angerJump = s.anger - prevStats.anger >= 2;
    const grabbedKnife = s.knife_in_hand && !prevStats.knife_in_hand;
    if (angerJump || grabbedKnife) shakeAndFlash();
  }

  // Heartbeat when he is terrified, faster in crisis
  const inCrisis = data.mode === "crisis";
  const pulse = $("pulse");
  if (inCrisis) {
    pulse.className = "active fast";
    setHeartbeat("fast");
  } else if (s.fear >= 7) {
    pulse.className = "active";
    setHeartbeat("normal");
  } else {
    pulse.className = "";
    setHeartbeat("off");
  }

  document.body.classList.toggle("crisis", inCrisis);
  $("crisis-banner").classList.toggle("hidden", !inCrisis);
  input.placeholder = inCrisis ? "choose your words carefully..." : "say something...";

  prevStats = s;

  if (data.ending) endGame(data);
}

async function endGame(data) {
  setInputEnabled(false);
  setHeartbeat("off");
  if (data.ending === "STABBED" || data.ending === "LOST") shakeAndFlash();
  await sleep(2200);

  $("ending-title").textContent = ENDING_TITLES[data.ending] || data.ending;
  $("ending-text").textContent = data.ending_text || "";
  $("ending-screen").classList.remove("hidden");
}

// ---------- Game flow ----------
async function startGame() {
  initSound();
  $("start-screen").classList.add("hidden");
  $("ending-screen").classList.add("hidden");
  log.innerHTML = "";
  prevStats = null;

  // Eyes opening animation
  const lids = $("eyelids");
  lids.classList.remove("open");
  room.classList.remove("waking");
  void room.offsetWidth;
  lids.classList.add("open");
  room.classList.add("waking");

  // If the server is asleep, tell the player why it's slow
  const slowNote = setTimeout(
    () => addLine("system", "The room is waking up... (first load can take up to a minute)"),
    4000
  );

  try {
    const data = await postJSON("/start");
    clearTimeout(slowNote);
    sessionId = data.session_id;
    updateUI(data);
    await sleep(2800);
    await addLine("system", "Cold floor. A locked door. A man watching you from the dark.");
    await addLine("ethan", data.reply);
    setInputEnabled(true);
  } catch (err) {
    clearTimeout(slowNote);
    addLine("system", "Can't reach the server. Refresh the page and try again.");
  }
}

async function sendMessage(event) {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || waiting) return;

  waiting = true;
  input.value = "";
  setInputEnabled(false);
  await addLine("player", text);
  const thinking = await addLine("system", "...");

  try {
    const data = await postJSON("/talk", { session_id: sessionId, message: text });
    thinking.remove();
    if (data.reply) await addLine("ethan", data.reply);
    updateUI(data);
    if (!data.ending) setInputEnabled(true);
  } catch (err) {
    thinking.remove();
    addLine("system", "Something went wrong. Try again.");
    setInputEnabled(true);
  }
  waiting = false;
}

async function postJSON(path, body) {
  const res = await fetch(API_URL + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error("Server error " + res.status);
  return res.json();
}

// ---------- Events ----------
$("start-btn").addEventListener("click", startGame);
$("restart-btn").addEventListener("click", startGame);
$("chat-form").addEventListener("submit", sendMessage);

$("debug-toggle").addEventListener("change", (e) => {
  $("debug-panel").classList.toggle("hidden", !e.target.checked);
});

$("mute-btn").addEventListener("click", () => {
  const on = toggleSound();
  $("mute-btn").textContent = on ? "SOUND: ON" : "SOUND: OFF";
});

document.querySelectorAll(".obj").forEach((el) => {
  el.addEventListener("click", () => showCaption(CLUES[el.dataset.clue]));
});

flickerLoop();