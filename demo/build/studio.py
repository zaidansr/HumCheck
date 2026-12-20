"""Supersampled OpenGL compositing, type, studio lighting and Sculta mesh shading."""

import moderngl as gl, numpy as np, math, sys, time
from PIL import Image, ImageDraw, ImageFont
from functools import lru_cache
from plates import *
from math import sin, cos, pi

ctx = gl.create_standalone_context()
print(ctx.info["GL_RENDERER"], flush=True)
target = ctx.texture((3840, 2160), 4)
fbo = ctx.framebuffer([target], ctx.depth_renderbuffer(target.size))
out = ctx.simple_framebuffer((1920, 1080), components=4)
ctx.enable(gl.BLEND)
ctx.blend_func = gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA
vtx = """#version 330
uniform vec4 box;
uniform vec3 pose;
out vec2 uv;
out vec2 pt;
void main(){
 uv=vec2(gl_VertexID%2,gl_VertexID/2);
 pt=(uv-.5)*box.zw;
 float a=pose.x;
 vec2 d=mat2(cos(a),sin(a),-sin(a),cos(a))*pt;
 float w=1.+(pt.x*pose.y+pt.y*pose.z)/1800.;
 gl_Position=vec4((box.xy/vec2(960,540)-1.)*w+d/vec2(960,540),0,w);
}
"""
frag = """#version 330
in vec2 uv;
in vec2 pt;
uniform vec4 box,color,extra;
uniform sampler2D tex;
uniform int mode;
out vec4 c;
float sat(float a){return clamp(a,0.,1.);}
float sd(vec2 p,vec2 size,float r){
 vec2 q=abs(p)-size+r;
 return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
}
void main(){
 c=color;
 float d=sd(pt,box.zw*.5,extra.x);
 if(mode==1)c*=texture(tex,uv);
 if(mode==2){
   float a=sd(pt-vec2(0,35),extra.yz,extra.x);
   float b=sd(pt-vec2(0,9),extra.yz,extra.x);
   c.a*=.24*exp(-pow(max(0.,a)/64.,2.))+.15*exp(-pow(max(0.,b)/18.,2.));
   return;
 }
 if(mode==3){
   vec2 p=uv-vec2(.78+.075*sin(extra.y*.35),.53);
   float h=length(p*vec2(1.55,1.));
   float m=exp(-h*h*2.8);
   c.rgb=mix(vec3(.996,.998,1.),vec3(.802,.897,.982),m);
   c.rgb+=vec3(.048,.035,.022)*cos(uv.x*3.-uv.y*3.+extra.y*.28)*m;
   c.rgb-=vec3(.048,.025,.012)*smoothstep(.5,1.,uv.y);
   c.rgb+=.003*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5);
   return;
 }
 if(mode==4){
    vec3 p=texture(tex,uv).rgb;
    p=mix(vec3(dot(p,vec3(.21,.72,.07))),p,.91);
    p=(p-.44)*1.106+.437+vec3(-.016,.004,.028)*(1.-p);
    p*=1.-.72*dot(uv-.5,uv-.5);
    // Anchor the scrim to the composition, independent of the plate's push-in.
    float x=gl_FragCoord.x/3840.;
    float mask=smoothstep(.12,.66,extra.y<0.?x:1.-x);
    mask=.12+.88*mask;
    c.rgb=mix(p,vec3(.012,.037,.071),sat(min(.92,abs(extra.y)*1.21)*mask+extra.z+smoothstep(.71,1.,uv.y)*.19));
    return;
 }
 if(mode==5){
    c.a*=sat(.5-abs(length(pt)-extra.y)+extra.z);
    return;
 }
 if(mode==6){
    vec2 p=(uv-.5)*10.;
    vec2 cell=floor(p)+.5; float j=cell.y*10.+cell.x+49.5;
    float r=length(p-cell);
    float lit=j<15.?1.:smoothstep(0.,.48,extra.y-length(cell-vec2(-2.,-2.))*.127);
    float pulse=4.*lit*(1.-lit);
    vec3 a=mix(vec3(.205,.287,.352),vec3(.14,.78,1.),lit);
    c.rgb=mix(a,vec3(.94,1,1),pulse);
    c.a*=sat((.226+.073*lit+.09*pulse-r)*75.)+.37*lit*exp(-12.*r*r);
    return;
 }
 if(mode==7){
    c.a*=exp(-dot((uv-.5)*4.,(uv-.5)*4.));
    return;
 }
 if(mode==8){
    vec2 p=(uv-.5)*box.zw;
    float n=extra.y;float ix=floor(uv.x*n);
    float amp=texture(tex,vec2((ix+.5)/n,.5)).r;
    float v=extra.z;
    float h=amp*box.w*.47*(.94+.06*sin(ix*.67+extra.w*6.));
    c.a*=sat(.5-sd(vec2((fract(uv.x*n)-.5)*box.z/n,p.y),vec2(.32*box.z/n,h+2.),2.));
    if(uv.x>v)c.a*=.24;else c.rgb+=.3*exp(-100.*abs(uv.x-v));
    return;
 }
 if(mode==9){c.a*=sat(.5-(length(pt)-extra.y));return;}
 if(mode==11){c.a*=sat(length(pt-extra.yz)-extra.w);return;}
 if(mode==10){
    c.a*=smoothstep(extra.y-.06,extra.y,1.-uv.y);
 }
 if(extra.x>0.)c.a*=sat(.5-d);
}
"""
prog = ctx.program(vertex_shader=vtx, fragment_shader=frag)
quad = ctx.vertex_array(prog, [])


def rgb(col):
    return tuple(x / 255 for x in bytes.fromhex(col))


