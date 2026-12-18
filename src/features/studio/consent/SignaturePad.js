import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';

/**
 * Finger / stylus / mouse signature pad. Exposes toDataURL() (PNG) and isEmpty() through the ref.
 * Draws dark ink on a transparent canvas so the PDF shows a clean signature.
 */
const SignaturePad = React.forwardRef(({ label = 'Sign here', onChange }, ref) => {
  const canvas = useRef(null);
  const drawing = useRef(false);
  const last = useRef(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = canvas.current;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    c.width = Math.round(width * ratio);
    c.height = Math.round(height * ratio);
    const ctx = c.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111';
  }, []);

  const point = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e) => {
    e.preventDefault();
    canvas.current.setPointerCapture?.(e.pointerId);
    drawing.current = true;
    last.current = point(e);
  };
  const move = (e) => {
    if (!drawing.current) return;
    const p = point(e);
    const ctx = canvas.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    if (empty) {
      setEmpty(false);
      onChange?.(false);
    }
  };
  const up = () => {
    drawing.current = false;
  };
  const clear = () => {
    const c = canvas.current;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    setEmpty(true);
    onChange?.(true);
  };

  useImperativeHandle(ref, () => ({
    isEmpty: () => empty,
    toDataURL: () => canvas.current.toDataURL('image/png'),
    clear,
  }));

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm text-white/80">{label}</span>
        <button type="button" onClick={clear} className="text-xs underline text-white/70 hover:text-white">Clear</button>
      </div>
      <canvas
        ref={canvas}
        aria-label={label}
        className="w-full h-40 rounded-lg bg-white touch-none cursor-crosshair"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
      />
    </div>
  );
});

export default SignaturePad;
