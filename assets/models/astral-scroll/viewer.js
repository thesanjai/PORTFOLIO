import * as THREE from './three-runtime.js';
import { GLTFLoader, RoomEnvironment } from './three-runtime.js';

const canvas = document.querySelector('#canvas');
const stage = document.querySelector('#stage');
const status = document.querySelector('#status');
const hint = document.querySelector('#hint');
function unavailable() {
  status.textContent = 'Preview unavailable';
  hint.textContent = 'Download the GLB to view the animated scroll.';
}
async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .04).texture;
  scene.environmentIntensity = .68;
  room.dispose();
  pmrem.dispose();
  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, .1, 40);
  camera.position.z = 12;
  const key = new THREE.DirectionalLight(0xffe7bb, 1.75);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffdb8f, 2);
  rim.position.set(1, 2, -2);
  scene.add(rim);
  const gltf = await new GLTFLoader().loadAsync('../models/astral-scroll.glb');
  const scroll = gltf.scene;
  scroll.rotation.set(.075, -.2, -.13);
  scene.add(scroll);
  const mixer = new THREE.AnimationMixer(scroll);
  const clip = THREE.AnimationClip.findByName(gltf.animations, 'Open');
  const action = mixer.clipAction(clip).play();
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.paused = true;
  const skins = [];
  scroll.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; skins.push(o); } });
  const light = new THREE.PointLight(0xffca72, 0, 9);
  light.position.set(-.5, .35, 2.5);
  scene.add(light);
  let target = 0, time = 0, previous = 0;
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const aspect = width / height;
    const h = Math.max(5.55, 7.95 / aspect);
    Object.assign(camera, { top: h/2, bottom: -h/2, left: -h*aspect/2, right: h*aspect/2 });
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  function toggle(open) {
    target = open ? clip.duration : 0;
    canvas.setAttribute('aria-pressed', String(open));
    canvas.setAttribute('aria-label', open ? 'Close the scroll' : 'Open the scroll');
  }
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function hits(e) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set((e.clientX-bounds.left)/bounds.width*2-1, 1-(e.clientY-bounds.top)/bounds.height*2);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObject(scroll, true).length > 0;
  }
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const over = hits(e);
    canvas.style.cursor = over ? 'pointer' : 'default';
    toggle(over);
  });
  canvas.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') toggle(false); });
  canvas.addEventListener('pointerup', e => { if (e.pointerType === 'touch' && hits(e)) toggle(!target); });
  canvas.addEventListener('keydown', e => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); toggle(!target); }
  });
  let dirty = true;
  new ResizeObserver(() => {dirty = true;}).observe(stage);
  renderer.setAnimationLoop(now => {
    const step = previous ? Math.min((now-previous)/1000,.1) : 0;
    previous = now;
    if (!dirty && time === target) return;
    time += Math.sign(target-time)*Math.min(Math.abs(target-time),step);
    action.time = time;
    mixer.update(0);
    scroll.updateMatrixWorld(true);
    for (const skin of skins) {skin.computeBoundingSphere();skin.computeBoundingBox();}
    const amount = time/clip.duration;
    light.intensity = amount*1.2;
    stage.style.setProperty('--open', amount);
    status.textContent = time === 0 ? 'Sealed' : time === clip.duration ? 'Open' : target ? 'Unrolling' : 'Rewinding';
    renderer.render(scene,camera);
    dirty = false;
  });
}
start().catch(error => { console.error(error); unavailable(); });
