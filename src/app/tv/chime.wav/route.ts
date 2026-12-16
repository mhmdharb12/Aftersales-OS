import { chimeWav } from "@/lib/tv/chime";

const wav = chimeWav();
export const GET = () =>
  new Response(wav.slice().buffer as ArrayBuffer, { headers: { "content-type": "audio/wav", "cache-control": "public, max-age=86400" } });
