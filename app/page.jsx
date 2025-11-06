'use client';

import { useCallback, useMemo, useRef, useState } from 'react';

function bytesToSize(bytes) {
  if (!bytes && bytes !== 0) return '-';
  const units = ['B', 'KB', 'MB'];
  let size = bytes;
  let i = 0;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(size < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

async function loadImageFromFile(file) {
  const blobUrl = URL.createObjectURL(file);
  try {
    if (window.createImageBitmap) {
      const bitmap = await createImageBitmap(file);
      return { image: bitmap, width: bitmap.width, height: bitmap.height, revoke: () => URL.revokeObjectURL(blobUrl), sourceUrl: blobUrl };
    }
    await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve();
      img.onerror = reject;
      img.src = blobUrl;
    });
    const imgEl = document.createElement('img');
    imgEl.src = blobUrl;
    await imgEl.decode?.();
    return { image: imgEl, width: imgEl.naturalWidth, height: imgEl.naturalHeight, revoke: () => URL.revokeObjectURL(blobUrl), sourceUrl: blobUrl };
  } catch (e) {
    URL.revokeObjectURL(blobUrl);
    throw e;
  }
}

async function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to create blob'))),
        type,
        quality,
      );
    } else {
      try {
        const dataUrl = canvas.toDataURL(type, quality);
        const b = fetch(dataUrl).then((r) => r.blob()).then(resolve).catch(reject);
        return b;
      } catch (err) {
        reject(err);
      }
    }
  });
}

async function compressImage({ file, quality, format, maxWidth, maxHeight }) {
  const originalBytes = file.size;
  const { image, width, height, revoke } = await loadImageFromFile(file);

  try {
    const target = { width, height };
    const scale = Math.min(
      1,
      maxWidth ? maxWidth / width : 1,
      maxHeight ? maxHeight / height : 1,
    );
    target.width = Math.max(1, Math.round(width * scale));
    target.height = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, target.width, target.height);

    let mime = 'image/jpeg';
    if (format === 'original' && file.type) mime = file.type;
    else if (format === 'jpeg') mime = 'image/jpeg';
    else if (format === 'webp') mime = 'image/webp';
    else if (format === 'png') mime = 'image/png';

    const q = mime === 'image/png' ? undefined : quality; // PNG ignores quality
    const blob = await canvasToBlob(canvas, mime, q);

    const outNameBase = file.name.replace(/\.[^.]+$/, '');
    const ext = mime.split('/')[1] || 'jpg';
    const outFileName = `${outNameBase}.${ext}`;

    return {
      name: outFileName,
      originalBytes,
      compressedBytes: blob.size,
      blob,
      objectUrl: URL.createObjectURL(blob),
      width: target.width,
      height: target.height,
      mime,
    };
  } finally {
    revoke?.();
  }
}

