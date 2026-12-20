import { useEffect, useState } from 'react';
import { Contrast, Maximize2, X } from 'lucide-react';
import type { DiagramAsset } from '../types';

interface DiagramFigureProps {
  diagram: DiagramAsset;
  variant?: 'diagram' | 'question';
}

export function DiagramFigure({ diagram, variant = 'diagram' }: DiagramFigureProps) {
  const [zoomed, setZoomed] = useState(false);
  const [invertOff, setInvertOff] = useState(false);

  useEffect(() => {
    if (!zoomed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomed]);

  const isQuestion = variant === 'question';
  const paperClass = isQuestion && invertOff ? 'paper-original' : '';

  return (
    <>
      <figure className={`diagram-figure ${isQuestion ? 'question-image-figure' : ''}`.trim()}>
        <div
          className={`diagram-surface ${isQuestion ? 'question-image-surface' : ''} ${paperClass}`.trim()}
          role="button"
          tabIndex={0}
          aria-label={`Zoom ${isQuestion ? 'question image' : 'diagram'}: ${diagram.alt}`}
          onClick={() => setZoomed(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setZoomed(true);
            }
          }}
        >
          <img
            src={diagram.src}
            alt={diagram.alt}
            loading="lazy"
            className={isQuestion ? 'question-crop-img' : undefined}
          />
          <div className="diagram-controls" onClick={(e) => e.stopPropagation()}>
            {isQuestion && (
              <button
                type="button"
                className="diagram-control-btn"
                title={invertOff ? 'Switch to dark-adapted paper' : 'Show original white paper'}
                onClick={() => setInvertOff((prev) => !prev)}
              >
                <Contrast size={12} /> {invertOff ? 'Dark Paper' : 'White Paper'}
              </button>
            )}
            <button
              type="button"
              className="diagram-control-btn"
              onClick={() => setZoomed(true)}
            >
              <Maximize2 size={12} /> Zoom
            </button>
          </div>
        </div>
        {diagram.caption && <figcaption className="diagram-caption">{diagram.caption}</figcaption>}
      </figure>

      {zoomed && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={diagram.alt}
          onClick={() => setZoomed(false)}
        >
          <div
            className={`lightbox-inner ${isQuestion && !invertOff ? 'lightbox-dark' : ''}`.trim()}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="btn btn-icon lightbox-close"
              aria-label="Close diagram preview"
              onClick={() => setZoomed(false)}
            >
              <X size={16} />
            </button>
            <img src={diagram.src} alt={diagram.alt} />
            {diagram.caption && <div className="lightbox-cap">{diagram.caption}</div>}
          </div>
        </div>
      )}
    </>
  );
}
