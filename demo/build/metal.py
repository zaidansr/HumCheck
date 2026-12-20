from studio import *

program = ctx.program(
    vertex_shader="""#version 330
in vec3 pos;
in vec3 norm;
uniform vec3 center;
uniform vec3 angles;
uniform float phase;
out vec3 n,p,local;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 spin(vec3 a){
 a.xy=rot(phase)*a.xy;
 a.xz=rot(angles.x)*a.xz;
 a.yz=rot(angles.y)*a.yz;
 a.xy=rot(angles.z)*a.xy;
 return a;
}
void main(){
 p=spin(pos);n=spin(norm);local=pos;
 float w=1.-p.z*.013;
 gl_Position=vec4((center.xy/vec2(960,540)-1.)*w+p.xy*center.z/vec2(960,540),-p.z*.033,w);
}""",
    fragment_shader="""#version 330
in vec3 p,n,local;
out vec4 c;
uniform int id;
uniform float phase;
float gauss(float a,float w){return exp(-a*a/w/w);}
void main(){
 vec3 N=normalize(n);
 vec3 V=normalize(vec3(0,0,76)-p);
 vec3 R=reflect(-V,N);
 float u=R.x*.88+R.y*.43+R.z*.13;
 float theta=atan(local.y,local.x)+phase;
 float ring=length(local.xy);
 float side=.085+.65*gauss(u-.48,.28)+.94*gauss(u+.6,.16)+.25*gauss(u+.16,.06)+.48*gauss(u-.86,.08);
 side+=.22*smoothstep(.28,.65,-R.y)+.15*gauss(R.y+.86,.08);
 float face=.5+.24*cos(2.*theta-1.)+.19*cos(4.*theta+.5)+.18*sin(6.*theta)+.09*cos(9.*theta);
 face+=.085*sin(ring*153.)+.04*sin(ring*57.);
 float a=mix(side,face,smoothstep(.975,1.,abs(normalize(vec3(local.xy,0.)).x)*0.+float(id==1||id==2)*step(3.49,abs(local.z))));
 if(id==0){
    a=.09+.46*smoothstep(-.16,.05,-R.y)+.37*gauss(R.y-.57,.13)+.51*gauss(u+.5,.26);
    a+=.6*gauss(R.x+.6,.3)*gauss(R.y+.3,.16);
    a*=.59+.41*smoothstep(-.45,1.5,local.z);
 }
 if(id==3)a*=.39;
 if(id==4)a*=.62;
 a*=1.-.25*gauss(ring-9.,.46)*gauss(local.z,.95);
 vec3 steel=vec3(.76,.867,.97)*a+vec3(.01,.016,.038)+vec3(.2,.135,.06)*a*a;
 steel+=vec3(.18,.095,.025)*gauss(u-.9,.24);
 c=vec4(steel,1);
}""",
)


def load():
    verts = []
    obj = {}
    for line in Path("cache/bearing.obj").read_text().splitlines():
        t, *v = line.split()
        if t == "o":
            faces = obj.setdefault(v[0], [])
        if t == "v":
            verts.append(list(map(float, v)))
        if t == "f":
            ids = [int(k) - 1 for k in v]
            for j in range(1, len(ids) - 1):
                faces.append([ids[0], ids[j], ids[j + 1]])
    parts = []
    for key in ["balls", "outer", "inner", "cage", "rim"]:
        a = np.array(verts)[obj[key]]
        n = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        b = np.repeat(n[:, None], 3, axis=1)
        if key == "balls":
            angle = np.round(np.arctan2(a[:, :, 1], a[:, :, 0]) * 5 / pi) * pi / 5
            b = a.copy()
            b[:, :, 0] -= 7.51 * np.cos(angle)
            b[:, :, 1] -= 7.51 * np.sin(angle)
        else:
            b[:, :, :2] = (
                a[:, :, :2]
                / np.linalg.norm(a[:, :, :2], axis=2, keepdims=True)
                * np.sum(a[:, 0, :2] * n[:, :2], axis=1)[:, None, None]
                / np.linalg.norm(a[:, 0, :2], axis=1)[:, None, None]
            )
        buf = ctx.buffer(np.concatenate((a, b), axis=2).astype("f").tobytes())
        parts.append(ctx.vertex_array(program, [(buf, "3f 3f", "pos", "norm")]))
    return parts


parts = load()


def bearing(x, y, diam, t, yaw, pitch):
    ctx.enable(gl.DEPTH_TEST)
    program["center"].value = x, y, diam / 22
    program["angles"].value = yaw, pitch, -0.24
    for i, part in enumerate(parts):
        program["phase"].value = t * [0.92, 0, 2.75, 0.92, 0][i]
        program["id"].value = i
        part.render()
    ctx.disable(gl.DEPTH_TEST)


if __name__ == "__main__":
    start()
    studio(4)
    bearing(1300, 516, 740, 1, 0.61, 0.23)
    txt("$14", 125, 475, 248)
    txt("The bearing.", 140, 688, 84, "0284c7")
    Image.frombytes("RGBA", (1920, 1080), finish()).convert("RGB").resize((1200, 675)).save(
        "cache/look.png"
    )
