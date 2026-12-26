export const handCanvas = { width: 510, height: 324, anchorX: 153, anchorY: 123 } as const;
export const handColors = {
  ink: '#281b1a', skin: '#f1ac38', shade: '#d47921', highlight: '#ffcf62',
  sleeve: '#b92d36', sleeveShadow: '#8d222b', stripe: '#f3e1b7', cuff: '#a32932'
} as const;

export type HandLayer = 'whole' | 'front' | 'rear';
export type HandPose = 'approach' | 'open' | 'closed' | 'lift' | 'retract';

interface PoseGeometry {
  rear: string;
  web: string;
  thumb: string;
  crease: string;
  transform?: string;
}

const opened: PoseGeometry = {
  rear: 'M292 167C279 144 279 112 260 88C237 58 204 41 164 44C140 45 113 54 106 69C98 83 111 96 124 91C143 82 155 78 173 79C156 84 142 96 146 108C149 121 166 123 179 114L193 106C183 114 171 126 178 139C184 149 200 148 211 135L224 120C235 135 240 153 249 169L275 191Z',
  web: 'M296 164C280 156 268 145 257 130C248 117 232 103 218 114C205 123 209 140 215 151C222 162 229 171 230 181C205 175 184 166 163 169C145 171 137 182 141 194C145 210 169 217 191 226C224 240 247 257 275 252C292 249 312 234 325 215Z',
  thumb: 'M223 176C201 174 181 163 162 168C146 170 139 181 143 192C147 205 166 211 183 217C195 221 204 225 213 231',
  crease: 'M249 165C241 160 232 162 226 168M230 218C232 209 238 201 246 197'
};

const closed: PoseGeometry = {
  rear: 'M292 167C281 136 274 113 254 91C229 66 197 58 165 63C140 67 118 79 116 94C115 108 129 111 141 103L153 96C142 106 143 120 153 126C163 132 173 124 186 113C176 124 175 135 183 141C194 148 206 140 219 128L228 120C237 135 244 152 252 174L278 192Z',
  web: 'M296 163C272 153 258 125 237 107C225 97 208 101 203 113C197 127 204 138 209 150L220 173C199 163 180 148 160 149C141 150 132 162 138 175C142 191 161 200 181 213C216 236 246 255 274 250C297 247 313 232 325 215Z',
  thumb: 'M220 171C201 163 182 149 162 149C145 150 136 161 140 174C146 190 167 202 183 211C192 216 203 223 210 230',
  crease: 'M241 161C231 155 222 157 217 163M233 217C235 208 242 200 247 198'
};

const poses: Record<HandPose, PoseGeometry> = {
  approach: {
    rear: 'M292 167C281 135 271 109 248 92C231 80 205 72 182 74C159 77 132 88 133 103C133 117 147 119 161 112L177 104C164 114 163 127 173 133C183 137 193 131 204 124C196 135 198 146 206 149C214 152 225 146 232 137C244 154 249 166 257 178L278 191Z',
    web: opened.web, thumb: opened.thumb, crease: opened.crease, transform: 'translate(18 -12) rotate(-8 153 123)'
  },
  open: opened,
  closed,
  lift: { ...closed, transform: 'translate(0 -10) rotate(-12 153 123)' },
  retract: {
    rear: 'M293 167C282 139 267 113 241 98C214 82 184 78 161 91C147 98 142 110 148 118C154 125 164 123 176 117C167 127 168 139 177 143C187 146 197 141 206 134C202 143 205 152 211 155C220 158 230 150 236 143L255 178L278 192Z',
    web: closed.web, thumb: closed.thumb, crease: closed.crease, transform: 'translate(14 -6) rotate(9 153 123)'
  }
};
export const handPoses = Object.keys(poses) as HandPose[];

export function handSvg(pose: HandPose, layer: HandLayer = 'whole') {
  const geometry = poses[pose];
  const { ink, skin, shade, highlight, sleeve, sleeveShadow, stripe, cuff } = handColors;
  const sleeveShape = 'M303 149C346 134 388 105 437 104C446 104 450 110 450 119V228C450 238 444 245 435 249C394 266 353 280 316 283C299 258 288 231 274 205Z';
  const cuffShape = 'M281 154L303 145C321 166 336 220 334 271L310 285C302 291 291 288 287 280L267 247C261 233 265 226 268 215L272 171C274 161 277 157 281 154Z';
  const outline = `stroke="${ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;
  const sweater = `
    <path d="${sleeveShape}" fill="${sleeve}" ${outline}/>
    <path d="M314 253C362 249 405 225 450 219V228C450 238 444 245 435 249C397 266 354 280 316 283Z" fill="${sleeveShadow}"/>
    <path d="M316 186C361 165 410 142 450 143V166C410 170 361 196 324 211Z" fill="${stripe}"/>
    <path d="M327 149C361 140 396 117 436 117" stroke="#db5150" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="${sleeveShape}" fill="none" ${outline}/>`;
  const behind = `
    <path d="${geometry.rear}" fill="${skin}" ${outline}/>
    <path d="M145 89C179 74 207 81 229 97C252 114 255 132 266 146" fill="none" stroke="${highlight}" stroke-width="5" stroke-linecap="round" opacity=".72"/>`;
  const wrist = `
    <path d="${geometry.web}" fill="${skin}" ${outline}/>
    <path d="M153 191C175 204 201 213 222 224C246 236 267 244 284 231C297 221 307 211 311 204L320 218C304 241 289 249 273 251C245 254 217 234 192 223C170 215 151 206 146 199Z" fill="${shade}" opacity=".61"/>
    <path d="${geometry.thumb}" fill="none" stroke="#8a3e20" stroke-width="3.6" stroke-linecap="round"/>
    <path d="${geometry.crease}" fill="none" stroke="#a55322" stroke-width="3.3" stroke-linecap="round"/>
    <path d="M154 175C162 171 170 173 177 176M237 117C251 124 259 136 266 145" stroke="${highlight}" fill="none" stroke-width="5" stroke-linecap="round"/>
    <path d="${cuffShape}" fill="${cuff}" ${outline}/>
    <path d="M279 164C294 181 299 233 309 273M287 160C306 183 308 239 320 269M294 155C313 183 320 242 328 264M274 180C281 201 285 238 298 278" fill="none" stroke="#691c26" stroke-width="3" stroke-linecap="round"/>
    <path d="M282 156L302 147" stroke="#df5855" stroke-width="4" stroke-linecap="round"/>`;
  const parts = layer === 'rear' ? behind : layer === 'front' ? sweater + wrist : sweater + behind + wrist;
  const transform = geometry.transform ? `<g transform="${geometry.transform}">${parts}</g>` : parts;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${handCanvas.width}" height="${handCanvas.height}" viewBox="0 0 ${handCanvas.width} ${handCanvas.height}">${transform.replace(/>\s+</g, '><').trim()}</svg>\n`;
}
