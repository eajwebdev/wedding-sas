import { useState } from "react";
import PhotoViewer, { type Photo } from "@/components/PhotoViewer";

/** Every photo at once, uncropped, in columns. Tap one to see it full screen. */
export default function PhotoWall({ photos }: { photos: readonly Photo[] }) {
  const [viewer, setViewer] = useState<number | null>(null);
  return (
    <div className="photo-wall">
      {photos.map((photo, i) => (
        <button key={i} type="button" onClick={() => setViewer(i)} aria-label={`View photo: ${photo.alt}`}>
          <img src={photo.src} alt={photo.alt} loading="lazy" decoding="async" />
          {photo.label && <span>{photo.label}</span>}
        </button>
      ))}
      <PhotoViewer photos={photos} index={viewer} onChange={setViewer} />
    </div>
  );
}
