const releaseMarker=/(?:\b(?:2160p|1080p|720p|480p|web[- .]?dl|webrip|b[dr]rip|x26[45]|h[ .]?26[45]|hevc|av1|hdr10\+?|galaxyrg)\b)/i;
const extension=/\.(?:mkv|mp4|avi|mov|m4v|ts)$/i;

export function cleanDisplayName(name:string):string {
  const value=name.trim();
  if(extension.test(value)||/[\\]/.test(value)||/^(?:[a-z]:|\/|https?:)/i.test(value))return '';
  if (releaseMarker.test(value) && (/[._][a-z0-9]/i.test(value)||(/\b(?:19|20)\d{2}\b/.test(value)&&/\b(?:galaxyrg|web[- .]?dl|x26[45]|hevc)\b/i.test(value))))return '';
  return value;
}
export function catalogDisplayTitle(name:string,original:string,sortName:string):string {
  const canonical=cleanDisplayName(name)||cleanDisplayName(original)||cleanDisplayName(sortName);
  if(canonical)return canonical;
  // A release basename can still carry a title before the year and technical suffix.
  const inferred=name.match(/^(.+?)[._ ]+(?:19|20)\d{2}[._ ]+/)?.[1];
  return inferred?cleanDisplayName(inferred.replace(/[._]+/g,' ')):'';
}
