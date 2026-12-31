"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { ArrowLeftRight, ArrowUpDown, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { TimelineEvent } from "./timeline-canvas";

type Props = { events: TimelineEvent[]; selected: number; onSelect: (index: number) => void };

// Mix elapsed time with ordinal spacing so same-day milestones stay selectable.
function positions(events: TimelineEvent[]) {
  const dates = events.map(item => Date.parse(item.time));
  const span = dates.at(-1) - dates[0];
  return dates.map((date, i) => {
    const order = events.length === 1 ? 0.5 : i / (events.length - 1);
    const time = (date - dates[0]) / span;
    return Number.isFinite(time) ? 0.75 * order + 0.25 * time : order;
  });
}

function buildScene(
  canvas: HTMLCanvasElement,
  markers: HTMLDivElement,
  events: TimelineEvent[],
  vertical: boolean,
) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-6, 6, 3, -3, 0.1, 100);
  camera.position.set(0, vertical ? 17 : 10, 14);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minZoom = 0.75;
  controls.maxZoom = 2;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = 1.4;
  controls.minAzimuthAngle = -1.1;
  controls.maxAzimuthAngle = 1.1;
  // Keep ordinary page scrolling available over the illustration.
  controls.enableZoom = false;
  canvas.style.touchAction = "pan-y";
  controls.update();
  controls.saveState();
  const style = getComputedStyle(canvas);
  const color = (token: string) =>
    new THREE.Color("hsl(" + style.getPropertyValue(token).trim().replace(/\s+/g, ",") + ")");
  const ink = color("--foreground");
  const ground = color("--background");
  const accent = color("--brand");

  // Each contour is sampled from the same rolling surface as the route.
  function point(t: number, lateral: number) {
    const along = (t - 0.5) * 10;
    const height =
      0.74 * Math.sin(along * 1.15 + lateral * 0.55) +
      0.33 * Math.cos(along * 2 - lateral * 0.8) +
      0.36 * Math.sin(lateral * 1.2 + along * 0.35);
    return vertical
      ? new THREE.Vector3(lateral, height * 0.82, along)
      : new THREE.Vector3(along, height, lateral);
  }
  const contour = new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity: 0.2 });
  const fill = new THREE.MeshBasicMaterial({
    color: ground,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  const vertices: number[] = [],
    indices: number[] = [];
  const rows = 72,
    cols = 160;
  for (let j = 0; j <= rows; j++) {
    const line: THREE.Vector3[] = [];
    for (let i = 0; i <= cols; i++) {
      const p = vertical
        ? point((j / rows) * 1.6 - 0.3, (i / cols - 0.5) * 16)
        : point((i / cols) * 1.6 - 0.3, (j / rows - 0.5) * 8);
      line.push(p);
      vertices.push(p.x, p.y, p.z);
      if (j && i) {
        const k = vertices.length / 3 - 1;
        indices.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
      }
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), contour));
  }
  const land = new THREE.BufferGeometry();
  land.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  land.setIndex(indices);
  scene.add(new THREE.Mesh(land, fill));

  function path(t: number) {
    const p = point(t, (vertical ? 1.7 : 1.1) * Math.sin(t * Math.PI * 3.5 - 0.3));
    p.y += 0.19;
    return p;
  }
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 121 }, (_, i) => path(i / 120)));
  const route = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 240, 0.029, 8, false),
    new THREE.MeshBasicMaterial({ color: accent, depthTest: false, transparent: true }),
  );
  route.renderOrder = 2;
  scene.add(route);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x838383, 1.7));
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(-4, 7, 5);
  scene.add(light);
  const geometry = new THREE.SphereGeometry(0.115, 24, 18);
  const plain = new THREE.MeshStandardMaterial({
    color: ink,
    roughness: 0.5,
    depthTest: false,
    transparent: true,
  });
  const active = new THREE.MeshStandardMaterial({
    color: accent,
    roughness: 0.48,
    transparent: true,
    depthTest: false,
  });
  const nodes = positions(events).map((t, i) => {
    const mesh = new THREE.Mesh(geometry, plain);
    mesh.position.copy(path(t));
    mesh.renderOrder = 3;
    scene.add(mesh);
    return { mesh, button: markers.children[i] as HTMLButtonElement };
  });
  const projected = new THREE.Vector3();
  function draw() {
    renderer.render(scene, camera);
    for (const { mesh, button } of nodes) {
      projected.copy(mesh.position).project(camera);
      button.style.left = (projected.x + 1) * 50 + "%";
      button.style.top = (1 - projected.y) * 50 + "%";
    }
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const half = vertical ? Math.max(5.1, (3.2 * h) / w) : Math.max(2.65, (6.25 * h) / w);
    camera.left = (-half * w) / h;
    camera.right = (half * w) / h;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", draw);
  resize();
  return {
    select(index: number) {
      nodes.forEach(({ mesh, button }, i) => {
        mesh.material = i === index ? active : plain;
        mesh.scale.setScalar(
          (i === index ? 1.65 : 1) * Math.min(1.4, Math.max(0.9, events[i].size)),
        );
        button.style.zIndex = i === index ? "1" : "0";
      });
      draw();
    },
    reset: () => controls.reset(),
    zoom(factor: number) {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom);
      camera.updateProjectionMatrix();
      draw();
    },
    dispose() {
      observer.disconnect();
      controls.removeEventListener("change", draw);
      controls.dispose();
      scene.traverse(object => {
        if (object instanceof THREE.Line || object === route) object.geometry.dispose();
      });
      land.dispose();
      geometry.dispose();
      for (const material of [contour, fill, route.material, plain, active]) material.dispose();
      renderer.dispose();
    },
  };
}

