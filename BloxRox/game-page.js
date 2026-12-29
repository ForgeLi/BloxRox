import { mountBloxRox3D } from "./world3d.js?v=12";

const storageKey = "bloxrox.games.v1";
const avatarStorageKey = "bloxrox.avatar.v1";
const featuredGames = {
  cloudtop: { title: "Cloudtop Quest", description: "Chase the stars across a little island in the sky.", creator: "pixelpanda", colors: ["#5965b9", "#82bce0"] },
  starlight: { title: "Starlight Skatepark", description: "Find your flow under the neon sky.", creator: "lumi", colors: ["#713a9b", "#e477ae"] },
  tower: { title: "Tower of Tiny Troubles", description: "Big jumps, tiny platforms. How far can you climb?", creator: "mossy", colors: ["#c36954", "#f4bd6d"] },
  moss: { title: "Mosswood Hideaway", description: "A cozy little corner of the forest to call your own.", creator: "fernfriend", colors: ["#3d826b", "#abd483"] },
  neon: { title: "Neon Drift District", description: "Race the sunset through a city that never sleeps.", creator: "driftkid", colors: ["#353e90", "#40c6d3"] },
  pocket: { title: "Pocket Planet Pals", description: "Meet friendly aliens and explore a tiny new planet.", creator: "orbit", colors: ["#5c4c9f", "#e99bcd"] },
  cafe: { title: "Cloud Nine Café", description: "Make something sweet and hang out with new friends.", creator: "sugarbyte", colors: ["#a35c77", "#f1b881"] },
  bounce: { title: "Bounce House Blitz", description: "A bouncy, silly obstacle course. Bring your best jumps.", creator: "boingboing", colors: ["#8c4ac1", "#ed81be"] }
};

function demoBlocks(game) {
  const palette = game.colors || ["#638be6", "#55b88a"];
  const blocks = [];
  for (let x = 1; x < 7; x++) blocks.push({ x, y: 3, z: 1, color: palette[x % palette.length] });
  for (let x = 4; x < 7; x++) {
    for (let y = 4; y < 7; y++) blocks.push({ x, y, z: 1, color: palette[(x + y) % palette.length] });
  }
  for (let z = 2; z <= 4; z++) blocks.push({ x: 5, y: 3, z, color: palette[0] });
  for (let z = 2; z <= 3; z++) blocks.push({ x: 2, y: 5, z, color: palette[1] });
  return blocks;
}

function showError(message) {
  const error = document.querySelector("#game-error");
  error.textContent = message;
  error.hidden = false;
}

let savedGames = [];
try {
  savedGames = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (!Array.isArray(savedGames)) throw new Error("Saved projects have an invalid format.");
} catch (error) {
  console.error("Could not read saved BloxRox games.", error);
  showError("Saved projects could not be read from this browser.");
}

