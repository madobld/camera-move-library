/**
 * The whole library lives here. Adding a move = adding one entry to `moves`.
 *
 * Scene reference (metres, see scene.ts): hero tower centred at (0, 110), 120 m tall, entrance faces +z.
 * Boulevard runs along x = 0 from z -300 to the tower. Promenade z 185–205, palms at z 195, water beyond z 206.
 * Reveal wall: x -62 … -14 at z 170, 6 m tall. Site centre ≈ (0, -60); grey context city out to ±770 m.
 *
 * cameraKeys: `t` is 0…1 through the move (after easing). `pos` = camera, `look` = aim point.
 * Optional `roll` (degrees) and `lens` (mm) per key.
 */

export type Vec3 = [number, number, number];
export type Category = 'Dolly' | 'Orbit' | 'Crane' | 'Aerial' | 'Truck' | 'Pan/Tilt' | 'Tracking';
export type Scale = 'Masterplan' | 'Building' | 'Street';
/** What the shot does in a film. Cards are ordered in this story order. */
export type Purpose = 'Establish' | 'Reveal' | 'Explain' | 'Experience' | 'Close';
/** Expected difficulty for current video models (a judgement until a clip proves it). */
export type Difficulty = 1 | 2 | 3;
export const difficultyLabel: Record<Difficulty, string> = { 1: 'Reliable', 2: 'Needs keyframes', 3: 'Hard' };
export type Easing = 'linear' | 'easeInOutSine' | 'easeInOutQuad' | 'easeInOutCubic' | 'easeOutCubic' | 'easeInCubic';

export interface CameraKey { t: number; pos: Vec3; look: Vec3; roll?: number; lens?: number }

export interface Clip {
  src: string;          // path under public/, e.g. 'clips/push-in.mp4'
  model: string;        // e.g. 'Kling 2.5 Turbo (Magnific Space)'
  date: string;         // ISO date
  notes?: string;
}

export interface Move {
  id: string;
  name: string;
  category: Category;
  description: string;
  bestFor: string;
  lensMm: number;
  durationS: number;
  easing: Easing;
  cameraKeys: CameraKey[];
  /** What the shot covers: the street, one building, or the whole masterplan. */
  scale: Scale;
  purpose: Purpose;
  difficulty: Difficulty;
  prompt: { kling: string; seedance: string };
  tips: string[];
  clip?: Clip;
}

/**
 * Keys along a horizontal arc around (cx, cz). Angles in degrees, 0 = +z (south, toward the water).
 * Radius, height and aim point can change along the arc, which gives spirals as well as plain orbits.
 */
function orbit(o: {
  cx: number; cz: number; r: [number, number]; y: [number, number]; a: [number, number];
  look: [Vec3, Vec3]; steps?: number;
}): CameraKey[] {
  const steps = o.steps ?? 8;
  const lerp = (p: [number, number], t: number) => p[0] + (p[1] - p[0]) * t;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const a = (lerp(o.a, t) * Math.PI) / 180, r = lerp(o.r, t);
    const look = o.look[0].map((v, c) => v + (o.look[1][c] - v) * t) as Vec3;
    return { t, pos: [o.cx + Math.sin(a) * r, lerp(o.y, t), o.cz + Math.cos(a) * r] as Vec3, look };
  });
}