def draw(x, y, w, h, col="ffffff", a=1, r=0, mode=0, tex=None, tilt=(0, 0, 0), ex=(0, 0, 0)):
    if a <= 0 or w <= 0 or h <= 0:
        return
    if tex:
        tex.use()
    prog["box"].value = x, y, w, h
    prog["pose"].value = tilt
    prog["color"].value = (*rgb(col), min(1, a))
    prog["extra"].value = (r, *ex)
    prog["mode"].value = mode
    quad.render(gl.TRIANGLE_STRIP, vertices=4)


def start():
    fbo.use()
    ctx.clear(0.99, 0.995, 1.0, 1.0)


def finish():
    ctx.disable(gl.BLEND)
    out.use()
    draw(960, 540, 1920, 1080, mode=1, tex=target)
    ctx.enable(gl.BLEND)
    return out.read(components=4)


def texture(im):
    t = ctx.texture(im.size, 4, im.convert("RGBA").tobytes())
    t.repeat_x = t.repeat_y = False
    t.build_mipmaps()
    return t


@lru_cache(140)
def font(size, wt):
    f = ImageFont.truetype("cache/Inter.ttf", size * 2)
    f.set_variation_by_axes([wt])
    return f


@lru_cache(124)
def glyph(s, size, wt, track):
    f = font(size, wt)
    track *= 2
    steps = [
        (font(int(size * 0.64), wt).getlength("2") if ord(l) == 8322 else f.getlength(l)) + track
        for l in s
    ]
    w = math.ceil(sum(steps) - track)
    pad = 24
    im = Image.new("RGBA", (w + pad * 2, size * 3 + pad * 2), (255, 255, 255, 0))
    d = ImageDraw.Draw(im)
    x = pad
    for l, step in zip(s, steps):
        d.text(
            (round(x), round(pad + size * (2.45 if ord(l) == 8322 else 2.2))),
            "2" if ord(l) == 8322 else l,
            font=font(int(size * 0.64), wt) if ord(l) == 8322 else f,
            fill="white",
            anchor="ls",
        )
        x += step
    return texture(im), w / 2


def txt(s, x, y, size, col="0b192d", wt=630, track=None, align="l", a=1, scale=1):
    if a <= 0:
        return
    assert "/" not in s, s
    if size >= 70:
        wt = max(690, wt)
    if track is None:
        track = -size * 0.03 if size > 50 else -size * 0.018
    tex, w = glyph(s, size, wt, track)
    x += dict(l=1, c=0, r=-1)[align] * w * scale / 2
    assert 55 < x - w * scale / 2 and x + w * scale / 2 < 1865, (s, x, w)
    assert size / 2 < y < 1080 - size / 2, (s, y)
    draw(x, y, tex.width * 0.5 * scale, tex.height * 0.5 * scale, col, a, mode=1, tex=tex)


def shade(x, y, w, h, r, a=1, tilt=(0, 0, 0)):
    draw(x, y, w + 368, h + 368, "102c48", a, r, 2, tilt=tilt, ex=(w * 0.5, h * 0.5, 0))


@lru_cache(36)
def asset(n, crop):
    im = Image.open("cache/" + n + ".png")
    if crop:
        im = im.crop(tuple(round(v * 3) for v in crop))
    return texture(im)


def pic(n, x, y, w, crop=None, r=0, a=1, tilt=(0, 0, 0), shadow=True):
    tex = asset(n, crop)
    h = w * tex.height / tex.width
    if shadow:
        shade(x, y, w, h, r, a, tilt)
    draw(x, y, w, h, a=a, r=r, mode=1, tex=tex, tilt=tilt)


def ring(x, y, r, c, a, stroke=2):
    draw(x, y, r * 2 + stroke + 4, r * 2 + stroke + 4, c, a, mode=5, ex=(r, stroke * 0.5, 0))


def disc(x, y, r, c, a=1):
    draw(x, y, 2 * r + 2, 2 * r + 2, c, a, mode=9, ex=(r, 0, 0))


def studio(t):
    draw(960, 540, 1920, 1080, mode=3, ex=(t, 0, 0))


class Movie:
    def __init__(self):
        self.i = None
        self.tex = ctx.texture((1920, 1080), 3)

    def show(self, i, t, side=0, black=0, zoom=1):
        frame = round((t - plates[i][0]) * 30)
        if self.i != i or frame != self.frame + 1:
            if self.i != None:
                self.proc.stdout.close()
                self.proc.wait()
            self.i = i
            self.proc = sp.Popen(
                [
                    ff,
                    "-nostdin",
                    "-loglevel",
                    "quiet",
                    "-ss",
                    str(max(0, frame) / 30),
                    "-i",
                    f"cache/p{i}.mp4",
                    "-vf",
                    "format=rgb24",
                    "-f",
                    "rawvideo",
                    "-",
                ],
                stdout=sp.PIPE,
            )
        buf = self.proc.stdout.read(1920 * 1080 * 3)
        if len(buf) != 1920 * 1080 * 3:
            raise RuntimeError((i, t, frame))
        self.tex.write(buf)
        self.frame = frame
        draw(960, 540, 1920 * zoom, 1080 * zoom, mode=4, tex=self.tex, ex=(side, black, 0))


movie = Movie()


@lru_cache(4)
def wave_source(k):
    a = np.load(f"cache/fan{k}.npy")
    n = 1024
    x = np.abs(a[: len(a) // n * n].reshape(n, -1))
    v = x.max(axis=1)
    v = (v / np.max(v)) ** 0.74
    return ctx.texture((n, 1), 1, v.astype("f").tobytes(), dtype="f4")


def wave(k, x, y, w, h, progress, t, c="009de8", a=1):
    draw(x, y, w, h, c, a, mode=8, tex=wave_source(k), ex=(round(w / 9), progress, t))
