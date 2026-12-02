// VHS — pygaki 화면 효과 "vhs_crt"에서 가져옴 (MIT). 렌파이와 같은 코드

// @variables
uniform sampler2D tex0;
uniform float u_lod_bias;
uniform float u_time;
attribute vec2 a_tex_coord;
varying vec2 v_tex_coord;

uniform float u_vhs_crt_strength;
uniform float u_vhs_crt_scanlines_opacity;
uniform float u_vhs_crt_scanlines_width;
uniform float u_vhs_crt_grille_opacity;
uniform vec2 u_vhs_crt_resolution;
uniform float u_vhs_crt_pixelate;
uniform float u_vhs_crt_roll;
uniform float u_vhs_crt_roll_speed;
uniform float u_vhs_crt_roll_size;
uniform float u_vhs_crt_roll_variation;
uniform float u_vhs_crt_distort_intensity;
uniform float u_vhs_crt_noise_opacity;
uniform float u_vhs_crt_noise_speed;
uniform float u_vhs_crt_static_noise_intensity;
uniform float u_vhs_crt_aberration;
uniform float u_vhs_crt_brightness;
uniform float u_vhs_crt_discolor;
uniform float u_vhs_crt_saturation;
uniform float u_vhs_crt_contrast;
uniform float u_vhs_crt_warp_amount;
uniform float u_vhs_crt_clip_warp;
uniform float u_vhs_crt_vignette_intensity;
uniform float u_vhs_crt_vignette_opacity;
uniform float u_vhs_crt_head_switch;
uniform float u_vhs_crt_tracking;
uniform float u_vhs_crt_color_bleed;