const library: Move[] = [
  {
    id: 'push-in',
    name: 'Slow push-in',
    category: 'Dolly',
    description: 'Eye-level dolly straight toward the hero facade. The building grows in frame; nothing rotates.',
    bestFor: 'Opening hero shot, arrival sequence, entrance and lobby emphasis.',
    lensMm: 35,
    durationS: 8,
    easing: 'easeInOutSine',
    scale: 'Building',
    purpose: 'Experience',
    difficulty: 1,
    cameraKeys: [
      { t: 0, pos: [0, 1.7, 204], look: [0, 22, 110] },
      { t: 1, pos: [0, 1.7, 178], look: [0, 23, 110] },
    ],
    prompt: {
      kling:
        'Slow steady dolly push-in straight forward toward the building entrance, constant speed, ' +
        '35mm lens at eye level (1.7 m), modern white tower rising from a waterfront plaza, ' +
        'camera does not rotate or tilt, building stays centred, single continuous shot, no cuts.',
      seedance:
        'A modern tower rising from a waterfront plaza, seen from eye level. Slow, steady dolly push-in straight toward ' +
        'the entrance. 35mm lens, 1.7 m height. Horizon level, tower centred, architecture rigid. Single continuous ' +
        'shot.',
    },
    tips: [
      'Use the exported start and end frames as first/last keyframes: the model only has to fill the forward motion.',
      'Say "dolly" or "push-in", not "zoom": zoom keeps perspective flat and reads cheaper.',
      'Short distances read best: ~25 m of travel over 8 s (about 3 m/s, check the readout) feels calm for a 120 m tower.',
    ],
  },
  {
    id: 'orbit-90',
    name: 'Orbit 90°',
    category: 'Orbit',
    description: 'Quarter circle around the hero tower at a constant height, always aimed at its centre.',
    bestFor: 'Showing massing and two facades in one shot; context around a landmark.',
    lensMm: 24,
    durationS: 10,
    easing: 'easeInOutSine',
    scale: 'Building',
    purpose: 'Establish',
    difficulty: 2,
    cameraKeys: orbit({ cx: 0, cz: 110, r: [195, 195], y: [58, 58], a: [-45, 45], look: [[0, 58, 110], [0, 58, 110]] }),
    prompt: {
      kling:
        'Smooth orbit 90 degrees clockwise around the tower, constant height and constant distance, slow speed, ' +
        '24mm wide lens at about 50 m height, white modern tower on a waterfront masterplan, ' +
        'tower stays centred in frame, buildings rigid and not morphing, one continuous shot, no cuts.',
      seedance:
        'A tall modern tower on a waterfront masterplan. Smooth, slow 90° orbit clockwise around the tower at a ' +
        'constant height of about 50 m and a constant distance. 24mm wide lens. The tower stays centred, buildings ' +
        'rigid. Single continuous shot.',
    },
    tips: [
      '90° is the safe limit for most video models; past that, facades start to morph.',
      'Give both start and end frames — the model is far better at interpolating an orbit than inventing one.',
      'Keep the subject dead centre in both keyframes, or the orbit drifts into a truck.',
    ],
  },
  {
    id: 'plan-to-street',
    name: 'Plan-to-street dive',
    category: 'Aerial',
    description: 'Starts as a straight-down plan view, descends and pitches up to land at eye level on the main street, looking at the tower.',
    bestFor: 'Linking the masterplan drawing to the lived experience; opening a masterplan film (Mina Zayed idea).',
    lensMm: 24,
    durationS: 10,
    easing: 'easeInOutCubic',
    scale: 'Masterplan',
    purpose: 'Explain',
    difficulty: 3,
    cameraKeys: [
      { t: 0, pos: [0, 460, -150], look: [0, 0, -146] },
      { t: 0.45, pos: [0, 150, -162], look: [0, 0, -118] },
      { t: 0.78, pos: [0, 26, -158], look: [0, 8, -60] },
      { t: 1, pos: [0, 1.8, -150], look: [0, 16, 110] },
    ],
    prompt: {
      kling:
        'Camera starts directly overhead looking straight down at a white architectural masterplan model, ' +
        'then descends smoothly and pitches up to finish at eye level on the main street looking toward the tower, ' +
        '24mm lens, continuous descending motion, buildings stay rigid, one single shot, no cuts.',
      seedance:
        'A masterplan seen straight from above. The camera descends in one smooth dive and gradually tilts up, landing ' +
        'at eye level on the central boulevard, looking toward the tower at its end. 24mm lens. Buildings rigid. Single ' +
        'continuous shot.',
    },
    tips: [
      'This is the hardest move for video models — always give both keyframes (exported plan frame + street frame).',
      'If the model cuts instead of moving, split into two clips: plan → 45° oblique, then oblique → street.',
      'Keep the street axis vertical in the plan frame so the dive has an obvious direction.',
    ],
  },
  // ------------------------------------------------------------------ masterplan scale, from height
  {
    id: 'masterplan-orbit',
    name: 'High masterplan orbit',
    category: 'Orbit',
    scale: 'Masterplan',
    purpose: 'Establish',
    difficulty: 2,
    description: 'Wide oblique orbit around the whole site at ~320 m, aimed at the masterplan centre. The plan rotates slowly; the layout stays readable throughout.',
    bestFor: 'Masterplan overview, showing the plan in its city and waterfront context.',
    lensMm: 35,
    durationS: 10,
    easing: 'easeInOutSine',
    cameraKeys: orbit({ cx: 0, cz: -60, r: [560, 560], y: [320, 320], a: [35, -55], look: [[0, 0, -50], [0, 0, -50]] }),
    prompt: {
      kling:
        'Slow high aerial orbit around the entire masterplan, camera circles 90 degrees at a constant height of about 300 m, ' +
        '35mm lens, oblique 30 degree downward view, white architectural masterplan model with a waterfront and surrounding grey city, ' +
        'the site stays centred, streets and blocks rigid, smooth single continuous shot, no cuts.',
      seedance:
        'An entire waterfront masterplan within its surrounding city. Slow, high aerial orbit, circling 90° at a ' +
        'constant height of about 300 m, looking 30° down. 35mm lens. The site stays centred, streets and blocks rigid. ' +
        'Single continuous shot.',
    },
    tips: [
      'A longer lens (35–50 mm) from further away keeps the plan geometry calm; 24 mm at this height bends the street grid.',
      'Keep the masterplan centre exactly at frame centre in both keyframes or the orbit turns into a slide.',
      'For a 180° orbit, generate two 90° clips and cut on the shared middle frame.',
    ],
  },
  {
    id: 'top-down-descent',
    name: 'Top-down descent',
    category: 'Aerial',
    scale: 'Masterplan',
    purpose: 'Establish',
    difficulty: 1,
    description: 'Straight-down plan view that drops vertically from ~800 m to ~460 m with a slight twist. It ends exactly on the plan-to-street dive\'s first frame, so the two chain into one shot.',
    bestFor: 'Opening a masterplan film from "the map"; zooming from city context into the site boundary.',
    lensMm: 24,
    durationS: 8,
    easing: 'easeOutCubic',
    cameraKeys: [
      { t: 0, pos: [0, 800, -150], look: [0, 0, -146], roll: -8 },
      { t: 1, pos: [0, 460, -150], look: [0, 0, -146], roll: 0 },
    ],
    prompt: {
      kling:
        'Straight top-down aerial view looking directly down, camera descends vertically and slowly rotates a few degrees, ' +
        '24mm lens, from high above the city down to the masterplan site, white architectural model blocks on a dark base, ' +
        'no tilt, plan view maintained, single continuous shot, no cuts.',
      seedance:
        'A masterplan in plan view, looking straight down. Slow vertical descent with a gentle clockwise rotation of a ' +
        'few degrees, from high above the city until the site fills the frame. 24mm lens. The camera stays pointing ' +
        'straight down the whole time. Single continuous shot.',
    },
    tips: [
      'Say "looking straight down" and "no tilt" — otherwise models drift into an oblique view halfway through.',
      'Its end frame is exactly the plan-to-street dive\'s start frame: generate both and they join without a cut.',
      'A little rotation (5–10°) makes a pure vertical move feel alive without losing the plan.',
    ],
    clip: {
      src: 'clips/top-down-descent.mp4',
      model: 'Kling 4.0',
      date: '2026-12-20',
      notes: 'start + end frame, first take, Kling prompt as written',
    },
  },
  {
    id: 'aerial-tilt-reveal',
    name: 'Aerial tilt-up reveal',
    category: 'Pan/Tilt',
    scale: 'Masterplan',
    purpose: 'Reveal',
    difficulty: 2,
    description: 'Drone hovers ~160 m above the waterfront looking straight down at the water edge, then tilts up to reveal the whole masterplan stretching to the horizon.',
    bestFor: 'The "here it is" masterplan reveal; waterfront projects; title-card openings.',
    lensMm: 24,
    durationS: 9,
    easing: 'easeInOutSine',
    cameraKeys: [
      { t: 0, pos: [0, 160, 262], look: [0, 0, 258] },
      { t: 0.35, pos: [0, 162, 254], look: [0, 0, 175] },
      { t: 0.7, pos: [0, 165, 246], look: [0, 0, 40] },
      { t: 1, pos: [0, 168, 238], look: [0, 6, -260] },
    ],
    prompt: {
      kling:
        'Aerial drone shot starting looking straight down at the water edge, camera slowly tilts up while drifting gently forward, ' +
        'revealing the entire masterplan to the horizon, 24mm lens at about 160 m height, white architectural model city with a promenade and palms, ' +
        'buildings rigid, smooth continuous tilt, single shot, no cuts.',
      seedance:
        'A waterfront edge seen straight down from a drone at about 160 m. Slow, smooth tilt up with a gentle forward ' +
        'drift, revealing the full masterplan stretching to the horizon. 24mm lens. Buildings rigid. Single continuous ' +
        'shot.',
    },
    tips: [
      'The start frame is almost abstract (water + promenade edge) — that is the point; the reveal does the work.',
      'Keep the tilt slow: 70° over 8–9 s. Faster tilts make models blur or invent geometry.',
      'Works best with the masterplan axis pointing straight up the frame in the end frame.',
    ],
  },
  {
    id: 'masterplan-pull-out',
    name: 'Rising pull-out',
    category: 'Aerial',
    scale: 'Masterplan',
    purpose: 'Close',
    difficulty: 2,
    description: 'Starts close on the hero plaza at ~45 m, then pulls back and rises to ~480 m until the full masterplan and its context are in frame.',
    bestFor: 'Closing shot; going from the building to the plan; "zoom out to the big picture".',
    lensMm: 35,
    durationS: 10,
    easing: 'easeInOutCubic',
    cameraKeys: [
      { t: 0, pos: [30, 45, 235], look: [0, 30, 110] },
      { t: 0.5, pos: [90, 210, 470], look: [0, 10, 40] },
      { t: 1, pos: [160, 480, 760], look: [0, 0, -60] },
    ],
    prompt: {
      kling:
        'Aerial drone pulls back and rises smoothly from the tower plaza, camera moving backward and upward over the water, ' +
        '35mm lens, ending high above showing the whole white masterplan model and the surrounding city, ' +
        'continuous reverse motion, architecture rigid, single shot, no cuts.',
      seedance:
        'A tower plaza on a waterfront. Smooth drone pull-back, moving backward and rising over the water from about 45 ' +
        'm to 480 m, always aimed at the site, ending on the whole masterplan and the city around it. 35mm lens. ' +
        'Architecture rigid. Single continuous shot.',
    },
    tips: [
      'Reverse moves are easier for video models than forward ones: the end frame contains everything they need.',
      'Make the hero tower a recognisable anchor in both frames so the model keeps the scale consistent.',
    ],
  },
  {
    id: 'descending-spiral',
    name: 'Descending spiral',
    category: 'Orbit',
    scale: 'Masterplan',
    purpose: 'Reveal',
    difficulty: 3,
    description: 'Orbits ~110° while descending from ~380 m to ~80 m and closing in, handing off from the whole masterplan to the hero tower.',
    bestFor: 'Linking masterplan and landmark in one shot; trailers and hero moments.',
    lensMm: 28,
    durationS: 10,
    easing: 'easeInOutSine',
    cameraKeys: orbit({ cx: 0, cz: 40, r: [480, 210], y: [380, 80], a: [-70, 40], look: [[0, 0, -60], [0, 45, 110]] }),
    prompt: {
      kling:
        'Cinematic descending spiral, camera orbits around the masterplan while lowering from high altitude toward the central tower, ' +
        '28mm lens, from about 380 m down to 80 m, white architectural model city on a waterfront, ' +
        'smooth constant motion, tower ends centred, buildings rigid, single shot, no cuts.',
      seedance:
        'A waterfront masterplan with a central tower. Smooth descending spiral: the camera orbits about 110° while ' +
        'lowering from about 380 m to 80 m, ending with the tower centred. 28mm lens. Constant motion, buildings rigid. ' +
        'Single continuous shot.',
    },
    tips: [
      'Two motions at once (orbit + descent) is ambitious: if the model fails, drop the orbit to ~60°.',
      'The end frame matters most — frame the tower exactly as you want the shot to land.',
    ],
  },
  {
    id: 'axial-approach',
    name: 'Axial approach',
    category: 'Aerial',
    scale: 'Masterplan',
    purpose: 'Explain',
    difficulty: 1,
    description: 'Flies in at ~90 m straight down the main boulevard axis, slowly descending, with the hero tower as the focal point at the end of the axis.',
    bestFor: 'Explaining the masterplan structure: main axis, view corridors, the landmark at the end.',
    lensMm: 35,
    durationS: 10,
    easing: 'easeInOutSine',
    cameraKeys: [
      { t: 0, pos: [0, 90, -430], look: [0, 30, 110] },
      { t: 1, pos: [0, 48, -70], look: [0, 42, 110] },
    ],
    prompt: {
      kling:
        'Aerial drone flies forward along the central boulevard axis toward a white tower, slowly descending from 90 m to 50 m, ' +
        '35mm lens, symmetrical composition, tree-lined avenue through a white architectural masterplan model, ' +
        'steady forward motion, no rotation, single continuous shot, no cuts.',
      seedance:
        'A symmetrical tree-lined boulevard leading to a tower. Steady drone flight forward along the central axis, ' +
        'gently descending from 90 m to 50 m. 35mm lens, perfectly symmetrical framing, no rotation. Single continuous ' +
        'shot.',
    },
    tips: [
      'Symmetry sells it — keep the axis on the vertical centre line in both keyframes.',
      'Name the focal point ("toward the tower") so the model keeps the target fixed instead of wandering.',
    ],
  },
  {
    id: 'coastline-truck',
    name: 'Waterfront aerial truck',
    category: 'Truck',
    scale: 'Masterplan',
    purpose: 'Establish',
    difficulty: 2,
    description: 'High lateral slide along the coast at ~190 m over the water, looking obliquely at the masterplan. The whole waterfront elevation passes by.',
    bestFor: 'Waterfront and skyline elevations; showing the length of a coastline masterplan.',
    lensMm: 35,
    durationS: 10,
    easing: 'easeInOutSine',
    cameraKeys: [
      { t: 0, pos: [-330, 190, 430], look: [-260, 0, -40] },
      { t: 1, pos: [210, 190, 430], look: [150, 0, -40] },
    ],
    prompt: {
      kling:
        'High aerial lateral tracking shot, camera slides sideways from left to right along the coastline over the water at about 190 m, ' +
        '35mm lens, oblique view of a white architectural masterplan model on the waterfront, ' +
        'constant speed, camera does not rotate, gentle parallax, single continuous shot, no cuts.',
      seedance:
        'A waterfront masterplan seen obliquely from over the water. High aerial truck sliding left to right at a ' +
        'constant speed, about 190 m high, looking 30° down. 35mm lens. The camera keeps its angle; gentle parallax. ' +
        'Single continuous shot.',
    },
    tips: [
      'Say "sideways" and "does not rotate" — models often turn a truck into an orbit.',
      'The parallax between waterfront and the city behind is what makes this read as 3D; keep some depth in frame.',
    ],
  },
  {
    id: 'drone-flyover',
    name: 'Drone flyover',
    category: 'Aerial',
    scale: 'Masterplan',
    purpose: 'Establish',
    difficulty: 1,
    description: 'Flies in from the water and forward over the masterplan at ~120 m, descending slightly, looking ahead and down.',
    bestFor: 'Masterplan walk-through from above; arrival from the sea; covering a large site in one take.',
    lensMm: 24,
    durationS: 10,
    easing: 'easeInOutSine',
    cameraKeys: [
      { t: 0, pos: [-30, 135, 340], look: [-30, 60, 170] },
      { t: 1, pos: [-30, 105, -50], look: [-30, 25, -240] },
    ],
    prompt: {
      kling:
        'Aerial drone flyover, camera flies forward over a white architectural masterplan model at about 120 m height, slight descent, ' +
        '24mm lens looking ahead and down, coming in from the water across the promenade and city blocks, ' +
        'steady constant speed, buildings rigid, single continuous shot, no cuts.',
      seedance:
        'A masterplan approached from the sea. Steady drone flyover forward at about 120 m with a slight descent, ' +
        'looking 25° down, crossing the promenade and the city blocks below. 24mm lens. Constant speed, buildings ' +
        'rigid. Single continuous shot.',
    },
    tips: [
      'Forward flights need lots of content in the end frame; make sure the export ends over dense blocks, not empty ground.',
      'If the model slows to a stop mid-shot, add "constant speed" and shorten to 5 s.',
    ],
  },
  {
    id: 'top-down-drift',
    name: 'Top-down drift',
    category: 'Aerial',
    scale: 'Masterplan',
    purpose: 'Explain',
    difficulty: 1,
    description: 'Straight-down plan view at ~340 m, drifting slowly across the masterplan with a slight rotation — the plan drawing comes alive.',
    bestFor: 'Plan diagrams, phasing overlays, background plates for text and labels.',
    lensMm: 35,
    durationS: 10,
    easing: 'linear',
    cameraKeys: [
      { t: 0, pos: [-70, 340, -40], look: [-70, 0, -42], roll: 0 },
      { t: 1, pos: [70, 340, -110], look: [70, 0, -112], roll: 12 },
    ],
    prompt: {
      kling:
        'Top-down aerial view looking straight down at a white architectural masterplan model, camera drifts slowly sideways ' +
        'and rotates gently, 35mm lens at about 340 m height, plan view of streets, blocks, a park and a tower, ' +
        'no tilt, constant slow speed, single continuous shot, no cuts.',
      seedance:
        'A masterplan in plan view: streets, blocks, a park and a tower. Slow sideways drift looking straight down from ' +
        'about 340 m, with a gentle rotation of about 10°. 35mm lens. The view stays straight down, scale stays ' +
        'constant. Single continuous shot.',
    },
    tips: [
      'Ideal under graphics: keep it slow and linear so overlays and labels can track it.',
      'North-up start frame + small rotation looks deliberate; large rotations look like a mistake.',
    ],
  },
  {
    id: 'crane-up-tilt-down',
    name: 'Crane up + tilt down',
    category: 'Crane',
    scale: 'Masterplan',
    purpose: 'Close',
    difficulty: 2,
    description: 'Rises from street level beside the plaza to ~250 m, tilting down as it climbs until it looks down onto the plan.',
    bestFor: 'Going from a human-scale view to the masterplan; connecting a building to its site.',
    lensMm: 24,
    durationS: 9,
    easing: 'easeInOutSine',
    cameraKeys: [
      { t: 0, pos: [70, 2, 168], look: [20, 30, 110] },
      { t: 0.5, pos: [66, 70, 182], look: [10, 20, 90] },
      { t: 1, pos: [45, 250, 175], look: [0, 0, 20] },
    ],
    prompt: {
      kling:
        'Camera cranes straight up from street level beside a white tower, rising high while tilting down, ' +
        'ending looking down onto the masterplan, 24mm lens, white architectural model city on a waterfront, ' +
        'smooth vertical rise, buildings rigid, single continuous shot, no cuts.',
      seedance:
        'A plaza at the foot of a tower. Smooth crane up from street level to about 250 m, tilting down as it rises, ' +
        'ending looking down onto the masterplan. 24mm lens. Buildings rigid. Single continuous shot.',
    },
    tips: [
      'The rise and the tilt must finish together; check the end frame is clearly "looking down".',
      'Start close to something (the tower base) so the vertical motion has strong parallax.',
    ],
  },
  // ------------------------------------------------------------------ building scale
  {
    id: 'pull-back-reveal',
    name: 'Pull-back reveal',
    category: 'Dolly',
    scale: 'Building',
    purpose: 'Reveal',
    difficulty: 2,
    description: 'Starts tight on the entrance canopy and dollies back and up until the whole tower stands in frame.',
    bestFor: 'Reveals; going from a detail to the full building; ending a sequence.',
    lensMm: 28,
    durationS: 9,
    easing: 'easeInOutCubic',
    cameraKeys: [
      { t: 0, pos: [0, 3, 152], look: [0, 7, 128] },
      { t: 1, pos: [0, 58, 330], look: [0, 58, 110] },
    ],
    prompt: {
      kling:
        'Camera starts close on the building entrance and pulls back smoothly while rising, revealing the entire tower, ' +
        '28mm lens, white modern tower on a waterfront plaza, straight backward motion, no rotation, ' +
        'architecture rigid, single continuous shot, no cuts.',
      seedance:
        'A building entrance seen up close. Smooth dolly out, moving straight back and rising, from the entrance to a ' +
        'view of the full tower at about 60 m. 28mm lens. Tower centred, no rotation, architecture rigid. Single ' +
        'continuous shot.',
    },
    tips: [
      'Start frame should be clearly readable on its own (canopy, lobby glass) or the model invents details.',
      'Keep the tower centred in both frames so the pull is straight back, not sideways.',
    ],
  },
  {
    id: 'tilt-up',
    name: 'Tilt-up',
    category: 'Pan/Tilt',
    scale: 'Building',
    purpose: 'Experience',
    difficulty: 1,
    description: 'Locked-off camera at the base of the tower; only the tilt moves, from the lobby up to the crown.',
    bestFor: 'Emphasising height; landmark towers; crown and roofline details.',
    lensMm: 20,
    durationS: 7,
    easing: 'easeInOutSine',
    cameraKeys: [
      { t: 0, pos: [0, 1.7, 165], look: [0, 3, 128] },
      { t: 1, pos: [0, 1.7, 165], look: [0, 124, 128] },
    ],
    prompt: {
      kling:
        'Static camera at the base of a tall white tower, slow tilt up from the entrance to the top of the building, ' +
        '20mm wide lens at eye level, camera position fixed, only the tilt moves, ' +
        'vertical lines stay straight, single continuous shot, no cuts.',
      seedance:
        'A tall tower seen from its base. Locked-off camera at street level, slow tilt up from the entrance to the ' +
        'crown. 20mm wide lens. Only the tilt moves; vertical lines stay straight. Single continuous shot.',
    },
    tips: [
      'Stress "camera position fixed" — models love to add a crane move.',
      'Wide lenses exaggerate height; 20 mm is about the limit before the tower looks distorted.',
    ],
  },
  {
    id: 'rise-over-wall',
    name: 'Rise over wall',
    category: 'Crane',
    scale: 'Building',
    purpose: 'Reveal',
    difficulty: 2,
    description: 'Pedestal move: starts behind a foreground wall that fills the frame, rises straight up over it to reveal the plaza and tower.',
    bestFor: 'Reveals with suspense; hiding a cut; making a site feel discovered.',
    lensMm: 28,
    durationS: 8,
    easing: 'easeInOutCubic',
    cameraKeys: [
      { t: 0, pos: [-38, 1.7, 173.5], look: [-12, 20, 110] },
      { t: 1, pos: [-38, 24, 176], look: [-12, 30, 110] },
    ],
    prompt: {
      kling:
        'Camera starts behind a white wall that fills the frame, rises straight up over the top of the wall, ' +
        'revealing a waterfront plaza and a tall white tower behind, 28mm lens, smooth vertical pedestal motion, ' +
        'no tilt, single continuous shot, no cuts.',
      seedance:
        'A wall filling the frame in the foreground. Smooth pedestal up, rising straight up from 1.7 m to about 24 m ' +
        'over the wall, revealing a waterfront plaza and a tall tower behind it. 28mm lens, no tilt. Single continuous ' +
        'shot.',
    },
    tips: [
      'The start frame is mostly wall — add a hint of sky or tower top so the model knows what is coming.',
      'Use the exported end frame as the last keyframe; without it the reveal is random.',
    ],
  },
  // ------------------------------------------------------------------ street scale
  {
    id: 'lateral-truck',
    name: 'Lateral truck',
    category: 'Truck',
    scale: 'Street',
    purpose: 'Experience',
    difficulty: 1,
    description: 'Slides sideways along the waterfront promenade, palms sweeping through the foreground with strong parallax against the buildings.',
    bestFor: 'Promenades, frontages, retail edges; adding depth with foreground planting.',
    lensMm: 35,
    durationS: 10,
    easing: 'easeInOutSine',
    cameraKeys: [
      { t: 0, pos: [-130, 5, 203], look: [-130, 20, 110] },
      { t: 1, pos: [30, 5, 203], look: [30, 20, 110] },
    ],
    prompt: {
      kling:
        'Smooth lateral tracking shot, camera slides sideways left to right along a waterfront promenade at 5 m height, ' +
        '35mm lens, palm trees passing in the foreground with parallax, white buildings and a tower behind, ' +
        'camera does not rotate, constant speed, single continuous shot, no cuts.',
      seedance:
        'A waterfront promenade with palm trees in the foreground and buildings behind. Smooth tracking shot sliding ' +
        'left to right at a constant speed, 5 m high. 35mm lens. The camera keeps facing the buildings; palms pass with ' +
        'parallax. Single continuous shot.',
    },
    tips: [
      'Foreground objects make the shot — always have something close to the lens.',
      'Keep the camera parallel to the facade line; any angle turns it into a slow orbit.',
    ],
  },
  {
    id: 'foreground-reveal',
    name: 'Foreground reveal',
    category: 'Truck',
    scale: 'Street',
    purpose: 'Reveal',
    difficulty: 2,
    description: 'Trucks sideways behind a wall close to the lens; as the wall edge passes, the tower is revealed.',
    bestFor: 'Reveals at street level; transitions (the wall can hide a cut).',
    lensMm: 35,
    durationS: 8,
    easing: 'easeInOutSine',
    cameraKeys: [
      { t: 0, pos: [-36, 1.7, 173], look: [-16, 22, 110] },
      { t: 1, pos: [14, 1.7, 173], look: [10, 22, 110] },
    ],
    prompt: {
      kling:
        'Camera trucks sideways at eye level behind a white wall in the foreground, the wall edge slides out of frame ' +
        'revealing a tall white tower on a plaza, 35mm lens, smooth lateral motion, no rotation, single continuous shot, no cuts.',
      seedance:
        'A wall close in the foreground at eye level, a tower on a plaza behind it. Smooth sideways truck until the ' +
        'wall edge slides out of frame and reveals the tower. 35mm lens, 1.7 m height, no rotation. Single continuous ' +
        'shot.',
    },
    tips: [
      'The wall is a natural wipe: use it to hide a cut between two generated clips.',
      'Expect the model to soften the wall edge; keep it high-contrast against the background.',
    ],
  },
  {
    id: 'low-tracking',
    name: 'Low tracking',
    category: 'Tracking',
    scale: 'Street',
    purpose: 'Experience',
    difficulty: 1,
    description: 'Tracks forward along the promenade about 1 m above the ground, the palm row streaming past to one side.',
    bestFor: 'Pedestrian experience, landscape and paving, energetic sequences.',
    lensMm: 24,
    durationS: 8,
    easing: 'linear',
    cameraKeys: [
      { t: 0, pos: [-170, 1, 199], look: [-120, 3, 192] },
      { t: 1, pos: [-50, 1, 199], look: [0, 3, 192] },
    ],
    prompt: {
      kling:
        'Low tracking shot moving forward along a waterfront promenade, camera about 1 m above the ground, ' +
        '24mm wide lens, row of palm trees passing close on one side, white buildings beyond, ' +
        'steady gimbal motion, constant speed, single continuous shot, no cuts.',
      seedance:
        'A waterfront promenade at ground level, a row of palm trees close on one side, buildings beyond. Steady gimbal ' +
        'tracking shot moving forward at a constant speed, about 1 m above the ground. 24mm wide lens. Smooth, no ' +
        'shake. Single continuous shot.',
    },
    tips: [
      'Low height + wide lens = speed. Keep it to 5–8 s or it gets tiring.',
      'Name the "gimbal" look to avoid handheld shake being added.',
    ],
  },
];

