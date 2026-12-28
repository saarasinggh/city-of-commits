import * as THREE from 'three';

// Textbook Real-Time Planar Mirror Reflection + Scrolling fBM Normal Ripple Rhine Water
// Projects every water fragment through the mirrored camera's view-projection matrix
// (uTextureMatrix) so Kölner Dom, Hohenzollern Bridge, river cruisers, moon & Alps reflect
// pixel-perfect upside-down across the rippling sapphire Rhine!
export function createRhineWater(waterNormalTex) {
  const isMobile = typeof window !== 'undefined' && (window.innerWidth <= 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  const rtSize = isMobile ? 256 : 512;
  const renderTarget = new THREE.WebGLRenderTarget(rtSize, rtSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });

  const mirrorCamera = new THREE.PerspectiveCamera();
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.05);
  const textureMatrix = new THREE.Matrix4();
  const biasMatrix = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0
  );

  const uniforms = {
    tReflection: { value: renderTarget.texture },
    tNormal: { value: waterNormalTex },
    uTextureMatrix: { value: textureMatrix },
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(0x0b1a33) },
    uShallowColor: { value: new THREE.Color(0x1a3154) },
    uSkyTint: { value: new THREE.Color(0x9ab8e8) },
    uReflStrength: { value: 0.72 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform mat4 uTextureMatrix;
      varying vec4 vMirrorCoord;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vMirrorCoord = uTextureMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D tReflection;
      uniform sampler2D tNormal;
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyTint;
      uniform float uReflStrength;
      varying vec4 vMirrorCoord;
      varying vec3 vWorldPos;

      void main() {
        // Two crossing scrolling seamless fBM normal layers for liquid river ripples
        vec2 uv1 = vWorldPos.xz * 0.032 + vec2(uTime * 0.016, uTime * 0.01);
        vec2 uv2 = vWorldPos.xz * 0.052 - vec2(uTime * 0.012, -uTime * 0.015);
        vec3 n1 = texture2D(tNormal, uv1).rgb * 2.0 - 1.0;
        vec3 n2 = texture2D(tNormal, uv2).rgb * 2.0 - 1.0;
        vec3 normal = normalize(vec3((n1.x + n2.x) * 0.34, 1.0, (n1.y + n2.y) * 0.34));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = max(dot(viewDir, normal), 0.0);
        float fresnel = pow(1.0 - ndotv, 2.4) * 0.76 + 0.16;

        // True projective planar reflection lookup perturbed by wave normal
        vec4 coord = vMirrorCoord;
        coord.xy += normal.xz * (0.045 * coord.w);
        vec2 reflUV = clamp(coord.xy / max(coord.w, 0.0001), vec2(0.002), vec2(0.998));
        vec3 reflCol = texture2D(tReflection, reflUV).rgb;

        float dist = length(vWorldPos.xz);
        vec3 waterBase = mix(uDeepColor, uShallowColor, smoothstep(26.0, 145.0, dist) * 0.55);

        // Broken silver moonlight specular sparkle
        vec3 moonDir = normalize(vec3(-0.4, 0.32, -0.86));
        vec3 halfVec = normalize(moonDir + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 82.0) * 0.42;

        vec3 finalCol = mix(waterBase, reflCol * 0.88, clamp(fresnel * uReflStrength, 0.0, 0.78)) + uSkyTint * spec;
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(460, 460);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0;

  const camDir = new THREE.Vector3();
  const target = new THREE.Vector3();

  function renderReflection(renderer, scene, camera, time) {
    uniforms.uTime.value = time;
    mesh.visible = false;

    mirrorCamera.fov = camera.fov;
    mirrorCamera.aspect = camera.aspect;
    mirrorCamera.near = camera.near;
    mirrorCamera.far = camera.far;
    mirrorCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);

    camera.getWorldDirection(camDir);
    target.copy(camera.position).add(camDir.multiplyScalar(20));
    target.y = -target.y;
    mirrorCamera.up.set(0, 1, 0);
    mirrorCamera.lookAt(target);
    mirrorCamera.updateMatrixWorld();
    mirrorCamera.updateProjectionMatrix();

    // Build projective lookup matrix mapping world water point -> reflection RT UV
    textureMatrix.copy(biasMatrix);
    textureMatrix.multiply(mirrorCamera.projectionMatrix);
    textureMatrix.multiply(mirrorCamera.matrixWorldInverse);

    const prevTarget = renderer.getRenderTarget();
    const prevClip = renderer.clippingPlanes;
    renderer.clippingPlanes = [clipPlane];
    renderer.setRenderTarget(renderTarget);
    renderer.clear();
    renderer.render(scene, mirrorCamera);
    renderer.clippingPlanes = prevClip;
    renderer.setRenderTarget(prevTarget);
    mesh.visible = true;
  }

  function setMood(mode) {
    if (mode === 'day') {
      uniforms.uDeepColor.value.set(0x234c75);
      uniforms.uShallowColor.value.set(0x4c7aa3);
      uniforms.uSkyTint.value.set(0xdde8f5);
      uniforms.uReflStrength.value = 0.65;
    } else if (mode === 'golden') {
      uniforms.uDeepColor.value.set(0x1e182e);
      uniforms.uShallowColor.value.set(0x473046);
      uniforms.uSkyTint.value.set(0xf0b284);
      uniforms.uReflStrength.value = 0.72;
    } else {
      uniforms.uDeepColor.value.set(0x09162e);
      uniforms.uShallowColor.value.set(0x193154);
      uniforms.uSkyTint.value.set(0xa4c0eb);
      uniforms.uReflStrength.value = 0.72;
    }
  }

  function dispose() {
    renderTarget.dispose();
    geo.dispose();
    mat.dispose();
  }

  function updateTime(time) { uniforms.uTime.value = time; }

  return { mesh, renderReflection, updateTime, setMood, isMobile, dispose };
}
