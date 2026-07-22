import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ActiveEffect, CharacterKind, GameState, Player, Tile, TileId } from '../engine';
import { legalMoves, parseTileId } from '../engine';

interface BoardSceneProps {
  state: GameState;
  selectedTarget?: TileId;
  onTileSelect: (id: TileId) => void;
  quality: 'high' | 'balanced' | 'performance';
  reducedMotion: boolean;
  reducedIntensity: boolean;
  cameraCommand: { kind: 'reset' | 'focus'; nonce: number };
}

const NEUTRAL = '#c6b995';
const INK = '#17191f';

function tileColor(tile: Tile, state: GameState): string {
  if (tile.kind === 'wall') return '#242630';
  if (tile.homeFor) return state.players.find((p) => p.id === tile.homeFor)?.color ?? NEUTRAL;
  if (tile.ownerId) return state.players.find((p) => p.id === tile.ownerId)?.color ?? NEUTRAL;
  return tile.unstable ? '#9d6a68' : NEUTRAL;
}

function TileField({ state, onSelect, shadows }: { state: GameState; onSelect: (id: TileId) => void; shadows: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tiles = useMemo(() => Object.values(state.board.tiles).filter((tile) => tile.kind !== 'gap' && tile.kind !== 'wall'), [state.board.tiles]);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const center = (state.board.size - 1) / 2;
    const transform = new THREE.Object3D();
    tiles.forEach((tile, index) => {
      transform.position.set(tile.x - center, (tile.fadedRounds ? -0.05 : 0.03) + 0.17, tile.y - center);
      transform.scale.set(1, 0.34, 1);
      transform.updateMatrix();
      ref.current!.setMatrixAt(index, transform.matrix);
    });
    ref.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [state.board.size, tiles]);
  return <instancedMesh
    ref={ref}
    args={[undefined, undefined, tiles.length]}
    castShadow={shadows}
    receiveShadow={shadows}
    onClick={(event) => {
      event.stopPropagation();
      if (event.instanceId != null) onSelect(tiles[event.instanceId]!.id);
    }}
    onPointerOver={(event) => { event.stopPropagation(); document.body.style.cursor = 'pointer'; }}
    onPointerOut={() => { document.body.style.cursor = 'default'; }}
  >
    <boxGeometry args={[0.9, 1, 0.9]} />
    <meshBasicMaterial color="#5a503e" toneMapped={false} />
  </instancedMesh>;
}

