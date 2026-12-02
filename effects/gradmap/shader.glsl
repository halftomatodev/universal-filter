// 그라데이션 맵 — pygaki 화면 효과 "gradmap"에서 가져옴 (MIT). 렌파이와 같은 코드

// @variables
uniform sampler2D tex0;
uniform float u_lod_bias;
uniform float u_time;
uniform vec2 u_model_size;
attribute vec2 a_tex_coord;
varying vec2 v_tex_coord;

uniform float u_gradmap_strength;
uniform vec3 u_gradmap_shadow;
uniform vec3 u_gradmap_mid;
uniform vec3 u_gradmap_light;
uniform float u_gradmap_mid_pos;
uniform float u_gradmap_brightness;
uniform float u_gradmap_contrast;
uniform float u_gradmap_levels;
uniform float u_gradmap_dither;
uniform float u_gradmap_shift;

// @functions
// 4x4 바이어 행렬 값 (0 ~ 1)
float gm_bayer(vec2 p) {
    vec2 q = mod(floor(p), 4.0);
    float a = mod(q.x, 2.0);
    float b = mod(q.y, 2.0);
    float c = mod(floor(q.x / 2.0), 2.0);
    float d = mod(floor(q.y / 2.0), 2.0);
    float v = 8.0 * mod(a + b, 2.0) + 4.0 * b + 2.0 * mod(c + d, 2.0) + d;
    return (v + 0.5) / 16.0;
}

// @fragment 300
vec2 gm_size = max(u_model_size, vec2(1.0));
vec4 gm_orig = texture2D(tex0, v_tex_coord, u_lod_bias);
vec3 gm_rgb = gm_orig.a > 0.001 ? gm_orig.rgb / gm_orig.a : vec3(0.0);

float gm_l = dot(gm_rgb, vec3(0.2126, 0.7152, 0.0722));
gm_l = clamp(((gm_l - 0.5) * u_gradmap_contrast + 0.5) * u_gradmap_brightness, 0.0, 1.0);
if (u_gradmap_shift > 0.0) {
    gm_l = fract(gm_l + u_time * u_gradmap_shift * 0.2);
}

float gm_n = floor(u_gradmap_levels + 0.5);
if (gm_n >= 1.0) {
    float gm_d = (gm_bayer(v_tex_coord * gm_size) - 0.5) * u_gradmap_dither;
    gm_l = clamp(floor(gm_l * gm_n + 0.5 + gm_d) / gm_n, 0.0, 1.0);
}

float gm_m = clamp(u_gradmap_mid_pos, 0.01, 0.99);
vec3 gm_col = gm_l < gm_m
    ? mix(u_gradmap_shadow, u_gradmap_mid, gm_l / gm_m)
    : mix(u_gradmap_mid, u_gradmap_light, (gm_l - gm_m) / (1.0 - gm_m));

vec4 gm_out = vec4(gm_col * gm_orig.a, gm_orig.a);
gl_FragColor = mix(gm_orig, gm_out, clamp(u_gradmap_strength, 0.0, 1.0));
