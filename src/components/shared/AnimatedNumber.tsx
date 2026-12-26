import React, { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import { cn } from '@/lib/utils';

interface AnimatedNumberProps {
  value: number;
  className?: string;
  duration?: number;
  format?: (n: number) => string;
}

/**
 * Crisp 400ms count-up numeric display with tabular-nums to prevent layout jitter.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  className,
  duration = 0.4,
  format = (n) => Math.round(n).toLocaleString('en-US'),
}) => {
  const prevRef = useRef<number>(value);
  const [display, setDisplay] = useState<string>(() => format(value));

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = to;

    if (from === to) {
      setDisplay(format(to));
      return;
    }

    const controls = animate(from, to, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        setDisplay(format(latest));
      },
    });

    return () => {
      controls.stop();
    };
  }, [value, duration, format]);

  return <span className={cn('font-num tabular-nums', className)}>{display}</span>;
};
