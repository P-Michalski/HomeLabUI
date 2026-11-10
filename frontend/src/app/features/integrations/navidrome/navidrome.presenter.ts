import {formatDuration} from '../shared/format';
import {percentOf, Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

export function presentNavidrome(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Songs', value: data.songs.toLocaleString('en-GB')},
        {label: 'Albums', value: data.albums.toLocaleString('en-GB')},
        {label: 'Artists', value: data.artists.toLocaleString('en-GB')},
        {label: 'Library scan', value: data.scanning ? 'Running' : 'Idle', detail: data.lastScan ? `Last ${shortDateTime(data.lastScan)}` : undefined},
      ]};
    case 'now-playing':
      if (data.length === 0) {
        return {kind: 'message', icon: 'pi-pause-circle', tone: 'muted', text: 'Nothing is playing'};
      }
      return {kind: 'rows', emptyText: '', rows: data.map((entry: any): Row => ({
        title: entry.title,
        subtitle: entry.artist ?? undefined,
        status: 'good',
        meta: [entry.user ?? '-', ...(entry.player ? [entry.player] : [])],
        tooltip: entry.album ?? '',
      }))};
    case 'recent-albums':
      return {kind: 'rows', emptyText: 'No albums found', rows: data.map((album: any): Row => ({
        title: album.name,
        subtitle: album.artist ?? undefined,
        meta: [`${album.songs} ${album.songs === 1 ? 'song' : 'songs'}`, shortDateTime(album.added)],
        tooltip: `${album.year ? `${album.year} · ` : ''}${formatDuration(album.durationSeconds)}`,
      }))};
    case 'genres': {
      const most = data.reduce((max: number, genre: any) => Math.max(max, genre.songs), 0);
      return {kind: 'rows', emptyText: 'No genres found', rows: data.map((genre: any): Row => ({
        title: genre.name,
        meta: [`${genre.songs} ${genre.songs === 1 ? 'song' : 'songs'}`],
        barPercent: percentOf(genre.songs, most),
      }))};
    }
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
