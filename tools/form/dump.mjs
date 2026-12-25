import {readFileSync,writeFileSync} from 'fs'
import {createRequire} from 'module'
const R='/home/claude/osa/node_modules/three/examples/jsm/'
const {GLTFLoader}=await import(R+'loaders/GLTFLoader.js'); const {MeshoptDecoder}=await import(R+'libs/meshopt_decoder.module.js')
globalThis.self=globalThis
for(const [n,f] of [['st','stadium/stadium.glb'],['po','products/graduation-podium.glb']]){
 const b=readFileSync('/home/claude/osa/public/assets/'+f); const g=await new Promise((r,j)=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'',r,j))
 g.scene.updateMatrixWorld(true); const out={}
 g.scene.traverse(o=>{ if(!o.isMesh)return; const q=o.geometry.clone().applyMatrix4(o.matrixWorld); q.computeBoundingBox(); const p=q.attributes.position,pos=[];for(let i=0;i<p.count;i++)pos.push(+p.getX(i).toFixed(3),+p.getY(i).toFixed(3),+p.getZ(i).toFixed(3)); const idx=q.index?[...q.index.array]:[...Array(p.count).keys()]
  console.log(n,o.name,'v',p.count,'t',idx.length/3,q.boundingBox.min.toArray().map(v=>v.toFixed(1)).join(),'|',q.boundingBox.max.toArray().map(v=>v.toFixed(1)).join()); out[o.name||'m'+Object.keys(out).length]={pos,idx}})
 writeFileSync('/home/claude/work4/fg/'+n+'.json',JSON.stringify(out))}
