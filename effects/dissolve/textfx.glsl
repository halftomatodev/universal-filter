// pygaki pykaki/src/fx/renpy_textshaders.glsl (렌파이 8.6 00textshader_ren.py를 옮긴 것)에서 가져옴 (MIT). 렌파이와 같은 코드
@effect dissolve 서서히
@cps
@slow u__duration
@set u__duration 10.0
@variables
    uniform float u__duration;
    uniform float u_text_slow_duration;
    uniform float u_text_slow_time;
    attribute float a_text_time;
    varying float v_text_time;
@vertex_200
    v_text_time = a_text_time;
@fragment_350
    float l__duration = u__duration * u_text_slow_duration;
    float l__done;
    if (l__duration > 0.0) {
        l__done = clamp((u_text_slow_time - v_text_time) / l__duration, 0.0, 1.0);
    } else {
        l__done = v_text_time <= u_text_slow_time ? 1.0 : 0.0;
    }
    gl_FragColor = gl_FragColor * l__done;
