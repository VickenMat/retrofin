import { handPoses, type HandLayer, type HandPose } from './hand-sources.ts';

export const productionHand = {
  width: 448, height: 224, anchorX: 126, anchorY: 112,
  contact: { closedThumbY: 143, closedIndexY: 83 }
} as const;

const colors = {
  ink: '#301911', finger: '#ff9f24', light: '#ffb83a', shadow: '#da6c17',
  nail: '#ffc46b', sleeve: '#b91a2b', shade: '#781522', cuff: '#ad1926', stripe: '#ffe6b1'
} as const;

interface Grip {
  fingers: string;
  palm: string;
  thumb: string;
  nail: string;
}

const opened: Grip = {
  fingers: 'M235 111C220 91 195 64 181 48C164 31 140 38 121 33C102 28 92 22 80 27C58 36 36 52 33 67C29 82 43 86 54 76L77 55L96 58C76 66 59 74 56 89C53 102 64 108 74 100L95 81L111 81C98 90 84 104 86 115C88 125 100 127 109 119L130 100C157 105 165 128 184 139L224 151Z',
  palm: 'M246 111C225 99 214 76 195 60C181 49 166 45 148 52L121 61C111 65 106 76 112 87C119 100 138 92 149 89C164 87 176 106 173 119C170 140 151 154 126 155C105 153 73 143 44 148C24 150 14 160 19 176C24 192 47 193 69 188C99 182 118 187 137 195C168 207 203 202 230 186C245 181 262 180 279 176Z',
  thumb: 'M125 155C100 152 69 144 44 148C25 151 15 162 20 176C25 189 50 190 70 186C88 182 100 182 116 186',
  nail: 'M32 155C23 158 22 169 27 176Q34 181 45 177C51 174 51 160 46 156Z'
};

const closed: Grip = {
  fingers: 'M235 111C219 92 200 64 185 47C171 33 152 36 132 29C111 20 91 14 81 22C68 30 53 43 43 55C30 67 34 76 41 80C50 85 63 74 73 65L88 61C74 73 65 81 62 92C59 102 67 110 77 104C84 100 87 88 96 82L107 77C99 88 88 101 91 110C95 121 107 116 113 109L132 91C151 93 164 117 180 134L212 144Z',
  palm: 'M246 111C226 100 216 75 198 58C180 42 159 46 146 53L119 65C108 70 106 80 112 91C121 104 134 98 148 93C159 89 175 109 166 122C157 136 145 141 126 140C105 137 78 128 52 128C31 127 12 135 11 151C10 168 34 180 57 176C84 171 108 171 134 184C169 203 202 205 230 186C245 182 262 180 279 176Z',
  thumb: 'M127 141C105 138 77 129 51 129C29 128 13 137 12 151C11 168 33 177 55 175C78 173 96 170 117 177',
  nail: 'M26 137C17 141 16 151 22 159C29 165 39 161 44 157C49 152 49 139 43 136Z'
};

const grips: Record<HandPose, Grip> = {
  approach: {
    ...opened,
    fingers: 'M235 111C218 92 203 70 181 57C161 46 138 46 111 50C92 53 73 60 64 73C58 83 59 93 69 97C81 99 90 88 104 79L123 77C108 87 96 96 98 106C101 118 111 119 122 110L139 98C156 103 167 123 184 135L224 151Z'
  },
  open: opened,
  closed,
  lift: {
    ...closed,
    thumb: 'M128 141C103 136 77 130 51 129C30 128 13 137 12 152C12 170 35 179 57 174C82 171 96 170 117 175'
  },
  retract: {
    fingers: 'M235 111C220 88 200 65 177 55C151 43 128 44 109 55C94 64 80 79 85 88C89 98 99 96 111 89L125 81C114 93 103 101 109 112C114 121 127 116 137 111L151 101C164 113 171 128 191 142L221 150Z',
    palm: 'M246 111C224 98 216 76 194 63C178 52 164 49 145 56L125 63C115 68 110 77 116 86C124 98 137 92 150 90C163 87 177 105 173 121C169 140 152 151 129 151C105 151 82 147 60 152C41 157 32 169 39 182C46 197 69 194 90 188C112 181 132 192 151 197C183 207 206 198 230 186C246 181 264 180 279 176Z',
    thumb: 'M128 151C108 152 83 147 60 152C42 157 34 170 40 181C48 193 67 192 89 187C103 183 121 185 137 192',
    nail: 'M51 159C43 163 43 171 48 177C55 182 63 178 68 175C73 170 72 158 67 156Z'
  }
};

