import path from "node:path";
import type { NextConfig } from "next";

const projectRoot = path.resolve(__dirname);

const nextConfig: NextConfig = {
  // This project lives inside a folder that has its own package.json in a
  // parent directory. Without an explicit root, Turbopack treats that parent
  // (and all of its unrelated folders) as the workspace, which makes the dev
  // server extremely slow to compile. Pin it to this project instead.
  turbopack: {
    root: projectRoot,
  },
  outputFileTracingRoot: projectRoot,
};

export default nextConfig;