function WallField({ state }: { state: GameState }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const caps = useRef<THREE.InstancedMesh>(null);
  const tiles = useMemo(() => Object.values(state.board.tiles).filter((tile) => tile.kind === 'wall'), [state.board.tiles]);
  useLayoutEffect(() => {
    if (!ref.current || !caps.current) return;
    const center = (state.board.size - 1) / 2;
    const body = new THREE.Object3D();
    const cap = new THREE.Object3D();
    tiles.forEach((tile, index) => {
      body.position.set(tile.x - center, 0.58, tile.y - center);
      body.scale.set(1, 1.08, 1);
      body.rotation.set(0, ((tile.x * 7 + tile.y * 3) % 4) * 0.035, 0);
      body.updateMatrix();
      ref.current!.setMatrixAt(index, body.matrix);
      cap.position.set(tile.x - center, 1.125, tile.y - center);
      cap.rotation.set(-Math.PI / 2, 0, body.rotation.y);
      cap.scale.setScalar(1);
      cap.updateMatrix();
      caps.current!.setMatrixAt(index, cap.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    caps.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
    caps.current.computeBoundingSphere();
  }, [state.board.size, tiles]);
  if (!tiles.length) return null;
  return <>
    <instancedMesh ref={ref} args={[undefined, undefined, tiles.length]} castShadow receiveShadow>
      <cylinderGeometry args={[0.3, 0.43, 1, 6]} />
      <meshBasicMaterial color="#242b35" toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={caps} args={[undefined, undefined, tiles.length]}>
      <circleGeometry args={[0.29, 6]} />
      <meshBasicMaterial color="#69727c" toneMapped={false} />
    </instancedMesh>
  </>;
}

function createParchmentTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#f5ecd5'; context.fillRect(0, 0, 128, 128);
  for (let index = 0; index < 90; index += 1) {
    const x = (index * 47 + 17) % 128; const y = (index * 83 + 29) % 128;
    const alpha = 0.018 + ((index * 11) % 9) / 500;
    context.fillStyle = `rgba(49,39,24,${alpha})`; context.fillRect(x, y, 1 + (index % 3), 1);
  }
  context.strokeStyle = 'rgba(57,44,24,.2)'; context.lineWidth = 2;
  context.strokeRect(5, 5, 118, 118);
  context.beginPath(); context.ellipse(64, 64, 24, 18, 0, 0, Math.PI * 2); context.stroke();
  context.lineWidth = 1; context.beginPath(); context.moveTo(41, 64); context.lineTo(87, 64); context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function TileTopGroup({ tiles, size, color, texture, onSelect }: { tiles: Tile[]; size: number; color: string; texture: THREE.Texture; onSelect: (id: TileId) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const center = (size - 1) / 2;
    const transform = new THREE.Object3D();
    tiles.forEach((tile, index) => {
      transform.position.set(tile.x - center, tile.fadedRounds ? 0.292 : 0.372, tile.y - center);
      transform.rotation.set(-Math.PI / 2, 0, 0);
      transform.scale.setScalar(1);
      transform.updateMatrix();
      ref.current!.setMatrixAt(index, transform.matrix);
    });
    ref.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [size, tiles]);
  return <instancedMesh
    ref={ref}
    args={[undefined, undefined, tiles.length]}
    onClick={(event) => {
      event.stopPropagation();
      if (event.instanceId != null) onSelect(tiles[event.instanceId]!.id);
    }}
    onPointerOver={(event) => { event.stopPropagation(); document.body.style.cursor = 'pointer'; }}
    onPointerOut={() => { document.body.style.cursor = 'default'; }}
  >
    <planeGeometry args={[0.84, 0.84]} />
    <meshBasicMaterial color={color} map={texture} toneMapped={false} />
  </instancedMesh>;
}

function TileTops({ state, onSelect }: { state: GameState; onSelect: (id: TileId) => void }) {
  const texture = useMemo(createParchmentTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const groups = useMemo(() => {
    const result = new Map<string, Tile[]>();
    Object.values(state.board.tiles).forEach((tile) => {
      if (tile.kind === 'gap' || tile.kind === 'wall') return;
      const key = tile.fadedRounds ? '#696a70' : tileColor(tile, state);
      const group = result.get(key) ?? [];
      group.push(tile);
      result.set(key, group);
    });
    return [...result.entries()];
  }, [state]);
  return <>{groups.map(([color, tiles]) => <TileTopGroup key={color} color={color} texture={texture} tiles={tiles} size={state.board.size} onSelect={onSelect} />)}</>;
}

function OwnerMark({ player, tiles, size }: { player: Player; tiles: Tile[]; size: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const center = (size - 1) / 2;
    const transform = new THREE.Object3D();
    tiles.forEach((tile, index) => {
      transform.position.set(tile.x - center, tile.fadedRounds ? 0.145 : 0.39, tile.y - center);
      transform.rotation.set(-Math.PI / 2, 0, player.pattern === 'diamonds' ? Math.PI / 4 : player.pattern === 'lines' ? Math.PI / 2 : 0);
      transform.scale.setScalar(tile.fadedRounds ? 0.82 : 1);
      transform.updateMatrix();
      ref.current!.setMatrixAt(index, transform.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [player.pattern, size, tiles]);
  const material = <meshBasicMaterial color="#f7e8bd" transparent opacity={0.5} depthWrite={false} />;
  return <instancedMesh ref={ref} args={[undefined, undefined, tiles.length]}>
    {player.pattern === 'rings' || player.pattern === 'waves' ? <ringGeometry args={[0.18, player.pattern === 'waves' ? 0.24 : 0.28, 16]} />
      : player.pattern === 'dots' ? <circleGeometry args={[0.11, 12]} />
      : player.pattern === 'diamonds' ? <planeGeometry args={[0.23, 0.23]} />
      : <planeGeometry args={[player.pattern === 'cross' ? 0.34 : 0.47, 0.07]} />}
    {material}
  </instancedMesh>;
}

function OwnershipMarks({ state }: { state: GameState }) {
  return <>{state.players.map((player) => {
    const tiles = Object.values(state.board.tiles).filter((tile) => (tile.ownerId ?? tile.homeFor) === player.id && tile.kind !== 'gap' && tile.kind !== 'wall');
    return tiles.length ? <OwnerMark key={player.id} player={player} tiles={tiles} size={state.board.size} /> : null;
  })}</>;
}

function SelectionRing({ color }: { color: string }) {
  return <mesh position={[0, 0.41, 0]} rotation={[-Math.PI / 2, 0, 0]}>
    <ringGeometry args={[0.38, 0.44, 32]} />
    <meshBasicMaterial color={color} transparent opacity={0.82} depthWrite={false} />
  </mesh>;
}

function Fortification({ color }: { color: string }) {
  return <group position={[0, 0.5, 0]}>
    <mesh castShadow><torusGeometry args={[0.29, 0.045, 8, 24]} /><meshStandardMaterial color="#e6d8aa" metalness={0.7} roughness={0.28} /></mesh>
    {[0, 1, 2, 3].map((i) => <mesh key={i} position={[Math.cos(i * Math.PI / 2) * 0.3, 0, Math.sin(i * Math.PI / 2) * 0.3]} castShadow>
      <boxGeometry args={[0.09, 0.3, 0.09]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.16} />
    </mesh>)}
  </group>;
}

function RuneWell({ color }: { color: string }) {
  return <group position={[0, 0.62, 0]}>
    <mesh position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.3, 0.39, 24]} /><meshBasicMaterial color={color} transparent opacity={0.66} depthWrite={false} toneMapped={false} /></mesh>
    <mesh><cylinderGeometry args={[0.27, 0.35, 0.28, 8]} /><meshStandardMaterial color="#343b45" metalness={0.6} roughness={0.3} /></mesh>
    <mesh position={[0, 0.33, 0]} rotation={[0, Math.PI / 4, 0]}><octahedronGeometry args={[0.21, 0]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.8} roughness={0.16} /></mesh>
    <mesh position={[0, 0.78, 0]}><cylinderGeometry args={[0.055, 0.13, 0.88, 10, 1, true]} /><meshBasicMaterial color={color} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} /></mesh>
  </group>;
}

function HomeSeal({ color }: { color: string }) {
  return <mesh position={[0, 0.42, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
    <torusGeometry args={[0.28, 0.045, 6, 4]} />
    <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} metalness={0.5} />
  </mesh>;
}

function UnstableMark() {
  return <group position={[0, 0.42, 0]}>
    <mesh rotation={[-Math.PI / 2, 0, 0.4]}><planeGeometry args={[0.06, 0.62]} /><meshBasicMaterial color="#d07a65" /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, -0.5]}><planeGeometry args={[0.045, 0.48]} /><meshBasicMaterial color="#d07a65" /></mesh>
  </group>;
}

function EffectMarker({ effect }: { effect: ActiveEffect }) {
  const palette = { caster: '#efcf7d', gold: '#efcf7d', ember: '#ff7657', verdant: '#72d09a', aether: '#80cce8', monochrome: '#c5c9d2' } as const;
  const color = effect.primitive.type === 'hazard' ? '#ff6c47' : effect.primitive.type === 'protect' ? '#7de2d0' : effect.primitive.type === 'block' ? '#b894ed' : palette[effect.visual.palette];
  const motif = effect.visual.motif;
  return <group position={[0, 0.55, 0]}>
    {motif === 'barrier' || effect.primitive.type === 'protect' ? <mesh><sphereGeometry args={[0.52, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshBasicMaterial color={color} wireframe transparent opacity={0.3} /></mesh>
      : motif === 'portal' ? <><mesh rotation={[0, 0, 0]}><torusGeometry args={[0.34, 0.055, 8, 24]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh><mesh scale={0.76} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.34, 0.032, 6, 20]} /><meshBasicMaterial color="#f1dc9a" transparent opacity={0.65} /></mesh></>
      : motif === 'beacon' ? <><mesh position={[0, 0.42, 0]}><cylinderGeometry args={[0.06, 0.15, 1.15, 10, 1, true]} /><meshBasicMaterial color={color} transparent opacity={0.24} side={THREE.DoubleSide} depthWrite={false} /></mesh><mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.34, 0.43, 24]} /><meshBasicMaterial color={color} /></mesh></>
      : motif === 'flame' ? <><mesh position={[0, 0.18, 0]}><coneGeometry args={[0.28, 0.75, 10]} /><meshBasicMaterial color={color} transparent opacity={0.72} /></mesh><mesh position={[0, 0.08, 0]}><coneGeometry args={[0.13, 0.44, 8]} /><meshBasicMaterial color="#ffd98a" /></mesh></>
      : motif === 'vine' ? <><mesh position={[-0.14, 0.05, 0]} rotation={[0, 0, -0.45]}><cylinderGeometry args={[0.035, 0.055, 0.7, 7]} /><meshBasicMaterial color={color} /></mesh><mesh position={[0.16, 0.08, 0]} rotation={[0, 0, 0.5]}><cylinderGeometry args={[0.03, 0.05, 0.6, 7]} /><meshBasicMaterial color="#acd477" /></mesh></>
      : motif === 'crack' ? <UnstableMark />
      : effect.primitive.type === 'block' ? <mesh><boxGeometry args={[0.72, 0.62, 0.12]} /><meshBasicMaterial color={color} transparent opacity={0.74} /></mesh>
      : <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.34, 0.43, 20]} /><meshBasicMaterial color={color} transparent opacity={0.82} /></mesh>}
  </group>;
}