export default function Page() {
  const [files, setFiles] = useState([]);
  const [results, setResults] = useState([]);
  const [quality, setQuality] = useState(0.7);
  const [format, setFormat] = useState('webp'); // webp by default for great compression
  const [maxWidth, setMaxWidth] = useState(1920);
  const [maxHeight, setMaxHeight] = useState(1920);
  const [isCompressing, setIsCompressing] = useState(false);

  const inputRef = useRef(null);

  const onFilesSelected = useCallback((list) => {
    const arr = Array.from(list || []);
    const imageOnly = arr.filter((f) => f.type.startsWith('image/'));
    setFiles(imageOnly);
    setResults([]);
  }, []);

  const handleInput = useCallback((e) => {
    onFilesSelected(e.target.files);
  }, [onFilesSelected]);

  const onDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    const dt = e.dataTransfer;
    if (dt?.files?.length) onFilesSelected(dt.files);
  }, [onFilesSelected]);

  const prevent = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const totalSavings = useMemo(() => {
    if (!results.length) return null;
    const original = results.reduce((a, r) => a + (r.originalBytes ?? 0), 0);
    const compressed = results.reduce((a, r) => a + (r.compressedBytes ?? 0), 0);
    return { original, compressed, saved: Math.max(0, original - compressed) };
  }, [results]);

  const runCompression = useCallback(async () => {
    if (!files.length) return;
    setIsCompressing(true);
    try {
      const processed = [];
      for (const file of files) {
        const r = await compressImage({ file, quality, format, maxWidth: +maxWidth || undefined, maxHeight: +maxHeight || undefined });
        processed.push(r);
      }
      setResults(processed);
    } catch (err) {
      console.error(err);
      alert('Compression failed for one or more files. See console for details.');
    } finally {
      setIsCompressing(false);
    }
  }, [files, quality, format, maxWidth, maxHeight]);

  const reset = useCallback(() => {
    setFiles([]);
    setResults([]);
    if (inputRef.current) inputRef.current.value = '';
  }, []);

  return (
    <main>
      <div className="card">
        <div className="dropzone" onDragOver={prevent} onDragEnter={prevent} onDrop={onDrop}>
          <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 8 }}>Drop images here to compress</div>
          <div className="small">or</div>
          <div style={{ marginTop: 10 }}>
            <button className="button" onClick={() => inputRef.current?.click()}>Choose files</button>
            <input ref={inputRef} type="file" accept="image/*" multiple onChange={handleInput} style={{ display: 'none' }} />
          </div>
          {!!files.length && (
            <div className="small" style={{ marginTop: 10 }}>{files.length} file(s) selected</div>
          )}
        </div>

        <div className="input-row">
          <div>
            <label className="label">Quality: {Math.round(quality * 100)}%</label>
            <input className="range" type="range" min={0.1} max={1} step={0.05} value={quality} onChange={(e) => setQuality(parseFloat(e.target.value))} />
          </div>
          <div>
            <label className="label">Format</label>
            <select value={format} onChange={(e) => setFormat(e.target.value)} style={{ width: '100%', padding: 8, background: '#0e152b', color: '#e6e9f2', border: '1px solid #22305b', borderRadius: 8 }}>
              <option value="webp">WEBP</option>
              <option value="jpeg">JPEG</option>
              <option value="png">PNG</option>
              <option value="original">Original</option>
            </select>
          </div>
        </div>

        <div className="input-row">
          <div>
            <label className="label">Max width (px)</label>
            <input type="number" value={maxWidth} onChange={(e) => setMaxWidth(e.target.value)} placeholder="e.g. 1920" style={{ width: '100%', padding: 8, background: '#0e152b', color: '#e6e9f2', border: '1px solid #22305b', borderRadius: 8 }} />
          </div>
          <div>
            <label className="label">Max height (px)</label>
            <input type="number" value={maxHeight} onChange={(e) => setMaxHeight(e.target.value)} placeholder="e.g. 1920" style={{ width: '100%', padding: 8, background: '#0e152b', color: '#e6e9f2', border: '1px solid #22305b', borderRadius: 8 }} />
          </div>
        </div>

        <div className="controls">
          <button className="button" disabled={!files.length || isCompressing} onClick={runCompression}>{isCompressing ? 'Compressing?' : 'Compress'}</button>
          <button className="button secondary" disabled={!files.length && !results.length} onClick={reset}>Reset</button>
        </div>

        {totalSavings && (
          <div style={{ marginTop: 14 }} className="small">
            Total original: {bytesToSize(totalSavings.original)} ? Compressed: {bytesToSize(totalSavings.compressed)} ? Saved: {bytesToSize(totalSavings.saved)}
          </div>
        )}
      </div>

      {!!results.length && (
        <div className="grid">
          {results.map((r, idx) => (
            <div className="item" key={idx}>
              <div className="item-header">
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</div>
                <div className="badge">{bytesToSize(r.compressedBytes)} ({((r.compressedBytes / r.originalBytes) * 100).toFixed(0)}%)</div>
              </div>
              <div className="item-body">
                <img className="preview" src={r.objectUrl} alt={r.name} />
                <div className="small" style={{ marginTop: 8 }}>Dimensions: {r.width}?{r.height} ? Type: {r.mime}</div>
                <div className="controls">
                  <a className="button" href={r.objectUrl} download={r.name}>Download</a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
