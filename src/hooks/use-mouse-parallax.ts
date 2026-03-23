
'use client';

import { useMotionValue, useSpring, useTransform } from 'framer-motion';
import { useEffect } from 'react';

/**
 * A hook that tracks mouse position and returns smooth motion values
 * for parallax and 3D tilt effects.
 */
export function useMouseParallax() {
  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);

  // Configure smooth spring physics for inertia
  const springConfig = { damping: 30, stiffness: 100, mass: 0.5 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  // Transform normalized mouse position (0 to 1) into rotation degrees (-10 to 10)
  const rotateX = useTransform(smoothY, [0, 1], [10, -10]);
  const rotateY = useTransform(smoothX, [0, 1], [-10, 10]);

  // Transform normalized mouse position into subtle background translation
  const translateX = useTransform(smoothX, [0, 1], [-30, 30]);
  const translateY = useTransform(smoothY, [0, 1], [-30, 30]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      // Normalize mouse coordinates to a 0-1 scale
      const x = e.clientX / window.innerWidth;
      const y = e.clientY / window.innerHeight;
      mouseX.set(x);
      mouseY.set(y);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [mouseX, mouseY]);

  return { rotateX, rotateY, translateX, translateY, mouseX, mouseY };
}
