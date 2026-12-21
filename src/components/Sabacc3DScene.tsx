import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { SabaccCard } from '../game/casino';

export interface Sabacc3DSceneProps {
  phase: 'BETTING' | 'PLAYING' | 'RESULT';
  round: number;
  playerHand: SabaccCard[];
  dealerHand: SabaccCard[];
  swapMode: boolean;
  selectedCardIdx: number | null;
  onSelectCard: (idx: number) => void;
  cubes: [number, number];
  cubesRolling: boolean;
  lastOutcome: 'win' | 'sabacc' | 'loss' | 'push' | 'fold' | null;
  mainPot: number;
  sabaccPot: number;
  stake: number;
  muted: boolean;
}

/** Procedural 256x256 card face canvas texture */
function makeCardFaceTexture(card: SabaccCard): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const isSylop = card.value === 0;
  const isPos = card.value > 0;
  const isNeg = card.value < 0;

  // Background
  const grad = ctx.createLinearGradient(0, 0, 256, 384);
  if (isSylop) {
    grad.addColorStop(0, '#2e1065');
    grad.addColorStop(0.5, '#4c1d95');
    grad.addColorStop(1, '#1e1b4b');
  } else if (isPos) {
    grad.addColorStop(0, '#064e3b');
    grad.addColorStop(0.5, '#042f2e');
    grad.addColorStop(1, '#022c22');
  } else {
    grad.addColorStop(0, '#7f1d1d');
    grad.addColorStop(0.5, '#450a0a');
    grad.addColorStop(1, '#310404');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  // Border & Inset Gold Trim
  ctx.strokeStyle = isSylop ? '#c084fc' : isPos ? '#34d399' : '#f87171';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 368);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 220, 348);

  // Hexagonal Suit Crest Center
  ctx.save();
  ctx.translate(128, 192);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * 64;
    const y = Math.sin(a) * 64;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Suit Icon in center
  ctx.fillStyle = isSylop ? '#f3e8ff' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 38px monospace';
  const suitGlyph =
    card.suit === 'Sand'
      ? '▲'
      : card.suit === 'Flask'
      ? '◆'
      : card.suit === 'Saber'
      ? '⚔'
      : card.suit === 'Stave'
      ? '❘'
      : card.suit === 'Coin'
      ? '●'
      : '★';
  ctx.fillText(suitGlyph, 0, -8);
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(card.suit.toUpperCase(), 0, 26);
  ctx.restore();

  // Value Display (Big Center & Corners)
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(card.label, 128, 92);

  // Corner Numerals
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(card.label, 26, 46);
  ctx.textAlign = 'right';
  ctx.fillText(card.label, 230, 350);

  // Aurebesh Style Decor Underneath
  ctx.font = '12px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  ctx.fillText('SABACC // CORUSCANT RULE', 128, 320);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural 256x256 card back canvas texture */
function makeCardBackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 256, 384);

  // Dark pattern
  ctx.fillStyle = '#022c22';
  for (let y = 0; y < 384; y += 24) {
    for (let x = 0; x < 256; x += 24) {
      if ((x + y) % 48 === 0) {
        ctx.fillRect(x, y, 24, 24);
      }
    }
  }

  // Gold Double Borders
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 368);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 220, 348);

  // Central Sabacc Diamond Sigil
  ctx.save();
  ctx.translate(128, 192);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(-55, -55, 110, 110);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.strokeRect(-55, -55, 110, 110);

  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 36px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('❖', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural Golden Chance Cube Face Texture */
function makeDiceFaceTexture(val: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Brushed gold gradient
  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(0.5, '#eab308');
  grad.addColorStop(1, '#854d0e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Metallic border
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);

  // Indented dark pips
  ctx.fillStyle = '#1c1917';
  const drawPip = (cx: number, cy: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#44403c';
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  if (val === 1) {
    drawPip(64, 64);
  } else if (val === 2) {
    drawPip(36, 36);
    drawPip(92, 92);
  } else if (val === 3) {
    drawPip(34, 34);
    drawPip(64, 64);
    drawPip(94, 94);
  } else if (val === 4) {
    drawPip(36, 36);
    drawPip(92, 36);
    drawPip(36, 92);
    drawPip(92, 92);
  } else if (val === 5) {
    drawPip(34, 34);
    drawPip(94, 34);
    drawPip(64, 64);
    drawPip(34, 94);
    drawPip(94, 94);
  } else {
    drawPip(36, 30);
    drawPip(92, 30);
    drawPip(36, 64);
    drawPip(92, 64);
    drawPip(36, 98);
    drawPip(92, 98);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Sabacc3DScene: React.FC<Sabacc3DSceneProps> = ({
  phase,
  playerHand,
  dealerHand,
  swapMode,
  selectedCardIdx,
  onSelectCard,
  cubes,
  cubesRolling,
  lastOutcome,
  mainPot,
  sabaccPot,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const onSelectCardRef = useRef(onSelectCard);
  onSelectCardRef.current = onSelectCard;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0604);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 50);
    camera.position.set(0, 1.25, -1.35);
    camera.lookAt(0, 0.55, 0.35);

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Warm casino table lighting
    const ambLight = new THREE.AmbientLight(0xffecd1, 0.65);
    scene.add(ambLight);

    const tableSpot = new THREE.SpotLight(0xfff1cf, 35, 14, Math.PI / 4, 0.5, 1.2);
    tableSpot.position.set(0, 3.8, 0.2);
    tableSpot.target.position.set(0, 0.6, 0.2);
    tableSpot.castShadow = !isSoftwareGl;
    scene.add(tableSpot);
    scene.add(tableSpot.target);

    const emeraldRim = new THREE.PointLight(0x10b981, 14, 8, 1.5);
    emeraldRim.position.set(0, 1.8, 1.8);
    scene.add(emeraldRim);

    // ------------------------------------------------------------------------
    // SABACC TABLE
    // ------------------------------------------------------------------------
    const tableGroup = new THREE.Group();
    scene.add(tableGroup);

    // Mahogany Outer Rim
    const rimMat = new THREE.MeshPhongMaterial({ color: 0x3b1d11, shininess: 48 });
    const tableRim = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.55, 0.15, 8), rimMat);
    tableRim.position.y = 0.55;
    tableRim.receiveShadow = true;
    tableGroup.add(tableRim);

    // Brass Bevel Edge
    const brassMat = new THREE.MeshPhongMaterial({ color: 0xd4af37, shininess: 85 });
    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.035, 8, 8), brassMat);
    brassRing.rotation.x = Math.PI / 2;
    brassRing.rotation.z = Math.PI / 8;
    brassRing.position.y = 0.63;
    tableGroup.add(brassRing);

    // Plush Emerald Green Felt Tabletop
    const feltMat = new THREE.MeshPhongMaterial({ color: 0x064e3b, shininess: 12 });
    const feltTop = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.05, 8), feltMat);
    feltTop.position.y = 0.61;
    feltTop.receiveShadow = true;
    tableGroup.add(feltTop);

    // Glowing Aurebesh Stasis Ring in Table Center
    const holoRingGeo = new THREE.RingGeometry(0.55, 0.62, 32);
    const holoRingMat = new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide });
    const holoRing = new THREE.Mesh(holoRingGeo, holoRingMat);
    holoRing.rotation.x = -Math.PI / 2;
    holoRing.position.y = 0.64;
    tableGroup.add(holoRing);

    // Central Pot Pedestal
    const potPed = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.04, 16), brassMat);
    potPed.position.set(0, 0.64, 0.2);
    tableGroup.add(potPed);

    // ------------------------------------------------------------------------
    // 3D ANIMATED DEALER
    // ------------------------------------------------------------------------
    const dealerGroup = new THREE.Group();
    dealerGroup.position.set(0, 0.52, 1.6);
    dealerGroup.rotation.y = Math.PI;
    scene.add(dealerGroup);

    // Dealer Torso (Velvet waistcoat)
    const vestMat = new THREE.MeshPhongMaterial({ color: 0x4c0519, shininess: 24 });
    const shirtMat = new THREE.MeshPhongMaterial({ color: 0xf1f5f9, shininess: 18 });
    const goldMat = new THREE.MeshPhongMaterial({ color: 0xfbbf24, shininess: 75 });
    const skinMat = new THREE.MeshPhongMaterial({ color: 0x0d9488, shininess: 14 }); // Sleek turquoise Twi'lek / protocol

    const dTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.65, 12), vestMat);
    dTorso.position.y = 0.52;
    dealerGroup.add(dTorso);

    const dShirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.45, 10), shirtMat);
    dShirt.position.set(0, 0.58, 0.08);
    dealerGroup.add(dShirt);

    const bowTie = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.03), goldMat);
    bowTie.position.set(0, 0.78, 0.16);
    dealerGroup.add(bowTie);

    // Dealer Head & Lekku/Visor
    const dHead = new THREE.Group();
    dHead.position.set(0, 0.95, 0);
    dealerGroup.add(dHead);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), skinMat);
    dHead.add(cranium);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.08), goldMat);
    visor.position.set(0, 0.02, 0.13);
    dHead.add(visor);

    // Lekku head-tails
    for (const sx of [-0.11, 0.11]) {
      const lekku = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.015, 0.75, 8), skinMat);
      lekku.position.set(sx, -0.22, -0.06);
      lekku.rotation.x = -0.15;
      lekku.rotation.z = sx * 0.1;
      dHead.add(lekku);
    }

    // Dealer Left & Right Arms
    const dArmL = new THREE.Group();
    dArmL.position.set(-0.32, 0.76, 0);
    dealerGroup.add(dArmL);
    const dUpperL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.32, 8), vestMat);
    dUpperL.position.y = -0.16;
    dArmL.add(dUpperL);
    const dForeL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.28, 8), shirtMat);
    dForeL.position.set(0, -0.32, 0.1);
    dForeL.rotation.x = 0.65;
    dArmL.add(dForeL);

    const dArmR = new THREE.Group();
    dArmR.position.set(0.32, 0.76, 0);
    dealerGroup.add(dArmR);
    const dUpperR = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.32, 8), vestMat);
    dUpperR.position.y = -0.16;
    dArmR.add(dUpperR);
    const dForeR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.28, 8), shirtMat);
    dForeR.position.set(0, -0.32, 0.1);
    dForeR.rotation.x = 0.65;
    dArmR.add(dForeR);

    // ------------------------------------------------------------------------
    // 3D CHIP STACKS (Main Pot, Sabacc Pot, Player Bet)
    // ------------------------------------------------------------------------
    const chipGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 12);
    const goldChipMat = new THREE.MeshPhongMaterial({ color: 0xf59e0b, shininess: 90 });
    const silverChipMat = new THREE.MeshPhongMaterial({ color: 0xe2e8f0, shininess: 85 });
    const rubyChipMat = new THREE.MeshPhongMaterial({ color: 0xef4444, shininess: 80 });

    const chipGroup = new THREE.Group();
    scene.add(chipGroup);

    const buildStack = (x: number, z: number, count: number, mat: THREE.Material) => {
      const g = new THREE.Group();
      g.position.set(x, 0.64, z);
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(chipGeo, mat);
        m.position.y = i * 0.012;
        m.rotation.y = (i * 0.4) % Math.PI;
        g.add(m);
      }
      chipGroup.add(g);
      return g;
    };

    // Main pot stack
    const mainPotCount = Math.min(18, Math.max(3, Math.floor(mainPot / 15)));
    buildStack(0, 0.2, mainPotCount, goldChipMat);
    // Sabacc pot stack
    const sabaccPotCount = Math.min(22, Math.max(5, Math.floor(sabaccPot / 25)));
    buildStack(0.38, 0.32, sabaccPotCount, rubyChipMat);
    // Player bet stack
    buildStack(-0.35, -0.32, 6, silverChipMat);

    // ------------------------------------------------------------------------
    // 3D GOLDEN CHANCE CUBES (DICE)
    // ------------------------------------------------------------------------
    const cubeGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    const cubeMats1 = [
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(1), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(6), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(2), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(5), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(3), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(4), shininess: 80 }),
    ];
    const cube1 = new THREE.Mesh(cubeGeo, cubeMats1);
    cube1.position.set(-0.16, 0.68, 0.22);
    cube1.castShadow = !isSoftwareGl;
    scene.add(cube1);

    const cubeMats2 = [
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(1), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(6), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(2), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(5), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(3), shininess: 80 }),
      new THREE.MeshPhongMaterial({ map: makeDiceFaceTexture(4), shininess: 80 }),
    ];
    const cube2 = new THREE.Mesh(cubeGeo, cubeMats2);
    cube2.position.set(0.16, 0.68, 0.26);
    cube2.castShadow = !isSoftwareGl;
    scene.add(cube2);

    // Dice rolling animation state
    let rollTimer = cubesRolling ? 1.4 : 0;

    // ------------------------------------------------------------------------
    // 3D SABACC CARDS (Player's Hand + Dealer's Hand)
    // ------------------------------------------------------------------------
    const cardBackTex = makeCardBackTexture();
    const cardBackMat = new THREE.MeshPhongMaterial({ map: cardBackTex, shininess: 35 });
    const cardSideMat = new THREE.MeshPhongMaterial({ color: 0xd97706, shininess: 50 });

    const cardGeo = new THREE.BoxGeometry(0.24, 0.006, 0.36);

    interface Card3DObj {
      mesh: THREE.Mesh;
      targetPos: THREE.Vector3;
      targetRot: THREE.Euler;
      isPlayer: boolean;
      cardIndex: number;
    }
    const cardObjects: Card3DObj[] = [];
    const interactiveCardMeshes: THREE.Mesh[] = [];

    // Build Player Cards
    const numPlayer = playerHand.length;
    playerHand.forEach((card, idx) => {
      const faceTex = makeCardFaceTexture(card);
      const faceMat = new THREE.MeshPhongMaterial({ map: faceTex, shininess: 45 });
      // BoxGeometry face order: +X, -X, +Y (Top), -Y (Bottom), +Z, -Z
      const mats = [cardSideMat, cardSideMat, faceMat, cardBackMat, cardSideMat, cardSideMat];
      const mesh = new THREE.Mesh(cardGeo, mats);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      mesh.userData = { cardIndex: idx };

      // Fan out cards in front of player
      const angleOffset = (idx - (numPlayer - 1) / 2) * 0.14;
      const xOffset = (idx - (numPlayer - 1) / 2) * 0.28;
      const zOffset = -0.42 + Math.abs(angleOffset) * 0.06;

      const isSelected = swapMode && selectedCardIdx === idx;
      const yOffset = isSelected ? 0.76 : 0.64;

      mesh.position.set(xOffset, yOffset, zOffset);
      mesh.rotation.set(-0.25, 0, angleOffset);
      scene.add(mesh);

      const targetPos = new THREE.Vector3(xOffset, yOffset, zOffset);
      const targetRot = new THREE.Euler(-0.25, 0, angleOffset);

      cardObjects.push({ mesh, targetPos, targetRot, isPlayer: true, cardIndex: idx });
      interactiveCardMeshes.push(mesh);
    });

    // Build Dealer Cards (Facedown during PLAYING, Face-up during RESULT)
    dealerHand.forEach((card, idx) => {
      const isShowdown = phase === 'RESULT';
      const faceTex = makeCardFaceTexture(card);
      const faceMat = new THREE.MeshPhongMaterial({ map: faceTex, shininess: 45 });
      // Facedown (+Y is back, -Y is face) or Face-up (+Y is face, -Y is back)
      const mats = isShowdown
        ? [cardSideMat, cardSideMat, faceMat, cardBackMat, cardSideMat, cardSideMat]
        : [cardSideMat, cardSideMat, cardBackMat, faceMat, cardSideMat, cardSideMat];

      const mesh = new THREE.Mesh(cardGeo, mats);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;

      const xOffset = (idx - (dealerHand.length - 1) / 2) * 0.28;
      const zOffset = 0.85;
      mesh.position.set(xOffset, 0.64, zOffset);
      mesh.rotation.set(0.18, 0, 0);
      scene.add(mesh);

      const targetPos = new THREE.Vector3(xOffset, 0.64, zOffset);
      const targetRot = new THREE.Euler(0.18, 0, 0);
      cardObjects.push({ mesh, targetPos, targetRot, isPlayer: false, cardIndex: idx });
    });

    // ------------------------------------------------------------------------
    // RAYCASTING FOR INTERACTIVE CARD HOVER & SELECTION
    // ------------------------------------------------------------------------
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerDown = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(interactiveCardMeshes);
      if (intersects.length > 0) {
        const hit = intersects[0].object as THREE.Mesh;
        if (typeof hit.userData.cardIndex === 'number') {
          onSelectCardRef.current(hit.userData.cardIndex);
        }
      }
    };
    container.addEventListener('pointerdown', handlePointerDown);

    // ------------------------------------------------------------------------
    // ANIMATION LOOP
    // ------------------------------------------------------------------------
    let reqId = 0;
    let clock = new THREE.Clock();

    const animate = () => {
      reqId = requestAnimationFrame(animate);
      const delta = Math.min(0.1, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      // Dealer subtle breathing & arm movement
      dTorso.position.y = 0.52 + Math.sin(elapsed * 2.2) * 0.008;
      dHead.rotation.y = Math.sin(elapsed * 1.4) * 0.08;
      dHead.rotation.x = Math.sin(elapsed * 2.0) * 0.04;

      // Card hover lift and target interpolation
      cardObjects.forEach((c) => {
        c.mesh.position.lerp(c.targetPos, 0.15);
        c.mesh.rotation.x = THREE.MathUtils.lerp(c.mesh.rotation.x, c.targetRot.x, 0.15);
        c.mesh.rotation.z = THREE.MathUtils.lerp(c.mesh.rotation.z, c.targetRot.z, 0.15);
      });

      // 3D Chance Cube Physics Tumble
      if (rollTimer > 0) {
        rollTimer -= delta;
        cube1.position.y = 0.68 + Math.sin(rollTimer * Math.PI) * 0.22;
        cube1.rotation.x += delta * 18.0;
        cube1.rotation.y += delta * 14.0;
        cube1.rotation.z += delta * 12.0;

        cube2.position.y = 0.68 + Math.sin(rollTimer * Math.PI) * 0.26;
        cube2.rotation.x -= delta * 16.0;
        cube2.rotation.y += delta * 20.0;
        cube2.rotation.z -= delta * 15.0;

        dArmR.rotation.x = -0.35 + Math.sin(rollTimer * 4.0) * 0.3;
      } else {
        cube1.position.y = THREE.MathUtils.lerp(cube1.position.y, 0.68, 0.2);
        cube2.position.y = THREE.MathUtils.lerp(cube2.position.y, 0.68, 0.2);
        // Face resting orientation
        cube1.rotation.set(0, 0.3, 0);
        cube2.rotation.set(0, -0.25, 0);
        dArmR.rotation.x = THREE.MathUtils.lerp(dArmR.rotation.x, 0, 0.1);
      }

      // Center Holo Ring slow spin & pulse
      holoRing.rotation.z += delta * 0.65;
      (holoRing.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(elapsed * 3.5) * 0.2;

      renderer.render(scene, camera);
    };
    animate();

    // Resize Handler
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(reqId);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('pointerdown', handlePointerDown);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [playerHand, dealerHand, cubes, cubesRolling, phase, swapMode, selectedCardIdx, mainPot, sabaccPot, lastOutcome]);

  return <div ref={mountRef} className="w-full h-full relative overflow-hidden select-none" />;
};
