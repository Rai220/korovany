// Authoring-only 3D plume for lights in the valley. No solver runs in the browser.
// clang++ -std=c++17 -O3 -ffast-math pyro.cpp -o bake-plume
// ./bake-plume > plume.r8
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
#include <random>
#ifdef __APPLE__
#include <dispatch/dispatch.h>
#endif
using std::min;
using std::max;
constexpr int X=56, Y=92, Z=56, row=X, slab=X*Y, N=X*Y*Z;
constexpr int cells[3]={1,row,slab};
struct V {
    float x=0,y=0,z=0,h=0;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z,h+b.h};}
    V operator-(V b)const{return {x-b.x,y-b.y,z-b.z,h-b.h};}
    V operator*(float f)const{return {x*f,y*f,z*f,h*f};}
    float mag()const{return sqrtf(x*x+y*y+z*z);}
    V dir()const{return (*this)*(1.f/(.0001f+mag()));}
    V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
};
using Grid=std::vector<V>;
using R=std::vector<float>;
static int cell(int i,int j,int k){return i+j*row+k*slab;}
template<class Fn> inline void planes(Fn f){
#ifdef __APPLE__
    dispatch_apply(Z-2,dispatch_get_global_queue(QOS_CLASS_UTILITY,0),^(size_t i){f((int)i+1);});
#else
    for(int k=1;k<Z-1;++k)f(k);
#endif
}
template<class Fn> inline void each(Fn f){planes([&](int k){
    for(int j=1;j<Y-1;j++)for(int i=1;i<X-1;i++)f(cell(i,j,k),i,j,k);
});}
static inline V lerp(const V&a,const V&b,float x){return a+(b-a)*x;}
static inline V sample(const Grid&g,float x,float y,float z){
    x=std::clamp(x,.25f,X-1.25f);y=std::clamp(y,.25f,Y-1.25f);z=std::clamp(z,.25f,Z-1.25f);
    const int i=cell(int(x),int(y),int(z));
    x-=int(x);y-=int(y);z-=int(z);
    auto bilerp=[&](int n){return lerp(lerp(g[n],g[n+1],x),lerp(g[n+row],g[n+row+1],x),y);};
    return lerp(bilerp(i),bilerp(i+slab),z);
}
static inline float limit(float a,float b){return std::clamp(a,-b,b);}
Grid field(N),tmp(N),curl(N);
R pressure(N),relax(N),divergence(N);
struct Vent{float x,z,r,amp,start;};
std::mt19937 gen(482138);
static float unit(){return gen()/4294967296.f;}
static std::vector<Vent> vents;
void inject(int t){
    if(t%2==0) {
        float az=unit()*6.283f,rad=2.f+12.f*sqrtf(unit());
        vents.push_back({X*.5f+rad*cosf(az),Z*.5f+rad*sinf(az),2.64f+unit()*2.41f,.6f+unit()*.4f,(float)t});
    }
    if(vents.size()>19)vents.erase(vents.begin());
    each([&](int i,int x,int y,int z){
        V a=field[i];float dx=x-X*.5f,dz=z-Z*.5f;
        if(y<9){
            float bed=expf(-.00574f*(dx*dx+dz*dz)-.139f*(y-4.f)*(y-4.f));
            float jet=0.f,flow=0.f;
            for(const Vent &v:vents){
                float d=(x-v.x)*(x-v.x)+(z-v.z)*(z-v.z);
                if(d>v.r*v.r*4)continue;
                float age=(t-v.start)*.036f;
                float m=v.amp*expf(-d/(v.r*v.r)-.141f*(y-5.f)*(y-5.f)-14.f*(age-.307f)*(age-.307f));
                jet+=m;
                flow+=m*sinf(4.7f*(v.start+age));
            }
            float glow=min(1.f,.96f*bed+1.14f*jet);
            a.h=max(a.h,glow);
            a.y+=.39f*glow+.322f*jet;
            a.x+=.26f*flow;a.z-=.213f*flow;
        }
        a.y+=.248f*a.h;
        float hot=min(a.h*2.2f,1.f);
        a.x+=hot*(.038f*sinf(t*.181f+z*.55f)+.039f*cosf(t*.117f)-dx*.0081f);
        a.z+=hot*(.041f*cosf(t*.141f+x*.39f)-dz*.00745f);
        field[i]=a;
    });
}
void evolve(int t){
    inject(t);
    each([&](int i,int,int,int){
        V dx=field[i+1]-field[i-1],dy=field[i+row]-field[i-row],dz=field[i+slab]-field[i-slab];
        V a=V{dy.z-dz.y,dz.x-dx.z,dx.y-dy.x}*.5f;
        a.h=a.mag();curl[i]=a;
    });
    each([&](int i,int,int,int){
        V norm{curl[i+1].h-curl[i-1].h,curl[i+row].h-curl[i-row].h,curl[i+slab].h-curl[i-slab].h};
        V q=field[i]+norm.dir().cross(curl[i])*.317f;
        field[i]={limit(q.x,2.49f),limit(q.y,4.26f),limit(q.z,2.49f),q.h};
    });
    each([&](int i,int,int,int){
        divergence[i]=.5f*(field[i+1].x-field[i-1].x+field[i+row].y-field[i-row].y+field[i+slab].z-field[i-slab].z);
        pressure[i]*=.769f;
    });
    for(int it=0;it<16;it++){
        each([&](int i,int,int,int){
            float sum=0;
            for(int d:cells)sum+=pressure[i+d]+pressure[i-d];
            relax[i]=(sum-divergence[i])*(1.f/6.f);
        });
        pressure.swap(relax);
    }
    each([&](int i,int,int,int){
        auto dp=[&](int d){return pressure[i+d]-pressure[i-d];};
        field[i]=field[i]-V{dp(1),dp(row),dp(slab)}*.5f;
    });
    each([&](int i,int x,int y,int z){
        const auto q=field[i];
        const auto a=sample(field,x-q.x,y-q.y,z-q.z);
        const V mid=(a+q)*.5f;
        tmp[i]=sample(field,x-mid.x,y-mid.y,z-mid.z);
    });
    each([&](int i,int x,int y,int z){
        const V a=tmp[i],v=field[i];
        const V b=sample(tmp,x+a.x,y+a.y,z+a.z);
        float heat=std::clamp(a.h+.366f*(v.h-b.h),0.f,1.f);
        heat=max(0.f,heat-.0174f-.0075f*heat);
        V adv=a*.952f+(v-b)*.253f;
        adv.h=heat;field[i]=adv;
    });
}
int main(){
    constexpr int frames=64, fade=10;
    std::vector<unsigned char> first(fade*N),out(N);
    for(int tick=0;tick<91+(frames+fade)*2;tick++){
        evolve(tick);
        if(tick<91||(tick-91)%2)continue;
        int i=(tick-91)/2;
        for(int k=0;k<Z;k++)for(int y=0;y<Y;y++)for(int x=0;x<X;x++){
            const int n=cell(x,y,k);
            const float edge=std::min({1.f,min(x,X-1-x)*.143f,min(k,Z-1-k)*.143f,(Y-1-y)*.1f,y*.37f});
            float intensity=255.f*field[n].h*edge;
            if(i<fade)first[i*N+n]=(unsigned char)(intensity+.5f);
            if(i>=frames){
                const float u=(i-frames+1.f)/(fade+1.f);
                intensity=intensity*(1-u)+first[(i-frames)*N+n]*u;
            }
            out[n]=(unsigned char)(intensity+.5f);
        }
        if(i>=fade)std::fwrite(out.data(),1,N,stdout);
        if(i%12==0)std::fprintf(stderr,"plume frame %d/%d\n",i,frames+fade);
    }
}
