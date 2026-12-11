import { useEffect, useRef } from 'react';
import { createDocument, type Metadata } from '../../domain/model';
import { compose } from '../../engine/compose';
import { fontsReady } from '../../engine/fonts';

const sampleMetadata: Metadata = {
  make: '',
  model: '',
  lens: '',
  focal: '',
  aperture: '',
  shutter: '',
  iso: '',
  date: '2026.11.11',
};

export function TemplateSample({
  template,
  src,
  label,
}: {
  template: string;
  src: string;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const image = new Image();
    let active = true;
    image.src = src;
    void Promise.all([image.decode(), fontsReady])
      .then(() => {
        if (!active) return;
        const doc = createDocument(image.naturalWidth, image.naturalHeight, template);
        doc.nodes.find((node) => node.id === 'signature')!.text = 'Stillframe';
        const scale = Math.min(canvas.width / doc.width, canvas.height / doc.height);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(
          (canvas.width - doc.width * scale) / 2,
          (canvas.height - doc.height * scale) / 2,
        );
        compose(ctx, doc, image, sampleMetadata, new Map(), scale);
        ctx.restore();
      })
      .catch(() => {
        if (active) ctx.clearRect(0, 0, canvas.width, canvas.height);
      });
    return () => {
      active = false;
    };
  }, [src, template]);

  return (
    <canvas
      ref={ref}
      width={600}
      height={400}
      role="img"
      aria-label={label}
      style={{ width: '100%', maxHeight: '100%', objectFit: 'contain' }}
    />
  );
}
