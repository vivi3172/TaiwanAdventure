// 小黃車：紙雕模型與裝飾
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paperMat, mesh, layerMats } from './paper.js';
import { makeBalloon } from './landmarks.js';

export function buildCar() {
  const car = new THREE.Group();
  const body = new THREE.Group();
  car.add(body);
  const yellow = paperMat('#ffc93c');
  const cream = paperMat('#fff1b8');
  const glass = new THREE.MeshStandardMaterial({ color: '#a8dcf2', roughness: 0.3, metalness: 0.1 });
  const lower = mesh(new RoundedBoxGeometry(1.15, 0.5, 2.0, 3, 0.18), yellow);
  lower.position.y = 0.48;
  body.add(lower);
  const cabin = mesh(new RoundedBoxGeometry(1.0, 0.5, 1.15, 3, 0.2), cream);
  cabin.position.set(0, 0.92, -0.15);
  body.add(cabin);
  const roofStripe = mesh(new RoundedBoxGeometry(1.02, 0.08, 1.0, 2, 0.04), yellow);
  roofStripe.position.set(0, 1.17, -0.15);
  body.add(roofStripe);
  // 窗戶
  const ws = mesh(new THREE.BoxGeometry(0.82, 0.32, 0.04), glass, { cast: false });
  ws.position.set(0, 0.95, 0.44);
  ws.rotation.x = -0.25;
  body.add(ws);
  const rw = ws.clone(); rw.position.z = -0.74; rw.rotation.x = 0.25;
  body.add(rw);
  for (const sx of [-1, 1]) {
    for (const z of [0.1, -0.42]) {
      const w = mesh(new THREE.BoxGeometry(0.04, 0.28, 0.42), glass, { cast: false });
      w.position.set(sx * 0.505, 0.95, z);
      body.add(w);
    }
  }
  // 車燈（像眼睛）
  for (const sx of [-1, 1]) {
    const hl = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff2b0', emissiveIntensity: 0.5 }));
    hl.position.set(sx * 0.33, 0.55, 1.0);
    body.add(hl);
    const pupil = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 10).rotateX(Math.PI / 2), paperMat('#2b2220'), { cast: false });
    pupil.position.set(sx * 0.33, 0.56, 1.035);
    body.add(pupil);
    const tl = mesh(new THREE.BoxGeometry(0.18, 0.1, 0.04), new THREE.MeshStandardMaterial({ color: '#ff6b5b', emissive: '#c0261c', emissiveIntensity: 0.4 }));
    tl.position.set(sx * 0.38, 0.58, -1.0);
    body.add(tl);
  }
  // 笑臉
  const smile = mesh(new THREE.TorusGeometry(0.14, 0.025, 4, 12, Math.PI), paperMat('#2b2220'), { cast: false });
  smile.rotation.z = Math.PI;
  smile.position.set(0, 0.42, 1.01);
  body.add(smile);
  const bumper = mesh(new RoundedBoxGeometry(1.2, 0.14, 0.18, 2, 0.06), paperMat('#f4f1ea'));
  bumper.position.set(0, 0.26, 1.0);
  body.add(bumper);
  const bumper2 = bumper.clone(); bumper2.position.z = -1.0;
  body.add(bumper2);
  // 車頂計程車牌風格的小燈 → 改成「探險」小牌
  const roofSign = mesh(new RoundedBoxGeometry(0.42, 0.18, 0.2, 2, 0.05), paperMat('#e5574c'));
  roofSign.position.set(0, 1.3, 0.1);
  body.add(roofSign);
  // 輪子
  const wheels = [];
  for (const [x, z] of [[-0.55, 0.62], [0.55, 0.62], [-0.55, -0.62], [0.55, -0.62]]) {
    const w = new THREE.Group();
    const tire = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 16).rotateZ(Math.PI / 2), paperMat('#3b3b3b'));
    const hub = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 10).rotateZ(Math.PI / 2), paperMat('#ffffff'));
    const dot = mesh(new THREE.BoxGeometry(0.23, 0.05, 0.05), paperMat('#ffc93c'));
    w.add(tire, hub, dot);
    w.position.set(x, 0.26, z);
    car.add(w);
    wheels.push(w);
  }

  // 裝飾
  const decor = {};
  const flag = new THREE.Group();
  const pole = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 5).translate(0, 0.5, 0), paperMat('#7a5534'));
  const pennant = new THREE.Shape(); pennant.moveTo(0, 0); pennant.lineTo(0.55, -0.15); pennant.lineTo(0, -0.32);
  const pen = mesh(new THREE.ExtrudeGeometry(pennant, { depth: 0.02, bevelEnabled: false }), paperMat('#4caf7a'));
  pen.position.y = 1.0;
  flag.add(pole, pen);
  flag.position.set(-0.4, 0.75, -0.9);
  decor.flag = flag;
  const suitcase = new THREE.Group();
  const sc = mesh(new RoundedBoxGeometry(0.6, 0.32, 0.45, 2, 0.06), paperMat('#c8553d'));
  const strap = mesh(new THREE.BoxGeometry(0.62, 0.34, 0.06), paperMat('#f2cf7a'));
  suitcase.add(sc, strap);
  suitcase.position.set(0, 1.38, -0.45);
  decor.suitcase = suitcase;
  const sticker = new THREE.Group();
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.08 : 0.19, a = (i / 10) * Math.PI * 2 + Math.PI / 2; i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  for (const sx of [-1, 1]) {
    const st = mesh(new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelEnabled: false }), paperMat('#ff8a65'), { cast: false });
    st.rotation.y = sx * Math.PI / 2;
    st.position.set(sx * 0.585, 0.5, 0.35);
    sticker.add(st);
  }
  decor.sticker = sticker;
  const balloon = makeBalloon(['#ff7a6b', '#ffd34d'], 3);
  balloon.scale.setScalar(0.22);
  balloon.position.set(0.42, 1.9, -0.85);
  const string = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 3), paperMat('#555'), { cast: false });
  string.position.set(0.42, 1.25, -0.85);
  const bGrp = new THREE.Group(); bGrp.add(balloon, string);
  decor.balloon = bGrp;
  const hat = new THREE.Group();
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14).rotateX(Math.PI / 2), paperMat('#2f2a2a'));
    ear.position.set(sx * 0.3, 1.33, -0.55);
    const inner = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 10).rotateX(Math.PI / 2), paperMat('#d9b48a'), { cast: false });
    inner.position.set(sx * 0.3, 1.33, -0.54);
    hat.add(ear, inner);
  }
  decor.hat = hat;
  for (const d of Object.values(decor)) { d.visible = false; car.add(d); }

  car.userData = { body, wheels, decor };
  return car;
}

export function setCarDecor(car, list) {
  for (const [k, obj] of Object.entries(car.userData.decor)) obj.visible = list.includes(k);
  car.userData.decor.flag.visible = list.includes('flag');
}
