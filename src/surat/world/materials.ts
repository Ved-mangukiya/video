import * as THREE from 'three';

/**
 * One table of physical surface values for the street and the hospital. Constants marked `physicallybased.info`
 * were taken as reference values; the rest are art-directed for weathered Surat surfaces.
 */
export type MaterialSourceType = 'physicallybased.info' | 'art-directed' | 'ambientcg-cc0';
export type ArtDirectionProfile = 'photorealistic' | 'hand-painted-anime' | 'stylized-realism';
export type MaterialCategory = 'organic' | 'fabric' | 'polymer' | 'transparent' | 'cryo' | 'mineral' | 'wood' | 'metal' | 'paint' | 'surat-arch' | 'hospital';

export interface MaterialSpec {
  id: string; name: string; category: MaterialCategory;
  baseColorHex: string; albedoLinearNote: string;
  roughness: number; roughnessRange: [number, number];
  /** Near 0 for everything that is not bare metal. */
  metalness: number;
  ior: number; normalScale: number; displacementMm: number; aoStrength: number;
  clearcoat?: number; clearcoatRoughness?: number; sheen?: number; anisotropy?: number; transmission?: number; subsurfaceNote?: string;
  /** 0 metal and glass .. 1 soil. */
  porosity: number; wetRoughness: number; wetAlbedoFactor: number;
  sourceType: MaterialSourceType; sourceNote: string; imperfectionGuidance: string;
  artProfile: ArtDirectionProfile; suratActive: boolean;
}

type More = Partial<Pick<MaterialSpec, 'metalness' | 'ior' | 'normalScale' | 'displacementMm' | 'aoStrength' | 'clearcoat' | 'clearcoatRoughness' | 'sheen' | 'anisotropy' | 'transmission' | 'subsurfaceNote' | 'suratActive' | 'sourceNote'>>;
const PB = 'physicallybased.info' as const, AD = 'art-directed' as const;
const spec = (id: string, category: MaterialCategory, baseColorHex: string, roughness: number, roughnessRange: [number, number], [porosity, wetRoughness, wetAlbedoFactor]: [number, number, number], sourceType: MaterialSourceType, imperfectionGuidance: string, more: More = {}): MaterialSpec => {
  const c = new THREE.Color(baseColorHex);
  return {
    id, name: id.replace(/-/g, ' '), category, baseColorHex, albedoLinearNote: `linear ${c.r.toFixed(3)} ${c.g.toFixed(3)} ${c.b.toFixed(3)}`, roughness, roughnessRange, metalness: 0, ior: 1.5, normalScale: 0.6, displacementMm: 0, aoStrength: 0.6,
    porosity, wetRoughness, wetAlbedoFactor, sourceType, sourceNote: sourceType === PB ? 'Reference constants from physicallybased.info; colour adjusted for wear.' : 'Judged by eye against daylight stills.', imperfectionGuidance, artProfile: 'photorealistic', suratActive: true, ...more,
  };
};

