import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Original Naito skin and authored combat clips; no dependency on mGear at runtime. */
export async function loadKnight(parent) {
  const gltf = await new GLTFLoader().loadAsync('./assets/naito.glb');
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  // Normalize from the undeformed bind geometry, before the combat guard pose.
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const scale = 2.12 / size.y;
  model.scale.setScalar(scale);
  model.position.set(0, -bounds.min.y * scale + .06, -.91321 * scale);
  const bones = new Set();
  model.traverse(node => {
    if (node.isBone) bones.add(node.name);
    if (node.isMesh) {
      node.castShadow = node.receiveShadow = true;
      node.frustumCulled = false; // Animated sword and extremities extend beyond the bind bounds.
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if (material.normalScale) material.normalScale.set(.65, .65);
        material.envMapIntensity = .8;
      }
    }
  });
  parent.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map(gltf.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  const looping = new Set(['idle', 'run']);
  let current = null, token = null, currentName = '';
  function play(name, key = name) {
    if (name === currentName && key === token) return;
    const action = actions.get(name);
    if (!action) return;
    const previous = current;
    action.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);
    action.setLoop(looping.has(name) ? THREE.LoopRepeat : THREE.LoopOnce, looping.has(name) ? Infinity : 1);
    action.clampWhenFinished = !looping.has(name);
    action.play();
    if (previous && previous !== action) action.crossFadeFrom(previous, name === 'death' ? .12 : .07, false);
    current = action; currentName = name; token = key;
  }
  play('idle'); mixer.update(0);
  return {
    model, mixer,
    info: { source: 'Naito_Rig.mb', bones: bones.size, clips: gltf.animations.map(c => c.name), meshes: 9 },
    update(dt, { state, attack, dodge, healing, moving, hurt }) {
      if (state === 'paused') return;
      let name = 'idle', key;
      if (state === 'dead') name = 'death';
      else if (state === 'playing') {
        if (dodge > 0) name = 'dodge';
        else if (attack) { name = attack.heavy ? 'heavy' : 'light'; key = attack; }
        else if (healing > 0) name = 'heal';
        else if (hurt > .55) name = 'hit';
        else if (moving) name = 'run';
      }
      play(name, key ?? name);
      mixer.update(dt);
    },
    reset() { currentName = ''; token = null; mixer.stopAllAction(); play('idle'); mixer.update(0); },
    get animation() { return currentName; }
  };
}
