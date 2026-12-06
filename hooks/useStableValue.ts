import { useRef } from "react";

export function useStableValue<T>(value: T): T {
  const ref = useRef(value);

  if (JSON.stringify(ref.current) !== JSON.stringify(value)) {

    ref.current = value;
  }

  return ref.current;
}