function CharacterGeometry({ kind, color }: { kind: CharacterKind; color: string }) {
  return <>
    <mesh position={[0, 0.22, 0]} castShadow><sphereGeometry args={[0.22, 16, 12]} /><meshStandardMaterial color={color} roughness={0.46} /></mesh>
    <mesh position={[0, 0.53, 0]} castShadow><sphereGeometry args={[0.16, 16, 12]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.12} /></mesh>
    {kind === 'warden' && <mesh position={[0, 0.73, 0]}><cylinderGeometry args={[0.19, 0.14, 0.16, 6]} /><meshStandardMaterial color="#d8c68f" metalness={0.5} /></mesh>}
    {kind === 'scribe' && <mesh position={[0.13, 0.68, 0]} rotation={[0, 0, -0.35]}><coneGeometry args={[0.055, 0.45, 8]} /><meshStandardMaterial color="#e8d6a3" /></mesh>}
    {kind === 'oracle' && <mesh position={[0, 0.56, 0.15]}><sphereGeometry args={[0.06, 10, 8]} /><meshStandardMaterial color="#f5dda3" emissive="#f5dda3" emissiveIntensity={1.8} /></mesh>}
    {kind === 'ranger' && <mesh position={[0, 0.72, 0]} rotation={[0, 0, 0.18]}><coneGeometry args={[0.24, 0.34, 12]} /><meshStandardMaterial color="#20232b" /></mesh>}
    {kind === 'moth' && <><mesh position={[-0.21, 0.48, 0]} rotation={[0, 0, -0.45]}><sphereGeometry args={[0.17, 12, 7]} /><meshStandardMaterial color={color} transparent opacity={0.64} /></mesh><mesh position={[0.21, 0.48, 0]} rotation={[0, 0, 0.45]}><sphereGeometry args={[0.17, 12, 7]} /><meshStandardMaterial color={color} transparent opacity={0.64} /></mesh></>}
    {kind === 'crown' && <mesh position={[0, 0.75, 0]}><torusGeometry args={[0.14, 0.045, 6, 8]} /><meshStandardMaterial color="#e7cc82" metalness={0.7} /></mesh>}
    <mesh position={[0, 0.54, 0.145]}><sphereGeometry args={[0.035, 8, 6]} /><meshBasicMaterial color="#fff3c4" /></mesh>
  </>;
}

