"use client";
import { useEffect, useState } from "react";

/** 값이 잠시 멈춘 뒤에만 따라 바뀐다. 지도를 끄는 동안 범위마다 요청하지 않게 한다. */
export function useSettledValue<T>(value: T, delayMs = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
