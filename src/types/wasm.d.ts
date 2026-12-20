/** A .wasm file imported as a Metro asset (see metro.config.js). */
declare module '*.wasm' {
  const asset: number;
  export default asset;
}