function PlayerPiece({ player, size, active, reducedMotion }: { player: Player; size: number; active: boolean; reducedMotion: boolean }) {
  const { invalidate } = useThree();
  const group = useRef<THREE.Group>(null);
  const target = useMemo(() => parseTileId(player.position), [player.position]);
  const destination = useMemo(() => new THREE.Vector3(target.x - (size - 1) / 2, 0.56, target.y - (size - 1) / 2), [size, target.x, target.y]);
  const from = useRef(destination.clone()); const to = useRef(destination.clone()); const progress = useRef(1); const lastPosition = useRef(player.position);
  useEffect(() => {
    if (!group.current || lastPosition.current === player.position) return;
    from.current.copy(group.current.position); to.current.copy(destination); progress.current = reducedMotion ? 1 : 0; lastPosition.current = player.position;
    if (reducedMotion) group.current.position.copy(destination);
    invalidate();
  }, [destination, invalidate, player.position, reducedMotion]);
  useFrame((_, delta) => {
    if (!group.current) return;
    if (progress.current < 1) {
      progress.current = Math.min(1, progress.current + delta / 0.58);
      const t = progress.current; const eased = t * t * (3 - 2 * t);
      group.current.position.lerpVectors(from.current, to.current, eased);
      group.current.position.y = THREE.MathUtils.lerp(from.current.y, to.current.y, eased) + Math.sin(Math.PI * t) * 0.82;
      const squash = Math.sin(Math.PI * Math.min(1, t * 1.3)) * 0.1;
      group.current.scale.set(1 + squash * 0.35, 1 - squash * 0.5, 1 + squash * 0.35);
      if (t === 1) { group.current.position.copy(to.current); group.current.scale.setScalar(1); }
      if (t < 1) invalidate();
    }
  });
  return <group ref={group} position={destination.toArray()}>
    <CharacterGeometry kind={player.character} color={player.color} />
    {active && <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.3, 0.38, 24]} /><meshBasicMaterial color="#f0d68e" transparent opacity={0.86} /></mesh>}
  </group>;
}

