import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * Builds a procedural Golden-Hour / Day / Night Seoul Sky IBL environment map
 * + Post-Processing Pipeline (Screen-Space Ambient Occlusion SSAOPass + UnrealBloomPass + ACES OutputPass).
 */
export function createEnvironmentAndPostFX(renderer, scene, camera) {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  function buildProceduralEnvMap(preset = 'golden') {
    const envScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(80, 32, 16);
    const count = skyGeo.attributes.position.count;
    const colors = new Float32Array(count * 3);

    const palettes = {
      golden: {
        zenith: new THREE.Color(0x5b89c8),
        horizon: new THREE.Color(0xf6d4a8),
        ground: new THREE.Color(0x3a3734),
        sun: new THREE.Color(0xfff0d4),
      },
      day: {
        zenith: new THREE.Color(0x3c78d8),
        horizon: new THREE.Color(0xcfe4ff),
        ground: new THREE.Color(0x44464a),
        sun: new THREE.Color(0xffffff),
      },
      night: {
        zenith: new THREE.Color(0x070d1c),
        horizon: new THREE.Color(0x182a4a),
        ground: new THREE.Color(0x121622),
        sun: new THREE.Color(0x5b8cff),
      },
    };
    const pal = palettes[preset] || palettes.golden;
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const y = skyGeo.attributes.position.getY(i) / 80;
      if (y >= 0) {
        tmp.copy(pal.horizon).lerp(pal.zenith, Math.pow(y, 0.55));
      } else {
        tmp.copy(pal.horizon).lerp(pal.ground, Math.min(1, -y * 2.5));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const skyMesh = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })
    );
    envScene.add(skyMesh);

    // Bright sun card for crisp specular highlights on robot visors, wet asphalt, and glass canopies
    const sunCard = new THREE.Mesh(
      new THREE.SphereGeometry(6, 16, 16),
      new THREE.MeshBasicMaterial({ color: pal.sun })
    );
    sunCard.position.set(42, preset === 'night' ? 28 : 34, 30);
    envScene.add(sunCard);

    const rt = pmremGenerator.fromScene(envScene, 0.03);
    skyGeo.dispose();
    return rt.texture;
  }

  let currentEnvTex = buildProceduralEnvMap('golden');
  scene.environment = currentEnvTex;

  // Lighting Setup (Golden-Hour Seoul Afternoon matching Image 1 by default)
  const hemiLight = new THREE.HemisphereLight(0xdcebff, 0x6b5f52, 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
  sunLight.position.set(140, 175, 110);
  sunLight.castShadow = true;
  // 1024x1024 PCFSoftShadowMap is 4x faster than 2048x2048 while staying crisp thanks to dynamic focus frustum
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 900;
  const d = 140;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle fill light from sky opposite direction
  const fillLight = new THREE.DirectionalLight(0x9ec0ff, 0.55);
  fillLight.position.set(-120, 90, -100);
  scene.add(fillLight);

  // Post-processing Composer
  const width = window.innerWidth;
  const height = window.innerHeight;
  const composer = new EffectComposer(renderer);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const ssaoPass = new SSAOPass(scene, camera, width, height);
  ssaoPass.kernelRadius = 5.5;
  ssaoPass.kernelSize = 12; // 12 samples instead of 32 -> ~2.5x faster GPU frame time!
  ssaoPass.minDistance = 0.0008;
  ssaoPass.maxDistance = 0.045;
  // Default SSAO off on mobile for silky 60fps (texture AO + Contact AO remain active at zero shader overhead!)
  const isMobile = window.innerWidth <= 960;
  ssaoPass.enabled = !isMobile;
  ssaoPass.userEnabled = !isMobile;
  composer.addPass(ssaoPass);

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)), 0.26, 0.5, 0.88);
  bloomPass.enabled = !isMobile;
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let currentTimePreset = 'golden';
  let isRaining = false;

  function applyAtmosphere(preset = currentTimePreset, rain = isRaining) {
    currentTimePreset = preset;
    isRaining = rain;

    if (currentEnvTex) currentEnvTex.dispose();
    currentEnvTex = buildProceduralEnvMap(rain ? 'night' : preset);
    scene.environment = currentEnvTex;

    if (rain) {
      scene.background = new THREE.Color(0x3a4759);
      scene.fog = new THREE.FogExp2(0x3a4759, 0.00028);
      sunLight.color.setHex(0xb8cce8);
      sunLight.intensity = 1.15;
      hemiLight.color.setHex(0x8fa8c8);
      hemiLight.groundColor.setHex(0x2b303a);
      hemiLight.intensity = 0.9;
      bloomPass.strength = 0.42;
    } else if (preset === 'night') {
      scene.background = new THREE.Color(0x0b1222);
      scene.fog = new THREE.FogExp2(0x0b1222, 0.00018);
      sunLight.color.setHex(0x6e92df);
      sunLight.intensity = 0.7;
      hemiLight.color.setHex(0x355088);
      hemiLight.groundColor.setHex(0x141824);
      hemiLight.intensity = 0.65;
      bloomPass.strength = 0.55;
    } else if (preset === 'day') {
      scene.background = new THREE.Color(0xbfd9f8);
      scene.fog = new THREE.FogExp2(0xbfd9f8, 0.00012);
      sunLight.color.setHex(0xfffaf0);
      sunLight.intensity = 2.45;
      hemiLight.color.setHex(0xdff0ff);
      hemiLight.groundColor.setHex(0x68655f);
      hemiLight.intensity = 0.95;
      bloomPass.strength = 0.24;
    } else {
      // Golden-hour afternoon matching Image 1
      scene.background = new THREE.Color(0xdccbb8);
      scene.fog = new THREE.FogExp2(0xdccbb8, 0.00013);
      sunLight.color.setHex(0xffeacc);
      sunLight.intensity = 2.4;
      hemiLight.color.setHex(0xd8e8ff);
      hemiLight.groundColor.setHex(0x6f6050);
      hemiLight.intensity = 0.88;
      bloomPass.strength = 0.28;
    }
  }

  applyAtmosphere('golden', false);

  let shadowFrameSkip = 0;
  // Dynamically follow camera focus with shadow frustum (throttled every 4 frames for high FPS)
  function updateShadowFocus(focusPoint, camDistance) {
    shadowFrameSkip = (shadowFrameSkip + 1) & 3;
    if (shadowFrameSkip !== 0) return;

    const span = THREE.MathUtils.clamp(camDistance * 1.35, 55, 650);
    sunLight.target.position.set(focusPoint.x, 0, focusPoint.z);
    sunLight.position.set(focusPoint.x + span * 0.85, span * 1.15, focusPoint.z + span * 0.7);
    if (Math.abs(sunLight.shadow.camera.right - span) > 12) {
      sunLight.shadow.camera.left = -span;
      sunLight.shadow.camera.right = span;
      sunLight.shadow.camera.top = span;
      sunLight.shadow.camera.bottom = -span;
      sunLight.shadow.camera.near = Math.max(5, span * 0.1);
      sunLight.shadow.camera.far = span * 3.5;
      sunLight.shadow.camera.updateProjectionMatrix();
    }
    if (ssaoPass.userEnabled) {
      ssaoPass.enabled = camDistance < 420;
      ssaoPass.kernelRadius = THREE.MathUtils.clamp(6.5 - camDistance * 0.006, 2.8, 6.5);
    }
  }

  function renderFrame() {
    if (!ssaoPass.enabled && !bloomPass.enabled) {
      // Zero-overhead direct WebGL render path when post-FX passes are inactive!
      renderer.render(scene, camera);
    } else {
      composer.render();
    }
  }

  function setSSAOEnabled(enabled) {
    ssaoPass.userEnabled = enabled;
    ssaoPass.enabled = enabled;
  }

  function setSSAOOutputMode(debugAOOnly) {
    ssaoPass.output = debugAOOnly ? SSAOPass.OUTPUT.SSAO : SSAOPass.OUTPUT.Default;
  }

  function onResize(w, h) {
    composer.setSize(w, h);
    ssaoPass.setSize(w, h);
    bloomPass.setSize(w, h);
  }

  return {
    composer,
    ssaoPass,
    bloomPass,
    sunLight,
    applyAtmosphere,
    updateShadowFocus,
    renderFrame,
    setSSAOEnabled,
    setSSAOOutputMode,
    onResize,
    get state() {
      return { timePreset: currentTimePreset, isRaining };
    },
  };
}
