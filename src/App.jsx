import React, { Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  Center,
  Environment,
  Html,
  useGLTF,
} from '@react-three/drei';
import * as THREE from 'three';
import detailVideo from './video.mp4';
import carModelUrl from './mercedes-amg_gt3__www.vecarz.com.glb?url';
import './styles.css';

const introCopy =
  'Challenging yourself means being able to reach everything, but never the zenith. The 2015 introduced Mercedes-AMG GT3 immediately set new benchmarks. Its successor, unveiled in 2019, defines a new level of user-friendliness and economic efficiency.';

const specCopy = [
  '650 Nm | 3.0 s | 0-100 km/h | 404 kW',
  'AMG 6.3-litre V8 naturally aspirated engine (6.208 cm³)',
  'Sequential AMG 6-gear race car transmission',
];

const lightingTargets = {
  ambient: 1.75,
  directional: 3.3,
  spot: 2.1,
};

const frontViewY = 0.18;

const viewPresets = [
  { id: 'front', label: '1', ariaLabel: '正面', rotation: { x: 0, y: frontViewY } },
  { id: 'rear', label: '2', ariaLabel: '正后面', rotation: { x: 0, y: frontViewY + Math.PI } },
  { id: 'side', label: '3', ariaLabel: '正侧面', rotation: { x: 0, y: frontViewY - Math.PI / 2 } },
];

const doorSetups = {
  left: {
    names: ['DOOR_L_294', 'DOOR_L1_242'],
    pivot: new THREE.Vector3(0.0082, 0.0073, 0.0043),
    openRotation: -1.05,
  },
  right: {
    names: ['DOOR_R_277', 'DOOR_R1_231'],
    pivot: new THREE.Vector3(-0.0082, 0.0073, 0.0043),
    openRotation: 1.05,
  },
};

function getRevealDelay(index, seed, baseDelay) {
  const random = Math.sin((index + 1) * (seed + 17.23)) * 10000;
  const normalized = random - Math.floor(random);

  return `${baseDelay + normalized * 780 + (index % 4) * 24}ms`;
}

function RevealText({
  as: Component = 'span',
  className = '',
  text,
  baseDelay = 0,
  seed = 1,
}) {
  return (
    <Component className={`reveal-text ${className}`} aria-label={text}>
      {Array.from(text).map((char, index) => (
        <span
          key={`${char}-${index}`}
          className="reveal-char"
          aria-hidden="true"
          style={{ '--char-delay': getRevealDelay(index, seed, baseDelay) }}
        >
          {char}
        </span>
      ))}
    </Component>
  );
}

function cloneModelWithUniqueMaterials(scene) {
  const clonedScene = scene.clone(true);

  clonedScene.traverse((child) => {
    if (!child.isMesh) return;

    child.frustumCulled = false;

    if (Array.isArray(child.material)) {
      child.material = child.material.map((material) => material.clone());
      return;
    }

    child.material = child.material.clone();
  });

  return clonedScene;
}

