import React, { useEffect, useRef, useState } from 'react';

interface FloatingBeeProps {
  enabled?: boolean;
}

/**
 * Signature floating honey bee companion rendered strictly BEHIND interactive UI.
 * - Matches the cute FamSync bee mascot (friendly eyes, tiny smile, golden body,
 *   dark brown stripes, rounded translucent fluttering wings, delicate golden glow).
 * - Uses requestAnimationFrame lerp directly on a DOM ref (zero React re-renders).
 * - Occasionally drifts gently near the central header wordmark when idle.
 * - Respects prefers-reduced-motion and switches to gentle ambient float on touch devices.
 */
export const FloatingBee: React.FC<FloatingBeeProps> = ({ enabled = true }) => {
  const beeRef = useRef<HTMLDivElement>(null);
  const [isTouchOnly, setIsTouchOnly] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const coarse =
      Boolean(window.matchMedia?.('(pointer: coarse)').matches) &&
      !window.matchMedia?.('(pointer: fine)').matches;
    const reduce = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    setIsTouchOnly(coarse);
    setReducedMotion(reduce);

    if (!enabled || coarse || reduce) return;

    let rafId = 0;
    let curX = window.innerWidth * 0.5 + 95;
    let curY = 28;
    let targetX = curX;
    let targetY = curY;
    let lastMoveAt = 0;
    let phase = 0;

    const onMove = (e: MouseEvent) => {
      // Gently offset slightly beside the cursor so it trails naturally
      targetX = e.clientX + 26;
      targetY = e.clientY - 22;
      lastMoveAt = performance.now();
    };

    const tick = (now: number) => {
      phase += 0.022;

      // When cursor has been idle for >7s, gently drift near the central FamSync wordmark
      if (lastMoveAt > 0 && now - lastMoveAt > 7000) {
        const homeX = window.innerWidth * 0.5 + Math.sin(phase * 0.35) * 90;
        const homeY = 30 + Math.cos(phase * 0.5) * 10;
        targetX += (homeX - targetX) * 0.015;
        targetY += (homeY - targetY) * 0.015;
      }

      // Subtle organic hovering variation
      const driftX = Math.sin(phase * 0.85) * 13;
      const driftY = Math.cos(phase * 1.1) * 9;

      const dx = targetX + driftX - curX;
      const dy = targetY + driftY - curY;

      // Soft natural easing lag
      curX += dx * 0.036;
      curY += dy * 0.036;

      // Clamp softly inside viewport bounds
      curX = Math.max(24, Math.min(window.innerWidth - 24, curX));
      curY = Math.max(16, Math.min(window.innerHeight - 24, curY));

      const tilt = Math.max(-14, Math.min(14, dx * 0.08));

      if (beeRef.current) {
        beeRef.current.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', onMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      <div
        ref={beeRef}
        className={`absolute will-change-transform ${
          isTouchOnly && !reducedMotion
            ? 'right-6 top-20 animate-bee-ambient'
            : reducedMotion
            ? 'right-12 top-20'
            : 'left-0 top-0'
        }`}
        style={{
          marginLeft: isTouchOnly || reducedMotion ? 0 : -26,
          marginTop: isTouchOnly || reducedMotion ? 0 : -26,
          opacity: 0.44,
          filter: 'blur(0.45px)',
        }}
      >
        <div className="relative flex items-center justify-center w-14 h-14">
          {/* Delicate warm golden ambient halo */}
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: 'radial-gradient(circle, var(--bee-glow) 0%, rgba(243,217,142,0) 72%)',
              transform: 'scale(1.65)',
            }}
          />

          {/* Cute rounded bee matching the redesigned FamSync logo */}
          <div className="relative animate-bee-bob">
            <svg width="42" height="42" viewBox="0 0 64 64" fill="none">
              {/* Small rounded translucent wings */}
              <ellipse
                cx="20.5"
                cy="24"
                rx="10.5"
                ry="7"
                fill="var(--surface)"
                fillOpacity="0.72"
                stroke="var(--accent)"
                strokeWidth="1.9"
                className="animate-bee-wing-l"
              />
              <ellipse
                cx="43.5"
                cy="24"
                rx="10.5"
                ry="7"
                fill="var(--surface)"
                fillOpacity="0.72"
                stroke="var(--accent)"
                strokeWidth="1.9"
                className="animate-bee-wing-r"
              />
              {/* Cute rounded antennae */}
              <path d="M26.5 17.5C25.2 12.2 22.8 10.6 21.2 11.2" stroke="#3D3222" strokeWidth="2.1" strokeLinecap="round" />
              <circle cx="20.8" cy="11.4" r="2" fill="var(--accent)" />
              <path d="M37.5 17.5C38.8 12.2 41.2 10.6 42.8 11.2" stroke="#3D3222" strokeWidth="2.1" strokeLinecap="round" />
              <circle cx="43.2" cy="11.4" r="2" fill="var(--accent)" />
              {/* Rounded golden body */}
              <ellipse cx="32" cy="36.5" rx="18" ry="17.5" fill="url(#floatingBeeGrad)" stroke="#3D3222" strokeWidth="2" />
              {/* Dark brown stripes */}
              <path d="M15.8 40.5C21.5 42.9 42.5 42.9 48.2 40.5" stroke="#3D3222" strokeWidth="4.6" strokeLinecap="round" />
              <path d="M19.4 47.4C24.4 49.2 39.6 49.2 44.6 47.4" stroke="#3D3222" strokeWidth="4.1" strokeLinecap="round" />
              {/* Friendly eyes & tiny smile */}
              <circle cx="25.5" cy="30.5" r="2.6" fill="#29271F" />
              <circle cx="26.4" cy="29.5" r="0.9" fill="#FFFFFF" />
              <circle cx="38.5" cy="30.5" r="2.6" fill="#29271F" />
              <circle cx="39.4" cy="29.5" r="0.9" fill="#FFFFFF" />
              <ellipse cx="20.4" cy="34.2" rx="2.7" ry="1.5" fill="#E38E6B" opacity="0.4" />
              <ellipse cx="43.6" cy="34.2" rx="2.7" ry="1.5" fill="#E38E6B" opacity="0.4" />
              <path d="M28.6 34.4C30.3 36.5 33.7 36.5 35.4 34.4" stroke="#29271F" strokeWidth="2" strokeLinecap="round" />
              <defs>
                <radialGradient id="floatingBeeGrad" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(27 24) rotate(65) scale(34)">
                  <stop stopColor="#FCE69E" />
                  <stop offset="0.52" stopColor="#F0C85E" />
                  <stop offset="1" stopColor="#DDAF43" />
                </radialGradient>
              </defs>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
