import next from "eslint-config-next";

const config = [
  ...next,
  { ignores: [".open-next/**", ".wrangler/**", "android/**", "bridge/**", "cloudflare-env.d.ts"] },
];
export default config;
