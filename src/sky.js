import * as THREE from 'three';

// Sky dome with a photographic cloud layer and real compass bearings for the far ridges.
export function createSky(fogColor, sunDirection) {
  const uniforms = {
    fogTint: { value: fogColor }, blue: { value: new THREE.Color('#3f7fc6') }, sunDir: { value: sunDirection },
    cloudPhoto: { value: null }, photoReady: { value: 0 }, turn: { value: 0 }, ridge: { value: .05 },
    ridgeColor: { value: new THREE.Color('#6f8f96') }, volcano: { value: new THREE.Vector4(0, 0, 1, 0) }, eye: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(950, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms,
    vertexShader: `varying vec3 ray;
      void main() { ray = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 ray;
      uniform vec3 fogTint, blue, sunDir, ridgeColor; uniform vec4 volcano;
      uniform sampler2D cloudPhoto; uniform float photoReady, turn, ridge;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
      }
      float range(vec2 around, float scale, float seed) {
        vec2 p = around * scale + seed;
        return .54 * noise(p) + .25 * noise(p * 2.3) + .13 * noise(p * 5.1) + .08 * noise(p * 11.);
      }
      void main() {
        vec3 d = normalize(ray);
        float up = max(d.y, 0.);
        vec3 color = mix(fogTint, blue, pow(up, .50));
        vec2 cloudUV = d.xz * (3.6 / (up + .18)) + vec2(5.4,-2.1);
        float f = .57 * noise(cloudUV) + .25 * noise(cloudUV * 2.05) + .12 * noise(cloudUV*4.29) + .06 * noise(cloudUV*8.2);
        float clouds = smoothstep(.47,.72,f) * smoothstep(.015,.19,up);
        color = mix(color, mix(vec3(.74,.80,.86), vec3(1.,.99,.94), smoothstep(.47,.70,f)), clouds * .92);
        float azimuth = atan(d.x, -d.z);
        if (photoReady > .5) {
          vec3 photo = texture2D(cloudPhoto, vec2(.5 + azimuth * .30, clamp(pow(up,.86) * 1.60, .01, .99))).rgb;
          photo = mix(vec3(dot(photo, vec3(.3,.6,.1))), photo, 1.3) * vec3(1.42,1.46,1.50);
          photo = max(photo, vec3(0.)) / (1. + max(vec3(0.), photo - .55) * .55);
          float weight = smoothstep(.018,.12,up) * (1. - smoothstep(1.23,1.54,abs(azimuth))) * (1. - smoothstep(.49,.72,up));
          color = mix(color, photo, weight);
        }
        float sunCos = max(dot(d,sunDir), 0.);
        color += vec3(.27,.20,.12) * pow(sunCos,16.) + vec3(.95,.80,.52) * smoothstep(.99952,.99976,sunCos);
        float bearing = azimuth + turn;
        vec2 around = vec2(sin(bearing), cos(bearing));
        float slope = d.y / max(.05, length(d.xz));
        float far = ridge * (.42 + 1.15 * range(around, 2.6, 3.7)), close = ridge * (.05 + .90 * range(around, 4.3, 19.2));
        float edge = .0016;
        vec3 farTone = mix(fogTint, ridgeColor * 1.18, .46), closeTone = mix(fogTint, ridgeColor * .86, .66);
        float grain = noise(vec2(bearing * 90., slope * 260.)) * .5 + noise(vec2(bearing * 34., slope * 120.)) * .5;
        color = mix(color, farTone * (.95 + .10 * grain), 1. - smoothstep(far - edge, far + edge, slope));
        if (volcano.y > .001) {
          float away = abs(atan(sin(bearing - volcano.x), cos(bearing - volcano.x))) / volcano.z;
          float cone = pow(max(0., 1. - away), 1.42) * (1. + .07 * (noise(vec2(bearing * 48., 3.)) - .5));
          cone = min(cone, .86 + .10 * noise(vec2(bearing * 60. / volcano.z * .3, 9.)));
          float top = volcano.y * cone;
          float cover = 1. - smoothstep(top - edge, top + edge, slope);
          float gully = noise(vec2((bearing - volcano.x) / volcano.z * 16. / max(.25, slope / volcano.y + .3), 2.));
          vec3 forest = mix(vec3(.17,.28,.20), vec3(.31,.42,.27), gully);
          color = mix(color, mix(forest, fogTint, volcano.w), cover);
          float cap = smoothstep(.62, .92, slope / volcano.y) * smoothstep(1.25, .98, slope / volcano.y) * smoothstep(.55,.2,away) * noise(vec2(bearing * 26., slope * 40.));
          color = mix(color, vec3(.93,.95,.96), cap * .75);
        }
        color = mix(color, closeTone * (.93 + .14 * grain), 1. - smoothstep(close - edge, close + edge, slope));
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 10;
  return {
    mesh: sky, uniforms,
    aim(route, s) {
      uniforms.turn.value = route.turnAt(s);
      const mark = route.landmarkFrom(s);
      if (!mark) { uniforms.volcano.value.y = 0; return; }
      uniforms.volcano.value.set(mark.bearing, mark.rise / mark.distance, Math.min(1.25, Math.atan(5600 / mark.distance)), Math.min(.62, .16 + mark.distance / 26000));
    },
  };
}
