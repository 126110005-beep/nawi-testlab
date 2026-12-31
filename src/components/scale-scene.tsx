"use client";
import { useEffect, useRef } from "react";
import type { BufferGeometry, Group, Material } from "three";

/**
 * A bench scale with a test weight. Drag to turn it, tap to weigh again.
 * `run` restarts the drop, so the parent can replay the readout in step with it.
 */
export function ScaleScene({ className, run, onTap }: { className?: string; run: number; onTap: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const restart = useRef<() => void>(() => {});
  const tap = useRef(onTap);
  tap.current = onTap;

  useEffect(() => { if (run) restart.current(); }, [run]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;

    // Loaded after the sign-in form is usable, so three.js never delays it.
    Promise.all([
      import("three"),
      import("three/examples/jsm/environments/RoomEnvironment.js"),
      import("three/examples/jsm/geometries/RoundedBoxGeometry.js"),
    ]).then(([THREE, { RoomEnvironment }, { RoundedBoxGeometry }]) => {
      if (cancelled) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return; // No WebGL: the readout and text carry the panel.
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.toneMapping = THREE.NeutralToneMapping;
      const canvas = renderer.domElement;
      // pan-y: sideways drags turn the model, vertical swipes still scroll the page.
      canvas.style.cssText = "touch-action:pan-y;cursor:grab;opacity:0;transition:opacity .4s";
      el.appendChild(canvas);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
      camera.position.set(0, 4.3, 9.6);
      camera.lookAt(0, 0.75, 0);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.55;
      const key = new THREE.DirectionalLight(0xffffff, 2);
      key.position.set(3, 6, 4);
      const rim = new THREE.DirectionalLight(0xff8a3d, 3);
      rim.position.set(-4, 2.5, -4);
      scene.add(key, rim);

      const disposables: { dispose(): void }[] = [pmrem, environment];
      const solid = (color: number, roughness: number, metalness: number, clearcoat = 0) =>
        new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.25 });
      const paint = solid(0x454c52, 0.45, 0.5, 0.4);
      const steel = solid(0xd5dce0, 0.3, 0.9);
      const dark = solid(0x121512, 0.6, 0.2);
      const orange = solid(0xff6a1a, 0.32, 0.35, 0.8);
      const lit = new THREE.MeshBasicMaterial({ color: 0xc9f2a8 });
      disposables.push(paint, steel, dark, orange, lit);

      const model = new THREE.Group();
      scene.add(model);
      const part = (geometry: BufferGeometry, material: Material, y: number, parent: Group = model, x = 0, z = 0) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        parent.add(mesh);
        disposables.push(geometry);
        return mesh;
      };

      part(new RoundedBoxGeometry(3.6, 0.6, 2.8, 4, 0.12), paint, 0);
      part(new RoundedBoxGeometry(1.6, 0.32, 0.08, 3, 0.03), dark, 0, model, 0, 1.4);
      part(new THREE.BoxGeometry(0.95, 0.09, 0.02), lit, 0, model, 0, 1.445);
      for (const x of [-1.5, 1.5]) for (const z of [-1.1, 1.1])
        part(new THREE.CylinderGeometry(0.16, 0.2, 0.2, 32), dark, -0.39, model, x, z); // levelling feet

      const pan = new THREE.Group();
      model.add(pan);
      part(new THREE.CylinderGeometry(0.28, 0.28, 0.25, 32), steel, 0.4, pan);
      part(new RoundedBoxGeometry(3.3, 0.16, 2.5, 4, 0.06), steel, 0.6, pan);

      // The weight is one turned profile, so its edges catch the light like machined metal.
      const profile = [[0, 0], [0.64, 0], [0.69, 0.05], [0.63, 0.92], [0.57, 0.98], [0.24, 0.98], [0.19, 1.06],
        [0.19, 1.14], [0.32, 1.3], [0.33, 1.38], [0.28, 1.43], [0, 1.43]].map(([x, y]) => new THREE.Vector2(x, y));
      const weight = new THREE.Group();
      pan.add(weight);
      part(new THREE.LatheGeometry(profile, 64), orange, 0.68, weight);

      // A soft contact shadow grounds the scale.
      const blur = document.createElement("canvas");
      blur.width = blur.height = 128;
      const ctx = blur.getContext("2d")!;
      const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
      gradient.addColorStop(0, "rgba(0,0,0,.75)");
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
      const shade = new THREE.CanvasTexture(blur);
      const shadeMaterial = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });
      disposables.push(shade, shadeMaterial);
      part(new THREE.PlaneGeometry(5.6, 4.6), shadeMaterial, -0.5).rotation.x = -Math.PI / 2;

      const media = window.matchMedia("(prefers-reduced-motion: reduce)");
      const rest = -0.5;
      let hover = 0, tilt = 0, turned = 0, velocity = 0, time = 0, last = 0, visible = true;
      let drag: { x: number; moved: number } | null = null;

      const draw = () => renderer.render(scene, camera);
      const pose = (dt: number) => {
        const still = media.matches;
        time += dt;
        // Fall for 0.55s, then the pan dips and rings out like a real load cell.
        const fall = still ? 1 : Math.min(time / 0.55, 1);
        const s = still ? 0 : Math.max(time - 0.55, 0);
        weight.position.y = (1 - fall * fall) * 2.2;
        pan.position.y = -0.12 * Math.exp(-5 * s) * Math.sin(18 * s);
        if (!drag) {
          turned += velocity * dt;
          velocity *= Math.exp(-dt * 3);
        }
        const ease = 1 - Math.exp(-dt * 6);
        const goal = rest + turned + (still ? 0 : hover + Math.sin(time * 0.6) * 0.04);
        model.rotation.y += (goal - model.rotation.y) * (still ? 1 : ease);
        model.rotation.x += ((still ? 0 : tilt) - model.rotation.x) * ease;
        draw();
      };
      const loop = (now: number) => {
        const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
        last = now;
        pose(dt);
      };
      const play = () => {
        last = 0;
        if (media.matches) { renderer.setAnimationLoop(null); pose(0); }
        else renderer.setAnimationLoop(visible ? loop : null);
      };
      restart.current = () => { time = 0; play(); };

      const down = (e: PointerEvent) => {
        drag = { x: e.clientX, moved: 0 };
        velocity = 0;
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = "grabbing";
      };
      const move = (e: PointerEvent) => {
        if (drag) {
          const delta = (e.clientX - drag.x) * 0.01;
          drag.x = e.clientX;
          drag.moved += Math.abs(delta);
          turned += delta;
          velocity = delta * 40;
          if (media.matches) pose(0);
        } else if (e.pointerType === "mouse") {
          hover = (e.clientX / window.innerWidth - 0.5) * 0.9;
          tilt = (e.clientY / window.innerHeight - 0.5) * 0.2;
        }
      };
      const up = () => {
        if (drag && drag.moved < 0.08) tap.current();
        drag = null;
        canvas.style.cursor = "grab";
      };
      const cancel = () => { drag = null; canvas.style.cursor = "grab"; };
      const lost = (e: Event) => { e.preventDefault(); renderer.setAnimationLoop(null); canvas.style.display = "none"; };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", cancel);
      canvas.addEventListener("webglcontextlost", lost);
      window.addEventListener("pointermove", move, { passive: true });
      media.addEventListener("change", play);

      const resize = () => {
        const { clientWidth: w, clientHeight: h } = el;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        draw();
      };
      model.rotation.y = rest;
      const sizes = new ResizeObserver(resize);
      sizes.observe(el);
      const views = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; play(); });
      views.observe(el);
      resize();
      play();
      canvas.style.opacity = "1";

      cleanup = () => {
        renderer.setAnimationLoop(null);
        sizes.disconnect();
        views.disconnect();
        window.removeEventListener("pointermove", move);
        media.removeEventListener("change", play);
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
        canvas.remove();
      };
    }).catch(() => {});

    return () => { cancelled = true; cleanup?.(); restart.current = () => {}; };
  }, []);

  return <div ref={host} className={className} role="img" aria-label="3D model of a bench scale holding a 30 kilogram test weight" />;
}
