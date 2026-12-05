import type { Area, Assignment, MapAsset } from '../types';
import { writeFile, wsUrl } from '../api';
import { imageSize, scanSvg, type SvgScan } from '../svg';
import { diffAreas, mergeAreas, type AreaDiff } from '../model';
import { Modal } from './ui';

export interface PendingUpload {
  asset: MapAsset;
  scan: SvgScan | null;
  diff: AreaDiff;
  areas: Area[];
}

/** Saves an uploaded map in the workspace and works out what it changes, without applying it. */
export async function prepareUpload(file: File, dir: string, levelId: string, current: Area[], assignments: Assignment[]): Promise<PendingUpload> {
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  const format = (ext === 'jpeg' ? 'jpg' : ext) as MapAsset['format'];
  if (!['svg', 'png', 'jpg', 'webp'].includes(format)) throw new Error('Upload an SVG, PNG, JPG or WebP file. For a PDF, export it as SVG first.');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '');
  const path = `${dir}/maps/${levelId}-${stamp}.${format}`;

  let scan: SvgScan | null = null;
  let size: { width: number; height: number };
  if (format === 'svg') {
    const text = await file.text();
    scan = scanSvg(text);
    size = { width: scan.width, height: scan.height };
    await writeFile(path, text);
  } else {
    await writeFile(path, file);
    size = await imageSize(wsUrl(path));
  }

  const asset: MapAsset = { file: path, format, ...size, originalName: file.name, uploadedAt: new Date().toISOString() };
  const scanned = scan?.areas ?? [];
  const areas = scan ? mergeAreas(current, scanned) : current.filter(a => a.origin === 'drawn');
  return { asset, scan, areas, diff: diffAreas(current, scanned, levelId, assignments) };
}

export function UploadReport({ pending, hadMap, onApply, onCancel }: { pending: PendingUpload; hadMap: boolean; onApply: () => void; onCancel: () => void }) {
  const { diff, scan, asset } = pending;
  const removedWithPois = diff.removed.filter(r => r.pois > 0);
  const raster = !scan;
  return (
    <Modal
      title={hadMap ? 'Replace map' : 'New map'}
      onClose={onCancel}
      wide
      actions={<>
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn primary" onClick={onApply}>{hadMap ? 'Replace map' : 'Use this map'}</button>
      </>}
    >
      <div className="upload-report">
        <img className="thumb" src={wsUrl(asset.file)} alt="" />
        <div>
          <p className="muted">{asset.originalName} · {Math.round(asset.width)} × {Math.round(asset.height)}</p>
          {raster ? (
            <p>
              This is an image, so areas can't be found automatically: draw them on the map instead.
              {diff.removed.length > 0 && <> The {diff.removed.length} area{diff.removed.length > 1 ? 's' : ''} from the previous SVG will be removed; drawn areas stay.</>}
            </p>
          ) : (
            <ul className="diff">
              <li className="ok">{diff.unchanged.length} areas unchanged</li>
              {diff.moved.length > 0 && <li className="ok">{diff.moved.length} moved or reshaped: {diff.moved.slice(0, 12).join(', ')}{diff.moved.length > 12 ? '…' : ''}</li>}
              {diff.added.length > 0 && <li className="add">{diff.added.length} new: {diff.added.slice(0, 12).join(', ')}{diff.added.length > 12 ? '…' : ''}</li>}
              {diff.removed.length > 0 && <li className="del">{diff.removed.length} removed: {diff.removed.slice(0, 12).map(r => r.code).join(', ')}{diff.removed.length > 12 ? '…' : ''}</li>}
            </ul>
          )}
          {removedWithPois.length > 0 && (
            <p className="callout warn">
              {removedWithPois.map(r => `${r.code} (${r.pois} POI${r.pois > 1 ? 's' : ''})`).join(', ')} {removedWithPois.length > 1 ? 'have' : 'has'} POIs assigned.
              Those assignments stay, flagged in Checks, until you give the POIs a new place.
            </p>
          )}
          {scan && scan.problems.length > 0 && (
            <div className="callout">
              <strong>Notes on the file</strong>
              <ul>{scan.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
