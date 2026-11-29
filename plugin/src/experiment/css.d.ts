/** CSS files are bundled as plain text (esbuild "text" loader). */
declare module "*.css" {
  const content: string;
  export default content;
}