export const MATERIALS: MaterialSpec[] = [
  spec('skin-medium-indian', 'organic', '#B07C5B', 0.48, [0.34, 0.62], [0.12, 0.2, 0.88], PB, 'Pore micro-bump, dry knuckles, oilier T-zone.', { ior: 1.4, subsurfaceNote: 'Random walk radii 1.0, 0.35, 0.2' }),
  spec('hair-dark-indian', 'organic', '#231D19', 0.38, [0.26, 0.54], [0.2, 0.14, 0.58], PB, 'Two highlights along the strand, flyaways.', { ior: 1.55, anisotropy: 0.85 }),
  spec('fabric-cotton', 'fabric', '#D2CBBF', 0.9, [0.82, 0.96], [0.85, 0.52, 0.52], AD, 'Weave normal, darker creases, dusty hems.', { sheen: 0.55 }),
  spec('fabric-denim', 'fabric', '#394A5E', 0.88, [0.78, 0.95], [0.8, 0.5, 0.55], AD, 'Twill lines, faded knees, darker seams.', { sheen: 0.4 }),
  spec('leather-worn', 'organic', '#4A3528', 0.56, [0.34, 0.72], [0.3, 0.24, 0.72], AD, 'Scuffed piping, polished where hands rest.', { clearcoat: 0.15 }),
  spec('fabric-silk', 'fabric', '#8E4B49', 0.42, [0.28, 0.56], [0.55, 0.22, 0.56], PB, 'Only the zari border is metallic.', { ior: 1.54, sheen: 0.72, anisotropy: 0.65 }),
  spec('fabric-wool', 'fabric', '#6C655D', 0.94, [0.88, 0.98], [0.9, 0.6, 0.55], AD, 'Fuzz at the silhouette.', { ior: 1.53, sheen: 0.85, suratActive: false }),
  spec('plastic-molded-hdpe', 'polymer', '#4E6478', 0.42, [0.24, 0.62], [0.02, 0.12, 0.92], PB, 'Sun chalking on top, grime between ribs.', { ior: 1.52 }),
  spec('rubber-vulcanized', 'polymer', '#252627', 0.84, [0.68, 0.92], [0.15, 0.28, 0.72], PB, 'Dust in the tread, scrubbed shoulder.', { ior: 1.52, displacementMm: 3.5 }),
  spec('glass-architectural', 'transparent', '#D8E2E0', 0.04, [0.02, 0.18], [0, 0.015, 1], PB, 'Wiper arcs, dust along the lower edge.', { ior: 1.52, transmission: 0.92 }),
  spec('water-clear-puddle', 'transparent', '#1E2426', 0.02, [0.01, 0.08], [0, 0.02, 1], PB, 'At most a faint oil sheen by the drains.', { ior: 1.333, transmission: 0.85, sourceNote: 'Reflectance looking straight down 0.020.' }),
  spec('snow-packed', 'cryo', '#E2E6EA', 0.86, [0.68, 0.94], [0.6, 0.3, 0.9], PB, 'Not used in Surat.', { ior: 1.31, suratActive: false }),
  spec('ice-crystalline', 'cryo', '#C7D9E2', 0.14, [0.04, 0.42], [0, 0.04, 1], PB, 'Not used in Surat.', { ior: 1.309, suratActive: false }),
  spec('wood-weathered-teak', 'wood', '#6B4D35', 0.74, [0.5, 0.9], [0.55, 0.32, 0.58], AD, 'Rougher growth rings, varnish peeled near the ground.'),
  spec('concrete-raw-rcc', 'mineral', '#9C968D', 0.9, [0.82, 0.96], [0.72, 0.44, 0.56], AD, 'Formwork holes, salt bloom, chipped corners.'),
  spec('asphalt-oxidized', 'mineral', '#4B4D50', 0.94, [0.8, 0.97], [0.8, 0.26, 0.46], AD, 'Cracks, polished wheel tracks; water reflects by Fresnel, never by metalness.', { displacementMm: 4 }),
  spec('stone-granite-kota', 'mineral', '#5C635D', 0.58, [0.22, 0.82], [0.25, 0.16, 0.72], AD, 'Treads polished by feet.', { ior: 1.52 }),
  spec('brick-weathered-clay', 'mineral', '#965642', 0.92, [0.85, 0.97], [0.82, 0.52, 0.52], AD, 'Every brick fired a little differently, recessed mortar.'),
  spec('metal-steel-suite', 'metal', '#C2C7CB', 0.32, [0.26, 0.62], [0, 0.12, 1], PB, 'Brushed 0.32, galvanised 0.48, cast iron 0.62.', { metalness: 1, anisotropy: 0.55, ior: 2.5 }),
  spec('rust-iron-oxide', 'metal', '#6B3A24', 0.88, [0.78, 0.95], [0.68, 0.42, 0.6], AD, 'Oxide is not metallic; weld joints, bolts, lower skirts.', { metalness: 0.05 }),
  spec('paint-surfaces-suite', 'paint', '#C7C2B6', 0.86, [0.42, 0.9], [0.3, 0.3, 0.7], AD, 'Emulsion 0.88, enamel 0.42, road paint worn away by a third.', { ior: 1.51 }),
  spec('car-paint-clearcoat', 'paint', '#9DA1A4', 0.42, [0.3, 0.55], [0, 0.03, 1], PB, 'Slight orange peel, splash band on the sills.', { metalness: 0.7, clearcoat: 1, clearcoatRoughness: 0.08 }),
  spec('ceramic-glazed', 'mineral', '#5B3829', 0.16, [0.1, 0.4], [0, 0.05, 1], PB, 'Crazing; matte grout on tiles.', { ior: 1.54, clearcoat: 0.85 }),
  spec('soil-dusty-loam', 'mineral', '#5B4A38', 0.96, [0.9, 1], [0.95, 0.3, 0.42], AD, 'Clods and leaf crumbs.'),
  spec('grass-monsoon-tuft', 'organic', '#59693E', 0.78, [0.6, 0.9], [0.4, 0.4, 0.75], AD, 'A quarter dry straw.', { ior: 1.45 }),
  spec('plaster-cream', 'surat-arch', '#D6CBB7', 0.88, [0.8, 0.95], [0.72, 0.44, 0.6], AD, 'Trowel ripples.'),
  spec('plaster-ochre', 'surat-arch', '#C4A26E', 0.89, [0.8, 0.95], [0.7, 0.45, 0.58], AD, 'Sun fade and drip streaks.'),
  spec('plaster-sage-sandstone', 'surat-arch', '#9BA597', 0.88, [0.8, 0.95], [0.68, 0.45, 0.6], AD, 'Shadow lines at grooves; sandstone variant #BEA88E.'),
  spec('terrazzo-floor', 'surat-arch', '#BDB6A8', 0.4, [0.24, 0.66], [0.18, 0.14, 0.82], AD, 'Brass strips every 1.2 m.'),
  spec('tin-roof-corrugated', 'surat-arch', '#8E9394', 0.56, [0.4, 0.8], [0.04, 0.2, 0.95], AD, '76 mm ridges; metalness falls to 0.05 on rust.', { metalness: 0.76 }),
  spec('tarpaulin-hdpe', 'surat-arch', '#3A597A', 0.52, [0.4, 0.7], [0.04, 0.16, 0.9], AD, 'Woven ribbon pattern, folds paler.'),
  spec('paver-blocks', 'surat-arch', '#A29082', 0.89, [0.8, 0.96], [0.75, 0.4, 0.55], AD, '200 x 100 mm blocks, sand in the joints.'),
  spec('mangalore-tiles', 'surat-arch', '#99533B', 0.88, [0.78, 0.95], [0.78, 0.45, 0.55], AD, 'Dark fungal streaks in the grooves.'),
  spec('rolling-shutter', 'surat-arch', '#5E686F', 0.54, [0.4, 0.8], [0.03, 0.18, 0.95], AD, '75 mm slats, rust at the bottom.', { metalness: 0.62 }),
  spec('tree-bark-and-foliage', 'organic', '#4E453B', 0.94, [0.74, 0.97], [0.6, 0.42, 0.6], AD, 'Neem leaves #50633E at 0.86, gulmohar flowers #BC4630 at 0.74.'),
  spec('hospital-terrazzo-tile', 'hospital', '#C9CECB', 0.22, [0.14, 0.86], [0.08, 0.1, 0.9], AD, '600 mm grid, each tile tilted a hair; grout 0.86.', { ior: 1.52, clearcoat: 0.58, clearcoatRoughness: 0.16 }),
  spec('hospital-sage-pvc-dado', 'hospital', '#98ABA2', 0.64, [0.54, 0.74], [0.02, 0.2, 0.95], AD, 'Seam every 1.2 m, scuffs at trolley height.', { ior: 1.52 }),
  spec('hospital-acoustic-ceiling', 'hospital', '#D9DDD9', 0.94, [0.9, 0.98], [0.85, 0.6, 0.7], AD, 'Mineral fissures, one stained tile.'),
  spec('hospital-medical-stainless', 'hospital', '#C8CECE', 0.26, [0.18, 0.38], [0, 0.1, 1], PB, 'Finger smudges on rails and push bars.', { metalness: 0.96, anisotropy: 0.62, ior: 2.5 }),
  spec('hospital-vinyl-mattress', 'hospital', '#7B8E92', 0.54, [0.4, 0.68], [0.02, 0.16, 0.95], AD, 'Stitched piping, shallow creases.', { clearcoat: 0.12 }),
  spec('hospital-porthole-wireglass', 'hospital', '#E6D8BE', 0.42, [0.3, 0.5], [0, 0.1, 1], AD, 'Diamond wire inside, warm light behind.', { ior: 1.52, transmission: 0.55 }),
  spec('hospital-cornea-eye-colab', 'hospital', '#FAF8F4', 0.01, [0.01, 0.03], [0, 0.01, 1], PB, 'Blender people only.', { ior: 1.376, transmission: 1 }),
  spec('hospital-ecg-screen-glow', 'hospital', '#0E1718', 0.12, [0.08, 0.2], [0, 0.06, 1], AD, 'Trace #4EC8B4, glow never above 0.45.', { clearcoat: 0.9 }),
];
export const SPEC: Record<string, MaterialSpec> = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));