function CameraRig({ state, command }: { state: GameState; command: BoardSceneProps['cameraCommand'] }) {
  const { camera, gl, invalidate } = useThree(); const controls = useRef<OrbitControls>();
  useEffect(() => {
    const instance = new OrbitControls(camera, gl.domElement);
    instance.enableDamping = true; instance.dampingFactor = 0.08; instance.minDistance = 6; instance.maxDistance = 34;
    instance.minPolarAngle = 0.38; instance.maxPolarAngle = 1.28; instance.screenSpacePanning = true;
    instance.panSpeed = 0.7; instance.rotateSpeed = 0.55; instance.zoomSpeed = 0.8; controls.current = instance;
    const requestFrame = () => invalidate();
    instance.addEventListener('change', requestFrame);
    invalidate();
    return () => { instance.removeEventListener('change', requestFrame); instance.dispose(); controls.current = undefined; };
  }, [camera, gl.domElement, invalidate]);
  useFrame(() => { if (controls.current?.update()) invalidate(); });
  useEffect(() => {
    const boardScale = Math.max(9, state.board.size);
    if (command.kind === 'reset') {
      camera.position.set(boardScale * 0.86, boardScale * 0.88, boardScale * 0.94);
      controls.current?.target.set(0, 0, 0); controls.current?.update();
    } else {
      const tile = parseTileId(state.players[state.turnIndex]!.position); const c = (state.board.size - 1) / 2;
      controls.current?.target.set(tile.x - c, 0, tile.y - c); controls.current?.update();
    }
    invalidate();
  }, [camera, command.nonce, command.kind, invalidate, state.board.size, state.players, state.turnIndex]);
  return null;
}

function AmbientGlyphs({ count, size }: { count: number; size: number }) {
  const positions = useMemo(() => {
    const values = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      const seed = Math.sin(index * 9283.17) * 43758.5453;
      const random = seed - Math.floor(seed);
      values[index * 3] = (random - 0.5) * (size + 4);
      values[index * 3 + 1] = 0.7 + ((index * 0.618) % 1) * 4;
      values[index * 3 + 2] = (((random * 7.13) % 1) - 0.5) * (size + 4);
    }
    return values;
  }, [count, size]);
  return <points><bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry><pointsMaterial color="#d8c58d" size={0.035} transparent opacity={0.24} sizeAttenuation depthWrite={false} /></points>;
}

