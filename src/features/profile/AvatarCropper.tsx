import { useEffect, useRef, useState, type PointerEvent } from 'react';

const OUTPUT_SIZE = 512;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

type Offset = { x: number; y: number };
type DragState = { pointerId: number; startX: number; startY: number; offsetX: number; offsetY: number };

type AvatarCropperProps = {
  file: File;
  onCancel: () => void;
  onConfirm: (image: Blob) => Promise<void> | void;
  busy?: boolean;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function AvatarCropper({ file, onCancel, onConfirm, busy = false }: AvatarCropperProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const onCancelRef = useRef(onCancel);
  const busyRef = useRef(busy);
  const processingRef = useRef(false);
  onCancelRef.current = onCancel;
  busyRef.current = busy;
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);
  processingRef.current = processing;

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    });
    const handleDialogKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyRef.current && !processingRef.current) {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex="-1"])'
      )].filter((element) => element.offsetParent !== null);
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleDialogKeys, true);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleDialogKeys, true);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    const nextImage = new Image();
    nextImage.decoding = 'async';
    nextImage.onload = () => {
      if (!nextImage.naturalWidth || !nextImage.naturalHeight) {
        setLoadError('This image could not be decoded. Choose another image.');
        return;
      }
      if (nextImage.naturalWidth > 12000 || nextImage.naturalHeight > 12000 || nextImage.naturalWidth * nextImage.naturalHeight > 40_000_000) {
        setLoadError('This image has too many pixels. Choose an image up to 40 megapixels.');
        return;
      }
      setImage(nextImage);
      setLoadError(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    nextImage.onerror = () => setLoadError('This image format is not supported by this browser.');
    nextImage.src = objectUrl;
    return () => {
      nextImage.onload = null;
      nextImage.onerror = null;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const stageSize = stageRef.current?.getBoundingClientRect().width || 280;
  const sourceMinSide = image ? Math.min(image.naturalWidth, image.naturalHeight) : 1;
  const displayScale = stageSize / sourceMinSide * zoom;
  const renderedWidth = image ? image.naturalWidth * displayScale : stageSize;
  const renderedHeight = image ? image.naturalHeight * displayScale : stageSize;
  const maxOffsetX = Math.max(0, (renderedWidth - stageSize) / 2);
  const maxOffsetY = Math.max(0, (renderedHeight - stageSize) / 2);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!image || busy || processing) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setOffset({
      x: clamp(drag.offsetX + dx, -maxOffsetX, maxOffsetX),
      y: clamp(drag.offsetY + dy, -maxOffsetY, maxOffsetY),
    });
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  }

  async function createCroppedImage() {
    if (!image || !stageRef.current || busy || processing) return;
    setProcessing(true);
    try {
      const measuredStage = stageRef.current.getBoundingClientRect().width;
      const scale = measuredStage / Math.min(image.naturalWidth, image.naturalHeight) * zoom;
      const cropSide = measuredStage / scale;
      const centerX = clamp(image.naturalWidth / 2 - offset.x / scale, cropSide / 2, image.naturalWidth - cropSide / 2);
      const centerY = clamp(image.naturalHeight / 2 - offset.y / scale, cropSide / 2, image.naturalHeight - cropSide / 2);
      const sourceX = centerX - cropSide / 2;
      const sourceY = centerY - cropSide / 2;
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Image processing is unavailable in this browser.');
      // Composite transparent PNG/WebP pixels onto the active MAZE surface before JPEG export.
      const pageBackground = getComputedStyle(document.body).backgroundColor || '#ffffff';
      context.fillStyle = pageBackground;
      context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, sourceX, sourceY, cropSide, cropSide, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Could not prepare the cropped image.')), 'image/jpeg', 0.9);
      });
      await onConfirm(blob);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not crop this image.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="profile-crop-backdrop" role="presentation">
      <section ref={dialogRef} className="profile-crop-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-crop-title" tabIndex={-1}>
        <div className="profile-panel-heading">
          <h2 id="profile-crop-title">Adjust profile photo</h2>
          <button className="profile-text-button" type="button" aria-label="Cancel crop" onClick={onCancel} disabled={busy || processing}>×</button>
        </div>
        <p className="profile-crop-help">Drag to position. Use the slider to zoom. Your avatar is saved as a square 512 × 512 image. Animated images are saved as a still image using the first frame.</p>
        <div
          ref={stageRef}
          className="profile-crop-stage"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onLostPointerCapture={onPointerEnd}
          aria-label="Square image crop area. Drag the image to adjust its position."
        >
          {image ? (
            <img
              className="profile-crop-image"
              src={image.src}
              alt="Crop preview"
              draggable={false}
              style={{
                width: `${renderedWidth}px`,
                height: `${renderedHeight}px`,
                left: `calc(50% + ${offset.x}px)`,
                top: `calc(50% + ${offset.y}px)`,
              }}
            />
          ) : <span className="profile-crop-loading">{loadError || 'Preparing image…'}</span>}
          <span className="profile-crop-guide" aria-hidden="true" />
        </div>
        <label className="profile-crop-zoom">
          <span>Zoom</span>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step="0.01"
            value={zoom}
            onChange={(event) => {
              const nextZoom = Number(event.target.value);
              setZoom(nextZoom);
              setOffset((current) => {
                const nextScale = stageSize / sourceMinSide * nextZoom;
                return {
                  x: clamp(current.x, -Math.max(0, (image!.naturalWidth * nextScale - stageSize) / 2), Math.max(0, (image!.naturalWidth * nextScale - stageSize) / 2)),
                  y: clamp(current.y, -Math.max(0, (image!.naturalHeight * nextScale - stageSize) / 2), Math.max(0, (image!.naturalHeight * nextScale - stageSize) / 2)),
                };
              });
            }}
            disabled={!image || busy || processing}
          />
        </label>
        {loadError ? <p className="profile-form-message is-error" role="alert">{loadError}</p> : null}
        <div className="profile-form-actions profile-crop-actions">
          <button className="profile-button profile-button--secondary" type="button" onClick={onCancel} disabled={busy || processing}>Cancel</button>
          <button className="profile-button" type="button" onClick={() => { void createCroppedImage(); }} disabled={!image || busy || processing}>
            {busy || processing ? 'Saving…' : 'Use this photo'}
          </button>
        </div>
      </section>
    </div>
  );
}