/** Stops a scene that mixes drawing styles. */
export function assertProfileConsistency(activeProfile: ArtDirectionProfile, specs: MaterialSpec[]): void {
  const bad = specs.filter((s) => s.suratActive && s.artProfile !== activeProfile);
  if (bad.length > 0) throw new Error(`Profile mismatch (${activeProfile}): ${bad.map((m) => m.id).join(', ')}`);
}
/** Mistakes in the table itself: half-metals, pure black or white, wet surfaces rougher than dry ones. */
export const auditMaterials = (specs = MATERIALS): string[] => specs.flatMap((s) => {
  const c = new THREE.Color(s.baseColorHex), out: string[] = [], painted = ['car-paint-clearcoat', 'tin-roof-corrugated', 'rolling-shutter'].includes(s.id);
  if (s.metalness > 0.06 && s.metalness < 0.88 && !painted) out.push(`${s.id}: metalness ${s.metalness} is neither metal nor non-metal`);
  if (s.metalness < 0.5 && (Math.max(c.r, c.g, c.b) < 0.004 || Math.min(c.r, c.g, c.b) > 0.97)) out.push(`${s.id}: pure black or white`);
  if (s.roughness < s.roughnessRange[0] || s.roughness > s.roughnessRange[1]) out.push(`${s.id}: roughness outside its own range`);
  if (s.wetRoughness > s.roughness + 0.03) out.push(`${s.id}: rougher when wet`);
  return out;
});

/** Plain material from the table, for new props. */
export const createMaterial = (id: string, o: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshPhysicalMaterial => {
  const s = SPEC[id];
  if (!s) throw new Error(`Unknown material ${id}`);
  return new THREE.MeshPhysicalMaterial({ color: s.baseColorHex, roughness: s.roughness, metalness: s.metalness, ior: Math.min(2.333, s.ior), clearcoat: s.clearcoat ?? 0, clearcoatRoughness: s.clearcoatRoughness ?? 0, sheen: s.sheen ?? 0, ...o });
};
