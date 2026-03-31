"use client";

import { useEffect, useMemo, useState } from "react";

function formatValue(value: number): string {
  return new Intl.NumberFormat().format(Math.round(value));
}

export function AnimatedNumber({
  value,
  prefix = "",
  suffix = "",
  className = "",
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    const start = displayValue;
    const duration = 650;
    const startedAt = performance.now();

    let frameId = window.requestAnimationFrame(function tick(now) {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(start + (target - start) * eased);

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    });

    return () => window.cancelAnimationFrame(frameId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const text = useMemo(
    () => `${prefix}${formatValue(displayValue)}${suffix}`,
    [displayValue, prefix, suffix],
  );

  return <span className={className}>{text}</span>;
}
