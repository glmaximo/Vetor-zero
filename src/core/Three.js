// Carregue todos os módulos da mesma distribuição para não misturar protótipos.
const remote = Promise.all([
  import("three"),
  import("three/addons/utils/BufferGeometryUtils.js"),
  import("three/addons/geometries/RoundedBoxGeometry.js"),
  import("three/addons/shaders/FXAAShader.js"),
]);
const timeout = new Promise((_, reject) =>
  setTimeout(() => reject(new Error("CDN sem resposta")), 2200),
);
const [three, geometry, boxes, shader] = await Promise.race([
  remote,
  timeout,
]).catch(() =>
  Promise.all([
    import("../../vendor/three.module.min.js"),
    import("../../vendor/BufferGeometryUtils.js"),
    import("../../vendor/RoundedBoxGeometry.js"),
    import("../../vendor/FXAAShader.js"),
  ]),
);
export const T = {
  ...three,
  mergeGeometries: geometry.mergeGeometries,
  mergeVertices: geometry.mergeVertices,
  RoundedBoxGeometry: boxes.RoundedBoxGeometry,
  FXAAShader: shader.FXAAShader,
};
