"""Bake the two Cartesian lookup volumes used by the orbital study. Requires NumPy and Pillow."""
import numpy as np
from PIL import Image
from pathlib import Path
target=Path(__file__).resolve().parents[1] / 'orbit' / 'media'
def grid(n):return (np.arange(n,dtype=np.float32)+.5)/n*2-1
def smooth(a,b,x):
 t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def bell(x,w):return np.exp(-.5*(x/w)**2)
def rgb(c,v):return np.asarray(c)*v[...,None]
def store(name,data):
 a=np.uint8(np.clip(data,0,1)*255+.5)
 z,y,x,_=a.shape
 image=Image.fromarray(a.reshape((z*y,x,3)))
 if name.endswith('.webp'):image.save(target/name,lossless=True,method=6)
 else:image.save(target/name,optimize=True)
n=52
z,y,x=np.meshgrid(grid(n),grid(n),grid(n),indexing='ij')
length=np.sqrt(x*x+y*y+z*z);x=x/length;y=y/length;z=z/length
# Smooth pigment concentration in Cartesian body coordinates. Every sample has
# one neighborhood, even when a spin pole rotates through the middle of the disc.
variation=.043*np.sin(5*x+2.2*z)*np.cos(3.5*z-2.8*y)+.023*np.sin(10*z-4*x+y)
band=y+.145*x*z+variation
cold=smooth(-.15,.46,band);warm=smooth(.29,.85,-band)
ice=bell(x-.73,.51)*bell(z-.5,.58)*bell(y-.56,.51)
ivory=bell(x+.78,.35)*bell(y+.53,.29)*bell(z-.17,.51)
col=rgb([.061,.059,.059],np.ones_like(x))+rgb([.046,.21,.78],cold*(.92+.05*np.sin(5*x+2*z)))
col+=rgb([.93,.165,.033],warm)+rgb([.85,.77,.46],ice*cold)+rgb([.89,.64,.43],ivory)
col+=rgb([.21,.17,.12],smooth(.71,1.,band)*(.58-.32*x)) + rgb([.39,.18,.025],smooth(.78,.995,-band))
store('sphere-pigment.png',col)

nx,ny,nz=176,128,64
z,y,x=np.meshgrid(grid(nz)*2.15,grid(ny)*4.2,grid(nx)*5.6,indexing='ij')
turb=.5*np.sin(6*x+4*y-2*z)*np.sin(6*z-2.5*x)+.26*np.sin(12*y+11*z-4*x)*np.cos(5*x+6*z)+.13*np.sin(22*x+20*z)
def tube(y0,z0,wy,wz):
 return bell(y-y0-.035*turb,wy)*bell(z-z0-.025*turb,wz)
spine=-.19+.29*x+.30*x*x+.13*np.sin(2*x)
level=-.165+.13*x+.07*np.sin(2.7*x)
core=tube(spine,level,.135+.064*bell(x+.7,1),.068+.032*bell(x+.6,.8))
vapour=tube(spine+.10,level-.055,.35,.20)
blue=bell(x+.57,1.02)*(1-.86*smooth(.0,.65,x))
hot=bell(x-.57,.65)*(.23+.77*smooth(-.46,.18,x))
white=bell(x+.35,.24)
col=rgb([.055,.20,.96],blue*(1.28*core+.37*vapour))
col+=rgb([1,.20,.038],hot*(1.17*core+.22*vapour))+rgb([.98,.78,.65],white*core*1.48)
filament=tube(spine-.055+.063*np.sin(3*x),level+.063-.036*np.sin(4*x),.10,.037)
col+=rgb([.31,.43,.75],filament*bell(x+.61,.50)*.36)+rgb([.78,.58,.35],filament*bell(x+.18,.28)*.54)
# A narrow green reflection follows the blue-to-amber filament into the haze.
jade=filament*bell(x+.47,.55)+.26*vapour*bell(x+.84,.52)
col+=rgb([.12,.78,.32],jade)
# A distant rising stream and an irregular, broad foreground plume have
# different inclinations, thicknesses, and angular velocities in projection.
far=tube(-.86+.32*x*x,.26+.22*x-.23*x*x,.21,.13)*bell(x-.64,.75)
col+=rgb([.94,.17,.056],far*.58)+rgb([.105,.22,.79],tube(-.83+.32*x*x,.43+.22*x-.23*x*x,.25,.13)*bell(x-.76,.83)*.36)
near=tube(.55+.28*np.sin(1.6*x+.4),.13+.16*x+.075*np.sin(3*x),.27,.145)
col+=rgb([.16,.35,.77],near*bell(x+.64,.78)*.32)+rgb([.81,.37,.28],near*bell(x-.18,.62)*.22)
col+=rgb([.06,.81,.33],near*bell(x+.69,.50)*.61)
# Long, optically thin streams wind beyond the orbit field. They share the
# camera and grain with the dense core but sit above and below its focal plane.
ribbon=tube(.62*np.sin(.83*x)-.3,-.48+.21*np.sin(1.15*x),.92,.36)
veil=tube(-1.05+.7*np.cos(.64*x),.67+.21*np.cos(.86*x),1.30,.31)
wisp=tube(1.08+.67*np.sin(.95*x),-.22+.29*np.sin(.82*x),.45,.19)
outer=.25+.75*smooth(.45,2.25,abs(x))
col+=rgb([.041,.16,.76],ribbon*.40*outer)+rgb([.78,.155,.063],veil*.22*outer)
col+=rgb([.30,.45,.82],wisp*.22*outer)
warm=smooth(-.01,.31,col[...,0]-col[...,2]);col[...,2]*=1-.78*warm;col[...,1]+=.05*warm*col[...,0]
col*=np.clip(1+.35*turb,.62,1.38)[...,None]
col*= (smooth(0,.32,5.6-abs(x))*smooth(0,.28,4.2-abs(y))*smooth(0,.18,2.15-abs(z)))[...,None]
# Exponential storage keeps fine dust measurable in the darkest parts of the field.
# A warped, continuous density field cuts broad voids between soft knots.
# Compress after modulation so an illuminated knot retains its pigment.
warp=x+.32*np.sin(1.8*y+1.1*z)
banks=.55*np.sin(1.62*warp-.74*y+1.2*z)+.34*np.cos(2.08*y-1.43*z+.5*x)
banks+=.19*np.sin(3.71*warp+1.64*y-2.5*z)+.09*turb
density=.035+1.82*smooth(-.34,.65,banks)
# Keep a luminous condensation where the main streams meet.
density+=.69*bell(x+.35,.37)*bell(y+.25,.54)*bell(z+.16,.34)
col*=density[...,None]
store('dust-volume.webp',1-np.exp(-col*.78))