export const scales: Scale[] = ['Masterplan', 'Building', 'Street'];
export const purposes: Purpose[] = ['Establish', 'Reveal', 'Explain', 'Experience', 'Close'];
/** Story order (establish → close), masterplan-scale first within each purpose. */
export const moves: Move[] = [...library].sort(
  (a, b) => purposes.indexOf(a.purpose) - purposes.indexOf(b.purpose) || scales.indexOf(a.scale) - scales.indexOf(b.scale),
);

/** A recipe of moves played back to back. Joins are "continuous" when one move ends on the next one's start frame. */
export interface Sequence { id: string; name: string; description: string; steps: string[] }

export const sequences: Sequence[] = [
  {
    id: 'masterplan-opener',
    name: 'Masterplan opener',
    description: 'From the map to the street: the descent lands on the dive\'s first frame, then cut to the promenade.',
    steps: ['top-down-descent', 'plan-to-street', 'low-tracking'],
  },
  {
    id: 'waterfront-arrival',
    name: 'Waterfront arrival',
    description: 'Reveal the plan from the water, spiral into the landmark, then meet it at eye level.',
    steps: ['aerial-tilt-reveal', 'descending-spiral', 'push-in'],
  },
  {
    id: 'landmark-to-plan',
    name: 'Landmark to plan',
    description: 'Start with the building, show its height, then pull out to the whole masterplan to close.',
    steps: ['push-in', 'tilt-up', 'masterplan-pull-out'],
  },
];

export const categories: Category[] = ['Dolly', 'Orbit', 'Crane', 'Aerial', 'Truck', 'Pan/Tilt', 'Tracking'];
