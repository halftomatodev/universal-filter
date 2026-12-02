// ASCII — pygaki 화면 효과 "ascii"에서 가져옴 (MIT). 렌파이와 같은 코드

// @variables
uniform sampler2D tex0;
uniform sampler2D u_ascii_atlas;
uniform float u_lod_bias;
uniform vec2 u_model_size;
attribute vec2 a_tex_coord;
varying vec2 v_tex_coord;

uniform float u_ascii_strength;
uniform float u_ascii_cell;
uniform float u_ascii_aspect;
uniform float u_ascii_crisp;
uniform float u_ascii_color_mode;
uniform vec3 u_ascii_fg;
uniform vec3 u_ascii_bg;
uniform float u_ascii_color_boost;
uniform float u_ascii_bg_tint;
uniform float u_ascii_brightness;
uniform float u_ascii_contrast;
uniform float u_ascii_invert;

uniform vec2 u_ascii_cellsize;
uniform float u_ascii_count;

// @functions
vec3 ascii_palette(vec3 c) {
    vec3 best = vec3(0.0);
    float bd = 1000.0;
    float d;
    d = dot(c - vec3(0.0000, 0.0000, 0.0000), c - vec3(0.0000, 0.0000, 0.0000)); if (d < bd) { bd = d; best = vec3(0.0000, 0.0000, 0.0000); }
    d = dot(c - vec3(0.0000, 0.0000, 0.6667), c - vec3(0.0000, 0.0000, 0.6667)); if (d < bd) { bd = d; best = vec3(0.0000, 0.0000, 0.6667); }
    d = dot(c - vec3(0.0000, 0.6667, 0.0000), c - vec3(0.0000, 0.6667, 0.0000)); if (d < bd) { bd = d; best = vec3(0.0000, 0.6667, 0.0000); }
    d = dot(c - vec3(0.0000, 0.6667, 0.6667), c - vec3(0.0000, 0.6667, 0.6667)); if (d < bd) { bd = d; best = vec3(0.0000, 0.6667, 0.6667); }
    d = dot(c - vec3(0.6667, 0.0000, 0.0000), c - vec3(0.6667, 0.0000, 0.0000)); if (d < bd) { bd = d; best = vec3(0.6667, 0.0000, 0.0000); }
    d = dot(c - vec3(0.6667, 0.0000, 0.6667), c - vec3(0.6667, 0.0000, 0.6667)); if (d < bd) { bd = d; best = vec3(0.6667, 0.0000, 0.6667); }
    d = dot(c - vec3(0.6667, 0.3333, 0.0000), c - vec3(0.6667, 0.3333, 0.0000)); if (d < bd) { bd = d; best = vec3(0.6667, 0.3333, 0.0000); }
    d = dot(c - vec3(0.6667, 0.6667, 0.6667), c - vec3(0.6667, 0.6667, 0.6667)); if (d < bd) { bd = d; best = vec3(0.6667, 0.6667, 0.6667); }
    d = dot(c - vec3(0.3333, 0.3333, 0.3333), c - vec3(0.3333, 0.3333, 0.3333)); if (d < bd) { bd = d; best = vec3(0.3333, 0.3333, 0.3333); }
    d = dot(c - vec3(0.3333, 0.3333, 1.0000), c - vec3(0.3333, 0.3333, 1.0000)); if (d < bd) { bd = d; best = vec3(0.3333, 0.3333, 1.0000); }
    d = dot(c - vec3(0.3333, 1.0000, 0.3333), c - vec3(0.3333, 1.0000, 0.3333)); if (d < bd) { bd = d; best = vec3(0.3333, 1.0000, 0.3333); }
    d = dot(c - vec3(0.3333, 1.0000, 1.0000), c - vec3(0.3333, 1.0000, 1.0000)); if (d < bd) { bd = d; best = vec3(0.3333, 1.0000, 1.0000); }
    d = dot(c - vec3(1.0000, 0.3333, 0.3333), c - vec3(1.0000, 0.3333, 0.3333)); if (d < bd) { bd = d; best = vec3(1.0000, 0.3333, 0.3333); }
    d = dot(c - vec3(1.0000, 0.3333, 1.0000), c - vec3(1.0000, 0.3333, 1.0000)); if (d < bd) { bd = d; best = vec3(1.0000, 0.3333, 1.0000); }
    d = dot(c - vec3(1.0000, 1.0000, 0.3333), c - vec3(1.0000, 1.0000, 0.3333)); if (d < bd) { bd = d; best = vec3(1.0000, 1.0000, 0.3333); }
    d = dot(c - vec3(1.0000, 1.0000, 1.0000), c - vec3(1.0000, 1.0000, 1.0000)); if (d < bd) { bd = d; best = vec3(1.0000, 1.0000, 1.0000); }
    return best;
}

// @fragment 300
vec4 a_orig = texture2D(tex0, v_tex_coord, u_lod_bias);

// 글자 칸 나누기 (칸 크기는 게임 화면 픽셀 기준)
vec2 a_px = v_tex_coord * u_model_size;
vec2 a_cs = max(u_ascii_cellsize, vec2(1.0));
vec2 a_idx = floor(a_px / a_cs);
vec2 a_local = (a_px - a_idx * a_cs) / a_cs;

// 칸의 대표 색: 칸 안 네 곳의 평균
vec2 a_c = (a_idx + 0.5) * a_cs / u_model_size;
vec2 a_q = a_cs * 0.25 / u_model_size;
vec4 a_s = (texture2D(tex0, a_c + vec2(-a_q.x, -a_q.y), u_lod_bias)
          + texture2D(tex0, a_c + vec2( a_q.x, -a_q.y), u_lod_bias)
          + texture2D(tex0, a_c + vec2(-a_q.x,  a_q.y), u_lod_bias)
          + texture2D(tex0, a_c + vec2( a_q.x,  a_q.y), u_lod_bias)) * 0.25;
float a_a = a_s.a;
vec3 a_rgb = (a_a > 0.001) ? a_s.rgb / a_a : vec3(0.0);

// 밝기 → 글자 번호
float a_l = dot(a_rgb, vec3(0.2126, 0.7152, 0.0722));
a_l = clamp(((a_l - 0.5) * u_ascii_contrast + 0.5) * u_ascii_brightness, 0.0, 1.0);
if (u_ascii_invert > 0.5) {
    a_l = 1.0 - a_l;
}
float a_n = max(u_ascii_count, 1.0);
float a_ci = clamp(floor(a_l * a_n), 0.0, a_n - 1.0);

// 글자 그림에서 그 글자의 이 자리
vec2 a_auv = vec2((a_ci + a_local.x) / a_n, a_local.y);
float a_g = texture2D(u_ascii_atlas, a_auv).a;

// 글자 색
vec3 a_fg;
if (u_ascii_color_mode < 0.5) {
    a_fg = u_ascii_fg;
} else {
    a_fg = clamp(a_rgb * u_ascii_color_boost, 0.0, 1.0);
    if (u_ascii_color_mode > 1.5) {
        a_fg = ascii_palette(a_fg);
    }
}

// 바탕: 바탕색에 칸의 원래 색을 조금 비침 (글자 사이가 너무 어두워지지 않게)
vec3 a_bg = mix(u_ascii_bg, a_rgb, clamp(u_ascii_bg_tint, 0.0, 1.0));
vec3 a_out = mix(a_bg, a_fg, a_g);
vec4 a_fx = vec4(a_out * a_a, a_a);

gl_FragColor = mix(a_orig, a_fx, clamp(u_ascii_strength, 0.0, 1.0));
