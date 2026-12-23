/// <reference types="astro/client" />
declare namespace App {
  interface Locals {
    ctx: import("./server/context.ts").Ctx;
    viewer: import("./server/context.ts").Viewer | null;
    sessionToken: string | undefined;
    lang: "pt" | "en";
    t: (pt: string, en: string) => string;
    flash: { kind: "ok" | "error"; text: string } | null;
  }
}
