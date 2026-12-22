// 配布用GLBを復号し、頂点をメートル座標（東・北・標高）へ戻して build/dump.json に出す（検証用）
import fs from 'node:fs';import{NodeIO}from'@gltf-transform/core';import{ALL_EXTENSIONS}from'@gltf-transform/extensions';import{MeshoptDecoder}from'meshoptimizer';await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder}),out={};
for(const f of[...fs.readdirSync('dist/holes').map(f=>'holes/'+f),'common/context.glb']){const d=await io.read('dist/'+f),o=out[f]={copyright:d.getRoot().getAsset().copyright};
  for(const n of d.getRoot().listNodes()){const m=n.getMesh();if(!m)continue;const M=n.getWorldMatrix(),p=m.listPrimitives()[0],a=p.getAttribute('POSITION'),v=[],e=[];for(let i=0;i<a.getCount();i++){a.getElement(i,e);const w=[0,1,2].map(r=>M[r]*e[0]+M[4+r]*e[1]+M[8+r]*e[2]+M[12+r]);v.push([w[0],-w[2],w[1]].map(q=>+q.toFixed(4)))}o[n.getName()]={v,i:Array.from(p.getIndices().getArray())}}}
fs.writeFileSync('build/dump.json',JSON.stringify(out));
