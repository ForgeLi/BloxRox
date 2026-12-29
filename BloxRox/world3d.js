import * as THREE from "three";
import { GLTFLoader } from "./vendor/addons/GLTFLoader.js";

const WORLD_SIZE = 8;
const views = new WeakMap();

function makeFallbackAvatar() {
  const avatar = new THREE.Group();
  const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.48), material("#536dfe"));
  torso.position.y = 1.05;
  avatar.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), material("#f4c18b"));
  head.position.y = 1.9;
  avatar.add(head);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.68, 0.4), material("#3153aa"));
    leg.position.set(side * 0.23, 0.36, 0);
    leg.name = side > 0 ? "Right Leg" : "Left Leg";
    avatar.add(leg);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.4), material("#e2b275"));
    arm.position.set(side * 0.62, 1.08, 0);
    arm.name = side > 0 ? "Right Arm" : "Left Arm";
    avatar.add(arm);
  }
  avatar.traverse(object => {
    if (object.isMesh) object.castShadow = true;
  });
  return avatar;
}

function makeHairAccessory() {
  const hair = new THREE.Group();
  const brown = new THREE.MeshStandardMaterial({ color: "#4b2d1f", roughness: 0.88 });
  const dark = new THREE.MeshStandardMaterial({ color: "#17191d", roughness: 0.8 });
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.66), brown);
  crown.position.set(0, 1.94, -0.015);
  hair.add(crown);
  const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.16), brown);
  fringe.position.set(0, 1.84, -0.245);
  hair.add(fringe);
  const headband = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 0.7), dark);
  headband.position.set(0, 1.78, 0);
  hair.add(headband);
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.2), brown);
    lock.position.set(side * 0.27, 1.83, -0.18);
    hair.add(lock);
  }
  return hair;
}

