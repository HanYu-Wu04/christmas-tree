import * as T from "three";

const turn = Math.PI * 2;

function roundedOutline(path, width, height, radius) {
  const x = width / 2,
    y = height / 2;
  path.moveTo(-x + radius, -y);
  path.lineTo(x - radius, -y);
  path.quadraticCurveTo(x, -y, x, -y + radius);
  path.lineTo(x, y - radius);
  path.quadraticCurveTo(x, y, x - radius, y);
  path.lineTo(-x + radius, y);
  path.quadraticCurveTo(-x, y, -x, y - radius);
  path.lineTo(-x, -y + radius);
  path.quadraticCurveTo(-x, -y, -x + radius, -y);
  return path;
}

function metalRing(width, height, opening, depth, bevel, z) {
  const shape = roundedOutline(new T.Shape(), width, height, 0.044);
  shape.holes.push(roundedOutline(new T.Path(), opening, opening, 0.024));
  const ring = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 4,
  });
  ring.translate(0, 0, z);
  return ring;
}

// 专供相框使用的反射环境：暖主光 + 冷补光 + 细长灯条，金属边缘才会有锐利高光
function frameEnvironment(renderer) {
  const pmrem = new T.PMREMGenerator(renderer);
  const studio = new T.Scene();
  studio.background = new T.Color("#0a111c");
  const panel = (width, height, position, color, power) => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshBasicMaterial({
        color: new T.Color(color).multiplyScalar(power),
        side: T.DoubleSide,
      }),
    );
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  panel(7.2, 3.4, [-4.6, 2.7, 5.4], "#fff2d8", 1.8);
  panel(4.4, 5.6, [5.1, 0.9, 4.4], "#cfe2ff", 1.35);
  panel(0.62, 7.4, [-1.1, 3.4, -4.9], "#ffffff", 3.2);
  panel(0.34, 6.2, [3.6, -1.4, -3.8], "#ffe4b4", 2.8);
  panel(6.4, 1.1, [0, -3.9, 2.7], "#ffd6a1", 2.8);
  const texture = pmrem.fromScene(studio, 0.015).texture;
  studio.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
  pmrem.dispose();
  return texture;
}

// 细密横向拉丝，让平面反射带一点真实金属的粗糙感
function brushedMetal() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d");
  context.fillStyle = "#8f8f8f";
  context.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const value = 95 + Math.floor(Math.random() * 110);
    context.fillStyle = `rgba(${value},${value},${value},.22)`;
    context.fillRect(0, Math.random() * 512, 512, 1);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function metalFrame(envMap, brushed) {
  const rail = metalRing(1.34, 1.34, 1.182, 0.102, 0.025, -0.052);
  const lip = metalRing(1.208, 1.208, 1.154, 0.02, 0.008, 0.054);
  const plate = new T.BoxGeometry(1.196, 1.196, 0.087);
  const artPlane = new T.PlaneGeometry(1.159, 1.159);
  const gold = new T.MeshPhysicalMaterial({
    color: "#d8b27e",
    metalness: 0.92,
    roughness: 0.46,
    roughnessMap: brushed,
    envMap,
    envMapIntensity: 1.45,
    clearcoat: 0.28,
    clearcoatRoughness: 0.22,
  });
  const polished = new T.MeshPhysicalMaterial({
    color: "#ead8b5",
    metalness: 0.9,
    roughness: 0.24,
    envMap,
    envMapIntensity: 1.7,
  });
  const backing = new T.MeshStandardMaterial({
    color: "#292e34",
    metalness: 0.82,
    roughness: 0.46,
    envMap,
    envMapIntensity: 0.9,
  });
  const sealPoints = [];
  for (let arm = 0; arm < 6; arm++) {
    const angle = (arm * turn) / 6 + Math.PI / 2;
    const x = Math.cos(angle),
      y = Math.sin(angle);
    sealPoints.push(0, 0, -0.046, x * 0.135, y * 0.135, -0.046);
    sealPoints.push(
      x * 0.086,
      y * 0.086,
      -0.046,
      x * 0.114 - y * 0.036,
      y * 0.114 + x * 0.036,
      -0.046,
    );
    sealPoints.push(
      x * 0.086,
      y * 0.086,
      -0.046,
      x * 0.114 + y * 0.036,
      y * 0.114 - x * 0.036,
      -0.046,
    );
  }
  const seal = new T.BufferGeometry();
  seal.setAttribute("position", new T.Float32BufferAttribute(sealPoints, 3));
  const engraving = new T.LineBasicMaterial({
    color: "#ad9471",
    transparent: true,
    opacity: 0.75,
  });

  return {
    make() {
      const pivot = new T.Group();
      const box = new T.Mesh(plate, backing);
      const art = new T.Mesh(
        artPlane,
        new T.MeshBasicMaterial({
          color: "#b5ac95",
          toneMapped: false,
          fog: false,
        }),
      );
      art.position.z = 0.053;
      pivot.add(
        new T.Mesh(rail, gold),
        new T.Mesh(lip, polished),
        box,
        new T.LineSegments(seal, engraving),
        art,
      );
      return { pivot, box, art };
    },
    dispose() {
      for (const resource of [
        rail,
        lip,
        plate,
        artPlane,
        seal,
        gold,
        polished,
        backing,
        engraving,
        brushed,
        envMap,
      ])
        resource.dispose();
    },
  };
}