export default function TimelineScene({ events, selected, onSelect }: Props) {
  const { resolvedTheme } = useTheme();
  const [vertical, setVertical] = useState(() => window.matchMedia("(max-width: 639px)").matches);
  const [unavailable, setUnavailable] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const markers = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof buildScene>>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element || !markers.current) return;
    const lost = () => setUnavailable(true);
    element.addEventListener("webglcontextlost", lost);
    try {
      scene.current = buildScene(element, markers.current, events, vertical);
    } catch {
      lost();
    }
    return () => {
      element.removeEventListener("webglcontextlost", lost);
      scene.current?.dispose();
      scene.current = null;
    };
  }, [events, vertical, resolvedTheme, unavailable]);
  useEffect(() => {
    scene.current?.select(selected);
  }, [events, selected, vertical, resolvedTheme]);
  if (unavailable)
    return (
      <p role="status" className="rounded-lg bg-muted p-5 text-sm">
        当前浏览器无法显示 3D 视图，可通过下方按钮或记录列表浏览。
      </p>
    );
  const tools = [
    {
      label: vertical ? "切换到横向" : "切换到纵向",
      Icon: vertical ? ArrowLeftRight : ArrowUpDown,
      run: () => setVertical(!vertical),
    },
    { label: "放大", Icon: ZoomIn, run: () => scene.current?.zoom(1.2) },
    { label: "缩小", Icon: ZoomOut, run: () => scene.current?.zoom(1 / 1.2) },
    { label: "重置视角", Icon: RotateCcw, run: () => scene.current?.reset() },
  ];
  return (
    <div className="isolate overflow-hidden rounded-xl border bg-background">
      <div className="relative h-[280px] overflow-hidden sm:h-[330px]">
        <canvas
          ref={canvas}
          aria-hidden
          className="block size-full cursor-grab active:cursor-grabbing"
        />
        <div ref={markers} className="pointer-events-none absolute inset-0">
          {events.map((event, i) => (
            <button
              type="button"
              tabIndex={-1}
              key={event.id}
              className="pointer-events-auto absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full hover:bg-brand/15"
              aria-label={event.title}
              title={event.title}
              aria-pressed={selected === i}
              onClick={() => onSelect(i)}
            >
              {i === selected && <span className="size-8 rounded-full border-2 border-brand" />}
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-h-12 items-center justify-between gap-1 border-t px-2 sm:px-4">
        <p className="text-xs text-muted-foreground">
          <span className="max-[360px]:hidden">拖动旋转，</span>点选节点
        </p>
        <div role="group" aria-label="调整视角" className="flex gap-0.5">
          {tools.map(({ label, Icon, run }, i) => (
            <button
              type="button"
              key={i}
              title={label}
              aria-label={label}
              className="grid size-10 place-items-center rounded-md hover:bg-muted"
              onClick={run}
            >
              <Icon className="size-[17px]" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
