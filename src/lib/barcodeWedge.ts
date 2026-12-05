"use client";

import { useEffect, useRef } from "react";

/**
 * USB barcode readers type like a keyboard, very fast, then press Enter.
 * This catches that burst even when the cursor is not in the search box,
 * and it reads the search box itself so the next scan is not glued to the last one.
 */
export function useBarcodeWedge(onCode: (code: string) => void, onKey?: () => void) {
  const onCodeRef = useRef(onCode);
  const onKeyRef = useRef(onKey);
  onCodeRef.current = onCode;
  onKeyRef.current = onKey;

  useEffect(() => {
    let burst = "";
    let last = 0;
    let started = 0;
    let leaked = "";

    function scanField(target: EventTarget | null) {
      return target instanceof HTMLElement && target.dataset.posScan === "1";
    }

    function clearScanFields() {
      document.querySelectorAll<HTMLInputElement>("[data-pos-scan='1']").forEach((el) => {
        if (!el.value) return;
        el.value = "";
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }

    function undoLeak() {
      if (!leaked) return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        if (el.dataset.posScan !== "1" && el.value.endsWith(leaked)) {
          const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
          setter?.call(el, el.value.slice(0, -leaked.length));
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
      leaked = "";
    }

    function finish(code: string) {
      const raw = code.replace(/[\u0000-\u001f]/g, "").trim();
      burst = "";
      last = 0;
      started = 0;
      undoLeak();
      clearScanFields();
      if (raw) onCodeRef.current(raw);
    }

    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const inScan = scanField(event.target);
      const now = performance.now();

      if (event.key === "Enter" || event.key === "NumpadEnter" || event.key === "Tab") {
        const span = burst ? now - started : 0;
        const fast = burst.length >= 4 && span < 1500 && span / burst.length < 80;
        if (fast) {
          event.preventDefault();
          event.stopPropagation();
          finish(burst);
          return;
        }
        if ((event.key === "Enter" || event.key === "NumpadEnter") && inScan && event.target instanceof HTMLInputElement) {
          const typed = event.target.value.trim();
          event.preventDefault();
          event.stopPropagation();
          burst = "";
          leaked = "";
          event.target.value = "";
          event.target.dispatchEvent(new Event("input", { bubbles: true }));
          if (typed) onCodeRef.current(typed);
        } else {
          burst = "";
          leaked = "";
        }
        return;
      }

      if (event.key.length !== 1) return;
      onKeyRef.current?.();

      if (!burst || now - last > 100) {
        burst = event.key;
        started = now;
        leaked = inScan ? "" : event.key;
      } else {
        burst += event.key;
        if (!inScan && now - last < 80) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
      last = now;
    }

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}
