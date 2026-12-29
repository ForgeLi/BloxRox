import { mountBloxRox3D } from "./world3d.js?v=9";

const storageKey = "bloxrox.games.v1";
const errorLabel = document.querySelector("#studio-error");
const statusLabel = document.querySelector("#studio-status");
const titleInput = document.querySelector("#studio-title");
let projects = [];
let project;
let view;
let activeColor = "#f2bc64";
let activeTool = "place";

function showError(message) {
  errorLabel.textContent = message;
  errorLabel.hidden = false;
}

function readProjects() {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (!Array.isArray(saved)) throw new Error("Saved projects have an invalid format.");
  return saved;
}

function persistProjects() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(projects));
    statusLabel.textContent = "Saved in this browser";
    errorLabel.hidden = true;
    return true;
  } catch (error) {
    console.error("Could not save this BloxRox Studio project.", error);
    statusLabel.textContent = "Save failed";
    showError("Could not save this project. Browser storage may be full.");
    return false;
  }
}

function makeProject(title) {
  return {
    id: `studio-${Date.now()}`,
    title,
    description: "A world built in BloxRox Studio.",
    category: "Adventure",
    players: 1,
    creator: "you",
    glyph: "✦",
    colors: ["#614b9c", "#c17db4"],
    badge: "NEW",
    createdByPlayer: true,
    world: []
  };
}

try {
  projects = readProjects();
  const requestedId = new URLSearchParams(location.search).get("id");
  project = projects.find(item => item.id === requestedId) || projects[0];
  if (requestedId && !projects.some(item => item.id === requestedId)) {
    statusLabel.textContent = "Project not found; opened your first project.";
  }
  if (!project) {
    project = makeProject("My first experience");
    projects.unshift(project);
    persistProjects();
  }
} catch (error) {
  console.error("Could not load BloxRox Studio projects.", error);
  showError("Saved projects could not be read. Clear this site's local storage and reopen Studio.");
  project = makeProject("My first experience");
  projects = [project];
}

function updateProjectHeader() {
  titleInput.value = project.title;
  document.title = `${project.title} · BloxRox Studio`;
  document.querySelector("#play-project").href = `game.html?id=${encodeURIComponent(project.id)}`;
}

function setProjectBlocks(blocks) {
  project.world = blocks.map(block => ({ ...block }));
  statusLabel.textContent = `${blocks.length} block${blocks.length === 1 ? "" : "s"} · saving…`;
  persistProjects();
}

updateProjectHeader();
try {
  view = mountBloxRox3D({
    canvas: document.querySelector("#studio-canvas"),
    mode: "studio",
    blocks: Array.isArray(project.world) ? project.world : [],
    onChange: setProjectBlocks,
    onError: showError,
    onStatus: message => { statusLabel.textContent = message; }
  });
  view.resume();
} catch (error) {
  console.error("Could not start BloxRox Studio.", error);
  showError("The 3D Studio viewport could not start. Check that WebGL is enabled in your browser.");
}

titleInput.addEventListener("input", () => {
  project.title = titleInput.value.trim() || "Untitled experience";
  updateProjectHeader();
});
titleInput.addEventListener("change", persistProjects);
document.querySelector("#save-project").addEventListener("click", () => {
  project.title = titleInput.value.trim() || "Untitled experience";
  updateProjectHeader();
  persistProjects();
});
document.querySelector("#new-project").addEventListener("click", () => {
  const title = window.prompt("Name your new experience", "Untitled experience");
  if (title === null) return;
  const nextProject = makeProject(title.trim() || "Untitled experience");
  projects.unshift(nextProject);
  project = nextProject;
  updateProjectHeader();
  view?.setBlocks([]);
  history.replaceState(null, "", `studio.html?id=${encodeURIComponent(project.id)}`);
  persistProjects();
});
document.querySelectorAll("[data-color]").forEach(button => {
  button.addEventListener("click", () => {
    activeColor = button.dataset.color;
    view?.setColor(activeColor);
    document.querySelectorAll("[data-color]").forEach(item => item.classList.toggle("selected", item === button));
  });
});
document.querySelectorAll("[data-tool]").forEach(button => {
  button.addEventListener("click", () => {
    activeTool = button.dataset.tool;
    view?.setTool(activeTool);
    document.querySelectorAll("[data-tool]").forEach(item => item.classList.toggle("selected", item === button));
    statusLabel.textContent = activeTool === "erase" ? "Erase tool selected" : "Place block tool selected";
  });
});
