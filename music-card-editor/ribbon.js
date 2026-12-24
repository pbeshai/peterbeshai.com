// Map the lettering onto a thin Three.js ribbon following the trim line.
import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

const CARD_WIDTH = 750, CARD_HEIGHT = 1050;
const CORNER_RADIUS = 48, RIBBON_WIDTH = 57, RIBBON_OFFSET = 24;
const FONT = '600 55px "Geist Mono", monospace';
const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
renderer.setSize(CARD_WIDTH, CARD_HEIGHT);
renderer.setPixelRatio(2);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(0, CARD_WIDTH, CARD_HEIGHT, 0, -100, 100);
camera.position.z = 10;

function getRoundedRectPath() {
    const r = CORNER_RADIUS;
    const w = CARD_WIDTH;
    const h = CARD_HEIGHT;
    const offset = RIBBON_OFFSET; // Distance from edge

    // Adjusted dimensions for the ribbon path (inset from edge)
    const innerR = r - offset;
    const innerW = w - 2 * offset;
    const innerH = h - 2 * offset;

    // Start at the top-left and follow the left edge down.

    const segments = [];

    // Top-left corner
    segments.push({
        type: 'arc',
        center: { x: offset + innerR, y: offset + innerH - innerR },
        radius: innerR,
        startAngle: Math.PI / 2,
        endAngle: Math.PI
    });

    // Left edge (top to bottom)
    segments.push({
        type: 'line',
        start: { x: offset, y: offset + innerH - innerR },
        end: { x: offset, y: offset + innerR }
    });

    // Bottom-left corner
    segments.push({
        type: 'arc',
        center: { x: offset + innerR, y: offset + innerR },
        radius: innerR,
        startAngle: Math.PI,
        endAngle: Math.PI * 1.5
    });

    // Bottom edge (left to right)
    segments.push({
        type: 'line',
        start: { x: offset + innerR, y: offset },
        end: { x: offset + innerW - innerR, y: offset }
    });

    // Bottom-right corner
    segments.push({
        type: 'arc',
        center: { x: offset + innerW - innerR, y: offset + innerR },
        radius: innerR,
        startAngle: -Math.PI / 2,
        endAngle: 0
    });

    // Right edge (bottom to top)
    segments.push({
        type: 'line',
        start: { x: offset + innerW, y: offset + innerR },
        end: { x: offset + innerW, y: offset + innerH - innerR }
    });

    // Top-right corner
    segments.push({
        type: 'arc',
        center: { x: offset + innerW - innerR, y: offset + innerH - innerR },
        radius: innerR,
        startAngle: 0,
        endAngle: Math.PI / 2
    });

    // Top edge (right to left)
    segments.push({
        type: 'line',
        start: { x: offset + innerW - innerR, y: offset + innerH },
        end: { x: offset + innerR, y: offset + innerH }
    });
    return segments;
}

// Calculate total perimeter length
function getPerimeterLength(segments) {
    let total = 0;
    for (const seg of segments) {
        if (seg.type === 'line') {
            const dx = seg.end.x - seg.start.x;
            const dy = seg.end.y - seg.start.y;
            total += Math.sqrt(dx * dx + dy * dy);
        } else if (seg.type === 'arc') {
            const angle = Math.abs(seg.endAngle - seg.startAngle);
            total += angle * seg.radius;
        }
    }
    return total;
}

