import type { Season, Title } from './media.ts';

export interface PlaybackRequest {
  title: string;
  itemId: string;
  episodeId?: string;
  positionMs: number;
}

export interface ResumeEntry {
  progress: number;
  remaining?: string;
  episode?: string;
  season?: Season;
  request: PlaybackRequest;
}

function durationMinutes(value: string): number {
  const parts = /^(?:(\d+)h )?(\d+)(?:m| min)$/.exec(value);
  return parts ? Number(parts[1] ?? 0) * 60 + Number(parts[2]) : 0;
}

export function resumeEntry(item: Title): ResumeEntry | undefined {
  const season = item.seasons?.find(entry=>entry.episodes.some(episode=>!episode.watched && episode.progress && episode.progress<100));
  const episodeIndex = season?.episodes.findIndex(episode=>!episode.watched && episode.progress && episode.progress<100) ?? -1;
  const episode = season?.episodes[episodeIndex];
  const progress = episode?.progress ?? item.progress;
  if (!progress || progress<=0 || progress>=100 || (item.kind==='series'&&!episode)) return undefined;
  const duration = durationMinutes(episode?.duration ?? item.runtime);
  const positionMs = episode?.positionMs ?? item.positionMs ?? Math.round(duration*60000*progress/100);
  const left = Math.ceil((duration*60000-positionMs)/60000);
  return {
    progress,season,
    remaining: duration && left>0 ? (left>=60 ? `${Math.floor(left/60)}h ${left%60}m` : `${left}m`) : undefined,
    episode: season && episode ? `S${season.number} E${episodeIndex+1} · ${episode.title}` : undefined,
    request: {title:episode?.title ?? item.name,itemId:item.id,episodeId:episode?.id,positionMs}
  };
}