function CarModel({ rotationControl, interactionState }) {
  const { scene } = useGLTF(carModelUrl);
  const model = useMemo(() => cloneModelWithUniqueMaterials(scene), [scene]);
  const carGroup = useRef(null);
  const entranceStartTime = useRef(null);
  const doorPivots = useRef({ left: null, right: null });
  const doorOpen = useRef({ left: false, right: false });

  useLayoutEffect(() => {
    model.updateMatrixWorld(true);

    Object.entries(doorSetups).forEach(([side, setup]) => {
      const pivot = new THREE.Object3D();
      pivot.name = `${side}_door_pivot`;
      pivot.position.copy(setup.pivot);
      model.add(pivot);
      model.updateMatrixWorld(true);

      setup.names.forEach((name) => {
        const doorPart = model.getObjectByName(name);
        if (doorPart) pivot.attach(doorPart);
      });

      doorPivots.current[side] = pivot;
    });

    interactionState.current.introComplete = true;
  }, [interactionState, model]);

  useFrame((_, delta) => {
    if (entranceStartTime.current === null) {
      entranceStartTime.current = _.clock.elapsedTime;
    }

    const entranceProgress = THREE.MathUtils.smoothstep(
      _.clock.elapsedTime - entranceStartTime.current,
      0,
      1.15,
    );

    if (carGroup.current) {
      carGroup.current.rotation.x = THREE.MathUtils.damp(
        carGroup.current.rotation.x,
        rotationControl.current.x,
        18,
        delta,
      );
      carGroup.current.rotation.y = THREE.MathUtils.damp(
        carGroup.current.rotation.y,
        rotationControl.current.y,
        18,
        delta,
      );
      carGroup.current.position.y = THREE.MathUtils.lerp(0.03, 0.08, entranceProgress);
      carGroup.current.scale.setScalar(THREE.MathUtils.lerp(99, 102, entranceProgress));
    }

    Object.entries(doorSetups).forEach(([side, setup]) => {
      const pivot = doorPivots.current[side];
      if (!pivot) return;

      const targetRotation = doorOpen.current[side] ? setup.openRotation : 0;
      pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, targetRotation, 8, delta);
    });
  });

  const handleDoorClick = useCallback((event, side) => {
    if (!interactionState.current.introComplete) {
      event.stopPropagation();
      return;
    }

    if (performance.now() < interactionState.current.suppressClickUntil) {
      event.stopPropagation();
      return;
    }

    event.stopPropagation();
    doorOpen.current[side] = !doorOpen.current[side];
  }, [interactionState]);

  return (
    <group
      ref={carGroup}
      rotation={[0, -0.58, 0]}
      position={[0, 0.03, 0]}
      scale={99}
    >
      <Center>
        <primitive object={model} />
        <mesh
          position={[0.0082, 0.0073, -0.002]}
          renderOrder={10}
          onClick={(event) => handleDoorClick(event, 'left')}
        >
          <boxGeometry args={[0.01, 0.014, 0.02]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <mesh
          position={[-0.0082, 0.0073, -0.002]}
          renderOrder={10}
          onClick={(event) => handleDoorClick(event, 'right')}
        >
          <boxGeometry args={[0.01, 0.014, 0.02]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Center>
    </group>
  );
}

function SceneLighting() {
  return (
    <>
      <ambientLight intensity={lightingTargets.ambient} />
      <directionalLight position={[0, 0, 30]} intensity={lightingTargets.directional} />
      <spotLight position={[5, 6, 2]} intensity={lightingTargets.spot} angle={0.42} penumbra={0.72} />
    </>
  );
}

function LoadingModel() {
  return (
    <Html center className="model-loader">
      <div className="loader-shell" aria-label="Loading">
        <span className="loader-line loader-line-top" />
        <span className="loader-word">
          {'Loading'.split('').map((letter, index) => (
            <span key={`${letter}-${index}`} style={{ '--letter-index': index }}>
              {letter}
            </span>
          ))}
        </span>
        <span className="loader-track">
          <span />
        </span>
        <span className="loader-line loader-line-bottom" />
      </div>
    </Html>
  );
}

function CarCanvas({ rotationControl, interactionState }) {
  return (
    <Canvas
      className="car-canvas"
      dpr={[1, 1.75]}
      camera={{ position: [4.5, 2.35, 6.8], fov: 31, near: 0.1, far: 100 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
    >
      <SceneLighting />
      <Suspense fallback={<LoadingModel />}>
        <CarModel
          rotationControl={rotationControl}
          interactionState={interactionState}
        />
        <Environment preset="studio" />
      </Suspense>
    </Canvas>
  );
}

function App() {
  const rotationControl = useRef({ x: 0, y: -0.58 });
  const [activeView, setActiveView] = useState(null);
  const interactionState = useRef({
    dragging: false,
    captured: false,
    introComplete: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    suppressClickUntil: 0,
  });

  const handleDragStart = useCallback((event) => {
    if (event.button !== 0) return;
    if (!interactionState.current.introComplete) return;

    interactionState.current.dragging = true;
    interactionState.current.startX = event.clientX;
    interactionState.current.startY = event.clientY;
    interactionState.current.lastX = event.clientX;
    interactionState.current.lastY = event.clientY;
    interactionState.current.moved = false;
    interactionState.current.captured = false;
  }, []);

  const handleDragMove = useCallback((event) => {
    if (!interactionState.current.dragging) return;

    const dx = event.clientX - interactionState.current.lastX;
    const dy = event.clientY - interactionState.current.lastY;
    const movedDistance = Math.hypot(
      event.clientX - interactionState.current.startX,
      event.clientY - interactionState.current.startY,
    );

    if (movedDistance > 4) {
      interactionState.current.moved = true;
      setActiveView(null);

      if (!interactionState.current.captured) {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        interactionState.current.captured = true;
      }
    }

    rotationControl.current.y += dx * 0.006;
    rotationControl.current.x = THREE.MathUtils.clamp(rotationControl.current.x + dy * 0.0035, -0.34, 0.2);

    interactionState.current.lastX = event.clientX;
    interactionState.current.lastY = event.clientY;
    event.preventDefault();
  }, []);

  const handlePresetView = useCallback((preset) => {
    rotationControl.current.x = preset.rotation.x;
    rotationControl.current.y = preset.rotation.y;
    setActiveView(preset.id);
  }, []);

  const handleDragEnd = useCallback((event) => {
    if (!interactionState.current.dragging) return;

    if (interactionState.current.moved) {
      interactionState.current.suppressClickUntil = performance.now() + 250;
    }

    interactionState.current.dragging = false;
    if (interactionState.current.captured && event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    interactionState.current.captured = false;
  }, []);

  return (
    <main className="poster-shell" aria-label="Mercedes AMG GT3 presentation">
      <section className="title-block" aria-labelledby="car-title">
        <h1 id="car-title">
          <RevealText className="title-line" text="Mercedes" baseDelay={120} seed={1.4} />
          <RevealText className="title-line" text="AMG GT3" baseDelay={220} seed={2.7} />
        </h1>
        <div className="spec-list" aria-label="Vehicle specifications">
          {specCopy.map((line, index) => (
            <RevealText
              key={line}
              as="p"
              className="spec-line"
              text={line}
              baseDelay={420 + index * 130}
              seed={4.1 + index}
            />
          ))}
        </div>
      </section>

      <section
        className="model-stage"
        aria-label="Interactive Mercedes AMG GT3 3D model"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
      >
        <div className="canvas-frame">
          <CarCanvas rotationControl={rotationControl} interactionState={interactionState} />
        </div>
      </section>

      <aside className="detail-panel" aria-label="Mercedes AMG GT3 detail">
        <video
          src={detailVideo}
          aria-label="Mercedes AMG GT3 mechanical close-up"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
        />
        <RevealText
          as="p"
          className="detail-copy"
          text={introCopy}
          baseDelay={720}
          seed={8.6}
        />
      </aside>

      <nav className="view-controls" aria-label="Mercedes AMG GT3 view controls">
        {viewPresets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="view-button"
            aria-label={preset.ariaLabel}
            aria-pressed={activeView === preset.id}
            onClick={() => handlePresetView(preset)}
          >
            {preset.label}
          </button>
        ))}
      </nav>
    </main>
  );
}

useGLTF.preload(carModelUrl);

createRoot(document.getElementById('root')).render(<App />);
