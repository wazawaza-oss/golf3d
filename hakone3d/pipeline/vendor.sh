#!/bin/sh
# three.js の使う部分だけを1ファイルにまとめる（three.js を更新したときだけ実行）
echo "export {BackSide,Box2,BufferAttribute,BufferGeometry,Color,CylinderGeometry,DoubleSide,Float32BufferAttribute,Group,InstancedBufferAttribute,InstancedBufferGeometry,LinearSRGBColorSpace,Mesh,MeshBasicMaterial,PerspectiveCamera,RepeatWrapping,Scene,ShaderMaterial,SphereGeometry,TextureLoader,Vector2,Vector3,WebGLRenderer,OrthographicCamera} from 'three';export {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';export {OrbitControls} from 'three/addons/controls/OrbitControls.js';export {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';" \
 | npx esbuild --bundle --minify --format=esm --legal-comments=eof --outfile=viewer/vendor/three-view.min.js
