# 엔진마다 다른 말투

WebGL, 렌파이, 고도는 모두 GLSL이라는 같은 GPU 언어를 씁니다. 하는 일도 같습니다. 다만 **말투**, 곧 정해진 이름과 적는 자리가 조금씩 다릅니다.

### 같은 효과, 세 가지 말투

흑백으로 만드는 효과를 세 엔진으로 쓰면 이렇습니다.

```
// WebGL (이 사이트)
vec4 c = texture2D(tex0, v_tex_coord);
float g = dot(c.rgb, vec3(0.299, 0.587, 0.114));
gl_FragColor = vec4(vec3(g), c.a);
```

```
# 렌파이 (renpy.register_shader)
fragment_300="""
    vec4 c = texture2D(tex0, v_tex_coord.xy, u_lod_bias);
    float g = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    gl_FragColor = vec4(vec3(g), c.a);
"""
```

```
// 고도 (.gdshader)
shader_type canvas_item;
void fragment() {
    vec4 c = texture(TEXTURE, UV);
    float g = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    COLOR = vec4(vec3(g), c.a);
}
```

### 바뀌는 것만 정리

- 원래 그림: WebGL·렌파이는 `tex0`, 고도는 `TEXTURE`
- 자리(UV): WebGL·렌파이는 `v_tex_coord`, 고도는 `UV`
- 결과 색: WebGL·렌파이는 `gl_FragColor`, 고도는 `COLOR`
- 그림 읽기: `texture2D` 대신 고도는 `texture`
- 시간: 렌파이는 `u_time`, 고도는 `TIME`
- 슬라이더: 렌파이는 `transform`에서 `u_이름` 값을 넣고, 고도는 `uniform float 이름 : hint_range(0, 1)`처럼 적으면 에디터에 슬라이더가 생깁니다

계산하는 가운데 부분(`dot`, `mix`, `floor`, `sin` 같은 것)은 세 엔진이 거의 같습니다. 그래서 효과를 옮길 때는 **앞뒤의 이름만 바꾸면** 되는 경우가 많습니다.

### 이 사이트의 효과는

이 사이트의 셰이더 효과는 렌파이용 코드를 **한 글자도 바꾸지 않고** 브라우저에서 돌립니다. 렌파이가 넣어 주던 값(`u_model_size`, `u_time` 등)을 사이트가 같은 이름으로 넣어 줍니다. 그래서 렌파이에서는 그대로 쓸 수 있고, 고도로 옮길 때만 위 표대로 이름을 바꾸면 됩니다.

렌파이·고도 코드를 바로 받는 내보내기 기능은 다음 단계에서 더합니다.