const requestedId = new URLSearchParams(location.search).get("id");
let savedGame = savedGames.find(game => game.id === requestedId);
let game = savedGame || featuredGames[requestedId] || featuredGames.cloudtop;
let worldBlocks = Array.isArray(savedGame?.world) ? savedGame.world : demoBlocks(game);
function shareableGameData(source) {
  return {
    id: source.id,
    title: source.title,
    description: source.description || "",
    creator: source.creator,
    colors: source.colors,
    world: Array.isArray(source.world) ? source.world : []
  };
}
let appearance = { outfit: "#466fd0", face: "smile" };
try {
  const savedAppearance = JSON.parse(localStorage.getItem(avatarStorageKey) || "{}");
  if (/^#[\da-f]{6}$/i.test(savedAppearance.outfit || "")) appearance.outfit = savedAppearance.outfit;
  if (["smile", "happy", "cool", "sleepy", "surprised", "neutral"].includes(savedAppearance.face)) appearance.face = savedAppearance.face;
} catch (error) {
  console.error("Could not load the saved avatar appearance for this game.", error);
}
async function loadPublishedAppearance() {
  try {
    const response = await fetch("/api/me");
    if (!response.ok) throw new Error("Could not load the player account.");
    const data = await response.json();
    if (data.user && /^#[\da-f]{6}$/i.test(data.avatar?.outfit || "") &&
        ["smile", "happy", "cool", "sleepy", "surprised", "neutral"].includes(data.avatar?.face)) {
      appearance = { outfit: data.avatar.outfit, face: data.avatar.face };
      localStorage.setItem(avatarStorageKey, JSON.stringify(appearance));
    }
  } catch (error) {
    console.error("Could not load the published avatar appearance.", error);
  }
}
function updateGameDetails() {
  document.querySelector("#game-title").textContent = game.title;
  document.querySelector("#game-owner").textContent = `Created by ${game.creator}`;
  document.title = `${game.title} · BloxRox`;
  if (savedGame?.createdByPlayer) {
    const edit = document.querySelector("#edit-experience");
    edit.hidden = false;
    edit.href = `studio.html?id=${encodeURIComponent(savedGame.id)}`;
  }
}
updateGameDetails();

let view = null;
function startGame() {
  try {
    view = mountBloxRox3D({
      canvas: document.querySelector("#game-canvas"),
      mode: "play",
      blocks: worldBlocks,
      appearance,
      onError: showError,
      onStatus: showError
    });
    view.resume();
    document.querySelector("#game-canvas").focus();
    startRoom();
  } catch (error) {
    console.error("Could not start the BloxRox game.", error);
    showError("The 3D game could not start. Check that WebGL is enabled in your browser.");
  }
}
loadPublishedAppearance().then(startGame);

const keyForDirection = { forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", jump: "Space" };
document.querySelectorAll("[data-move]").forEach(button => {
  const code = keyForDirection[button.dataset.move];
  if (!code) return;
  const send = type => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
  button.addEventListener("pointerdown", event => {
    event.preventDefault();
    send("keydown");
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
    button.addEventListener(type, () => send("keyup"));
  }
});

const playersPanel = document.querySelector("#players-panel");
const chatPanel = document.querySelector("#chat-panel");
const playersToggle = document.querySelector("#players-toggle");
const chatToggle = document.querySelector("#chat-toggle");
let roomJoined = false;
let roomPollTimer = 0;
let roomIsActive = false;
let roomGameSubmitted = false;
let lastChatId = 0;

function openRoomPanel(panel) {
  const isOpen = !panel.hidden;
  playersPanel.hidden = panel !== playersPanel || isOpen;
  chatPanel.hidden = panel !== chatPanel || isOpen;
  playersToggle.setAttribute("aria-expanded", String(!playersPanel.hidden));
  chatToggle.setAttribute("aria-expanded", String(!chatPanel.hidden));
  if (!isOpen && panel === chatPanel) document.querySelector("#chat-input").focus();
}
playersToggle.addEventListener("click", () => openRoomPanel(playersPanel));
chatToggle.addEventListener("click", () => openRoomPanel(chatPanel));
document.querySelectorAll("[data-close-room]").forEach(button => button.addEventListener("click", () => {
  playersPanel.hidden = true;
  chatPanel.hidden = true;
  playersToggle.setAttribute("aria-expanded", "false");
  chatToggle.setAttribute("aria-expanded", "false");
}));

function appendChatMessage(message) {
  if (message.id <= lastChatId) return;
  lastChatId = message.id;
  const item = document.createElement("li");
  const name = document.createElement("span");
  name.className = `chat-message-name${message.isAdmin ? " chat-message-admin" : ""}`;
  name.textContent = message.username + (message.isAdmin ? " ⚒" : "");
  const text = document.createElement("span");
  text.textContent = message.text;
  item.append(name, text);
  document.querySelector("#chat-messages").append(item);
  while (document.querySelector("#chat-messages").children.length > 50) {
    document.querySelector("#chat-messages").firstElementChild.remove();
  }
  const list = document.querySelector("#chat-messages");
  list.scrollTop = list.scrollHeight;
}

function renderRoom(data) {
  const players = data.players || [];
  const sharedGame = data.sharedGame;
  if (!savedGame && requestedId && !featuredGames[requestedId] &&
      sharedGame?.id === requestedId) {
    game = sharedGame;
    worldBlocks = Array.isArray(sharedGame.world) ? sharedGame.world : [];
    view?.setBlocks(worldBlocks);
    updateGameDetails();
  }
  document.querySelector("#player-count").textContent = String(players.length);
  const list = document.querySelector("#leaderboard-list");
  list.replaceChildren();
  players.slice().sort((first, second) => first.joined - second.joined).forEach((player, index) => {
    const item = document.createElement("li");
    const rank = document.createElement("span");
    rank.className = "leaderboard-rank";
    rank.textContent = String(index + 1);
    const name = document.createElement("span");
    name.className = "leaderboard-name";
    name.textContent = player.username + (player.id === data.selfId ? " (you)" : "");
    item.append(rank, name);
    if (player.isAdmin) {
      const badge = document.createElement("span");
      badge.className = "leaderboard-admin";
      badge.textContent = "⚒ Admin";
      badge.title = "BloxRox administrator";
      item.append(badge);
    }
    list.append(item);
  });
  document.querySelector("#room-status").textContent = players.length > 1
    ? `${players.length} players are here. Share this game link to invite a friend.`
    : "You’re the only player here. Invite a friend with this game link.";
  if (view?.setRemotePlayers) view.setRemotePlayers(players.filter(player => player.id !== data.selfId));
  (data.messages || []).forEach(appendChatMessage);
}

async function pollRoom() {
  const joinResponse = await fetch(`/api/room/${encodeURIComponent(requestedId || "cloudtop")}/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      avatar: appearance,
      position: view?.getPosition?.() || {},
      ...(savedGame?.createdByPlayer && !roomGameSubmitted ? { game: shareableGameData(savedGame) } : {})
    })
  });
  const joinData = await joinResponse.json();
  if (!joinResponse.ok) throw new Error(joinData.error || "Could not join this game room.");
  roomJoined = true;
  if (savedGame?.createdByPlayer) roomGameSubmitted = true;
  const roomResponse = await fetch(`/api/room/${encodeURIComponent(requestedId || "cloudtop")}`);
  const roomData = await roomResponse.json();
  if (!roomResponse.ok) throw new Error(roomData.error || "Could not load this game room.");
  renderRoom(roomData);
}

function startRoom() {
  roomIsActive = true;
  const status = document.querySelector("#room-status");
  const tick = async () => {
    try {
      await pollRoom();
    } catch (error) {
      status.textContent = error instanceof TypeError
        ? "Multiplayer is unavailable. Check your connection to the BloxRox server."
        : error.message;
      console.error("Could not update the BloxRox game room.", error);
    }
  };
  tick();
  const loop = async () => {
    await tick();
    if (roomIsActive) roomPollTimer = window.setTimeout(loop, 1200);
  };
  roomPollTimer = window.setTimeout(loop, 1200);
}

document.querySelector("#chat-form").addEventListener("submit", async event => {
  event.preventDefault();
  const input = document.querySelector("#chat-input");
  const button = event.currentTarget.querySelector("button");
  const errorLabel = document.querySelector("#chat-error");
  errorLabel.textContent = "";
  const message = input.value.trim();
  if (!message) return;
  button.disabled = true;
  try {
    const response = await fetch(`/api/room/${encodeURIComponent(requestedId || "cloudtop")}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not send this message.");
    appendChatMessage(data.message);
    input.value = "";
  } catch (error) {
    errorLabel.textContent = error instanceof TypeError ? "Could not reach the game server." : error.message;
  } finally {
    button.disabled = false;
  }
});

window.addEventListener("pagehide", () => {
  roomIsActive = false;
  if (roomPollTimer) window.clearInterval(roomPollTimer);
  if (roomJoined) {
    fetch(`/api/room/${encodeURIComponent(requestedId || "cloudtop")}/leave`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      keepalive: true
    }).catch(error => console.error("Could not leave the BloxRox game room cleanly.", error));
  }
});
