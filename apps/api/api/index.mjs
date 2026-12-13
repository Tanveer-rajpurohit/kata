// Vercel compiles only this project's files, not workspace packages such as
// @repo/db (shipped as .ts), so the function runs the esbuild bundle instead.
export { default } from "../dist/vercel.mjs";