function captionTexture(text, anisotropy) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1;
  let context = canvas.getContext("2d");
  context.font = '600 84px "Noto Serif SC", "Songti SC", serif';
  const lines = [];
  let line = "";
  for (const character of [...text.trim()]) {
    if (character === "\n") {
      lines.push(line);
      line = "";
      continue;
    }
    const next = line + character;
    if (context.measureText(next).width > 1800 && line) {
      lines.push(line);
      line = character;
    } else line = next;
  }
  if (line || !lines.length) lines.push(line);
  canvas.height = Math.max(296, 108 + lines.length * 116);
  context = canvas.getContext("2d");
  context.fillStyle = "rgba(5, 17, 26, .94)";
  context.beginPath();
  context.roundRect(16, 16, 2016, canvas.height - 32, 60);
  context.fill();
  context.strokeStyle = "rgba(242, 207, 157, .62)";
  context.lineWidth = 8;
  context.stroke();
  context.fillStyle = "#fff2d8";
  context.font = '600 84px "Noto Serif SC", "Songti SC", serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  const lineHeight = 116;
  const firstLineY = (canvas.height - (lines.length - 1) * lineHeight) / 2;
  lines.forEach((value, index) =>
    context.fillText(value, 1024, firstLineY + index * lineHeight),
  );
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  texture.magFilter = T.LinearFilter;
  return {
    texture,
    height: Math.min(0.66, (1.46 * canvas.height) / canvas.width),
  };
}