function mountView({ canvas, mode, blocks, appearance = {}, onChange, onError, onStatus }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#91c8ee");
  scene.fog = new THREE.Fog("#c8e3f2", 28, 62);
  const camera = new THREE.PerspectiveCamera(54, 1, 0.1, 120);
  const ambient = new THREE.HemisphereLight("#f4fbff", "#597455", 2.1);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight("#fff5db", 3);
  sun.position.set(-7, 15, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -14;
  sun.shadow.camera.right = 14;
  sun.shadow.camera.top = 14;
  sun.shadow.camera.bottom = -14;
  scene.add(sun);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshStandardMaterial({ color: "#78b8cf", roughness: 0.35 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.72;
  water.receiveShadow = true;
  scene.add(water);

  const island = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.5, 16),
    [
      new THREE.MeshStandardMaterial({ color: "#66513e", roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: "#66513e", roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: "#81ba76", roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: "#66513e", roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: "#66513e", roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: "#66513e", roughness: 1 })
    ]
  );
  island.position.y = -0.25;
  island.receiveShadow = true;
  island.castShadow = true;
  scene.add(island);

  const grid = new THREE.GridHelper(WORLD_SIZE, WORLD_SIZE, "#87aa87", "#a9c5a1");
  grid.position.y = 0.013;
  grid.material.transparent = true;
  grid.material.opacity = 0.38;
  scene.add(grid);

  const editorPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide })
  );
  editorPlane.rotation.x = -Math.PI / 2;
  editorPlane.position.y = 0.025;
  scene.add(editorPlane);

  const treeMaterials = [
    new THREE.MeshStandardMaterial({ color: "#806044", roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: "#439365", roughness: 1 })
  ];
  for (const [x, z] of [[-6.2, -6.2], [6.2, -6.2], [-6.2, 6.2], [6.2, 6.2]]) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.5, 7), treeMaterials[0]);
    trunk.position.y = 0.75;
    trunk.castShadow = true;
    tree.add(trunk);
    for (let tier = 0; tier < 3; tier++) {
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(1.05 - tier * 0.18, 1.45, 7),
        treeMaterials[1]
      );
      crown.position.y = 1.65 + tier * 0.55;
      crown.castShadow = true;
      tree.add(crown);
    }
    tree.position.set(x, 0, z);
    scene.add(tree);
  }

  const blockGroup = new THREE.Group();
  scene.add(blockGroup);
  const blockGeometry = new THREE.BoxGeometry(0.98, 0.98, 0.98);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const keys = new Set();
  const player = new THREE.Group();
  player.position.set(-5.2, 0, 0);
  player.visible = mode === "play";
  scene.add(player);
  player.add(makeHairAccessory());
  const remotePlayers = new Map();
  const playerShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.52, 24),
    new THREE.MeshBasicMaterial({ color: "#315c3a", transparent: true, opacity: 0.3, depthWrite: false })
  );
  playerShadow.rotation.x = -Math.PI / 2;
  playerShadow.position.y = 0.025;
  playerShadow.renderOrder = 1;
  scene.add(playerShadow);
  let rigRoot = makeFallbackAvatar();
  let rigBaseY = rigRoot.position.y;
  let animatedLimbs = [];
  let avatarAppearance = {
    outfit: /^#[\da-f]{6}$/i.test(appearance.outfit || "") ? appearance.outfit : "#466fd0",
    face: ["smile", "happy", "cool", "sleepy", "surprised", "neutral"].includes(appearance.face) ? appearance.face : "smile"
  };
  let faceDecal = new THREE.Group();
  faceDecal.position.set(0, 1.58, -0.34);
  player.add(faceDecal);
  const oppositeFaceDecal = new THREE.Group();
  oppositeFaceDecal.position.set(0, 1.58, 0.34);
  player.add(oppositeFaceDecal);
  let grounded = true;
  player.add(rigRoot);
  let yaw = 0;
  let pitch = 0.43;
  let distance = 10.5;
  let tool = "place";
  let color = "#f2bc64";
  let active = true;
  let dragging = false;
  let didDrag = false;
  let lastPointer = null;
  let jumpVelocity = 0;
  let previousTime = 0;
  let currentMode = mode;
  let latestBlocks = [];
  let callbacks = { onChange, onError, onStatus };

  const drawPixelFace = face => {
    faceDecal.clear();
    oppositeFaceDecal.clear();
    const material = new THREE.MeshBasicMaterial({ color: "#20242b" });
    const pixel = new THREE.BoxGeometry(0.055, 0.055, 0.035);
    const patterns = {
      smile: [[1, 1], [5, 1], [2, 3], [3, 4], [4, 3]],
      happy: [[1, 1], [5, 1], [1, 3], [2, 4], [3, 4], [4, 4], [5, 3]],
      cool: [[1, 1], [2, 1], [4, 1], [5, 1], [3, 4]],
      sleepy: [[1, 1], [5, 1], [2, 4], [3, 4], [4, 4]],
      surprised: [[1, 1], [5, 1], [3, 3], [3, 4]],
      neutral: [[1, 1], [5, 1], [2, 4], [3, 4], [4, 4]]
    };
    for (const [column, row] of patterns[face] || patterns.smile) {
      const mesh = new THREE.Mesh(pixel, material);
      mesh.position.set((column - 3) * 0.055, (2 - row) * 0.055, 0);
      faceDecal.add(mesh);
      oppositeFaceDecal.add(mesh.clone());
    }
  };
  drawPixelFace(avatarAppearance.face);

  const createRemoteAvatar = appearance => {
    const remote = new THREE.Group();
    const outfit = /^#[\da-f]{6}$/i.test(appearance?.outfit || "") ? appearance.outfit : "#466fd0";
    const fabric = new THREE.MeshStandardMaterial({ color: outfit, roughness: 0.82 });
    const skin = new THREE.MeshStandardMaterial({ color: "#f2c487", roughness: 0.88 });
    const dark = new THREE.MeshBasicMaterial({ color: "#20242b" });
    const addBox = (size, material, position) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
      mesh.position.set(...position);
      mesh.castShadow = true;
      remote.add(mesh);
      return mesh;
    };
    addBox([0.82, 0.9, 0.46], fabric, [0, 1.05, 0]);
    addBox([0.62, 0.62, 0.62], skin, [0, 1.72, 0]);
    for (const side of [-1, 1]) {
      addBox([0.28, 0.75, 0.38], fabric, [side * 0.55, 1.08, 0]);
      addBox([0.3, 0.62, 0.4], fabric, [side * 0.22, 0.31, 0]);
    }
    const facePatterns = {
      smile: [[1, 1], [5, 1], [2, 3], [3, 4], [4, 3]],
      happy: [[1, 1], [5, 1], [1, 3], [2, 4], [3, 4], [4, 4], [5, 3]],
      cool: [[1, 1], [2, 1], [4, 1], [5, 1], [3, 4]],
      sleepy: [[1, 1], [5, 1], [2, 4], [3, 4], [4, 4]],
      surprised: [[1, 1], [5, 1], [3, 3], [3, 4]],
      neutral: [[1, 1], [5, 1], [2, 4], [3, 4], [4, 4]]
    };
    for (const [column, row] of facePatterns[appearance?.face] || facePatterns.smile) {
      for (const faceZ of [-0.325, 0.325]) {
        addBox([0.055, 0.055, 0.035], dark, [(column - 3) * 0.055, 1.72 + (2 - row) * 0.055, faceZ]);
      }
    }
    remote.add(makeHairAccessory());
    return remote;
  };

  const setRemotePlayers = players => {
    const activeIds = new Set(players.map(item => item.id));
    for (const [id, remote] of remotePlayers) {
      if (activeIds.has(id)) continue;
      scene.remove(remote);
      remote.traverse(object => {
        if (!object.isMesh) return;
        object.geometry.dispose();
        if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
        else object.material.dispose();
      });
      remotePlayers.delete(id);
    }
    for (const item of players) {
      if (!item.id || !item.position) continue;
      let remote = remotePlayers.get(item.id);
      if (!remote) {
        remote = createRemoteAvatar(item.avatar);
        remote.userData.targetPosition = new THREE.Vector3();
        remote.userData.targetRotation = 0;
        remotePlayers.set(item.id, remote);
        scene.add(remote);
      }
      remote.userData.targetPosition.set(
        THREE.MathUtils.clamp(item.position.x, -7.3, 7.3),
        THREE.MathUtils.clamp(item.position.y, 0, 12),
        THREE.MathUtils.clamp(item.position.z, -7.3, 7.3)
      );
      remote.userData.targetRotation = Number.isFinite(item.position.rotation) ? item.position.rotation : 0;
    }
  };

  const refreshBlocks = nextBlocks => {
    for (const child of blockGroup.children) {
      blockGroup.remove(child);
      child.material.dispose();
    }
    latestBlocks = nextBlocks.map(block => ({ ...block }));
    for (const block of latestBlocks) {
      if (!Number.isInteger(block.x) || !Number.isInteger(block.y) ||
          !Number.isInteger(block.z) || block.x < 0 || block.x >= WORLD_SIZE ||
          block.y < 0 || block.y >= WORLD_SIZE || block.z < 1 || block.z > 12) continue;
      const mesh = new THREE.Mesh(
        blockGeometry,
        new THREE.MeshStandardMaterial({ color: block.color || color, roughness: 0.68 })
      );
      mesh.position.set(block.x - (WORLD_SIZE - 1) / 2, block.z - 0.5, block.y - (WORLD_SIZE - 1) / 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.block = block;
      blockGroup.add(mesh);
    }
  };
  refreshBlocks(blocks);

  const paintAvatar = () => {
    const outfit = new THREE.Color(avatarAppearance.outfit);
    const outfitTints = new Map([
      ["torso", outfit],
      ["rightarm", outfit.clone().lerp(new THREE.Color("#ffffff"), 0.13)],
      ["leftarm", outfit.clone().lerp(new THREE.Color("#ffffff"), 0.13)],
      ["rightleg", outfit.clone().multiplyScalar(0.7)],
      ["leftleg", outfit.clone().multiplyScalar(0.7)],
      ["headgeo", new THREE.Color("#f2c487")]
    ]);
    const normalizeName = name => name.toLowerCase().replace(/[^a-z]/g, "");
    const normalizedColors = new Map([...outfitTints].map(([name, tint]) => [name, tint.getHexString()]));
    const ancestors = object => {
      const names = [];
      for (let current = object; current && current !== rigRoot.parent; current = current.parent) {
        names.push(normalizeName(current.name || ""));
        if (current === rigRoot) break;
      }
      return names;
    };
    rigRoot.traverse(object => {
      if (!object.isMesh) return;
      const names = ancestors(object);
      const tint = names.map(name => normalizedColors.get(name)).find(Boolean);
      if (!tint) return;
      const makeMaterial = () => new THREE.MeshStandardMaterial({
          color: `#${tint}`,
          emissive: `#${tint}`,
          emissiveIntensity: 0.14,
          roughness: 0.82
        });
      object.material = Array.isArray(object.material)
        ? object.material.map(makeMaterial)
        : makeMaterial();
    });
  };

  const playerRadius = 0.34;
  const playerHeight = 1.9;
  const treeCenters = [[-6.2, -6.2], [6.2, -6.2], [-6.2, 6.2], [6.2, 6.2]];
  const overlapsBlock = (x, z) => latestBlocks.some(block =>
    Math.abs(x - (block.x - (WORLD_SIZE - 1) / 2)) < 0.43 &&
    Math.abs(z - (block.y - (WORLD_SIZE - 1) / 2)) < 0.43
  );
  const supportHeightAt = (x, z, maxHeight) => {
    let support = 0;
    for (const block of latestBlocks) {
      const top = block.z;
      if (top > maxHeight + 0.03) continue;
      if (Math.abs(x - (block.x - (WORLD_SIZE - 1) / 2)) <= 0.42 &&
          Math.abs(z - (block.y - (WORLD_SIZE - 1) / 2)) <= 0.42) {
        support = Math.max(support, top);
      }
    }
    return support;
  };
  const canOccupy = (x, z, baseY) => {
    if (x < -7.3 || x > 7.3 || z < -7.3 || z > 7.3) return false;
    for (const [treeX, treeZ] of treeCenters) {
      if (baseY < 3.4 && baseY + playerHeight > 0) {
        const dx = x - treeX;
        const dz = z - treeZ;
        if (dx * dx + dz * dz < (1.05 + playerRadius) ** 2) return false;
      }
    }
    for (const block of latestBlocks) {
      const top = block.z;
      const bottom = top - 1;
      const verticalOverlap = baseY < top - 0.025 && baseY + playerHeight > bottom + 0.025;
      if (!verticalOverlap) continue;
      const blockX = block.x - (WORLD_SIZE - 1) / 2;
      const blockZ = block.y - (WORLD_SIZE - 1) / 2;
      const nearestX = THREE.MathUtils.clamp(x, blockX - 0.49, blockX + 0.49);
      const nearestZ = THREE.MathUtils.clamp(z, blockZ - 0.49, blockZ + 0.49);
      if ((x - nearestX) ** 2 + (z - nearestZ) ** 2 < playerRadius ** 2) return false;
    }
    return true;
  };

  const loader = new GLTFLoader();
  loader.load(
    "assets/roblox_rig.gltf",
    gltf => {
      const model = gltf.scene;
      const normalizeName = name => name.toLowerCase().replace(/[^a-z]/g, "");
      const outfit = new THREE.Color(avatarAppearance.outfit);
      const partColors = new Map([
        ["torso", outfit],
        ["rightarm", outfit.clone().lerp(new THREE.Color("#ffffff"), 0.13)],
        ["leftarm", outfit.clone().lerp(new THREE.Color("#ffffff"), 0.13)],
        ["rightleg", outfit.clone().multiplyScalar(0.7)],
        ["leftleg", outfit.clone().multiplyScalar(0.7)],
        ["headgeo", new THREE.Color("#f2c487")]
      ]);
      const ancestors = object => {
        const names = [];
        for (let current = object; current && current !== model.parent; current = current.parent) {
          names.push(current.name || "");
          if (current === model) break;
        }
        return names;
      };
      const findPart = name => {
        let part = null;
        const normalized = normalizeName(name);
        model.traverse(object => {
          if (!part && normalizeName(object.name || "") === normalized) part = object;
        });
        return part;
      };
      model.traverse(object => {
        if (!object.isMesh) return;
        const names = ancestors(object);
        if (names.some(name => /_Att$/i.test(name))) {
          object.visible = false;
          return;
        }
        object.castShadow = false;
        object.receiveShadow = false;
        const tint = names.map(normalizeName).map(name => partColors.get(name)).find(Boolean);
        const tintMaterial = material => {
          if (tint) {
            return new THREE.MeshStandardMaterial({
              color: tint,
              emissive: tint,
              emissiveIntensity: 0.14,
              roughness: 0.82
            });
          }
          const copy = material.clone();
          copy.vertexColors = false;
          if (names.some(name => normalizeName(name) === "roblox")) {
            copy.color.set("#ffffff");
            copy.side = THREE.DoubleSide;
          }
          copy.needsUpdate = true;
          return copy;
        };
        object.material = Array.isArray(object.material)
          ? object.material.map(tintMaterial)
          : tintMaterial(object.material);
      });
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const scale = size.y > 0 ? 1.95 / size.y : 1;
      model.scale.setScalar(scale);
      model.position.set(
        -((bounds.min.x + bounds.max.x) / 2) * scale,
        -bounds.min.y * scale,
        -((bounds.min.z + bounds.max.z) / 2) * scale
      );
      animatedLimbs = [
        { limb: findPart("Right Arm"), direction: 1, amount: 0.32 },
        { limb: findPart("Left Arm"), direction: -1, amount: 0.32 },
        { limb: findPart("Right Leg"), direction: -1, amount: 0.24 },
        { limb: findPart("Left Leg"), direction: 1, amount: 0.24 }
      ].filter(item => item.limb);
      model.updateMatrixWorld(true);
      const groundedBounds = new THREE.Box3().setFromObject(model);
      model.position.y -= groundedBounds.min.y;
      rigBaseY = model.position.y;
      player.remove(rigRoot);
      rigRoot = model;
      player.add(rigRoot);
      paintAvatar();
    },
    undefined,
    error => {
      console.error("Could not load the supplied BloxRox player rig.", error);
      callbacks.onError?.("The supplied player model could not load; a simple 3D avatar is being used instead.");
    }
  );

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  window.addEventListener("resize", resize);
  resize();

  const renderFrame = time => {
    if (!active) return;
    const delta = Math.min((time - (previousTime || time)) / 1000, 0.05);
    previousTime = time;
    if (currentMode === "play") {
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const movement = new THREE.Vector3();
      if (keys.has("KeyW") || keys.has("ArrowUp")) movement.add(forward);
      if (keys.has("KeyS") || keys.has("ArrowDown")) movement.sub(forward);
      if (keys.has("KeyD") || keys.has("ArrowRight")) movement.add(right);
      if (keys.has("KeyA") || keys.has("ArrowLeft")) movement.sub(right);
      const groundedHeight = supportHeightAt(player.position.x, player.position.z, player.position.y + 0.03);
      grounded = player.position.y <= groundedHeight + 0.025 && jumpVelocity === 0;
      if (keys.has("Space") && grounded) {
        jumpVelocity = 6.5;
        grounded = false;
      }
      if (movement.lengthSq()) {
        movement.normalize().multiplyScalar(5 * delta);
        const steps = Math.max(1, Math.ceil(movement.length() / 0.16));
        const stepX = movement.x / steps;
        const stepZ = movement.z / steps;
        let movedX = 0;
        let movedZ = 0;
        for (let index = 0; index < steps; index++) {
          if (canOccupy(player.position.x + stepX, player.position.z, player.position.y)) {
            player.position.x += stepX;
            movedX += stepX;
          }
          if (canOccupy(player.position.x, player.position.z + stepZ, player.position.y)) {
            player.position.z += stepZ;
            movedZ += stepZ;
          }
        }
        movement.set(movedX, 0, movedZ);
        if (movement.lengthSq()) player.rotation.y = Math.atan2(movement.x, movement.z);
      }
      if (jumpVelocity !== 0 || player.position.y > groundedHeight + 0.025) {
        const previousY = player.position.y;
        player.position.y += jumpVelocity * delta;
        jumpVelocity -= 15 * delta;
        const support = supportHeightAt(player.position.x, player.position.z, previousY);
        if (player.position.y <= support && jumpVelocity <= 0) {
          player.position.y = support;
          jumpVelocity = 0;
          grounded = true;
        }
      }
      if (player.position.y < 0) {
        player.position.y = 0;
        jumpVelocity = 0;
        grounded = true;
      }
      const isWalking = movement.lengthSq() > 0;
      const walkCycle = Math.sin(time * 0.012);
      const walkBob = isWalking ? Math.abs(walkCycle) * 0.035 : Math.sin(time * 0.0015) * 0.008;
      rigRoot.position.y = rigBaseY + walkBob;
      rigRoot.rotation.z = isWalking ? Math.sin(time * 0.012) * 0.018 : Math.sin(time * 0.0015) * 0.006;
      for (const { limb, direction, amount } of animatedLimbs) {
        limb.rotation.x = (isWalking ? walkCycle * amount : Math.sin(time * 0.0015) * 0.012) * direction;
      }
      for (const remote of remotePlayers.values()) {
        remote.position.lerp(remote.userData.targetPosition, Math.min(1, delta * 8));
        remote.rotation.y = remote.userData.targetRotation;
      }
      const target = player.position.clone().add(new THREE.Vector3(0, 1.05, 0));
      playerShadow.position.x = player.position.x;
      playerShadow.position.z = player.position.z;
      playerShadow.material.opacity = Math.max(0.08, 0.3 - player.position.y * 0.08);
      const horizontal = Math.cos(pitch) * distance;
      camera.position.set(
        target.x + Math.sin(yaw) * horizontal,
        target.y + Math.sin(pitch) * distance,
        target.z + Math.cos(yaw) * horizontal
      );
      camera.lookAt(target);
    } else {
      const horizontal = Math.cos(pitch) * distance;
      camera.position.set(Math.sin(yaw) * horizontal, Math.sin(pitch) * distance, Math.cos(yaw) * horizontal);
      camera.lookAt(0, 0.5, 0);
    }
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(renderFrame);

  const onPointerDown = event => {
    if (event.button !== 0) return;
    dragging = true;
    didDrag = false;
    lastPointer = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = event => {
    if (!dragging || !lastPointer) return;
    const dx = event.clientX - lastPointer.x;
    const dy = event.clientY - lastPointer.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) didDrag = true;
    yaw -= dx * 0.006;
    pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, 0.12, 1.15);
    lastPointer = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = event => {
    if (!dragging) return;
    dragging = false;
    lastPointer = null;
    if (!didDrag) handleSceneClick(event);
  };
  const handleSceneClick = event => {
    if (currentMode !== "studio") return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    if (tool === "erase") {
      const hit = raycaster.intersectObjects(blockGroup.children, false)[0];
      if (!hit) return;
      const removed = hit.object.userData.block;
      const index = latestBlocks.findIndex(block => block.x === removed.x && block.y === removed.y && block.z === removed.z);
      if (index >= 0) {
        const nextBlocks = latestBlocks.slice();
        nextBlocks.splice(index, 1);
        refreshBlocks(nextBlocks);
        callbacks.onChange?.(nextBlocks);
      }
      return;
    }
    const hit = raycaster.intersectObject(editorPlane, false)[0];
    if (!hit) return;
    const x = Math.round(hit.point.x + (WORLD_SIZE - 1) / 2);
    const y = Math.round(hit.point.z + (WORLD_SIZE - 1) / 2);
    if (x < 0 || x >= WORLD_SIZE || y < 0 || y >= WORLD_SIZE) return;
    const stack = latestBlocks.filter(block => block.x === x && block.y === y);
    const level = stack.reduce((highest, block) => Math.max(highest, block.z), 0) + 1;
    if (level > 12) {
      callbacks.onStatus?.("That block stack is at the 12-block height limit.");
      return;
    }
    const nextBlocks = [...latestBlocks, { x, y, z: level, color }];
    refreshBlocks(nextBlocks);
    callbacks.onChange?.(nextBlocks);
  };
  const onWheel = event => {
    distance = THREE.MathUtils.clamp(distance + Math.sign(event.deltaY) * 0.9, 5, 22);
    event.preventDefault();
  };
  const onKeyDown = event => {
    if (!active || currentMode !== "play") return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const key = event.code;
    if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(key)) {
      keys.add(key);
      event.preventDefault();
    }
  };
  const onKeyUp = event => keys.delete(event.code);
  const clearKeys = () => keys.clear();

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", clearKeys);

  const api = {
    configure(options) {
      currentMode = options.mode;
      callbacks = {
        onChange: options.onChange,
        onError: options.onError,
        onStatus: options.onStatus
      };
      player.visible = currentMode === "play";
      refreshBlocks(options.blocks || []);
      if (options.appearance) {
        avatarAppearance = { ...avatarAppearance, ...options.appearance };
        drawPixelFace(avatarAppearance.face);
        paintAvatar();
      }
    },
    setBlocks: refreshBlocks,
    setRemotePlayers,
    getPosition() {
      return { x: player.position.x, y: player.position.y, z: player.position.z, rotation: player.rotation.y };
    },
    setColor(value) { color = value; },
    setTool(value) { tool = value; },
    rotate() { yaw += Math.PI / 2; },
    resume() {
      active = true;
      previousTime = 0;
      resize();
      renderer.setAnimationLoop(renderFrame);
    },
    pause() {
      active = false;
      keys.clear();
      renderer.setAnimationLoop(null);
    }
  };
  return api;
}

export function mountBloxRox3D(options) {
  let view = views.get(options.canvas);
  if (!view) {
    view = mountView(options);
    views.set(options.canvas, view);
  } else {
    view.configure(options);
  }
  return view;
}

window.BloxRox3D = { mount: mountBloxRox3D };