export { handPoses };

export function productionHandSvg(pose: HandPose, layer: HandLayer = 'whole') {
  const grip = grips[pose];
  const { ink, finger, light, shadow, nail, sleeve, shade, cuff, stripe } = colors;
  const outline = `stroke="${ink}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
  const jacket = 'M271 97C301 74 333 57 365 65C395 74 419 43 438 52V195C405 206 380 203 350 207C326 210 292 207 269 195V102Z';
  const wrist = 'M242 102C254 98 271 94 285 96C304 106 306 141 303 164C299 194 289 206 267 209L233 196C226 190 228 183 230 177C235 155 232 126 237 111Q237 105 242 102Z';
  const fabric = `<path d="${jacket}" fill="${sleeve}" ${outline}/>
    <path d="M288 181C323 164 346 180 378 162Q412 140 438 137V195C405 206 380 203 350 207C326 210 292 207 269 195Z" fill="${shade}"/>
    <path d="M298 120C327 100 352 107 377 112C403 112 419 93 438 94V122C414 125 392 142 369 139C344 134 323 131 300 149Z" fill="${stripe}"/>
    <path d="M301 94Q337 72 363 82" fill="none" stroke="#d53a39" stroke-width="5" stroke-linecap="round"/>
    <path d="${jacket}" fill="none" ${outline}/>`;
  const rear = `<path d="${grip.fingers}" fill="${finger}" ${outline}/>
    <path d="M107 80C132 64 152 76 165 91C177 104 186 124 201 134L222 148C193 146 177 139 163 124C152 111 149 96 130 93Z" fill="${shadow}"/>
    <path d="M83 29Q105 25 131 38" stroke="${light}" fill="none" stroke-width="5" stroke-linecap="round"/>`;
  const front = `<path d="${grip.palm}" fill="${finger}" ${outline}/>
    <path d="M141 176C179 187 200 183 224 170L245 161L258 178C245 181 235 186 225 192C192 208 160 196 136 184C118 176 110 173 98 173Z" fill="${shadow}" opacity=".88"/>
    <path d="M144 67C162 56 180 54 192 62C206 72 218 89 228 104" fill="none" stroke="${light}" stroke-width="5" stroke-linecap="round"/>
    <path d="${grip.thumb}" fill="none" stroke="#9e4619" stroke-width="2.5" stroke-linecap="round"/>
    <path d="${grip.nail}" fill="${nail}" stroke="#7c3b19" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M188 151C183 157 172 161 165 162M210 140C206 150 204 159 205 166" stroke="#a74d1c" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="${wrist}" fill="${cuff}" ${outline}/>
    <path d="M242 109Q261 106 291 104M241 120Q261 117 296 117M241 133Q266 130 299 131M241 146Q267 145 300 146M241 160Q268 161 299 161M239 174Q267 177 295 177M237 187Q260 192 290 193M243 198L278 203" fill="none" stroke="#681321" stroke-width="3" stroke-linecap="round"/>
    <path d="M243 104Q257 101 270 100" stroke="#e24c48" fill="none" stroke-width="3" stroke-linecap="round"/>`;
  const art = layer === 'rear' ? rear : layer === 'front' ? fabric + front : rear + fabric + front;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="224" viewBox="0 0 448 224">${art.replace(/>\s+</g, '><').trim()}</svg>\n`;
}