export function makeGallery(reduce, renderer, onAutoEnd = () => {}) {
  const root = new T.Group();
  const cards = new Map();
  const ray = new T.Raycaster();
  const pointer = new T.Vector2(),
    anchor = new T.Vector2();
  const releasePoint = new T.Vector2();
  const desired = new T.Vector3(),
    preview = new T.Vector3();
  const facing = new T.Quaternion(),
    desiredRotation = new T.Quaternion(),
    pitch = new T.Quaternion();
  const up = new T.Vector3(0, 1, 0);
  const envMap = frameEnvironment(renderer);
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const frameModel = metalFrame(envMap, brushedMetal());
  const loader = new T.TextureLoader();
  const results = [];
  let hitTargets = [],
    hovered = null,
    grabbed = null,
    tapped = null,
    selected = null;
  let grabbedByHand = false,
    releasedPhoto = null,
    pinchLostAt = null;
  let holdClock = 0;
  let nextPosition = 0;
  let autoActive = false,
    autoQueue = [],
    autoIndex = -1,
    autoSelected = null,
    autoNextAt = 0;
  let manualCompleteAt = null,
    completed = false;

  function shuffledCards() {
    const queue = [...cards.keys()];
    for (let index = queue.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [queue[index], queue[swap]] = [queue[swap], queue[index]];
    }
    return queue;
  }

  function finishGallery() {
    if (completed) return;
    completed = true;
    autoActive = false;
    autoSelected = null;
    manualCompleteAt = null;
    onAutoEnd();
  }

  function setAuto(active) {
    autoActive = active;
    if (!active) return;
    if (
      completed ||
      !autoQueue.length ||
      autoIndex < 0 ||
      autoIndex >= autoQueue.length
    ) {
      autoQueue = shuffledCards();
      autoIndex = 0;
      completed = false;
    }
    autoSelected = autoQueue[autoIndex] ?? null;
    autoNextAt = holdClock + 6;
    tapped = null;
    if (!autoSelected) {
      finishGallery();
    }
  }

  function stepAuto(direction) {
    if (!autoQueue.length) {
      autoQueue = shuffledCards();
      autoIndex = 0;
    }
    if (!autoQueue.length) return;
    autoActive = false;
    autoIndex = T.MathUtils.clamp(
      autoIndex + direction,
      0,
      autoQueue.length - 1,
    );
    autoSelected = autoQueue[autoIndex];
    autoNextAt = holdClock + 6;
    manualCompleteAt =
      direction > 0 && autoIndex === autoQueue.length - 1
        ? holdClock + 4
        : null;
    tapped = null;
  }

  function stopAuto() {
    autoActive = false;
    autoQueue = [];
    autoIndex = -1;
    autoSelected = null;
    manualCompleteAt = null;
    completed = false;
  }

  function setCaption(card, caption = "") {
    if (card.caption === caption) return;
    card.caption = caption;
    card.label.material.map?.dispose();
    if (caption.trim()) {
      const rendered = captionTexture(caption, maxAnisotropy);
      card.label.geometry.dispose();
      card.label.geometry = new T.PlaneGeometry(1.46, rendered.height);
      card.label.material.map = rendered.texture;
      card.labelHeight = rendered.height;
      card.label.position.y = -0.75 - rendered.height / 2;
    } else {
      card.label.material.map = null;
      card.labelHeight = 0;
    }
    card.label.material.needsUpdate = true;
  }

  function update(items) {
    const current = new Set(items.map((item) => item.id));
    for (const [id, card] of cards) {
      if (current.has(id)) continue;
      root.remove(card.group);
      card.art.material.map?.dispose();
      card.art.material.dispose();
      card.label.material.map?.dispose();
      card.label.material.dispose();
      card.label.geometry.dispose();
      cards.delete(id);
    }
    for (const item of items) {
      if (cards.has(item.id)) {
        setCaption(cards.get(item.id), item.caption || "");
        continue;
      }
      const index = nextPosition++;
      const angle = index * 2.399963 + 0.53;
      const radius = 8 + (Math.floor(index / 8) % 3) * 0.47;
      const home = new T.Vector3(
        Math.sin(angle) * radius,
        -3.67 + ((index * 7) % 9) * 0.6,
        Math.cos(angle) * radius,
      );
      const group = new T.Group();
      group.position.copy(home);
      group.scale.setScalar(0.87);
      const frame = frameModel.make();
      frame.box.userData.id = item.id;
      const label = new T.Mesh(
        new T.PlaneGeometry(1.46, 0.34),
        new T.MeshBasicMaterial({
          transparent: true,
          toneMapped: false,
          depthTest: false,
        }),
      );
      label.position.set(0, -0.89, 0.12);
      label.renderOrder = 20;
      label.visible = false;
      group.add(frame.pivot, label);
      root.add(group);
      const card = {
        ...frame,
        label,
        group,
        home,
        index,
        angle,
        id: item.id,
        flipTime: 1,
        caption: null,
        labelHeight: 0,
      };
      cards.set(item.id, card);
      setCaption(card, item.caption || "");
      loader.load(
        item.url,
        (texture) => {
          if (cards.get(item.id) !== card) {
            texture.dispose();
            return;
          }
          const image = texture.image;
          const canvas = document.createElement("canvas");
          const size = 1024;
          canvas.width = canvas.height = size;
          const context = canvas.getContext("2d");
          context.fillStyle = "#081721";
          context.fillRect(0, 0, size, size);
          const scale = Math.min(size / image.width, size / image.height);
          const width = image.width * scale;
          const height = image.height * scale;
          context.drawImage(
            image,
            (size - width) / 2,
            (size - height) / 2,
            width,
            height,
          );
          const fitted = new T.CanvasTexture(canvas);
          fitted.colorSpace = T.SRGBColorSpace;
          fitted.anisotropy = maxAnisotropy;
          texture.dispose();
          card.art.material.color.set("#ffffff");
          card.art.material.map = fitted;
          card.art.material.needsUpdate = true;
        },
        undefined,
        () => {},
      );
    }
    hitTargets = [...cards.values()].map((card) => card.box);
    if (!cards.has(tapped)) tapped = null;
    if (!cards.has(hovered)) hovered = null;
    if (!cards.has(grabbed)) grabbed = null;
    if (!cards.has(releasedPhoto)) releasedPhoto = null;
    if (!cards.has(selected)) selected = null;
  }

  function hitTest(camera, x, y) {
    root.updateWorldMatrix(true, true);
    ray.setFromCamera(pointer.set(x, y), camera);
    results.length = 0;
    ray.intersectObjects(hitTargets, false, results);
    return results[0]?.object.userData.id ?? null;
  }

  function tap(camera, x, y) {
    const hit = hitTest(camera, x, y);
    tapped = hit && hit !== tapped ? hit : null;
    return Boolean(hit);
  }

  function frame(camera, input, time, dt, orbitAngle) {
    // time 在“减少动效”模式下不推进，抓取宽限单独计时
    holdClock += dt;
    if (manualCompleteAt !== null && holdClock >= manualCompleteAt)
      finishGallery();
    if (autoActive && holdClock >= autoNextAt) {
      autoIndex += 1;
      if (autoIndex >= autoQueue.length) {
        finishGallery();
      } else {
        autoSelected = autoQueue[autoIndex];
        autoNextAt = holdClock + 6;
      }
    }
    if (grabbedByHand) {
      if (input.pinch) pinchLostAt = null;
      else if (pinchLostAt === null) pinchLostAt = holdClock;
    }
    // 手势识别偶尔会漏掉一帧捏合，短暂宽限内仍视为抓着照片
    const pinchGrace =
      grabbedByHand && pinchLostAt !== null && holdClock - pinchLostAt < 0.1;
    const holding = grabbedByHand
      ? input.hand && (input.pinch || pinchGrace)
      : !input.hand && input.pinch;
    if (grabbed && !holding) {
      if (grabbedByHand) {
        releasedPhoto = grabbed;
        releasePoint.set(input.x, input.y);
        hovered = null;
      }
      grabbed = null;
      grabbedByHand = false;
      pinchLostAt = null;
    }
    const target =
      !grabbed && input.active ? hitTest(camera, input.x, input.y) : null;
    if (
      input.hand &&
      releasedPhoto &&
      (input.pinch ||
        (input.active &&
          target !== releasedPhoto &&
          releasePoint.distanceToSquared(pointer) > 0.14 ** 2))
    ) {
      releasedPhoto = null;
    }
    const canHover = input.active && !grabbed && !(input.hand && releasedPhoto);
    const hit = canHover ? target : null;
    if (!canHover) {
      hovered = null;
    } else if (!hovered && hit) {
      hovered = hit;
      anchor.copy(pointer);
    } else if (hovered && anchor.distanceTo(pointer) > 0.14) {
      // 相框展开时会离开原来的命中区域；只有指针明确移开后才关闭或切换。
      hovered = hit;
      if (hit) anchor.copy(pointer);
    }
    if (input.pinch && hovered && !grabbed) {
      grabbed = hovered;
      grabbedByHand = Boolean(input.hand);
      pinchLostAt = null;
    }
    const selection = autoSelected || tapped || grabbed || hovered;
    if (selection && selection !== selected && !reduce)
      cards.get(selection).flipTime = 0;
    selected = selection;

    root.getWorldQuaternion(facing).invert().multiply(camera.quaternion);
    if (selected) {
      const labelHeight = cards.get(selected)?.labelHeight || 0;
      const lift = Math.min(0.45, 0.12 + Math.max(0, labelHeight - 0.24) * 0.9);
      preview
        .set(0.1, lift, -5.4)
        .applyQuaternion(camera.quaternion)
        .add(camera.position);
      root.worldToLocal(preview);
    }

    const movement = 1 - Math.exp(-dt * 5.6);
    const alignment = 1 - Math.exp(-dt * 9);
    for (const card of cards.values()) {
      const active = card.id === selected;
      card.label.visible = active && Boolean(card.caption?.trim());
      desired.copy(card.home);
      if (!reduce) desired.y += Math.sin(time * 0.92 + card.index * 1.3) * 0.16;
      if (active) desired.copy(preview);
      const tilt = active ? 0 : Math.sin(orbitAngle + card.angle) * 0.36;
      desiredRotation.copy(facing).multiply(pitch.setFromAxisAngle(up, tilt));
      card.group.position.lerp(desired, movement);
      card.group.quaternion.slerp(desiredRotation, alignment);
      card.group.scale.setScalar(
        T.MathUtils.damp(card.group.scale.x, active ? 1.3 : 0.87, 5.6, dt),
      );

      if (card.flipTime < 1) {
        card.flipTime = Math.min(1, card.flipTime + dt / 0.76);
        const eased = T.MathUtils.smoothstep(card.flipTime, 0, 1);
        card.pivot.rotation.y = eased < 1 ? eased * turn : 0;
      }
    }
    return Boolean(selected);
  }

  return {
    root,
    update,
    frame,
    tap,
    setAuto,
    contains: (camera, x, y) => Boolean(hitTest(camera, x, y)),
    next: () => stepAuto(1),
    previous: () => stepAuto(-1),
    stopAuto,
    dispose() {
      update([]);
      frameModel.dispose();
    },
  };
}
