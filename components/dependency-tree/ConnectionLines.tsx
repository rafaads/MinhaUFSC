"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Connection } from "@/hooks/useDependencyGraph";

export const DEPTH_COLORS = [
  "#4287f5",
  "#9d6ffd",
  "#ff59a8",
  "#ff8534",
];

export const DEPENDENT_DEPTH_COLORS = [
  "#22c55e",
  "#14b8a6",
  "#06b6d4",
  "#84cc16",
];

interface ConnectionLinesProps {
  connections: Connection[];
  courseElements: Map<string, Element[]>;
}

export default function ConnectionLines({
  connections,
  courseElements,
}: ConnectionLinesProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  const [, setTick] = useState(0);

  const [hasAnimated, setHasAnimated] = useState(false);

  useEffect(() => {
    let raf = 0;
    const reposition = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setTick((t) => t + 1));
    };
    window.addEventListener("resize", reposition);

    const doneId = setTimeout(() => setHasAnimated(true), 1000);
    return () => {
      window.removeEventListener("resize", reposition);
      cancelAnimationFrame(raf);
      clearTimeout(doneId);
    };
  }, []);

  const firstEl = courseElements.values().next().value?.[0] as
    | Element
    | undefined;
  const container =
    (firstEl?.closest(".dashboard-content") as HTMLElement | null) ?? null;

  const calculateConnectionLines = () => {
    if (!container || courseElements.size === 0) return null;
    const containerRect = container.getBoundingClientRect();

    const lines = connections
      .map((connection, index) => {
        const sourceElements = courseElements.get(connection.from) || [];
        const targetElements = courseElements.get(connection.to) || [];

        if (sourceElements.length === 0 || targetElements.length === 0)
          return null;

        const sourceElement = sourceElements[0];
        const targetElement = targetElements[0];

        const sourceRect = sourceElement.getBoundingClientRect();
        const targetRect = targetElement.getBoundingClientRect();

        const palette =
          connection.direction === "dependent" ? DEPENDENT_DEPTH_COLORS : DEPTH_COLORS;
        const colorIndex = Math.min(connection.depth, palette.length - 1);
        const strokeColor = palette[colorIndex];

        const sourceCenterX =
          sourceRect.left - containerRect.left + sourceRect.width / 2;
        const sourceCenterY =
          sourceRect.top - containerRect.top + sourceRect.height / 2;
        const targetCenterX =
          targetRect.left - containerRect.left + targetRect.width / 2;
        const targetCenterY =
          targetRect.top - containerRect.top + targetRect.height / 2;

        const dx = targetCenterX - sourceCenterX;
        const dy = targetCenterY - sourceCenterY;

        const edgeGap = 4;

        const distance = Math.sqrt(dx * dx + dy * dy);
        const dirX = dx / distance;
        const dirY = dy / distance;

        const sourceHalfWidth = sourceRect.width / 2;
        const sourceHalfHeight = sourceRect.height / 2;

        const txVert = dirX === 0 ? Infinity : sourceHalfWidth / Math.abs(dirX);
        const tyHor = dirY === 0 ? Infinity : sourceHalfHeight / Math.abs(dirY);

        let x1, y1;

        if (txVert < tyHor) {
          x1 = sourceCenterX + (sourceHalfWidth + edgeGap) * Math.sign(dirX);
          y1 = sourceCenterY + dirY * (txVert + edgeGap);
        } else {
          x1 = sourceCenterX + dirX * (tyHor + edgeGap);
          y1 = sourceCenterY + (sourceHalfHeight + edgeGap) * Math.sign(dirY);
        }

        const targetHalfWidth = targetRect.width / 2;
        const targetHalfHeight = targetRect.height / 2;

        const txVertTarget =
          dirX === 0 ? Infinity : targetHalfWidth / Math.abs(dirX);
        const tyHorTarget =
          dirY === 0 ? Infinity : targetHalfHeight / Math.abs(dirY);

        let x2, y2;

        if (txVertTarget < tyHorTarget) {
          x2 = targetCenterX - (targetHalfWidth + edgeGap) * Math.sign(dirX);
          y2 = targetCenterY - dirY * (txVertTarget + edgeGap);
        } else {
          x2 = targetCenterX - dirX * (tyHorTarget + edgeGap);
          y2 = targetCenterY - (targetHalfHeight + edgeGap) * Math.sign(dirY);
        }

        const lineWidth = 5 - Math.min(connection.depth, 2);
        const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);

        return (
          <line

            key={`${connection.direction}:${connection.from}->${connection.to}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={strokeColor}
            strokeWidth={lineWidth}
            strokeDasharray={hasAnimated ? undefined : length}
            strokeDashoffset={hasAnimated ? 0 : length}
            style={{
              opacity: 0.4,
              animation: hasAnimated
                ? undefined
                : `drawLine 0.2s ease-out ${connection.depth * 0.2}s forwards`,
            }}
          />
        );
      })
      .filter(Boolean);

    return lines;
  };

  if (!container) return null;

  return createPortal(
    <svg
      ref={svgRef}
      className="absolute top-0 left-0 pointer-events-none z-[15]"
      style={{ width: "100%", height: "100%", overflow: "visible" }}
    >
      <defs>
        <style>{`@keyframes drawLine { to { stroke-dashoffset: 0; } }`}</style>
      </defs>
      {calculateConnectionLines()}
    </svg>,
    container,
  );
}
