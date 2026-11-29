"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The customer's lab report, embedded on the kit page. A frame gives the report
 * its own width, so it lays out exactly as the portal would at that size. It
 * grows to the report's height, and links inside it open in this window.
 */
export function CustomerReportFrame({ src, title }: { src: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(900);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let observer: ResizeObserver | null = null;
    const attach = () => {
      const doc = frame.contentDocument;
      if (!doc?.body) return;
      const fit = () => setHeight(doc.documentElement.scrollHeight);
      for (const a of doc.querySelectorAll("a")) if (!a.target) a.target = "_top";
      observer?.disconnect();
      observer = new ResizeObserver(fit);
      observer.observe(doc.body);
      fit();
    };
    frame.addEventListener("load", attach);
    attach();
    return () => {
      frame.removeEventListener("load", attach);
      observer?.disconnect();
    };
  }, [src]);

  return <iframe ref={ref} src={src} title={title} style={{ height }} className="block w-full border-0" />;
}
