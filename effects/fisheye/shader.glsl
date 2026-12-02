// 어안렌즈 — pygaki 화면 효과 "fisheye"에서 가져옴 (MIT). 렌파이와 같은 코드

// @variables
uniform sampler2D tex0;
uniform float u_lod_bias;
uniform float u_time;
uniform vec2 u_model_size;
attribute vec2 a_tex_coord;
varying vec2 v_tex_coord;

uniform float u_fisheye_strength;
uniform float u_fisheye_amount;
uniform float u_fisheye_zoom;
uniform float u_fisheye_center_x;
uniform float u_fisheye_center_y;
uniform float u_fisheye_chroma;
uniform float u_fisheye_circle;
uniform float u_fisheye_circle_soft;
uniform float u_fisheye_vignette;
uniform float u_fisheye_breathe;

// @functions
// 가운데에서의 거리 r(0 ~ 1 = 모서리)를 읽을 자리의 거리로 바꿈. 가운데는 크게, 가장자리는 눌리게
float fe_map(float r, float k) {
    float a = 0.05 + k * 1.0;
    return tan(r * a) / tan(a);
}

// @fragment 300
vec2 fe_size = max(u_model_size, vec2(1.0));
vec4 fe_orig = texture2D(tex0, v_tex_coord, u_lod_bias);
vec2 fe_c = vec2(u_fisheye_center_x, u_fisheye_center_y);
float fe_asp = fe_size.x / fe_size.y;

vec2 fe_v = (v_tex_coord - fe_c) * vec2(fe_asp, 1.0);
float fe_rmax = length(vec2(fe_asp, 1.0) * 0.5);
// 둥근 화면일수록 원의 가장자리가 화면 모서리를 보게 (화면 전체가 원 안에 들어옴)
float fe_circ = clamp(u_fisheye_circle, 0.0, 1.0);
float fe_rn = mix(fe_rmax, 0.5, fe_circ);
float fe_r = length(fe_v) / fe_rn;
float fe_rs = mix(fe_rmax, 0.5, fe_circ);
vec2 fe_dir = fe_r > 0.0001 ? fe_v / (fe_r * fe_rn) : vec2(0.0);

float fe_k = clamp(u_fisheye_amount * (1.0 + u_fisheye_breathe * sin(u_time * 1.7)), 0.0, 1.0);
float fe_z = max(u_fisheye_zoom, 0.05);
float fe_ch = u_fisheye_chroma * 0.06 * fe_r * fe_r;

vec2 fe_ug = fe_c + fe_dir * fe_map(fe_r, fe_k) * fe_rs / fe_z / vec2(fe_asp, 1.0);
vec2 fe_ur = fe_c + fe_dir * fe_map(fe_r * (1.0 + fe_ch), fe_k) * fe_rs / fe_z / vec2(fe_asp, 1.0);
vec2 fe_ub = fe_c + fe_dir * fe_map(fe_r * (1.0 - fe_ch), fe_k) * fe_rs / fe_z / vec2(fe_asp, 1.0);

vec4 fe_g = texture2D(tex0, clamp(fe_ug, vec2(0.0), vec2(1.0)), u_lod_bias);
vec4 fe_rr = texture2D(tex0, clamp(fe_ur, vec2(0.0), vec2(1.0)), u_lod_bias);
vec4 fe_bb = texture2D(tex0, clamp(fe_ub, vec2(0.0), vec2(1.0)), u_lod_bias);
vec4 fe_col = vec4(fe_rr.r, fe_g.g, fe_bb.b, fe_g.a);

// 화면 밖을 읽는 곳은 검게
float fe_out = step(0.0, fe_ug.x) * step(fe_ug.x, 1.0) * step(0.0, fe_ug.y) * step(fe_ug.y, 1.0);
fe_col = mix(vec4(0.0, 0.0, 0.0, 1.0), fe_col, fe_out);

// 가장자리 어둡게
fe_col.rgb *= 1.0 - u_fisheye_vignette * smoothstep(0.35, 1.05, min(fe_r, 1.2));

// 둥근 화면: 짧은 쪽에 맞춘 원 밖을 검게
if (u_fisheye_circle > 0.0) {
    float fe_cr = length((v_tex_coord - fe_c) * vec2(fe_asp, 1.0)) / 0.5;
    float fe_lim = mix(fe_rmax / 0.5 + 0.1, 1.0, fe_circ);
    float fe_m = 1.0 - smoothstep(fe_lim - u_fisheye_circle_soft, fe_lim, fe_cr);
    fe_col = mix(vec4(0.0, 0.0, 0.0, 1.0), fe_col, fe_m);
}

gl_FragColor = mix(fe_orig, fe_col, clamp(u_fisheye_strength, 0.0, 1.0));
