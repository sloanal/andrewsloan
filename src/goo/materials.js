// What fills the blobs. `kind` picks the shading. The rest is how it behaves: rates
// are per second, distances in fluid cells.
//   viscosity  resistance to shear          tension  how hard a thin film holds on
//   drag, grip  slowing in the open, and along a wall
//   stir       strength of its own currents  weight   pull downward while pouring
//   growth     particles poured in a second  home     seconds for colour to drift back
//   cool       seconds a freshly exposed edge stays fresh   roll  how round the skin sits
// The metals share one way of moving and differ in what they reflect. `bare` goo
// has a surface of its own, which drawn lines should not cross. `page` is the
// colour of the paper it lies on, `floor` what shows inside a shape where there is
// none of it. Anything
// shelved is off the switcher but still answers to its name, as in ?goo=glass.
const METAL={viscosity:7,tension:.12,drag:.8,grip:3,stir:2.1,weight:20,growth:5200,home:7,cool:1.1,roll:.62}
export const MATERIALS=[
  // Smooth and unhurried, so its colours only ever drift.
  {name:'Haze',page:'#f7d792',floor:'#8a2f12',kind:8,bare:true,viscosity:9,tension:.12,drag:.9,grip:3,stir:1.9,weight:30,growth:5600,home:4,cool:1.2,roll:.85},
  // Not a liquid but a crowd: see pond.js.
  {name:'Cells',page:'#eae8d8',kind:6,made:'pond',bare:true,stir:1,roll:.4},
  {name:'Sky',page:'#e3ebea',floor:'#0f4a55',finish:'sky',...METAL},
  {name:'Chrome',page:'#d9d3ee',floor:'#3d2478',kind:1,viscosity:3,tension:.12,drag:.35,grip:1.5,stir:3.6,weight:46,growth:6500,home:5,cool:1.3,roll:.8},
  // Stitched to its walls: see skin.js.
  {name:'Flesh',page:'#e2ded6',floor:'#7a1526',kind:7,made:'skin',bare:true,stir:0,roll:.6},
  {name:'Dusk',shelved:true,finish:'dusk',...METAL},
  {name:'Studio',shelved:true,finish:'studio',...METAL},
  {name:'Loft',shelved:true,finish:'loft',...METAL},
  {name:'Night',shelved:true,finish:'night',...METAL},
  {name:'Prism',shelved:true,finish:'prism',...METAL},
  {name:'Glass',shelved:true,kind:2,viscosity:26,tension:.1,drag:2.4,grip:5,stir:1.3,weight:40,growth:4200,home:9,cool:2.4,roll:.75},
  {name:'Magma',shelved:true,kind:3,viscosity:30,tension:.03,drag:8,grip:22,stir:1.1,weight:60,growth:2900,home:30,cool:2.6,roll:.3},
  {name:'Marbles',shelved:true,kind:4,made:'marbles',stir:0,growth:420,roll:.4},
  {name:'Ferro',shelved:true,kind:5,viscosity:9,tension:.07,drag:1.6,grip:8,stir:1.7,weight:44,growth:4600,home:8,cool:1.1,roll:.45}
]