// @functions
vec2 vhs_crt_random(vec2 uv) {
    uv = vec2(dot(uv, vec2(127.1, 311.7)),
              dot(uv, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(uv) * 43758.5453123);
}

float vhs_crt_noise(vec2 uv) {
    vec2 uv_index = floor(uv);
    vec2 uv_fract = fract(uv);
    vec2 blur = smoothstep(0.0, 1.0, uv_fract);

    return mix(mix(dot(vhs_crt_random(uv_index + vec2(0.0, 0.0)), uv_fract - vec2(0.0, 0.0)),
                   dot(vhs_crt_random(uv_index + vec2(1.0, 0.0)), uv_fract - vec2(1.0, 0.0)), blur.x),
               mix(dot(vhs_crt_random(uv_index + vec2(0.0, 1.0)), uv_fract - vec2(0.0, 1.0)),
                   dot(vhs_crt_random(uv_index + vec2(1.0, 1.0)), uv_fract - vec2(1.0, 1.0)), blur.x),
               blur.y) * 0.5 + 0.5;
}

vec2 vhs_crt_warp(vec2 uv, float amount) {
    vec2 delta = uv - 0.5;
    float delta2 = dot(delta, delta);
    return uv + delta * (delta2 * delta2 * amount);
}

float vhs_crt_border(vec2 uv, float amount) {
    float radius = min(amount, 0.08);
    radius = max(min(abs(radius * 2.0), 1.0), 1e-5);
    vec2 abs_uv = abs(uv * 2.0 - 1.0) - vec2(1.0, 1.0) + radius;
    float dist = length(max(vec2(0.0), abs_uv)) / radius;
    float square = smoothstep(0.96, 1.0, dist);
    return clamp(1.0 - square, 0.0, 1.0);
}

float vhs_crt_vignette(vec2 uv, float intensity, float opacity) {
    uv = clamp(uv, 0.0, 1.0);
    uv *= 1.0 - uv;
    float v = max(uv.x * uv.y * 15.0, 1e-6);
    return pow(v, intensity * opacity);
}

// @fragment 300
vec2 vc_uv0 = v_tex_coord.xy;
vec4 vc_orig = texture2D(tex0, vc_uv0, u_lod_bias);
vec2 vc_res = u_vhs_crt_resolution;

vec2 vc_uv = vhs_crt_warp(vc_uv0, u_vhs_crt_warp_amount);
vec2 vc_tuv = vc_uv;
vec2 vc_roll_uv = vec2(0.0);
float vc_time = (u_vhs_crt_roll > 0.5) ? u_time : 0.0;

if (u_vhs_crt_pixelate > 0.5) {
    vc_tuv = ceil(vc_uv * vc_res) / vc_res;
}

float vc_roll_line = 0.0;
if (u_vhs_crt_roll > 0.5 || u_vhs_crt_noise_opacity > 0.0) {
    vc_roll_line = smoothstep(0.3, 0.9, sin(vc_uv.y * u_vhs_crt_roll_size - (vc_time * u_vhs_crt_roll_speed)));
    vc_roll_line *= vc_roll_line * smoothstep(0.3, 0.9, sin(vc_uv.y * u_vhs_crt_roll_size * u_vhs_crt_roll_variation - (vc_time * u_vhs_crt_roll_speed * u_vhs_crt_roll_variation)));
    vc_roll_uv = vec2(vc_roll_line * u_vhs_crt_distort_intensity * (1.0 - vc_uv0.x), 0.0);
}

vec2 vc_ab = vec2(u_vhs_crt_aberration, 0.0) * 0.1;
float vc_r;
float vc_g;
float vc_b;
float vc_a;

// 텍스처는 투명도가 곱해진 색이라, 투명도로 나눠 원래 색으로 되돌린 뒤 계산합니다.
// (불투명한 화면에서는 그대로, 반투명한 대사창 등에 씌울 때 두 번 어두워지지 않게)
vec2 vc_ruv = (u_vhs_crt_roll > 0.5) ? vc_roll_uv : vec2(0.0);

// ── 5.8 낡은 테이프: 아래쪽 헤드 전환 띠, 트래킹 어긋남 ──
float vc_hs = 0.0;
if (u_vhs_crt_head_switch > 0.0) {
    // 화면 맨 아래 몇 %가 옆으로 크게 밀리고 지글거림
    float vc_hh = 0.025 + 0.035 * u_vhs_crt_head_switch;
    vc_hs = smoothstep(1.0 - vc_hh, 1.0, vc_uv0.y);
    float vc_hj = vhs_crt_random(vec2(floor(vc_uv0.y * vc_res.y), floor(u_time * 30.0))).x;
    vc_ruv.x += vc_hs * (0.03 + 0.02 * vc_hj) * u_vhs_crt_head_switch;
}
float vc_tb = 0.0;
if (u_vhs_crt_tracking > 0.0) {
    // 두꺼운 띠 하나가 천천히 위로 흐르며 그 안이 옆으로 흔들림
    float vc_ty = fract(u_time * 0.07);
    float vc_td = abs(fract(1.0 - vc_uv0.y) - vc_ty);
    vc_td = min(vc_td, 1.0 - vc_td);
    vc_tb = smoothstep(0.06 * u_vhs_crt_tracking + 0.01, 0.0, vc_td);
    float vc_tj = vhs_crt_noise(vec2(vc_uv0.y * 80.0, u_time * 12.0)) - 0.5;
    vc_ruv.x += vc_tb * vc_tj * 0.06 * u_vhs_crt_tracking;
}
vec4 vc_sr = texture2D(tex0, vc_tuv + vc_ruv * 0.8 + vc_ab, u_lod_bias);
vec4 vc_sg = texture2D(tex0, vc_tuv + vc_ruv * 1.2 - vc_ab, u_lod_bias);
vec4 vc_s = texture2D(tex0, vc_tuv + vc_ruv, u_lod_bias);
vc_r = vc_sr.r / max(vc_sr.a, 0.0001);
vc_g = vc_sg.g / max(vc_sg.a, 0.0001);
vc_b = vc_s.b / max(vc_s.a, 0.0001);
vc_a = vc_s.a;

// 5.8 가로 색 번짐: 색(크로마)만 옆으로 퍼짐, 밝기는 그대로
if (u_vhs_crt_color_bleed > 0.0) {
    vec3 vc_acc = vec3(0.0);
    float vc_bw = 0.006 * u_vhs_crt_color_bleed;
    for (int vc_i = 1; vc_i <= 4; vc_i++) {
        vec4 vc_t = texture2D(tex0, vc_tuv + vc_ruv - vec2(vc_bw * float(vc_i), 0.0), u_lod_bias);
        vc_acc += vc_t.rgb / max(vc_t.a, 0.0001);
    }
    vec3 vc_c0 = vec3(vc_r, vc_g, vc_b);
    vec3 vc_cb = (vc_c0 + vc_acc) / 5.0;
    float vc_l0 = dot(vc_c0, vec3(0.299, 0.587, 0.114));
    float vc_lb = dot(vc_cb, vec3(0.299, 0.587, 0.114));
    vec3 vc_mix = vc_cb - vec3(vc_lb) + vec3(vc_l0);
    vc_r = vc_mix.r;
    vc_g = vc_mix.g;
    vc_b = vc_mix.b;
}

if (u_vhs_crt_grille_opacity > 0.0) {
    float vc_gr = smoothstep(0.85, 0.95, abs(sin(vc_uv.x * (vc_res.x * 3.14159265))));
    vc_r = mix(vc_r, vc_r * vc_gr, u_vhs_crt_grille_opacity);
    float vc_gg = smoothstep(0.85, 0.95, abs(sin(1.05 + vc_uv.x * (vc_res.x * 3.14159265))));
    vc_g = mix(vc_g, vc_g * vc_gg, u_vhs_crt_grille_opacity);
    float vc_gb = smoothstep(0.85, 0.95, abs(sin(2.1 + vc_uv.x * (vc_res.x * 3.14159265))));
    vc_b = mix(vc_b, vc_b * vc_gb, u_vhs_crt_grille_opacity);
}

vec3 vc_col = clamp(vec3(vc_r, vc_g, vc_b) * u_vhs_crt_brightness, 0.0, 1.0);

float vc_scan = 0.5;
if (u_vhs_crt_scanlines_opacity > 0.0) {
    vc_scan = smoothstep(u_vhs_crt_scanlines_width, u_vhs_crt_scanlines_width + 0.5, abs(sin(vc_uv.y * (vc_res.y * 3.14159265))));
    vc_col = mix(vc_col, vc_col * vec3(vc_scan), u_vhs_crt_scanlines_opacity);
}

if (u_vhs_crt_noise_opacity > 0.0) {
    float vc_n = smoothstep(0.4, 0.5, vhs_crt_noise(vc_uv * vec2(2.0, 200.0) + vec2(10.0, u_time * u_vhs_crt_noise_speed)));
    vc_roll_line *= vc_n * vc_scan * clamp(vhs_crt_random((ceil(vc_uv * vc_res) / vc_res) + vec2(u_time * 0.8, 0.0)).x + 0.8, 0.0, 1.0);
    vc_col = clamp(mix(vc_col, vc_col + vc_roll_line, u_vhs_crt_noise_opacity), vec3(0.0), vec3(1.0));
}

// 5.8 찢긴 띠·트래킹 띠 안의 하얀 지지직
if (vc_hs + vc_tb > 0.0) {
    float vc_sn = vhs_crt_random(vec2(floor(vc_uv0.x * vc_res.x * 0.5), floor(vc_uv0.y * vc_res.y)) + fract(u_time * 7.0)).x;
    vc_col = mix(vc_col, vec3(0.9), step(0.75, vc_sn) * clamp(vc_hs * u_vhs_crt_head_switch + vc_tb * u_vhs_crt_tracking, 0.0, 1.0) * 0.7);
}

if (u_vhs_crt_static_noise_intensity > 0.0) {
    vc_col += clamp(vhs_crt_random((ceil(vc_uv * vc_res) / vc_res) + fract(u_time)).x, 0.0, 1.0) * u_vhs_crt_static_noise_intensity;
}

float vc_border = vhs_crt_border(vc_uv, u_vhs_crt_warp_amount);
vc_col *= vc_border;
vc_col *= vhs_crt_vignette(vc_uv, u_vhs_crt_vignette_intensity, u_vhs_crt_vignette_opacity);

if (u_vhs_crt_discolor > 0.5) {
    vec3 vc_grey = vec3(vc_col.r + vc_col.g + vc_col.b) / 3.0;
    vc_col = mix(vc_col, vc_grey, u_vhs_crt_saturation);
    float vc_mid = pow(0.5, 2.2);
    vc_col = (vc_col - vec3(vc_mid)) * u_vhs_crt_contrast + vc_mid;
}

// 화면 전체에 쓸 때는 불투명(1.0) 그대로, 투명한 부분이 있는 이미지에 쓸 때는
// 그 투명도를 유지합니다.
float vc_alpha = vc_a * ((u_vhs_crt_clip_warp > 0.5) ? vc_border : 1.0);
vec4 vc_fx = vec4(clamp(vc_col, 0.0, 1.0) * vc_alpha, vc_alpha);

gl_FragColor = mix(vc_orig, vc_fx, clamp(u_vhs_crt_strength, 0.0, 1.0));