// Get point and normal at distance t along the path
function getPointAtDistance(segments, targetDist) {
    let currentDist = 0;

    for (const seg of segments) {
        let segLength;
        if (seg.type === 'line') {
            const dx = seg.end.x - seg.start.x;
            const dy = seg.end.y - seg.start.y;
            segLength = Math.sqrt(dx * dx + dy * dy);

            if (currentDist + segLength >= targetDist) {
                const t = (targetDist - currentDist) / segLength;
                const x = seg.start.x + dx * t;
                const y = seg.start.y + dy * t;
                // Normal perpendicular to line direction (pointing outward)
                const len = Math.sqrt(dx * dx + dy * dy);
                const nx = -dy / len;
                const ny = dx / len;
                return { x, y, nx, ny };
            }
        } else if (seg.type === 'arc') {
            const angle = Math.abs(seg.endAngle - seg.startAngle);
            segLength = angle * seg.radius;

            if (currentDist + segLength >= targetDist) {
                const t = (targetDist - currentDist) / segLength;
                const currentAngle = seg.startAngle + (seg.endAngle - seg.startAngle) * t;
                const x = seg.center.x + Math.cos(currentAngle) * seg.radius;
                const y = seg.center.y + Math.sin(currentAngle) * seg.radius;
                // Normal points toward arc center (toward card center)
                // Negated from radial outward to match line segment convention
                const nx = -Math.cos(currentAngle);
                const ny = -Math.sin(currentAngle);
                return { x, y, nx, ny };
            }
        }
        currentDist += segLength;
    }

    // Return last point if we exceeded
    const lastSeg = segments[segments.length - 1];
    if (lastSeg.type === 'arc') {
        const x = lastSeg.center.x + Math.cos(lastSeg.endAngle) * lastSeg.radius;
        const y = lastSeg.center.y + Math.sin(lastSeg.endAngle) * lastSeg.radius;
        return { x, y, nx: -Math.cos(lastSeg.endAngle), ny: -Math.sin(lastSeg.endAngle) };
    } else {
        return { x: lastSeg.end.x, y: lastSeg.end.y, nx: 0, ny: -1 };
    }
}

// Create ribbon geometry that follows the rounded rectangle
function createRibbonGeometry(segments, totalLength) {
    const numSegmentsAlongPath = 8192; // More segments = smoother curves
    const halfWidth = RIBBON_WIDTH / 2;

    const vertices = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= numSegmentsAlongPath; i++) {
        const t = i / numSegmentsAlongPath;
        const dist = t * totalLength;
        const point = getPointAtDistance(segments, dist);

        // Inner vertex (toward center of card)
        vertices.push(
            point.x - point.nx * halfWidth,
            point.y - point.ny * halfWidth,
            0
        );
        uvs.push(t, 0);

        // Outer vertex (toward edge of card)
        vertices.push(
            point.x + point.nx * halfWidth,
            point.y + point.ny * halfWidth,
            0
        );
        uvs.push(t, 1);
    }

    // Create triangle indices
    for (let i = 0; i < numSegmentsAlongPath; i++) {
        const a = i * 2;
        const b = i * 2 + 1;
        const c = i * 2 + 2;
        const d = i * 2 + 3;

        indices.push(a, b, c);
        indices.push(b, d, c);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

    return geometry;
}

// Main setup
const segments = getRoundedRectPath();
const totalLength = getPerimeterLength(segments);
const material = new THREE.MeshBasicMaterial({side: THREE.DoubleSide});
scene.add(new THREE.Mesh(createRibbonGeometry(segments, totalLength), material));
const surface = document.createElement('canvas');
surface.width = renderer.domElement.width;
surface.height = renderer.domElement.height;
let lastLabel;

export async function loadFont() {
    await document.fonts.load(FONT);
}

export function ribbon(label) {
    if (label === lastLabel) return surface;
    const text = document.createElement('canvas');
    const ctx = text.getContext('2d');
    const scale = Math.min(4, Math.floor(renderer.capabilities.maxTextureSize / totalLength));
    if (!scale) throw new Error('This device cannot render the full card border.');
    text.width = Math.ceil(totalLength * scale);
    text.height = RIBBON_WIDTH * 2 * scale;
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, text.width, text.height);
    ctx.font = FONT;
    ctx.letterSpacing = '10px';
    ctx.fillStyle = 'white';
    ctx.textBaseline = 'middle';
    const unit = '   ' + label.toUpperCase();
    // Fit whole repetitions to avoid cutting a word at the top-left seam.
    const unitWidth = ctx.measureText(unit).width;
    const repetitions = Math.max(1, Math.round(2 * totalLength / unitWidth));
    ctx.scale(text.width / (repetitions * unitWidth), scale);
    ctx.fillText(unit.repeat(repetitions), 0, RIBBON_WIDTH);
    material.map?.dispose();
    material.map = new THREE.CanvasTexture(text);
    material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    material.needsUpdate = true;
    renderer.render(scene, camera);
    // Keep a 2D copy so moving the artwork never triggers a WebGL redraw.
    const cache = surface.getContext('2d');
    cache.clearRect(0, 0, surface.width, surface.height);
    cache.drawImage(renderer.domElement, 0, 0);
    lastLabel = label;
    return surface;
}