function BoardWorld(props: BoardSceneProps) {
  const { state } = props;
  const legal = useMemo(() => new Set(state.phase === 'move' ? legalMoves(state.board, state.players, state.players[state.turnIndex]!.id, state.activeEffects) : []), [state]);
  const effectsByTile = useMemo(() => {
    const result = new Map<string, ActiveEffect>();
    state.activeEffects.forEach((effect) => effect.primitive.targetTileIds.forEach((id) => result.set(id, effect)));
    return result;
  }, [state.activeEffects]);
  const size = state.board.size;
  const phase = Math.min(1, (state.round - 1) / 17);
  return <>
    <color attach="background" args={[phase > 0.65 ? '#090710' : '#0c1016']} />
    <fog attach="fog" args={[phase > 0.65 ? '#090710' : '#0c1016', 18, 44]} />
    <ambientLight intensity={0.72} color="#fff4d8" />
    <hemisphereLight intensity={1.18} color="#d8e4ef" groundColor="#24201b" />
    <directionalLight castShadow={props.quality === 'high'} position={[7, 14, 9]} intensity={1.65} color="#ffe7b0" shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
    <mesh position={[0, -0.46, 0]} receiveShadow={props.quality === 'high'}>
      <boxGeometry args={[size + 1.25, 0.8, size + 1.25]} />
      <meshStandardMaterial color={INK} roughness={0.78} metalness={0.22} />
    </mesh>
    <TileField state={state} onSelect={props.onTileSelect} shadows={props.quality === 'high'} />
    <WallField state={state} />
    <TileTops state={state} onSelect={props.onTileSelect} />
    <OwnershipMarks state={state} />
    {Object.values(state.board.tiles).map((tile) => {
      if (tile.kind === 'gap' || tile.kind === 'wall') return null;
      const center = (size - 1) / 2;
      const color = tileColor(tile, state);
      return <group key={tile.id} position={[tile.x - center, 0, tile.y - center]}>
        {legal.has(tile.id) && <SelectionRing color="#71ead0" />}
        {props.selectedTarget === tile.id && <SelectionRing color="#f0d58f" />}
        {tile.fortified && <Fortification color={color} />}
        {tile.kind === 'rune' && <RuneWell color={tile.ownerId ? color : '#83a9ef'} />}
        {tile.kind === 'home' && <HomeSeal color={color} />}
        {tile.unstable && <UnstableMark />}
        {effectsByTile.get(tile.id) && <EffectMarker effect={effectsByTile.get(tile.id)!} />}
      </group>;
    })}
    {state.players.map((player, index) => <PlayerPiece key={player.id} player={player} size={size} active={index === state.turnIndex} reducedMotion={props.reducedMotion} />)}
    {props.quality !== 'performance' && !props.reducedIntensity && <AmbientGlyphs count={props.quality === 'high' ? 90 : 45} size={size} />}
    <CameraRig state={state} command={props.cameraCommand} />
  </>;
}

function BoardScene(props: BoardSceneProps) {
  const cameraDistance = Math.max(11, props.state.board.size * 1.1);
  return <div className="board-canvas" aria-label="Interactive three-dimensional INKDOM board">
    <Canvas
      frameloop="demand"
      shadows={props.quality === 'high'}
      dpr={props.quality === 'high' ? Math.min(window.devicePixelRatio, 1.25) : props.quality === 'balanced' ? 1 : 0.75}
      camera={{ position: [cameraDistance * 0.65, cameraDistance * 0.72, cameraDistance * 0.78], fov: 38, near: 0.1, far: 90 }}
      gl={{ antialias: props.quality !== 'performance', alpha: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.outputColorSpace = THREE.SRGBColorSpace; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.18; }}
    >
      <Suspense fallback={null}><BoardWorld {...props} /></Suspense>
    </Canvas>
  </div>;
}

export default memo(BoardScene);
